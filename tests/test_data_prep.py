"""Tests for data preparation and normalization functions."""
import pytest
from data_prep import (
    normalize_ingredient,
    safe_eval_list,
    classify_diet,
    detect_cuisine,
    extract_calories,
    extract_nutrition,
    load_recipes,
)

def test_normalize_ingredient():
    # User's exact prompt example: "2 cups chopped Tomatoes" -> "tomato"
    assert normalize_ingredient("2 cups chopped Tomatoes") == "tomato"
    assert normalize_ingredient("1 1/2 tbsp freshly grated Ginger") == "ginger"
    assert normalize_ingredient("4 cloves garlic minced") == "garlic"
    assert normalize_ingredient("1 can (400g) chickpeas rinsed and drained") == "chickpea"
    assert normalize_ingredient("2 large boneless skinless chicken breasts") == "chicken breast"
    assert normalize_ingredient("1/2 tsp cumin seeds") == "cumin seed"

def test_safe_eval_list():
    assert safe_eval_list("['onion', 'tomato', 'garlic']") == ['onion', 'tomato', 'garlic']
    assert safe_eval_list("salt, pepper, olive oil") == ['salt', 'pepper', 'olive oil']
    assert safe_eval_list(['paneer', 'butter']) == ['paneer', 'butter']
    assert safe_eval_list("") == []

def test_classify_diet():
    assert classify_diet(["chicken", "onion", "garlic"], []) == "Non-Vegetarian"
    assert classify_diet(["salmon", "lemon", "butter"], []) == "Non-Vegetarian"
    assert classify_diet(["paneer", "tomato", "butter"], []) == "Vegetarian"
    assert classify_diet(["egg", "flour", "milk"], []) == "Vegetarian"
    assert classify_diet(["spinach", "tofu", "garlic", "olive oil"], []) == "Vegan"
    assert classify_diet(["chicken"], [], dataset_diet="vegetarian") == "Vegetarian"

def test_detect_cuisine():
    assert detect_cuisine("Paneer Butter Masala", ["indian", "dinner"], ["paneer", "garam masala"]) == "North Indian"
    assert detect_cuisine("Masala Dosa", ["south-indian"], ["urad dal", "curry leaf", "potato"]) == "South Indian"
    assert detect_cuisine("Spaghetti Aglio e Olio", ["pasta"], ["garlic", "olive oil", "parmesan"]) == "Italian"
    assert detect_cuisine("Vegetable Stir Fry", ["asian"], ["tofu", "soy sauce", "broccoli"]) == "Asian"

def test_extract_calories():
    assert extract_calories("[350.5, 12.0, 4.0, 200.0, 15.0, 2.0, 45.0]") == 350.5
    assert extract_calories("invalid") == 0.0

def test_extract_nutrition_macros():
    nutr = extract_nutrition("[350.5, 20.0, 4.0, 200.0, 30.0, 2.0, 10.0]")
    assert nutr["calories"] == 350.5
    assert nutr["fat_g"] == 13.0       # 20% * 65g
    assert nutr["protein_g"] == 15.0   # 30% * 50g
    assert nutr["carbs_g"] == 30.0     # 10% * 300g

def test_unified_dataset_schema():
    df = load_recipes()
    required_cols = [
        "id", "name", "ingredients", "ingredients_raw", "steps",
        "minutes", "cuisine", "diet", "calories", "tags",
        "image_url", "avg_rating", "num_ratings", "source"
    ]
    for col in required_cols:
        assert col in df.columns, f"Missing column {col} in unified dataset"
    assert len(df) > 0
    assert (df["minutes"] > 0).all()
    assert (df["minutes"] <= 1000).all()
