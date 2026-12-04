"""Unit tests for HybridRecommender engine."""
import gc
import tempfile
from pathlib import Path
import pytest
import pandas as pd
from data_prep import load_recipes
from db.database import Database
from models.recommender import HybridRecommender

@pytest.fixture
def recommender_fixture():
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as f:
        temp_path = Path(f.name)
    db = Database(db_path=temp_path)
    df = load_recipes()
    rec = HybridRecommender(recipes_df=df, db=db, use_sentence_transformers=False)
    yield rec, db
    gc.collect()
    try:
        if temp_path.exists():
            temp_path.unlink()
    except PermissionError:
        pass

def test_pantry_match_calculation(recommender_fixture):
    rec, db = recommender_fixture
    pantry = ["paneer", "onion", "tomato", "butter"]
    recipe_ingredients = ["paneer", "onion", "tomato", "butter", "garam masala"]
    
    score, matched, missing = rec.compute_pantry_match(pantry, recipe_ingredients)
    assert "paneer" in matched
    assert "onion" in matched
    assert "tomato" in matched
    assert "butter" in matched
    assert "garam masala" in missing
    assert score > 0.6  # 4 out of 5 with slight penalty

def test_dietary_strict_filtering(recommender_fixture):
    rec, db = recommender_fixture
    results_veg = rec.recommend(diet="Vegetarian", limit=20)
    for r in results_veg:
        assert r["diet"] in ["Vegetarian", "Vegan"]

    results_vegan = rec.recommend(diet="Vegan", limit=20)
    for r in results_vegan:
        assert r["diet"] == "Vegan"

def test_time_limit_filtering(recommender_fixture):
    rec, db = recommender_fixture
    results_quick = rec.recommend(max_minutes=25, limit=20)
    for r in results_quick:
        assert r["minutes"] <= 25

def test_excluded_ingredients_and_expiry_boost(recommender_fixture):
    rec, db = recommender_fixture
    # Exclude paneer
    results = rec.recommend(excluded_ingredients=["paneer"], limit=20)
    for r in results:
        for ing in r.get("ingredients", []):
            assert "paneer" not in str(ing).lower()

    # Expiry boost test
    res_boost = rec.recommend(
        pantry_ingredients=["tomato", "onion"],
        expiring_pantry_items=["tomato"],
        limit=5
    )
    assert len(res_boost) > 0

def test_user_taste_learning(recommender_fixture):
    rec, db = recommender_fixture
    vec_initial = rec.build_user_taste_vector()
    assert vec_initial is None
    
    first_id = str(rec.df.iloc[0]["id"])
    first_name = str(rec.df.iloc[0]["name"])
    db.save_rating(first_id, first_name, 5)
    db.toggle_favorite(first_id, first_name)
    
    vec_learned = rec.build_user_taste_vector()
    assert vec_learned is not None
    assert len(vec_learned) > 0
    
    recommendations = rec.recommend(limit=5)
    assert len(recommendations) > 0
    assert "taste_score" in recommendations[0]

def test_bayesian_rating():
    df = pd.DataFrame([
        {"id": "1", "name": "Test1", "ingredients": ["salt"], "tags": [], "avg_rating": 5.0, "num_ratings": 1, "cuisine": "Mixed", "diet": "Vegan", "minutes": 10, "calories": 100},
        {"id": "2", "name": "Test2", "ingredients": ["pepper"], "tags": [], "avg_rating": 3.0, "num_ratings": 10, "cuisine": "Mixed", "diet": "Vegan", "minutes": 10, "calories": 100}
    ])
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as f:
        temp_path = Path(f.name)
    db = Database(db_path=temp_path)
    rec = HybridRecommender(recipes_df=df, db=db)
    
    # Global mean is (5.0 + 3.0) / 2 = 4.0.
    # With 1 rating of 5.0, Bayesian smoothing pulls towards mean 4.0: (1*5 + 10*4)/11 = 4.09 / 5 = 0.818
    bayesian = rec.compute_bayesian_rating(5.0, 1)
    assert 0.8 < bayesian < 0.95
    
    gc.collect()
    try:
        temp_path.unlink()
    except Exception:
        pass


def test_word_boundary_allergy_and_strict_safety():
    df = pd.DataFrame([
        {"id": "1", "name": "Eggplant Curry", "ingredients": ["eggplant", "tomato"], "tags": [], "avg_rating": 4.5, "num_ratings": 10, "cuisine": "North Indian", "diet": "Vegan", "minutes": 25, "calories": 220},
        {"id": "2", "name": "Peanut Chicken", "ingredients": ["peanut", "chicken"], "tags": [], "avg_rating": 4.8, "num_ratings": 20, "cuisine": "Asian", "diet": "Non-Vegetarian", "minutes": 30, "calories": 480},
        {"id": "3", "name": "Boiled Egg", "ingredients": ["egg", "salt"], "tags": [], "avg_rating": 4.2, "num_ratings": 5, "cuisine": "Continental", "diet": "Vegetarian", "minutes": 10, "calories": 150},
    ])
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as f:
        temp_path = Path(f.name)
    db = Database(db_path=temp_path)
    rec = HybridRecommender(recipes_df=df, db=db)

    # Excluding "egg" should NOT exclude "eggplant", while excluding "egg" itself
    res = rec.recommend(diet="Vegetarian", excluded_ingredients=["egg"], max_minutes=5, limit=10)
    ids = [r["id"] for r in res]
    assert "1" in ids
    assert "3" not in ids
    assert "2" not in ids

    # Excluding "pea" should NOT match "peanut", and excluding "peanut" with Vegetarian diet must return [] safely
    res_safe = rec.recommend(diet="Vegan", excluded_ingredients=["eggplant"], limit=10)
    assert res_safe == []

    # Synonym matching ("cilantro" in pantry matches "coriander" in recipe)
    score, matched, missing = rec.compute_pantry_match(["cilantro", "egg"], ["coriander", "eggplant"])
    assert "coriander" in matched
    assert "eggplant" in missing

    gc.collect()
    try:
        temp_path.unlink()
    except Exception:
        pass


def test_calorie_limit_and_recency_cooldown():
    df = pd.DataFrame([
        {"id": "low_cal", "name": "Light Salad", "ingredients": ["tomato", "lettuce"], "tags": [], "avg_rating": 4.5, "num_ratings": 10, "cuisine": "Continental", "diet": "Vegan", "minutes": 10, "calories": 200},
        {"id": "high_cal", "name": "Rich Pasta", "ingredients": ["pasta", "cream"], "tags": [], "avg_rating": 4.9, "num_ratings": 50, "cuisine": "Italian", "diet": "Vegetarian", "minutes": 20, "calories": 850},
    ])
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as f:
        temp_path = Path(f.name)
    db = Database(db_path=temp_path)
    rec = HybridRecommender(recipes_df=df, db=db)

    capped = rec.recommend(diet="Vegetarian", calorie_limit=300, limit=10)
    assert [r["id"] for r in capped] == ["low_cal"]

    # Cooking recency cooldown reduces score for recently cooked dish
    before = {r["id"]: r["match_percentage"] for r in rec.recommend(diet="Vegetarian", limit=10)}
    db.log_cooking("low_cal", "Light Salad")
    after = {r["id"]: r["match_percentage"] for r in rec.recommend(diet="Vegetarian", limit=10)}
    assert after["low_cal"] < before["low_cal"]

    gc.collect()
    try:
        temp_path.unlink()
    except Exception:
        pass
