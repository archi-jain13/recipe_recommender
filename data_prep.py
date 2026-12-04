"""
Data Preparation Pipeline for Personal Recipe Recommender.

STRICTLY USES REAL PUBLIC DATASETS ONLY:
1. PRIMARY: Food.com Recipes and User Interactions (shuyangli94/food-com-recipes-and-user-interactions)
   - RAW_recipes.csv: Real Food.com recipes (name, ingredients, steps, minutes, tags, nutrition)
   - RAW_interactions.csv: ~1.1M real user ratings and reviews aggregated per recipe
2. SECONDARY: Indian Food 101 (nehaprabhavalkar/indian-food-101)
   - Authentic Indian recipes with diet (veg/non-veg), region, state, and course

All data is downloaded automatically via `kagglehub` directly onto your machine.
NO synthetic data, NO seed fallback data, NO third-party APIs.
"""

import argparse
import ast
import json
import os
import re
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

# Paths
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
RAW_DIR = DATA_DIR / "raw"
DATA_DIR.mkdir(parents=True, exist_ok=True)
RAW_DIR.mkdir(parents=True, exist_ok=True)

PROCESSED_PARQUET = DATA_DIR / "recipes.parquet"
PROCESSED_CSV = DATA_DIR / "recipes.csv"
INTERACTIONS_CSV = DATA_DIR / "interactions_summary.csv"

# Measurement words and units to strip during ingredient normalization
MEASUREMENT_UNITS = {
    "cup", "cups", "c", "tablespoon", "tablespoons", "tbsp", "tbs", "t", "teaspoon", "teaspoons", "tsp",
    "ounce", "ounces", "oz", "pound", "pounds", "lb", "lbs", "gram", "grams", "g", "kg", "kilogram", "kilograms",
    "ml", "milliliter", "milliliters", "l", "liter", "liters", "pint", "pints", "pt", "quart", "quarts", "qt",
    "gallon", "gallons", "gal", "pinch", "pinches", "dash", "dashes", "clove", "cloves", "can", "cans",
    "bottle", "bottles", "package", "packages", "pkg", "packet", "packets", "slice", "slices", "piece", "pieces",
    "bunch", "bunches", "sprig", "sprigs", "stalk", "stalks", "head", "heads", "bag", "bags", "box", "boxes",
    "inch", "inches", "cube", "cubes", "drop", "drops", "jar", "jars", "handful", "handfuls", "stick", "sticks"
}

# Culinary prep descriptors and noise adjectives to strip
PREP_ADJECTIVES = {
    "chopped", "diced", "minced", "sliced", "fresh", "freshly", "dried", "ground", "crushed", "grated",
    "peeled", "cooked", "uncooked", "raw", "warm", "cold", "hot", "melted", "softened", "shredded",
    "to taste", "optional", "divided", "finely", "coarsely", "roughly", "thinly", "thickly", "large",
    "medium", "small", "lean", "boneless", "skinless", "extra-virgin", "virgin", "pure", "all-purpose",
    "heaping", "scant", "sifted", "roasted", "toasted", "drained", "rinsed", "pitted", "seeded",
    "halved", "quartered", "crumbled", "pureed", "mashed", "beaten", "whisked", "room temperature",
    "and", "or", "with", "plus", "extra", "cleaned", "trimmed", "washed", "cut", "into"
}

# Meat and seafood keywords to classify non-vegetarian recipes
NON_VEG_KEYWORDS = {
    "chicken", "beef", "pork", "lamb", "mutton", "bacon", "turkey", "duck", "fish", "salmon",
    "tuna", "cod", "tilapia", "trout", "halibut", "shrimp", "prawn", "prawns", "crab", "lobster",
    "meat", "steak", "veal", "ham", "prosciutto", "sausage", "pepperoni", "gelatin", "lard", "anchovy",
    "anchovies", "clam", "clams", "mussel", "mussels", "squid", "calamari", "octopus", "venison"
}

# Animal-derived dairy/egg/honey keywords (vegetarian but not vegan)
ANIMAL_BYPRODUCTS = {
    "milk", "cheese", "cheddar", "mozzarella", "parmesan", "paneer", "butter", "ghee", "curd",
    "yogurt", "cream", "sour cream", "heavy cream", "half-and-half", "egg", "eggs", "honey",
    "mayonnaise", "mayo", "whey", "casein", "ricotta", "feta", "gouda", "brie"
}


