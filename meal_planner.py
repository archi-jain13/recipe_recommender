"""
Meal Planner Module.

Features:
- Automated Weekly Meal Plan Generation (Monday-Sunday, Breakfast/Lunch/Dinner)
- Diet compliance, weekday vs weekend prep-time capping, and cuisine diversity balancing
- Pantry utilization optimization
- Consolidated Shopping List generation for missing meal plan ingredients
"""

import random
from typing import Any, Dict, List, Optional, Set

from db.database import Database
from models.recommender import HybridRecommender

DAYS_OF_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MEAL_TYPES = ["Breakfast", "Lunch", "Dinner"]


class MealPlanner:
    """Orchestrates weekly meal planning and shopping list generation."""

    def __init__(self, recommender: HybridRecommender, db: Database):
        self.recommender = recommender
        self.db = db

    def generate_weekly_plan(
        self,
        diet: Optional[str] = None,
        preferred_cuisines: Optional[List[str]] = None,
        max_weekday_mins: int = 30,
        max_weekend_mins: int = 60,
        include_breakfast: bool = False
    ) -> List[Dict[str, Any]]:
        """Generates a balanced 7-day meal plan."""
        profile = self.db.get_profile()
        effective_diet = diet or profile.get("diet", "Vegetarian")
        pantry = self.db.get_pantry_ingredient_names()

        candidates = self.recommender.recommend(
            pantry_ingredients=pantry,
            diet=effective_diet,
            limit=100,
            w_pantry=0.4,
            w_taste=0.3,
            w_global=0.2
        )

        if not candidates:
            candidates = self.recommender.df.to_dict("records")

        weekday_candidates = [c for c in candidates if c.get("minutes", 30) <= max_weekday_mins]
        if not weekday_candidates:
            weekday_candidates = candidates

        weekend_candidates = [c for c in candidates if c.get("minutes", 60) <= max_weekend_mins]
        if not weekend_candidates:
            weekend_candidates = candidates

        used_recipe_ids: Set[str] = set()
        planned_slots = []
        meals_to_plan = ["Breakfast", "Lunch", "Dinner"] if include_breakfast else ["Lunch", "Dinner"]

        for day in DAYS_OF_WEEK:
            is_weekend = day in ["Saturday", "Sunday"]
            day_pool = weekend_candidates if is_weekend else weekday_candidates

            for meal in meals_to_plan:
                selection = None
                for cand in day_pool:
                    cid = str(cand["id"])
                    if cid not in used_recipe_ids:
                        selection = cand
                        break

                if not selection and day_pool:
                    selection = random.choice(day_pool)

                if selection:
                    used_recipe_ids.add(str(selection["id"]))
                    slot = {
                        "day_of_week": day,
                        "meal_type": meal,
                        "recipe_id": str(selection["id"]),
                        "recipe_name": selection["name"],
                        "cuisine": selection.get("cuisine", "Mixed"),
                        "diet": selection.get("diet", "Vegetarian"),
                        "minutes": int(selection.get("minutes", 30))
                    }
                    planned_slots.append(slot)
                    self.db.set_meal_plan_slot(**slot)

        return planned_slots

    def generate_shopping_list_for_plan(self) -> List[Dict[str, Any]]:
        """Gathers missing ingredients for active meal plan and adds to shopping list."""
        plan = self.db.get_meal_plan()
        if not plan:
            return []

        pantry = self.db.get_pantry_ingredient_names()
        added_items = []

        for slot in plan:
            rid = str(slot["recipe_id"])
            matching_rows = self.recommender.df[self.recommender.df["id"].astype(str) == rid]
            if not matching_rows.empty:
                recipe = matching_rows.iloc[0]
                ingredients = recipe.get("ingredients", [])
                _, _, missing = self.recommender.compute_pantry_match(pantry, ingredients)
                for item in missing:
                    self.db.add_to_shopping_list(ingredient=item, recipe_id=rid)
                    added_items.append({"ingredient": item, "recipe_name": slot["recipe_name"]})

        return added_items
