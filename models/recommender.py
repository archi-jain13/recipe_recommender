"""
Hybrid Recommendation Engine for Personal Recipe Recommender.

Blends:
1. Pantry Ingredient Match (exact + token overlap, coverage ratio, missing ingredients penalty)
2. Content-Based Similarity (TF-IDF vectorizer default, Sentence-Transformers optional)
3. Collaborative & Personal Taste Learning (User feedback centroid from ratings, favorites, history)
4. Empirical Bayesian Shrinkage Prior (Food.com community ratings and interaction volume)
5. Strict Dietary & Time Filters (Veg/Vegan/Non-Veg, weekday/weekend time caps)
"""

import hashlib
import math
import re
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from db.database import Database

# Culinary synonyms treated as equivalent during pantry matching
INGREDIENT_SYNONYMS: Dict[str, Set[str]] = {
    "cilantro": {"coriander", "coriander leaf"},
    "coriander": {"cilantro"},
    "scallion": {"green onion", "spring onion"},
    "green onion": {"scallion", "spring onion"},
    "spring onion": {"scallion", "green onion"},
    "curd": {"yogurt", "plain yogurt", "greek yogurt"},
    "yogurt": {"curd", "plain yogurt"},
    "aubergine": {"eggplant", "brinjal"},
    "eggplant": {"aubergine", "brinjal"},
    "brinjal": {"eggplant", "aubergine"},
    "garbanzo": {"chickpea"},
    "garbanzo bean": {"chickpea"},
    "chickpea": {"garbanzo", "garbanzo bean"},
    "capsicum": {"bell pepper"},
    "bell pepper": {"capsicum"},
    "caster sugar": {"sugar", "granulated sugar"},
    "powdered sugar": {"confectioners sugar", "icing sugar"},
}

CACHE_DIR = Path(__file__).resolve().parent.parent / "data"