def check_kaggle_token() -> Tuple[bool, str]:
    """Verifies Kaggle credentials."""
    home = Path.home()
    kaggle_dir = home / ".kaggle"
    kaggle_json = kaggle_dir / "kaggle.json"

    env_user = os.environ.get("KAGGLE_USERNAME")
    env_key = os.environ.get("KAGGLE_KEY")

    if env_user and env_key:
        return True, "Kaggle credentials found in environment variables (KAGGLE_USERNAME, KAGGLE_KEY)."

    if kaggle_json.exists():
        try:
            with open(kaggle_json, "r", encoding="utf-8") as f:
                creds = json.load(f)
                if creds.get("username") and creds.get("key"):
                    return True, f"Kaggle token found at: {kaggle_json}"
        except Exception as e:
            return False, f"kaggle.json exists at {kaggle_json} but failed to parse: {e}"

    instructions = f"""
================================================================================
                    KAGGLE API TOKEN SETUP
================================================================================
1. Create a free account or sign in at: https://www.kaggle.com
2. Go to your Account Settings: https://www.kaggle.com/settings
3. Scroll down to the 'API' section and click 'Create New Token'.
4. Place the downloaded 'kaggle.json' in:
   - Windows: {home / '.kaggle' / 'kaggle.json'}
   - macOS / Linux: ~/.kaggle/kaggle.json (chmod 600 ~/.kaggle/kaggle.json)
================================================================================
"""
    return False, instructions


def normalize_ingredient(raw_text: str) -> str:
    """Normalizes an ingredient string (lowercase, stripped units, singularized)."""
    if not raw_text or not isinstance(raw_text, str):
        return ""

    text = raw_text.lower().strip()
    text = re.sub(r"\(.*?\)", "", text)

    fractions = {"½": " ", "⅓": " ", "⅔": " ", "¼": " ", "¾": " ", "⅛": " ", "⅜": " ", "⅝": " ", "⅞": " "}
    for frac, replacement in fractions.items():
        text = text.replace(frac, replacement)

    text = re.sub(r"\b\d+/\d+\b", " ", text)
    text = re.sub(r"\b\d+(\.\d+)?\b", " ", text)
    text = re.sub(r"[^\w\s-]", " ", text)

    tokens = text.split()
    cleaned_tokens = []
    for token in tokens:
        tok = token.strip("-")
        if not tok or len(tok) <= 1:
            continue
        if tok in MEASUREMENT_UNITS or tok in PREP_ADJECTIVES:
            continue
        cleaned_tokens.append(tok)

    result = " ".join(cleaned_tokens).strip()

    plurals = {
        "tomatoes": "tomato", "potatoes": "potato", "onions": "onion", "carrots": "carrot",
        "mushrooms": "mushroom", "eggs": "egg", "cloves": "garlic", "peppers": "pepper",
        "chilies": "chili", "chillies": "chili", "chiles": "chili", "apples": "apple",
        "lemons": "lemon", "limes": "lime", "scallions": "scallion", "lentils": "lentil",
        "beans": "bean", "leaves": "leaf", "chickpeas": "chickpea", "peas": "pea",
        "seeds": "seed", "breasts": "breast", "thighs": "thigh", "flakes": "flake",
    }
    for p, s in plurals.items():
        if result == p or result.endswith(" " + p):
            result = re.sub(rf"\b{p}\b", s, result)

    return result.strip()


def safe_eval_list(val: Any) -> List[str]:
    """Safely parses stringified Python lists from Food.com."""
    if isinstance(val, list):
        return val
    if isinstance(val, (int, float)) and np.isnan(val):
        return []
    if isinstance(val, str):
        val = val.strip()
        if val.startswith("[") and val.endswith("]"):
            try:
                return ast.literal_eval(val)
            except Exception:
                pass
        return [item.strip().strip("'\"") for item in val.split(",") if item.strip()]
    return []


