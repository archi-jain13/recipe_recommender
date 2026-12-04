"""Tests for meal planner module."""
import gc
import tempfile
from pathlib import Path
import pytest
from data_prep import load_recipes
from db.database import Database
from models.recommender import HybridRecommender
from meal_planner import MealPlanner

@pytest.fixture
def planner_fixture():
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as f:
        temp_path = Path(f.name)
    db = Database(db_path=temp_path)
    df = load_recipes()
    rec = HybridRecommender(recipes_df=df, db=db)
    planner = MealPlanner(recommender=rec, db=db)
    yield planner, db
    gc.collect()
    try:
        if temp_path.exists():
            temp_path.unlink()
    except PermissionError:
        pass

def test_generate_weekly_plan(planner_fixture):
    planner, db = planner_fixture
    plan = planner.generate_weekly_plan(
        diet="Vegetarian",
        max_weekday_mins=30,
        max_weekend_mins=60,
        include_breakfast=False
    )
    # 7 days * 2 meals (Lunch & Dinner) = 14 slots
    assert len(plan) == 14
    for slot in plan:
        assert slot["diet"] in ["Vegetarian", "Vegan"]
        assert slot["day_of_week"] in ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
        assert slot["meal_type"] in ["Lunch", "Dinner"]

def test_shopping_list_generation(planner_fixture):
    planner, db = planner_fixture
    # Add items to pantry so some are matched, some are missing
    db.add_pantry_item("paneer")
    db.add_pantry_item("onion")
    
    # Generate plan
    planner.generate_weekly_plan(diet="Vegetarian", max_weekday_mins=30)
    
    # Generate shopping list
    items = planner.generate_shopping_list_for_plan()
    assert len(items) > 0
    shopping_db = db.get_shopping_list()
    assert len(shopping_db) > 0
