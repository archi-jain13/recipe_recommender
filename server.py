"""
FastAPI REST API Backend for FlavorCraft React App.
Connects the React UI to the local SQLite database and Hybrid Recommendation Engine.
"""

import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from data_prep import load_recipes, normalize_ingredient
from db.database import Database
from meal_planner import MealPlanner
from models.recommender import HybridRecommender

app = FastAPI(title="FlavorCraft Recipe API", version="2.0.0")

# Enable CORS (configure CORS_ORIGINS env var in production if needed)
raw_origins = os.environ.get("CORS_ORIGINS", "*").strip()
allow_origins = ["*"] if raw_origins == "*" else [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=(raw_origins != "*"),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global instances
db = Database()
recipes_df = load_recipes()
profile_init = db.get_profile()
recommender = HybridRecommender(
    recipes_df=recipes_df,
    db=db,
    use_sentence_transformers=(profile_init.get("embedding_model") == "sentence-transformers")
)
planner = MealPlanner(recommender=recommender, db=db)


# ---------------- Pydantic Models ----------------

class ProfileUpdate(BaseModel):
    diet: str
    preferred_cuisines: List[str]
    max_weekday_minutes: int
    max_weekend_minutes: int
    calorie_limit: Optional[int] = None
    embedding_model: str = "tfidf"
    excluded_ingredients: Optional[List[str]] = []
    theme: Optional[str] = "blush"


class RecommendRequest(BaseModel):
    pantry_ingredients: Optional[List[str]] = None
    query_text: Optional[str] = None
    diet: Optional[str] = None
    cuisines: Optional[List[str]] = None
    max_minutes: Optional[int] = None
    max_missing_ingredients: Optional[int] = None
    excluded_ingredients: Optional[List[str]] = None
    calorie_limit: Optional[int] = None
    limit: int = 20


class PantryItemAdd(BaseModel):
    ingredient: str
    category: str = "Pantry Staples"
    days_left: Optional[int] = None
    use_first: bool = False


class ExpiryUpdate(BaseModel):
    days_left: Optional[int] = None


class BulkPantryAdd(BaseModel):
    ingredients: List[str]
    category: str = "Pantry Staples"


class ShoppingItemAdd(BaseModel):
    ingredient: str
    recipe_id: Optional[str] = None


class RatingAdd(BaseModel):
    recipe_id: str
    recipe_name: str
    rating: int
    review: Optional[str] = None


class FavoriteToggle(BaseModel):
    recipe_id: str
    recipe_name: str
    cuisine: str = ""
    diet: str = ""


class CookHistoryAdd(BaseModel):
    recipe_id: str
    recipe_name: str
    notes: Optional[str] = None
    servings: int = 2
    cooked_date: Optional[str] = None


# ---------------- API Endpoints ----------------

@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "recipes_loaded": int(len(recipes_df)),
        "embedding_mode": "sentence-transformers" if recommender.use_sentence_transformers else "tfidf",
    }


@app.get("/api/profile")
def get_user_profile():
    return db.get_profile()


@app.post("/api/profile")
def update_user_profile(payload: ProfileUpdate):
    db.update_profile(
        diet=payload.diet,
        preferred_cuisines=payload.preferred_cuisines,
        max_weekday_minutes=payload.max_weekday_minutes,
        max_weekend_minutes=payload.max_weekend_minutes,
        calorie_limit=payload.calorie_limit,
        embedding_model=payload.embedding_model,
        excluded_ingredients=payload.excluded_ingredients,
        theme=payload.theme or "blush",
    )
    recommender.switch_embedding_mode(payload.embedding_model == "sentence-transformers")
    return {"status": "success", "profile": db.get_profile()}


@app.get("/api/ingredients")
def get_all_ingredients():
    all_ing = sorted(list({
        ing
        for ing_list in recommender.df["ingredients"]
        if isinstance(ing_list, list)
        for ing in ing_list
    }))
    return {"ingredients": all_ing}


@app.get("/api/cuisines")
def get_all_cuisines():
    cuisines = sorted([c for c in recommender.df["cuisine"].dropna().unique().tolist() if c])
    return {"cuisines": cuisines}


@app.get("/api/recipes/{recipe_id}")
def get_recipe_detail(recipe_id: str):
    """Fetch full recipe metadata, pantry match, and user state for a single recipe ID."""
    matching = recommender.df[recommender.df["id"].astype(str) == str(recipe_id)]
    if matching.empty:
        raise HTTPException(status_code=404, detail="Recipe not found")

    row = matching.iloc[0].to_dict()
    pantry = db.get_pantry_ingredient_names()
    ingredients = row.get("ingredients") if isinstance(row.get("ingredients"), list) else []
    pantry_score, matched, missing = recommender.compute_pantry_match(pantry, ingredients)

    favs = {str(f["recipe_id"]) for f in db.get_favorites()}
    ratings_dict = {str(r["recipe_id"]): r["rating"] for r in db.get_all_ratings()}
    rid = str(row["id"])

    # Clean non-JSON-serializable values (e.g. NaN / numpy arrays)
    clean_row = {}
    for k, v in row.items():
        if hasattr(v, "tolist"):
            clean_row[k] = v.tolist()
        elif isinstance(v, float) and pd.isna(v):
            clean_row[k] = None
        else:
            clean_row[k] = v

    clean_row["id"] = rid
    clean_row["pantry_score"] = round(float(pantry_score), 4)
    clean_row["match_percentage"] = int(round(pantry_score * 100))
    clean_row["matched_ingredients"] = matched
    clean_row["missing_ingredients"] = missing
    clean_row["is_favorite"] = rid in favs
    clean_row["user_rating"] = ratings_dict.get(rid, 0)
    return {"recipe": clean_row}