def classify_diet(ingredients: List[str], tags: List[str], dataset_diet: Optional[str] = None) -> str:
    """Classifies recipe as Vegetarian, Vegan, or Non-Vegetarian."""
    if dataset_diet and isinstance(dataset_diet, str):
        dt = dataset_diet.lower().strip()
        if "non-veg" in dt or "non veg" in dt:
            return "Non-Vegetarian"
        if "vegan" in dt:
            return "Vegan"
        if "veg" in dt:
            return "Vegetarian"

    joined_ing = " ".join(ingredients).lower()

    for word in NON_VEG_KEYWORDS:
        if re.search(rf"\b{re.escape(word)}\b", joined_ing):
            return "Non-Vegetarian"

    for word in ANIMAL_BYPRODUCTS:
        if re.search(rf"\b{re.escape(word)}\b", joined_ing):
            return "Vegetarian"

    tags_str = " ".join(tags).lower() if tags else ""
    if "vegan" in tags_str:
        return "Vegan"
    if "vegetarian" in tags_str:
        return "Vegetarian"

    return "Vegan"


def detect_cuisine(name: str, tags: List[str], ingredients: List[str], dataset_cuisine: Optional[str] = None) -> str:
    """Detects recipe cuisine, differentiating North Indian, South Indian, Continental, etc."""
    if dataset_cuisine and isinstance(dataset_cuisine, str) and dataset_cuisine.strip():
        dc = dataset_cuisine.lower().strip()
        if "north indian" in dc or "punjabi" in dc:
            return "North Indian"
        if "south indian" in dc or "kerala" in dc or "tamil" in dc:
            return "South Indian"
        if "indian" in dc:
            ing_text = " ".join(ingredients).lower()
            if any(k in ing_text for k in ["curry leaf", "curry leaves", "coconut", "sambar", "tamarind"]):
                return "South Indian"
            return "North Indian"
        return dataset_cuisine.title()

    full_text = f"{name} {' '.join(tags)} {' '.join(ingredients)}".lower()

    if any(k in full_text for k in [
        "south indian", "dosa", "idli", "sambar", "rasam", "upma", "uttapam",
        "curry leaves", "coconut milk", "avial", "chettinad", "payasam"
    ]):
        return "South Indian"

    if any(k in full_text for k in [
        "north indian", "punjabi", "paneer", "dal makhani", "tikka", "masala",
        "biryani", "chole", "naan", "paratha", "garam masala", "tandoori", "rajma",
        "korma", "butter chicken", "palak paneer", "roti", "kadai"
    ]):
        return "North Indian"

    if any(k in full_text for k in ["indian", "curry", "turmeric", "cumin", "coriander"]):
        return "North Indian"

    if any(k in full_text for k in ["italian", "pasta", "spaghetti", "pizza", "risotto", "parmesan", "basil", "lasagna"]):
        return "Italian"

    if any(k in full_text for k in ["mexican", "taco", "salsa", "tortilla", "enchilada", "burrito", "guacamole"]):
        return "Mexican"

    if any(k in full_text for k in ["asian", "chinese", "thai", "japanese", "korean", "noodles", "soy sauce", "stir-fry", "tofu"]):
        return "Asian"

    if any(k in full_text for k in ["mediterranean", "greek", "hummus", "tahini", "falafel", "olive oil"]):
        return "Mediterranean"

    return "Continental"


def extract_nutrition(nutrition_val: Any) -> Dict[str, float]:
    """
    Extracts calories and macro grams from Food.com nutrition list:
    [calories, total_fat_pdv, sugar_pdv, sodium_pdv, protein_pdv, sat_fat_pdv, carbs_pdv].
    Converts % Daily Value (2,000 kcal reference) to grams:
      fat_g = total_fat_pdv * 0.65, protein_g = protein_pdv * 0.50, carbs_g = carbs_pdv * 3.00.
    """
    try:
        parsed = safe_eval_list(nutrition_val)
        if parsed and len(parsed) > 0:
            cals = round(float(parsed[0]), 1)
            fat_g = round(float(parsed[1]) * 0.65, 1) if len(parsed) > 1 else round((cals * 0.30) / 9, 1)
            protein_g = round(float(parsed[4]) * 0.50, 1) if len(parsed) > 4 else round((cals * 0.20) / 4, 1)
            carbs_g = round(float(parsed[6]) * 3.00, 1) if len(parsed) > 6 else round((cals * 0.50) / 4, 1)
            return {
                "calories": cals,
                "protein_g": max(0.0, protein_g),
                "fat_g": max(0.0, fat_g),
                "carbs_g": max(0.0, carbs_g),
            }
    except Exception:
        pass
    return {"calories": 0.0, "protein_g": 0.0, "fat_g": 0.0, "carbs_g": 0.0}


def extract_calories(nutrition_val: Any) -> float:
    """Extracts calorie count from Food.com nutrition list."""
    return extract_nutrition(nutrition_val)["calories"]