class HybridRecommender:
    """Production-grade hybrid recommender combining content, pantry, and taste vectors."""

    def __init__(
        self,
        recipes_df: pd.DataFrame,
        db: Optional[Database] = None,
        use_sentence_transformers: bool = False,
    ):
        self.df = recipes_df.copy().reset_index(drop=True)
        self.db = db if db else Database()
        self.use_sentence_transformers = use_sentence_transformers

        # Global Bayesian rating parameters
        self.global_mean_rating = self.df["avg_rating"].mean() if not self.df.empty else 4.5
        self.bayesian_m = 10.0  # prior confidence weight

        # Precompute recipe text corpus and normalized ingredient sets
        self._build_recipe_corpus()
        self._ingredient_sets: List[Set[str]] = [
            {str(i).strip().lower() for i in ings if str(i).strip()}
            if isinstance(ings, list) else set()
            for ings in self.df["ingredients"].tolist()
        ]

        # Vector representations
        self.tfidf_vectorizer: Optional[TfidfVectorizer] = None
        self.recipe_vectors: Any = None
        self.st_model = None

        self._fit_vectorizer()

    def _build_recipe_corpus(self) -> None:
        """Constructs rich searchable text strings for each recipe."""
        names = self.df["name"].fillna("").astype(str).tolist()
        cuisines = self.df["cuisine"].fillna("").astype(str).tolist()
        diets = self.df["diet"].fillna("").astype(str).tolist()
        ingredients = self.df["ingredients"].tolist()
        tags = self.df["tags"].tolist()

        corpus = []
        for name, cuisine, diet, ing, tag in zip(names, cuisines, diets, ingredients, tags):
            ing_str = " ".join([str(i) for i in ing]) if isinstance(ing, list) else str(ing)
            tag_str = " ".join([str(t) for t in tag]) if isinstance(tag, list) else str(tag)
            text = f"{name} {cuisine} {diet} {ing_str} {tag_str}"
            corpus.append(text.lower())
        self.df["_text_corpus"] = corpus

    def _dataset_signature(self) -> str:
        """Computes a lightweight hash for caching dense embeddings safely."""
        ids = "|".join(self.df["id"].astype(str).head(50).tolist()) if not self.df.empty else ""
        raw = f"{len(self.df)}:{ids}".encode("utf-8")
        return hashlib.sha256(raw).hexdigest()[:12]

    def _fit_vectorizer(self) -> None:
        """Fits sparse TF-IDF or initializes/caches Sentence-Transformers if enabled."""
        if self.use_sentence_transformers:
            try:
                from sentence_transformers import SentenceTransformer
                self.st_model = SentenceTransformer("all-MiniLM-L6-v2")
                CACHE_DIR.mkdir(parents=True, exist_ok=True)
                cache_path = CACHE_DIR / f"st_embeddings_{self._dataset_signature()}.npz"
                if cache_path.exists():
                    loaded = np.load(cache_path)
                    vecs = loaded["vectors"]
                    if vecs.shape[0] == len(self.df):
                        self.recipe_vectors = vecs
                        return
                corpus = self.df["_text_corpus"].tolist()
                self.recipe_vectors = self.st_model.encode(corpus, show_progress_bar=False, normalize_embeddings=True)
                np.savez_compressed(cache_path, vectors=self.recipe_vectors)
                return
            except Exception as e:
                print(f"SentenceTransformers init fallback to TF-IDF: {e}")
                self.use_sentence_transformers = False

        # Default TF-IDF vectorizer (kept sparse for low RAM usage on large datasets)
        max_df_val = 0.95 if len(self.df) > 10 else 1.0
        self.tfidf_vectorizer = TfidfVectorizer(
            stop_words="english",
            token_pattern=r"(?u)\b[\w-]+\b",
            ngram_range=(1, 2),
            min_df=1,
            max_df=max_df_val
        )
        self.recipe_vectors = self.tfidf_vectorizer.fit_transform(self.df["_text_corpus"])

    def switch_embedding_mode(self, use_sentence_transformers: bool) -> None:
        """Dynamically switches between TF-IDF and Sentence-Transformers."""
        if self.use_sentence_transformers != use_sentence_transformers:
            self.use_sentence_transformers = use_sentence_transformers
            self._fit_vectorizer()

    @staticmethod
    def _expand_pantry_with_synonyms(pantry_ingredients: List[str]) -> Set[str]:
        expanded = set()
        for raw in pantry_ingredients:
            clean = raw.strip().lower()
            if not clean:
                continue
            expanded.add(clean)
            if clean in INGREDIENT_SYNONYMS:
                expanded.update(INGREDIENT_SYNONYMS[clean])
        return expanded

    @staticmethod
    def _ingredient_matches_pantry(item_clean: str, pantry_set: Set[str], pantry_token_sets: List[Set[str]]) -> bool:
        if item_clean in pantry_set:
            return True
        item_tokens = set(item_clean.split())
        if not item_tokens:
            return False
        for p_tokens in pantry_token_sets:
            if not p_tokens:
                continue
            # Full token subset match avoids partial character false positives ("pea" != "peanut", "ice" != "rice")
            if item_tokens.issubset(p_tokens) or p_tokens.issubset(item_tokens):
                return True
        return False

    def compute_pantry_match(
        self,
        pantry_ingredients: List[str],
        recipe_ingredients: List[str]
    ) -> Tuple[float, List[str], List[str]]:
        """
        Calculates ingredient coverage and missing items for a recipe.
        Returns:
            (pantry_score, matched_ingredients, missing_ingredients)
        """
        if not recipe_ingredients:
            return 0.0, [], []

        pantry_set = self._expand_pantry_with_synonyms(pantry_ingredients)
        if not pantry_set:
            return 0.0, [], list(recipe_ingredients)

        pantry_token_sets = [set(p.split()) for p in pantry_set]
        matched = []
        missing = []

        for item in recipe_ingredients:
            item_clean = item.strip().lower()
            if self._ingredient_matches_pantry(item_clean, pantry_set, pantry_token_sets):
                matched.append(item)
            else:
                missing.append(item)

        coverage = len(matched) / len(recipe_ingredients)
        # Soft penalty for missing items
        penalty = min(0.4, 0.05 * len(missing))
        score = max(0.0, coverage * (1.0 - penalty))

        return score, matched, missing

    def compute_bayesian_rating(self, avg_rating: float, num_ratings: int) -> float:
        """
        Calculates Bayesian smoothed rating in [0, 1].
        Shrinks small-sample recipes towards global mean rating.
        """
        v = max(1, num_ratings)
        m = self.bayesian_m
        c = self.global_mean_rating
        smoothed = (v / (v + m)) * avg_rating + (m / (v + m)) * c
        return min(1.0, max(0.0, smoothed / 5.0))

    def build_user_taste_vector(self) -> Optional[np.ndarray]:
        """
        Creates personalized user taste vector based on user's SQLite ratings,
        favorites, and cooked history.
        """
        ratings = self.db.get_all_ratings()
        favorites = self.db.get_favorites()
        history = self.db.get_cooking_history(limit=30)

        weights = {}
        # Star ratings: 5 -> +1.0, 4 -> +0.5, 3 -> 0.0, 2 -> -0.5, 1 -> -1.0
        for r in ratings:
            rid = str(r["recipe_id"])
            weights[rid] = weights.get(rid, 0.0) + (r["rating"] - 3.0) / 2.0

        # Favorites: +1.0
        for f in favorites:
            rid = str(f["recipe_id"])
            weights[rid] = weights.get(rid, 0.0) + 1.0

        # Cooking history: +0.6
        for h in history:
            rid = str(h["recipe_id"])
            weights[rid] = weights.get(rid, 0.0) + 0.6

        if not weights:
            return None

        # Build weighted average vector
        user_vector = np.zeros(self.recipe_vectors.shape[1], dtype=np.float32)
        total_weight = 0.0

        for rid, w in weights.items():
            matches = self.df.index[self.df["id"].astype(str) == rid].tolist()
            if matches:
                idx = matches[0]
                vec = self.recipe_vectors[idx]
                if sparse.issparse(vec):
                    vec = vec.toarray().ravel()
                user_vector += w * vec
                total_weight += abs(w)

        if total_weight > 0:
            norm = np.linalg.norm(user_vector)
            if norm > 0:
                user_vector /= norm
                return user_vector
        return None

    def _build_safety_mask(
        self,
        diet: Optional[str],
        excluded_ingredients: Optional[List[str]]
    ) -> pd.Series:
        """Builds strict diet + allergy exclusion mask that must NEVER be bypassed."""
        mask = pd.Series(True, index=self.df.index)

        if diet and diet != "Any":
            if diet == "Vegetarian":
                mask &= self.df["diet"].isin(["Vegetarian", "Vegan"])
            elif diet == "Vegan":
                mask &= (self.df["diet"] == "Vegan")

        if excluded_ingredients and len(excluded_ingredients) > 0:
            excl_patterns = [
                re.compile(rf"\b{re.escape(x.strip().lower())}\b")
                for x in excluded_ingredients if x and x.strip()
            ]
            if excl_patterns:
                def contains_excluded(ing_list: Any) -> bool:
                    if not isinstance(ing_list, list):
                        return False
                    for ing in ing_list:
                        ing_str = str(ing).lower()
                        if any(pat.search(ing_str) for pat in excl_patterns):
                            return True
                    return False

                mask &= ~self.df["ingredients"].apply(contains_excluded)

        return mask

    def _get_recent_cooked_ids(self, days: int = 5) -> Set[str]:
        """Returns recipe IDs cooked within the last `days` to prevent repetition."""
        recent_ids: Set[str] = set()
        cutoff = datetime.now() - timedelta(days=days)
        for h in self.db.get_cooking_history(limit=30):
            date_str = h.get("cooked_date", "")
            try:
                dt = datetime.fromisoformat(str(date_str))
                if dt >= cutoff:
                    recent_ids.add(str(h["recipe_id"]))
            except ValueError:
                continue
        return recent_ids

    def recommend(
        self,
        pantry_ingredients: Optional[List[str]] = None,
        query_text: Optional[str] = None,
        diet: Optional[str] = None,
        cuisines: Optional[List[str]] = None,
        max_minutes: Optional[int] = None,
        max_missing_ingredients: Optional[int] = None,
        excluded_ingredients: Optional[List[str]] = None,
        expiring_pantry_items: Optional[List[str]] = None,
        calorie_limit: Optional[int] = None,
        w_pantry: float = 0.45,
        w_taste: float = 0.25,
        w_text: float = 0.15,
        w_global: float = 0.15,
        limit: int = 20,
    ) -> List[Dict[str, Any]]:
        """
        Computes hybrid scores across all recipes applying strict safety constraints,
        pantry matching, collaborative taste profile, recency diversity, and global priors.
        """
        if self.df.empty:
            return []

        pantry_list = pantry_ingredients if pantry_ingredients is not None else self.db.get_pantry_ingredient_names()

        # 1. Strict Safety Mask (Diet + Excluded Ingredients) - NEVER bypassed
        safety_mask = self._build_safety_mask(diet, excluded_ingredients)
        if not safety_mask.any():
            return []

        mask = safety_mask.copy()

        # Cuisine constraint
        if cuisines and len(cuisines) > 0 and "All" not in cuisines:
            mask &= self.df["cuisine"].isin(cuisines)

        # Preparation time constraint
        if max_minutes and max_minutes > 0:
            mask &= (self.df["minutes"] <= max_minutes)

        # Calorie cap constraint (when calorie_limit > 0)
        if calorie_limit and calorie_limit > 0 and "calories" in self.df.columns:
            mask &= ((self.df["calories"] <= calorie_limit) | (self.df["calories"] <= 0))

        candidates = self.df[mask].copy()
        if candidates.empty:
            # Relax time & cuisine ONLY, while strictly preserving diet & allergy exclusions
            candidates = self.df[safety_mask].copy()

        if candidates.empty:
            return []

        # Expiring pantry items boost set
        expiring_set = set([x.lower().strip() for x in (expiring_pantry_items or []) if x.strip()])

        # Pantry Scores (fast list iteration instead of slow DataFrame.iterrows)
        pantry_scores = []
        matched_list = []
        missing_list = []
        for ing in candidates["ingredients"].tolist():
            ing_list = ing if isinstance(ing, list) else []
            score, matched, missing = self.compute_pantry_match(pantry_list, ing_list)
            if expiring_set and matched:
                exp_count = sum(1 for m in matched if any(e in m.lower() for e in expiring_set))
                score = min(1.0, score + 0.15 * exp_count)
            pantry_scores.append(score)
            matched_list.append(matched)
            missing_list.append(missing)

        candidates["pantry_score"] = pantry_scores
        candidates["matched_ingredients"] = matched_list
        candidates["missing_ingredients"] = missing_list

        # Filter by max missing ingredients if specified and pantry was provided
        if max_missing_ingredients is not None and pantry_list:
            candidates = candidates[candidates["missing_ingredients"].apply(len) <= max_missing_ingredients]
            if candidates.empty:
                return []

        # 2. Text / Query Vector Similarity
        candidate_indices = candidates.index.values
        candidate_vectors = self.recipe_vectors[candidate_indices]

        if query_text and query_text.strip():
            q_clean = query_text.strip().lower()
            if self.use_sentence_transformers and self.st_model:
                q_vec = self.st_model.encode([q_clean], normalize_embeddings=True)
            else:
                q_vec = self.tfidf_vectorizer.transform([q_clean])
            text_sims = cosine_similarity(q_vec, candidate_vectors)[0]
        elif pantry_list:
            p_text = " ".join(pantry_list).lower()
            if self.use_sentence_transformers and self.st_model:
                q_vec = self.st_model.encode([p_text], normalize_embeddings=True)
            else:
                q_vec = self.tfidf_vectorizer.transform([p_text])
            text_sims = cosine_similarity(q_vec, candidate_vectors)[0]
        else:
            text_sims = np.zeros(len(candidates))

        candidates["text_score"] = np.clip(text_sims, 0.0, 1.0)

        # 3. User Taste Vector Similarity
        user_taste_vec = self.build_user_taste_vector()
        if user_taste_vec is not None:
            taste_sims = cosine_similarity(user_taste_vec.reshape(1, -1), candidate_vectors)[0]
            candidates["taste_score"] = np.clip(taste_sims, 0.0, 1.0)
        else:
            candidates["taste_score"] = 0.5  # Neutral default prior

        # 4. Global Bayesian Rating
        candidates["global_score"] = candidates.apply(
            lambda r: self.compute_bayesian_rating(r["avg_rating"], r["num_ratings"]),
            axis=1
        )

        # 5. Hybrid Final Score + Cooking Recency Cooldown
        effective_w_pantry = w_pantry if pantry_list else 0.0
        effective_w_taste = w_taste if user_taste_vec is not None else (w_taste * 0.5)
        effective_w_text = w_text
        effective_w_global = w_global + (w_pantry - effective_w_pantry)

        norm_weights = effective_w_pantry + effective_w_taste + effective_w_text + effective_w_global
        if norm_weights > 0:
            w1 = effective_w_pantry / norm_weights
            w2 = effective_w_taste / norm_weights
            w3 = effective_w_text / norm_weights
            w4 = effective_w_global / norm_weights
        else:
            w1, w2, w3, w4 = 0.25, 0.25, 0.25, 0.25

        raw_score = (
            w1 * candidates["pantry_score"] +
            w2 * candidates["taste_score"] +
            w3 * candidates["text_score"] +
            w4 * candidates["global_score"]
        ) * 100.0

        recent_cooked = self._get_recent_cooked_ids(days=5)
        if recent_cooked:
            cooldown_mask = candidates["id"].astype(str).isin(recent_cooked)
            raw_score = np.where(cooldown_mask, raw_score * 0.85, raw_score)

        candidates["match_percentage"] = raw_score

        # Sort descending by match_percentage
        candidates = candidates.sort_values(by="match_percentage", ascending=False)

        # Convert top results to list of dicts
        results = []
        for _, row in candidates.head(limit).iterrows():
            rec_dict = row.to_dict()
            rec_dict["match_percentage"] = round(float(rec_dict["match_percentage"]), 1)
            rec_dict["pantry_score"] = round(float(rec_dict["pantry_score"]), 2)
            rec_dict["taste_score"] = round(float(rec_dict["taste_score"]), 2)
            rec_dict["text_score"] = round(float(rec_dict["text_score"]), 2)
            rec_dict["global_score"] = round(float(rec_dict["global_score"]), 2)
            # Remove internal corpus column
            rec_dict.pop("_text_corpus", None)
            results.append(rec_dict)

        return results
