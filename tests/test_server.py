"""
Tests for FastAPI Server backend endpoints and logic.
"""

from server import (
    get_user_profile,
    recommend_recipes,
    for_you_recipes,
    get_pantry,
    add_pantry,
    remove_pantry,
    get_shopping_list,
    add_shopping_list,
    save_rating,
    get_ratings,
    toggle_favorite,
    get_favorites,
    get_analytics,
    get_recipe_detail,
    health_check,
    RecommendRequest,
    PantryItemAdd,
    ShoppingItemAdd,
    RatingAdd,
    FavoriteToggle
)

def test_profile_endpoints():
    profile = get_user_profile()
    assert "diet" in profile
    assert "preferred_cuisines" in profile
    assert profile["diet"] in ["Vegetarian", "Vegan", "Non-Vegetarian"]

def test_recommendation_endpoint():
    req = RecommendRequest(pantry_ingredients=["tomato", "onion", "paneer"], limit=5)
    res = recommend_recipes(req)
    assert "recipes" in res
    assert len(res["recipes"]) > 0
    first = res["recipes"][0]
    assert "name" in first
    assert "pantry_score" in first
    assert "match_percentage" in first

def test_for_you_endpoint():
    res = for_you_recipes(limit=5)
    assert "recipes" in res
    assert len(res["recipes"]) > 0

def test_pantry_and_shopping_endpoints():
    # Pantry
    add_pantry(PantryItemAdd(ingredient="turmeric", category="Spices"))
    pantry = get_pantry()
    assert any(item["ingredient"] == "turmeric" for item in pantry["items"])
    remove_pantry("turmeric")

    # Shopping List
    add_shopping_list(ShoppingItemAdd(ingredient="coriander"))
    shopping = get_shopping_list()
    assert any(item["ingredient"] == "coriander" for item in shopping["items"])

def test_ratings_and_favorites():
    fav_res = toggle_favorite(FavoriteToggle(
        recipe_id="test_101",
        recipe_name="Shahi Paneer",
        cuisine="North Indian",
        diet="Vegetarian"
    ))
    assert "is_favorite" in fav_res
    favs = get_favorites()
    assert any(f["recipe_id"] == "test_101" for f in favs["favorites"])

    # Toggle off
    toggle_favorite(FavoriteToggle(
        recipe_id="test_101",
        recipe_name="Shahi Paneer"
    ))

def test_analytics_endpoint():
    analytics = get_analytics()
    assert "rated_count" in analytics
    assert "favorites_count" in analytics
    assert "history_count" in analytics
    assert "rating_distribution" in analytics


def test_recipe_detail_endpoint():
    req = RecommendRequest(pantry_ingredients=["tomato", "onion"], limit=1)
    res = recommend_recipes(req)
    rid = str(res["recipes"][0]["id"])
    detail = get_recipe_detail(rid)
    assert "recipe" in detail
    assert str(detail["recipe"]["id"]) == rid
    assert "matched_ingredients" in detail["recipe"]
    assert "missing_ingredients" in detail["recipe"]


def test_health_endpoint():
    res = health_check()
    assert res["status"] == "ok"
    assert res["recipes_loaded"] > 0
    assert res["embedding_mode"] in ("tfidf", "sentence-transformers")