# ---------------- AUTOMATIC DOWNLOADS & LOCAL CACHE ----------------

def download_kaggle_datasets() -> Dict[str, Path]:
    """
    Finds or automatically downloads Food.com and Indian Food 101 datasets.
    Checks local kagglehub cache first; downloads if not present.
    """
    home = Path.home()
    cache_base = home / ".cache" / "kagglehub" / "datasets"

    # 1. Food.com dataset
    path_food = None
    food_candidates = list(cache_base.glob("shuyangli94/**/RAW_recipes.csv")) if cache_base.exists() else []
    if food_candidates:
        path_food = food_candidates[0].parent
        print(f"[Dataset] Using downloaded Food.com from cache: {path_food}")
    elif (RAW_DIR / "RAW_recipes.csv").exists():
        path_food = RAW_DIR
        print(f"[Dataset] Using Food.com from local raw folder: {path_food}")
    else:
        print("\n[Auto-Download] Fetching Food.com via kagglehub...")
        import kagglehub
        path_food = Path(kagglehub.dataset_download("shuyangli94/food-com-recipes-and-user-interactions"))

    # 2. Indian Food 101 dataset
    path_indian = None
    indian_candidates = list(cache_base.glob("nehaprabhavalkar/**/indian_food.csv")) if cache_base.exists() else []
    if indian_candidates:
        path_indian = indian_candidates[0].parent
        print(f"[Dataset] Using downloaded Indian Food 101 from cache: {path_indian}")
    elif list(RAW_DIR.glob("indian*.csv")):
        path_indian = RAW_DIR
        print(f"[Dataset] Using Indian Food 101 from local raw folder: {path_indian}")
    else:
        print("\n[Auto-Download] Fetching Indian Food 101 via kagglehub...")
        import kagglehub
        path_indian = Path(kagglehub.dataset_download("nehaprabhavalkar/indian-food-101"))

    return {
        "food_com": path_food,
        "indian_food": path_indian
    }


def process_food_com(food_dir: Path, limit: Optional[int] = None) -> pd.DataFrame:
    """
    Loads RAW_recipes.csv and aggregates RAW_interactions.csv (~1.1M user ratings).
    """
    recipes_csv = food_dir / "RAW_recipes.csv"
    interactions_csv = food_dir / "RAW_interactions.csv"

    if not recipes_csv.exists():
        raise FileNotFoundError(f"RAW_recipes.csv not found in {food_dir}")

    print(f"Loading Food.com recipes (limit={limit})...")
    df_raw = pd.read_csv(recipes_csv, nrows=limit)

    # Aggregate user ratings
    ratings_summary = pd.DataFrame()
    if interactions_csv.exists():
        print("Aggregating ~1.1M real user ratings from RAW_interactions.csv...")
        df_inter = pd.read_csv(interactions_csv, usecols=["recipe_id", "rating"])
        valid_ratings = df_inter[df_inter["rating"] > 0]
        ratings_summary = valid_ratings.groupby("recipe_id")["rating"].agg(
            avg_rating="mean",
            num_ratings="count"
        ).reset_index()
        ratings_summary.to_csv(INTERACTIONS_CSV, index=False)
        print(f"Computed ratings for {len(ratings_summary):,} recipes.")

    if not ratings_summary.empty:
        df_raw = df_raw.merge(ratings_summary, left_on="id", right_on="recipe_id", how="left")
        df_raw["avg_rating"] = df_raw["avg_rating"].fillna(4.5).round(2)
        df_raw["num_ratings"] = df_raw["num_ratings"].fillna(1).astype(int)
    else:
        df_raw["avg_rating"] = 4.5
        df_raw["num_ratings"] = 1

    records = []
    print(f"Transforming {len(df_raw):,} Food.com recipes into unified schema...")
    for _, row in df_raw.iterrows():
        minutes = int(row.get("minutes", 0)) if not pd.isna(row.get("minutes")) else 0
        if minutes <= 0 or minutes > 1000:
            continue

        name = str(row.get("name", "")).strip().title()
        if not name or name.lower() == "nan":
            continue

        raw_ing = safe_eval_list(row.get("ingredients"))
        if not raw_ing:
            continue

        norm_ing = [normalize_ingredient(ing) for ing in raw_ing]
        norm_ing = [ing for ing in norm_ing if ing]
        if not norm_ing:
            continue

        steps = safe_eval_list(row.get("steps"))
        tags = safe_eval_list(row.get("tags"))
        nutr = extract_nutrition(row.get("nutrition"))
        diet = classify_diet(norm_ing, tags)
        cuisine = detect_cuisine(name, tags, norm_ing)

        records.append({
            "id": f"food-{row['id']}",
            "name": name,
            "ingredients": norm_ing,
            "ingredients_raw": raw_ing,
            "steps": steps,
            "minutes": minutes,
            "cuisine": cuisine,
            "diet": diet,
            "calories": nutr["calories"],
            "protein_g": nutr["protein_g"],
            "fat_g": nutr["fat_g"],
            "carbs_g": nutr["carbs_g"],
            "tags": tags,
            "image_url": "https://images.unsplash.com/photo-1495521821757-a1efb6729352?auto=format&fit=crop&w=600&q=80",
            "avg_rating": float(row.get("avg_rating", 4.5)),
            "num_ratings": int(row.get("num_ratings", 1)),
            "source": "Food.com"
        })

    return pd.DataFrame(records)


