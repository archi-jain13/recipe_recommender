"""
SQLite Database Layer for Personal Recipe Recommender.

Handles local storage for:
- User taste profile and dietary settings
- Pantry inventory and categorization
- Shopping list
- Personal ratings & feedback (used by collaborative filtering)
- Favorite recipes
- Cooking history (used to track frequency and prevent repetition)
- Weekly meal planning
"""

import json
import os
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

DEFAULT_DB_PATH = Path(
    os.environ.get(
        "FLAVORCRAFT_DB_PATH",
        str(Path(__file__).resolve().parent.parent / "data" / "recommender.db"),
    )
)


class Database:
    """Manages SQLite connection and operations for personal recipe data."""

    def __init__(self, db_path: Optional[Path] = None):
        self.db_path = Path(db_path) if db_path else DEFAULT_DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.init_tables()

    def get_connection(self) -> sqlite3.Connection:
        """Returns a connection with dictionary-like row factory and WAL concurrency."""
        conn = sqlite3.connect(str(self.db_path), timeout=15.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        return conn

    def init_tables(self) -> None:
        """Creates required tables if they don't already exist."""
        with self.get_connection() as conn:
            cursor = conn.cursor()

            # User Profile Settings
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS user_profile (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    diet TEXT NOT NULL DEFAULT 'Vegetarian',
                    preferred_cuisines TEXT NOT NULL DEFAULT '["North Indian", "South Indian", "Continental"]',
                    max_weekday_minutes INTEGER NOT NULL DEFAULT 30,
                    max_weekend_minutes INTEGER NOT NULL DEFAULT 60,
                    calorie_limit INTEGER,
                    embedding_model TEXT NOT NULL DEFAULT 'tfidf',
                    excluded_ingredients TEXT NOT NULL DEFAULT '[]',
                    theme TEXT NOT NULL DEFAULT 'blush',
                    updated_at TEXT NOT NULL
                );
                """
            )

            # Pantry Items
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS pantry (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ingredient TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    category TEXT NOT NULL DEFAULT 'Pantry Staples',
                    days_left INTEGER DEFAULT NULL,
                    use_first INTEGER NOT NULL DEFAULT 0,
                    added_at TEXT NOT NULL
                );
                """
            )

            # Evolve tables if existing database has older schema
            profile_cols = [c["name"] for c in cursor.execute("PRAGMA table_info(user_profile)").fetchall()]
            if "excluded_ingredients" not in profile_cols:
                cursor.execute("ALTER TABLE user_profile ADD COLUMN excluded_ingredients TEXT NOT NULL DEFAULT '[]'")
            if "theme" not in profile_cols:
                cursor.execute("ALTER TABLE user_profile ADD COLUMN theme TEXT NOT NULL DEFAULT 'blush'")

            pantry_cols = [c["name"] for c in cursor.execute("PRAGMA table_info(pantry)").fetchall()]
            if "days_left" not in pantry_cols:
                cursor.execute("ALTER TABLE pantry ADD COLUMN days_left INTEGER DEFAULT NULL")
            if "use_first" not in pantry_cols:
                cursor.execute("ALTER TABLE pantry ADD COLUMN use_first INTEGER NOT NULL DEFAULT 0")

            # Shopping List
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS shopping_list (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ingredient TEXT NOT NULL COLLATE NOCASE,
                    recipe_id TEXT,
                    is_bought INTEGER NOT NULL DEFAULT 0,
                    added_at TEXT NOT NULL
                );
                """
            )

            # Personal Ratings (collaborative & taste feedback)
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS user_ratings (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    recipe_id TEXT NOT NULL,
                    recipe_name TEXT NOT NULL,
                    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
                    review TEXT,
                    created_at TEXT NOT NULL,
                    UNIQUE(recipe_id)
                );
                """
            )

            # Favorite Recipes
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS favorites (
                    recipe_id TEXT PRIMARY KEY,
                    recipe_name TEXT NOT NULL,
                    cuisine TEXT,
                    diet TEXT,
                    created_at TEXT NOT NULL
                );
                """
            )

            # Cooking History
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS cooking_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    recipe_id TEXT NOT NULL,
                    recipe_name TEXT NOT NULL,
                    cooked_date TEXT NOT NULL,
                    notes TEXT,
                    servings INTEGER NOT NULL DEFAULT 2
                );
                """
            )

            # Weekly Meal Plan
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS meal_plan (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    day_of_week TEXT NOT NULL,
                    meal_type TEXT NOT NULL,
                    recipe_id TEXT NOT NULL,
                    recipe_name TEXT NOT NULL,
                    cuisine TEXT,
                    diet TEXT,
                    minutes INTEGER,
                    UNIQUE(day_of_week, meal_type)
                );
                """
            )

            # Initialize profile if missing
            cursor.execute("SELECT id FROM user_profile WHERE id = 1")
            if not cursor.fetchone():
                now = datetime.now().isoformat()
                cuisines_json = json.dumps(["North Indian", "South Indian", "Continental"])
                cursor.execute(
                    """
                    INSERT INTO user_profile (id, diet, preferred_cuisines, max_weekday_minutes, max_weekend_minutes, embedding_model, updated_at)
                    VALUES (1, 'Vegetarian', ?, 30, 60, 'tfidf', ?)
                    """,
                    (cuisines_json, now),
                )

            conn.commit()

    # ---------------- USER PROFILE ----------------

    def get_profile(self) -> Dict[str, Any]:
        """Retrieves user preference profile."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM user_profile WHERE id = 1")
            row = cursor.fetchone()
            if row:
                data = dict(row)
                try:
                    data["preferred_cuisines"] = json.loads(data["preferred_cuisines"])
                except Exception:
                    data["preferred_cuisines"] = ["North Indian", "South Indian", "Continental"]
                try:
                    data["excluded_ingredients"] = json.loads(data.get("excluded_ingredients", "[]"))
                except Exception:
                    data["excluded_ingredients"] = []
                data["theme"] = data.get("theme", "blush")
                return data
            return {
                "diet": "Vegetarian",
                "preferred_cuisines": ["North Indian", "South Indian", "Continental"],
                "max_weekday_minutes": 30,
                "max_weekend_minutes": 60,
                "calorie_limit": None,
                "embedding_model": "tfidf",
                "excluded_ingredients": [],
                "theme": "blush",
            }

    def update_profile(
        self,
        diet: str,
        preferred_cuisines: List[str],
        max_weekday_minutes: int,
        max_weekend_minutes: int,
        calorie_limit: Optional[int] = None,
        embedding_model: str = "tfidf",
        excluded_ingredients: Optional[List[str]] = None,
        theme: str = "blush",
    ) -> None:
        """Updates user preferences in SQLite."""
        now = datetime.now().isoformat()
        cuisines_json = json.dumps(preferred_cuisines)
        excluded_json = json.dumps(excluded_ingredients or [])
        with self.get_connection() as conn:
            conn.execute(
                """
                UPDATE user_profile
                SET diet = ?, preferred_cuisines = ?, max_weekday_minutes = ?,
                    max_weekend_minutes = ?, calorie_limit = ?, embedding_model = ?,
                    excluded_ingredients = ?, theme = ?, updated_at = ?
                WHERE id = 1
                """,
                (diet, cuisines_json, max_weekday_minutes, max_weekend_minutes, calorie_limit, embedding_model, excluded_json, theme, now),
            )
            conn.commit()

    # ---------------- PANTRY INVENTORY ----------------

    def get_pantry_items(self) -> List[Dict[str, Any]]:
        """Returns all items currently in the user's pantry."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM pantry ORDER BY use_first DESC, category, ingredient ASC")
            return [dict(r) for r in cursor.fetchall()]

    def get_pantry_ingredient_names(self) -> List[str]:
        """Returns clean list of pantry ingredient strings."""
        items = self.get_pantry_items()
        return [item["ingredient"].lower().strip() for item in items]

    def get_expiring_pantry_items(self) -> List[str]:
        """Returns list of ingredients marked as use-first or with days_left <= 3."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT ingredient FROM pantry WHERE use_first = 1 OR (days_left IS NOT NULL AND days_left <= 3)"
            )
            return [r["ingredient"].lower().strip() for r in cursor.fetchall()]

    def add_pantry_item(
        self,
        ingredient: str,
        category: str = "Pantry Staples",
        days_left: Optional[int] = None,
        use_first: bool = False
    ) -> bool:
        """Adds a new ingredient to pantry with optional expiry days and use-first flag."""
        ing_clean = ingredient.strip().lower()
        if not ing_clean:
            return False
        now = datetime.now().isoformat()
        try:
            with self.get_connection() as conn:
                conn.execute(
                    "INSERT INTO pantry (ingredient, category, days_left, use_first, added_at) VALUES (?, ?, ?, ?, ?)",
                    (ing_clean, category, days_left, 1 if use_first else 0, now),
                )
                conn.commit()
            return True
        except sqlite3.IntegrityError:
            return False

    def toggle_pantry_use_first(self, ingredient: str) -> bool:
        """Toggles the use_first priority flag on an existing pantry item."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT use_first FROM pantry WHERE LOWER(ingredient) = LOWER(?)", (ingredient.strip(),))
            row = cursor.fetchone()
            if not row:
                return False
            new_val = 0 if row["use_first"] == 1 else 1
            conn.execute("UPDATE pantry SET use_first = ? WHERE LOWER(ingredient) = LOWER(?)", (new_val, ingredient.strip()))
            conn.commit()
            return bool(new_val)

    def update_pantry_expiry(self, ingredient: str, days_left: Optional[int]) -> None:
        """Updates days_left for an existing pantry item."""
        with self.get_connection() as conn:
            conn.execute(
                "UPDATE pantry SET days_left = ? WHERE LOWER(ingredient) = LOWER(?)",
                (days_left, ingredient.strip())
            )
            conn.commit()
            return False
        now = datetime.now().isoformat()
        try:
            with self.get_connection() as conn:
                conn.execute(
                    "INSERT INTO pantry (ingredient, category, added_at) VALUES (?, ?, ?)",
                    (ing_clean, category, now),
                )
                conn.commit()
            return True
        except sqlite3.IntegrityError:
            return False

    def remove_pantry_item(self, ingredient: str) -> None:
        """Deletes an item from the pantry."""
        with self.get_connection() as conn:
            conn.execute("DELETE FROM pantry WHERE LOWER(ingredient) = LOWER(?)", (ingredient.strip(),))
            conn.commit()

    def bulk_add_pantry(self, ingredients: List[str], category: str = "Pantry Staples") -> int:
        """Adds multiple ingredients, ignoring existing ones. Returns count added."""
        added = 0
        for item in ingredients:
            if self.add_pantry_item(item, category):
                added += 1
        return added

    def clear_pantry(self) -> None:
        """Removes all items from pantry."""
        with self.get_connection() as conn:
            conn.execute("DELETE FROM pantry")
            conn.commit()

    # ---------------- SHOPPING LIST ----------------

    def get_shopping_list(self) -> List[Dict[str, Any]]:
        """Fetches all items in the shopping list."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM shopping_list ORDER BY is_bought ASC, added_at DESC")
            return [dict(r) for r in cursor.fetchall()]

    def add_to_shopping_list(self, ingredient: str, recipe_id: Optional[str] = None) -> None:
        """Adds an ingredient to shopping list."""
        ing_clean = ingredient.strip().lower()
        if not ing_clean:
            return
        now = datetime.now().isoformat()
        with self.get_connection() as conn:
            conn.execute(
                "INSERT INTO shopping_list (ingredient, recipe_id, is_bought, added_at) VALUES (?, ?, 0, ?)",
                (ing_clean, recipe_id, now),
            )
            conn.commit()

    def toggle_shopping_item(self, item_id: int) -> None:
        """Toggles purchased status of a shopping list item."""
        with self.get_connection() as conn:
            conn.execute(
                "UPDATE shopping_list SET is_bought = CASE WHEN is_bought = 1 THEN 0 ELSE 1 END WHERE id = ?",
                (item_id,),
            )
            conn.commit()

    def remove_shopping_item(self, item_id: int) -> None:
        """Removes an item from the shopping list."""
        with self.get_connection() as conn:
            conn.execute("DELETE FROM shopping_list WHERE id = ?", (item_id,))
            conn.commit()

    def clear_bought_items(self) -> None:
        """Deletes all completed shopping items."""
        with self.get_connection() as conn:
            conn.execute("DELETE FROM shopping_list WHERE is_bought = 1")
            conn.commit()

    # ---------------- USER RATINGS & TASTE FEEDBACK ----------------

    def save_rating(self, recipe_id: str, recipe_name: str, rating: int, review: Optional[str] = None) -> None:
        """Inserts or updates a user rating for a recipe."""
        now = datetime.now().isoformat()
        with self.get_connection() as conn:
            conn.execute(
                """
                INSERT INTO user_ratings (recipe_id, recipe_name, rating, review, created_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(recipe_id) DO UPDATE SET
                    rating = excluded.rating,
                    review = excluded.review,
                    created_at = excluded.created_at
                """,
                (str(recipe_id), recipe_name, int(rating), review, now),
            )
            conn.commit()

    def get_all_ratings(self) -> List[Dict[str, Any]]:
        """Returns all personal ratings."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM user_ratings ORDER BY created_at DESC")
            return [dict(r) for r in cursor.fetchall()]

    def get_recipe_rating(self, recipe_id: str) -> Optional[int]:
        """Returns the user rating for a specific recipe if present."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT rating FROM user_ratings WHERE recipe_id = ?", (str(recipe_id),))
            row = cursor.fetchone()
            return row["rating"] if row else None

    # ---------------- FAVORITES ----------------

    def is_favorite(self, recipe_id: str) -> bool:
        """Checks if a recipe is marked as favorite."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT 1 FROM favorites WHERE recipe_id = ?", (str(recipe_id),))
            return cursor.fetchone() is not None

    def toggle_favorite(self, recipe_id: str, recipe_name: str, cuisine: str = "", diet: str = "") -> bool:
        """Toggles favorite status. Returns True if now favorited, False if unfavorited."""
        str_id = str(recipe_id)
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT 1 FROM favorites WHERE recipe_id = ?", (str_id,))
            if cursor.fetchone():
                cursor.execute("DELETE FROM favorites WHERE recipe_id = ?", (str_id,))
                conn.commit()
                return False
            else:
                now = datetime.now().isoformat()
                cursor.execute(
                    "INSERT INTO favorites (recipe_id, recipe_name, cuisine, diet, created_at) VALUES (?, ?, ?, ?, ?)",
                    (str_id, recipe_name, cuisine, diet, now),
                )
                conn.commit()
                return True

    def get_favorites(self) -> List[Dict[str, Any]]:
        """Returns all favorited recipes."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM favorites ORDER BY created_at DESC")
            return [dict(r) for r in cursor.fetchall()]

    # ---------------- COOKING HISTORY ----------------

    def log_cooking(self, recipe_id: str, recipe_name: str, notes: Optional[str] = None, servings: int = 2) -> None:
        """Logs that the user cooked this recipe today."""
        now = datetime.now().strftime("%Y-%m-%d %H:%M")
        with self.get_connection() as conn:
            conn.execute(
                """
                INSERT INTO cooking_history (recipe_id, recipe_name, cooked_date, notes, servings)
                VALUES (?, ?, ?, ?, ?)
                """,
                (str(recipe_id), recipe_name, now, notes, servings),
            )
            conn.commit()

    def get_cooking_history(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Returns past cooking logs."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM cooking_history ORDER BY id DESC LIMIT ?", (limit,))
            return [dict(r) for r in cursor.fetchall()]

    # ---------------- MEAL PLAN ----------------

    def set_meal_plan_slot(
        self,
        day_of_week: str,
        meal_type: str,
        recipe_id: str,
        recipe_name: str,
        cuisine: str = "",
        diet: str = "",
        minutes: int = 30,
    ) -> None:
        """Sets a recipe for a day and meal slot (e.g. Wednesday, Lunch)."""
        with self.get_connection() as conn:
            conn.execute(
                """
                INSERT INTO meal_plan (day_of_week, meal_type, recipe_id, recipe_name, cuisine, diet, minutes)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(day_of_week, meal_type) DO UPDATE SET
                    recipe_id = excluded.recipe_id,
                    recipe_name = excluded.recipe_name,
                    cuisine = excluded.cuisine,
                    diet = excluded.diet,
                    minutes = excluded.minutes
                """,
                (day_of_week, meal_type, str(recipe_id), recipe_name, cuisine, diet, minutes),
            )
            conn.commit()

    def clear_meal_plan_slot(self, day_of_week: str, meal_type: str) -> None:
        """Clears a specific meal plan slot."""
        with self.get_connection() as conn:
            conn.execute("DELETE FROM meal_plan WHERE day_of_week = ? AND meal_type = ?", (day_of_week, meal_type))
            conn.commit()

    def get_meal_plan(self) -> List[Dict[str, Any]]:
        """Returns the full weekly meal plan."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM meal_plan")
            return [dict(r) for r in cursor.fetchall()]

    def clear_entire_meal_plan(self) -> None:
        """Clears the whole meal plan."""
        with self.get_connection() as conn:
            conn.execute("DELETE FROM meal_plan")
            conn.commit()
