"""Tests for SQLite database layer."""
import gc
import tempfile
import time
from pathlib import Path
import pytest
from db.database import Database

@pytest.fixture
def test_db():
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as f:
        temp_path = Path(f.name)
    db = Database(db_path=temp_path)
    yield db
    gc.collect()
    try:
        if temp_path.exists():
            temp_path.unlink()
    except PermissionError:
        pass

def test_user_profile(test_db):
    profile = test_db.get_profile()
    assert profile["diet"] == "Vegetarian"
    assert profile["max_weekday_minutes"] == 30
    
    test_db.update_profile(
        diet="Vegan",
        preferred_cuisines=["South Indian"],
        max_weekday_minutes=25,
        max_weekend_minutes=45,
        calorie_limit=600,
        embedding_model="tfidf",
        excluded_ingredients=["eggplant", "peanuts"],
        theme="cozy"
    )
    updated = test_db.get_profile()
    assert updated["diet"] == "Vegan"
    assert updated["preferred_cuisines"] == ["South Indian"]
    assert updated["max_weekday_minutes"] == 25
    assert updated["calorie_limit"] == 600
    assert "peanuts" in updated["excluded_ingredients"]
    assert updated["theme"] == "cozy"

def test_pantry_operations(test_db):
    assert test_db.add_pantry_item("paneer", "Dairy & Eggs", days_left=2, use_first=True) is True
    # duplicate check
    assert test_db.add_pantry_item("Paneer", "Dairy & Eggs") is False
    
    items = test_db.get_pantry_items()
    assert len(items) == 1
    assert items[0]["ingredient"] == "paneer"
    assert items[0]["days_left"] == 2
    assert items[0]["use_first"] == 1
    
    expiring = test_db.get_expiring_pantry_items()
    assert "paneer" in expiring

    # Toggle use first
    toggled = test_db.toggle_pantry_use_first("paneer")
    assert toggled is False
    
    names = test_db.get_pantry_ingredient_names()
    assert "paneer" in names
    
    test_db.remove_pantry_item("paneer")
    assert len(test_db.get_pantry_items()) == 0

def test_ratings_and_favorites(test_db):
    test_db.save_rating(recipe_id="101", recipe_name="Dal Tadka", rating=5, review="Delicious!")
    assert test_db.get_recipe_rating("101") == 5
    
    # Update existing rating
    test_db.save_rating(recipe_id="101", recipe_name="Dal Tadka", rating=4, review="A bit salty")
    assert test_db.get_recipe_rating("101") == 4
    
    # Favorites toggle
    is_fav = test_db.toggle_favorite("101", "Dal Tadka", "North Indian", "Vegetarian")
    assert is_fav is True
    assert test_db.is_favorite("101") is True
    
    # Toggle off
    is_fav_off = test_db.toggle_favorite("101", "Dal Tadka")
    assert is_fav_off is False
    assert test_db.is_favorite("101") is False

def test_cooking_history_and_meal_plan(test_db):
    test_db.log_cooking("202", "Palak Paneer", "Used homemade paneer", servings=3)
    history = test_db.get_cooking_history()
    assert len(history) == 1
    assert history[0]["recipe_name"] == "Palak Paneer"
    
    test_db.set_meal_plan_slot("Monday", "Dinner", "202", "Palak Paneer", "North Indian", "Vegetarian", 30)
    plan = test_db.get_meal_plan()
    assert len(plan) == 1
    assert plan[0]["day_of_week"] == "Monday"
    assert plan[0]["meal_type"] == "Dinner"