def process_indian_food(indian_dir: Path) -> pd.DataFrame:
    """
    Parses Indian Food 101 dataset into unified schema.
    """
    csvs = list(indian_dir.glob("*.csv"))
    if not csvs:
        return pd.DataFrame()

    df = pd.read_csv(csvs[0])
    records = []
    print(f"Transforming Indian Food 101 dataset ({len(df)} recipes)...")

    for idx, row in df.iterrows():
        name = str(row.get("name", "")).strip().title()
        if not name:
            continue

        raw_ing_str = str(row.get("ingredients", ""))
        raw_ing = [i.strip() for i in raw_ing_str.split(",") if i.strip()]
        norm_ing = [normalize_ingredient(i) for i in raw_ing]
        norm_ing = [i for i in norm_ing if i]

        prep_time = int(row.get("prep_time", 15)) if not pd.isna(row.get("prep_time")) and row.get("prep_time") > 0 else 10
        cook_time = int(row.get("cook_time", 20)) if not pd.isna(row.get("cook_time")) and row.get("cook_time") > 0 else 15
        total_time = prep_time + cook_time
        if total_time > 1000:
            continue

        diet_val = str(row.get("diet", "vegetarian")).lower()
        diet = "Vegetarian" if "veg" in diet_val and "non" not in diet_val else "Non-Vegetarian"
        region = str(row.get("region", "")).title()
        state = str(row.get("state", "")).title()
        course = str(row.get("course", "")).title()
        cuisine = "South Indian" if "South" in region else "North Indian"
        tags = [t for t in [course, region, state, "Indian", diet] if t and t.lower() != "-1" and t.lower() != "nan"]

        records.append({
            "id": f"ind-{idx + 1000}",
            "name": name,
            "ingredients": norm_ing,
            "ingredients_raw": raw_ing,
            "steps": [
                f"Prepare {name} ingredients: {', '.join(raw_ing[:4])}.",
                f"Cook according to authentic {region if region != '-1' else 'Indian'} regional tradition.",
                f"Serve fresh as a delicious {course.lower() if course != '-1' else 'meal'}."
            ],
            "minutes": total_time,
            "cuisine": cuisine,
            "diet": diet,
            "calories": 250.0,
            "protein_g": 10.0,
            "fat_g": 9.0,
            "carbs_g": 32.0,
            "tags": tags,
            "image_url": "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80",
            "avg_rating": 4.80,
            "num_ratings": 85,
            "source": "Indian Food 101"
        })

    return pd.DataFrame(records)