@app.post("/api/recommend")
def recommend_recipes(req: RecommendRequest):
    profile = db.get_profile()
    pantry = req.pantry_ingredients if req.pantry_ingredients is not None else db.get_pantry_ingredient_names()
    cuisines = None if (not req.cuisines or "All" in req.cuisines) else req.cuisines
    diet = req.diet or profile.get("diet", "Vegetarian")
    excluded = req.excluded_ingredients if req.excluded_ingredients is not None else profile.get("excluded_ingredients", [])
    calorie_limit = req.calorie_limit if req.calorie_limit is not None else profile.get("calorie_limit")
    expiring = db.get_expiring_pantry_items()

    results = recommender.recommend(
        pantry_ingredients=pantry,
        query_text=req.query_text,
        diet=diet,
        cuisines=cuisines,
        max_minutes=req.max_minutes or profile.get("max_weekday_minutes", 30),
        max_missing_ingredients=req.max_missing_ingredients,
        excluded_ingredients=excluded,
        expiring_pantry_items=expiring,
        calorie_limit=calorie_limit,
        limit=req.limit,
    )

    # Attach is_favorite and user_rating flags
    favs = {str(f["recipe_id"]) for f in db.get_favorites()}
    ratings_dict = {str(r["recipe_id"]): r["rating"] for r in db.get_all_ratings()}

    for r in results:
        rid = str(r["id"])
        r["is_favorite"] = rid in favs
        r["user_rating"] = ratings_dict.get(rid, 0)

    return {"recipes": results}


@app.get("/api/for-you")
def for_you_recipes(limit: int = 15):
    profile = db.get_profile()
    pantry = db.get_pantry_ingredient_names()
    expiring = db.get_expiring_pantry_items()
    excluded = profile.get("excluded_ingredients", [])

    results = recommender.recommend(
        pantry_ingredients=pantry,
        diet=profile.get("diet", "Vegetarian"),
        cuisines=profile.get("preferred_cuisines"),
        excluded_ingredients=excluded,
        expiring_pantry_items=expiring,
        calorie_limit=profile.get("calorie_limit"),
        limit=limit,
        w_pantry=0.20,
        w_taste=0.50,
        w_global=0.30
    )

    favs = {str(f["recipe_id"]) for f in db.get_favorites()}
    ratings_dict = {str(r["recipe_id"]): r["rating"] for r in db.get_all_ratings()}

    for r in results:
        rid = str(r["id"])
        r["is_favorite"] = rid in favs
        r["user_rating"] = ratings_dict.get(rid, 0)

    return {
        "recipes": results,
        "ratings_count": len(ratings_dict),
        "favorites_count": len(favs)
    }


# Pantry
@app.get("/api/pantry")
def get_pantry():
    return {"items": db.get_pantry_items()}


@app.post("/api/pantry")
def add_pantry(payload: PantryItemAdd):
    norm = normalize_ingredient(payload.ingredient)
    if not norm:
        raise HTTPException(status_code=400, detail="Invalid ingredient name")
    success = db.add_pantry_item(norm, payload.category, payload.days_left, payload.use_first)
    return {"success": success, "ingredient": norm}


@app.post("/api/pantry/{ingredient}/toggle-use-first")
def toggle_pantry_use_first(ingredient: str):
    new_state = db.toggle_pantry_use_first(ingredient)
    return {"ingredient": ingredient, "use_first": new_state}


@app.post("/api/pantry/{ingredient}/expiry")
def update_pantry_expiry(ingredient: str, payload: ExpiryUpdate):
    db.update_pantry_expiry(ingredient, payload.days_left)
    return {"ingredient": ingredient, "days_left": payload.days_left}


@app.delete("/api/pantry/{ingredient}")
def remove_pantry(ingredient: str):
    db.remove_pantry_item(ingredient)
    return {"status": "deleted"}


@app.post("/api/pantry/bulk")
def add_pantry_bulk(payload: BulkPantryAdd):
    added = db.bulk_add_pantry(payload.ingredients, payload.category)
    return {"added_count": added}


# Shopping List
@app.get("/api/shopping-list")
def get_shopping_list():
    return {"items": db.get_shopping_list()}


@app.post("/api/shopping-list")
def add_shopping_list(payload: ShoppingItemAdd):
    db.add_to_shopping_list(payload.ingredient, payload.recipe_id)
    return {"status": "added"}


@app.post("/api/shopping-list/{item_id}/toggle")
def toggle_shopping_item(item_id: int):
    db.toggle_shopping_item(item_id)
    return {"status": "toggled"}


@app.delete("/api/shopping-list/{item_id}")
def delete_shopping_item(item_id: int):
    db.remove_shopping_item(item_id)
    return {"status": "deleted"}


@app.delete("/api/shopping-list-bought")
def clear_bought_shopping_items():
    db.clear_bought_items()
    return {"status": "cleared"}


# Ratings & Favorites & History
@app.post("/api/ratings")
def save_rating(payload: RatingAdd):
    db.save_rating(payload.recipe_id, payload.recipe_name, payload.rating, payload.review)
    return {"status": "saved"}


@app.get("/api/ratings")
def get_ratings():
    return {"ratings": db.get_all_ratings()}


@app.post("/api/favorites/toggle")
def toggle_favorite(payload: FavoriteToggle):
    is_fav = db.toggle_favorite(payload.recipe_id, payload.recipe_name, payload.cuisine, payload.diet)
    return {"is_favorite": is_fav}


@app.get("/api/favorites")
def get_favorites():
    return {"favorites": db.get_favorites()}


@app.post("/api/cooking-history")
def add_cooking_history(payload: CookHistoryAdd):
    db.log_cooking(payload.recipe_id, payload.recipe_name, payload.notes, payload.servings, payload.cooked_date)
    return {"status": "logged"}


@app.get("/api/cooking-history")
def get_cooking_history():
    return {"history": db.get_cooking_history()}


# Meal Plan
@app.get("/api/meal-plan")
def get_meal_plan():
    return {"plan": db.get_meal_plan()}


@app.post("/api/meal-plan/generate")
def generate_meal_plan(include_breakfast: bool = False):
    profile = db.get_profile()
    slots = planner.generate_weekly_plan(
        diet=profile.get("diet", "Vegetarian"),
        max_weekday_mins=profile.get("max_weekday_minutes", 30),
        max_weekend_mins=profile.get("max_weekend_minutes", 60),
        include_breakfast=include_breakfast
    )
    return {"plan": slots}


@app.post("/api/meal-plan/to-shopping-list")
def meal_plan_to_shopping_list():
    added = planner.generate_shopping_list_for_plan()
    return {"added_count": len(added), "items": added}


@app.delete("/api/meal-plan")
def clear_meal_plan():
    db.clear_entire_meal_plan()
    return {"status": "cleared"}


# Analytics
@app.get("/api/analytics")
def get_analytics():
    ratings = db.get_all_ratings()
    favorites = db.get_favorites()
    history = db.get_cooking_history()

    # Cuisines (from favorites + looking up cooked recipes in dataset)
    cuisine_lookup = dict(zip(recommender.df["id"].astype(str), recommender.df["cuisine"].fillna("")))
    cuisines = [f.get("cuisine") for f in favorites if f.get("cuisine")]
    for h in history:
        c = h.get("cuisine") or cuisine_lookup.get(str(h.get("recipe_id")), "")
        if c:
            cuisines.append(c)
    cuisine_counts = pd.Series(cuisines).value_counts().to_dict() if cuisines else {}

    # Star distribution
    stars = [r["rating"] for r in ratings]
    star_counts = pd.Series(stars).value_counts().reindex([1, 2, 3, 4, 5], fill_value=0).to_dict() if stars else {i: 0 for i in range(1, 6)}

    # Top ingredients in favorites
    fav_ids = [str(f.get("recipe_id")) for f in favorites]
    fav_recipes = recommender.df[recommender.df["id"].astype(str).isin(fav_ids)]
    all_ing = []
    for _, row in fav_recipes.iterrows():
        ings = row.get("ingredients", [])
        if isinstance(ings, list):
            all_ing.extend([i.title() for i in ings])
    top_ings = pd.Series(all_ing).value_counts().head(8).to_dict() if all_ing else {}

    avg_rating = round(sum(stars) / len(stars), 2) if stars else 0.0

    return {
        "rated_count": len(ratings),
        "favorites_count": len(favorites),
        "history_count": len(history),
        "avg_user_rating": avg_rating,
        "cuisine_distribution": cuisine_counts,
        "rating_distribution": star_counts,
        "top_ingredients": top_ings
    }


# Mount built static frontend if present
FRONTEND_DIST = Path(__file__).resolve().parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_frontend(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found")
        target = FRONTEND_DIST / full_path
        if target.is_file():
            return FileResponse(target)
        return FileResponse(FRONTEND_DIST / "index.html")


if __name__ == "__main__":
    host = os.environ.get("FLAVORCRAFT_HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", 8000))
    is_prod = bool(os.environ.get("RENDER") or os.environ.get("PORT"))
    uvicorn.run("server:app", host=host, port=port, reload=not is_prod)