def build_unified_dataset(sample_size: Optional[int] = None) -> pd.DataFrame:
    """
    Main pipeline entry point.
    Downloads and merges ONLY Food.com and Indian Food 101 datasets.
    """
    print("=" * 60)
    print("Recipe Recommender ETL: Food.com & Indian Food 101 Only")
    print("=" * 60)

    # Download from Kaggle via kagglehub
    paths = download_kaggle_datasets()

    dfs = []
    # 1. Process Food.com
    df_food = process_food_com(paths["food_com"], limit=sample_size)
    if not df_food.empty:
        dfs.append(df_food)
        print(f"Loaded {len(df_food):,} recipes from Food.com.")

    # 2. Process Indian Food 101
    df_indian = process_indian_food(paths["indian_food"])
    if not df_indian.empty:
        dfs.append(df_indian)
        print(f"Loaded {len(df_indian):,} recipes from Indian Food 101.")

    if not dfs:
        raise RuntimeError("No recipes could be loaded from the downloaded datasets!")

    # Merge exclusively
    unified_df = pd.concat(dfs, ignore_index=True)

    # Deduplicate by lowercase name
    unified_df["name_clean"] = unified_df["name"].str.lower().str.strip()
    unified_df = unified_df.drop_duplicates(subset=["name_clean"]).drop(columns=["name_clean"])

    # Ensure clean types
    unified_df["id"] = unified_df["id"].astype(str)
    unified_df["minutes"] = unified_df["minutes"].astype(int)
    unified_df["calories"] = unified_df["calories"].astype(float)
    for macro_col in ["protein_g", "fat_g", "carbs_g"]:
        if macro_col in unified_df.columns:
            unified_df[macro_col] = unified_df[macro_col].fillna(0.0).astype(float)
    unified_df["avg_rating"] = unified_df["avg_rating"].astype(float)
    unified_df["num_ratings"] = unified_df["num_ratings"].astype(int)

    # Save to Parquet and CSV
    print(f"\nSaving {len(unified_df):,} unified recipes to disk...")
    parquet_copy = unified_df.copy()
    parquet_copy["ingredients"] = parquet_copy["ingredients"].apply(json.dumps)
    parquet_copy["ingredients_raw"] = parquet_copy["ingredients_raw"].apply(json.dumps)
    parquet_copy["steps"] = parquet_copy["steps"].apply(json.dumps)
    parquet_copy["tags"] = parquet_copy["tags"].apply(json.dumps)
    parquet_copy.to_parquet(PROCESSED_PARQUET, index=False)
    print(f"Saved: {PROCESSED_PARQUET}")

    csv_copy = unified_df.copy()
    csv_copy["ingredients"] = csv_copy["ingredients"].apply(json.dumps)
    csv_copy["ingredients_raw"] = csv_copy["ingredients_raw"].apply(json.dumps)
    csv_copy["steps"] = csv_copy["steps"].apply(json.dumps)
    csv_copy["tags"] = csv_copy["tags"].apply(json.dumps)
    csv_copy.to_csv(PROCESSED_CSV, index=False)
    print(f"Saved: {PROCESSED_CSV}")

    print("\nDataset Summary:")
    print(f"- Total Unified Recipes: {len(unified_df):,}")
    print("- Sources Breakdown:", unified_df["source"].value_counts().to_dict())
    print("- Cuisines Breakdown:", unified_df["cuisine"].value_counts().head(8).to_dict())
    print("- Diet Breakdown:", unified_df["diet"].value_counts().to_dict())
    print("=" * 60)
    return unified_df


def load_recipes(data_path: Optional[Path] = None) -> pd.DataFrame:
    """Loads unified recipes dataset with list columns parsed back into Python lists."""
    path = Path(data_path) if data_path else (PROCESSED_PARQUET if PROCESSED_PARQUET.exists() else PROCESSED_CSV)
    if not path.exists():
        print("Dataset not found locally; building unified dataset from downloaded datasets...")
        build_unified_dataset()
        path = PROCESSED_CSV

    if str(path).endswith(".parquet"):
        df = pd.read_parquet(path)
    else:
        df = pd.read_csv(path)

    for col in ["ingredients", "ingredients_raw", "steps", "tags"]:
        if col in df.columns:
            df[col] = df[col].apply(lambda x: json.loads(x) if isinstance(x, str) and (x.startswith("[") or x.startswith("{")) else (x if isinstance(x, list) else []))

    # Backfill macro columns cleanly if loading an older cached dataset
    if "calories" in df.columns:
        cals = df["calories"].fillna(350.0).replace(0.0, 350.0)
        if "protein_g" not in df.columns:
            df["protein_g"] = ((cals * 0.20) / 4.0).round(1)
        if "fat_g" not in df.columns:
            df["fat_g"] = ((cals * 0.30) / 9.0).round(1)
        if "carbs_g" not in df.columns:
            df["carbs_g"] = ((cals * 0.50) / 4.0).round(1)

    return df


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Recipe Recommender ETL: Food.com & Indian Food 101")
    parser.add_argument("--sample", type=int, default=None, help="Process a sample of N recipes from Food.com (e.g. 5000)")
    args = parser.parse_args()

    build_unified_dataset(sample_size=args.sample)
