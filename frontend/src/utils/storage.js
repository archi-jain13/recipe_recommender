const KEYS = {
  ratings: 'fc_ratings',
  favorites: 'fc_favorites',
  history: 'fc_history',
  pantry: 'fc_pantry',
  profile: 'fc_profile'
};

export function readLocal(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeLocal(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-browsing errors cleanly
  }
}

export function saveLocalRating(recipeId, recipeName, rating) {
  const rid = String(recipeId);
  const curr = readLocal(KEYS.ratings, []).filter((r) => String(r.recipe_id) !== rid);
  curr.unshift({ recipe_id: rid, recipe_name: recipeName, rating: Number(rating) });
  writeLocal(KEYS.ratings, curr);
}

export function saveLocalFavorite(recipe, isFav) {
  const rid = String(recipe.id ?? recipe.recipe_id);
  const curr = readLocal(KEYS.favorites, []).filter((f) => String(f.recipe_id) !== rid);
  if (isFav) {
    curr.unshift({
      recipe_id: rid,
      recipe_name: recipe.name ?? recipe.recipe_name,
      cuisine: recipe.cuisine || '',
      diet: recipe.diet || ''
    });
  }
  writeLocal(KEYS.favorites, curr);
}

export function saveLocalHistoryEntry(entry) {
  const curr = readLocal(KEYS.history, []);
  curr.unshift({
    recipe_id: String(entry.recipe_id),
    recipe_name: entry.recipe_name,
    servings: entry.servings || 2,
    cooked_date: entry.cooked_date || new Date().toISOString().slice(0, 16).replace('T', ' ')
  });
  writeLocal(KEYS.history, curr.slice(0, 100));
}

export function syncLocalFromServer({ ratings, favorites, history, pantry, profile }) {
  if (Array.isArray(ratings)) {
    writeLocal(
      KEYS.ratings,
      ratings.map((r) => ({ recipe_id: String(r.recipe_id), recipe_name: r.recipe_name, rating: r.rating }))
    );
  }
  if (Array.isArray(favorites)) {
    writeLocal(
      KEYS.favorites,
      favorites.map((f) => ({
        recipe_id: String(f.recipe_id),
        recipe_name: f.recipe_name,
        cuisine: f.cuisine || '',
        diet: f.diet || ''
      }))
    );
  }
  if (Array.isArray(history)) {
    writeLocal(
      KEYS.history,
      history.map((h) => ({
        recipe_id: String(h.recipe_id),
        recipe_name: h.recipe_name,
        servings: h.servings || 2,
        cooked_date: h.cooked_date
      }))
    );
  }
  if (Array.isArray(pantry)) {
    writeLocal(
      KEYS.pantry,
      pantry.map((p) => ({
        ingredient: p.ingredient,
        category: p.category || 'Pantry Staples',
        days_left: p.days_left ?? null,
        use_first: Boolean(p.use_first)
      }))
    );
  }
  if (profile && typeof profile === 'object') {
    writeLocal(KEYS.profile, profile);
  }
}

export function computeLocalAnalyticsFallback() {
  const ratings = readLocal(KEYS.ratings, []);
  const favorites = readLocal(KEYS.favorites, []);
  const history = readLocal(KEYS.history, []);

  const starCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const r of ratings) {
    const val = Number(r.rating);
    if (val >= 1 && val <= 5) {
      starCounts[val] += 1;
      sum += val;
    }
  }

  const cuisineCounts = {};
  for (const f of favorites) {
    if (f.cuisine) cuisineCounts[f.cuisine] = (cuisineCounts[f.cuisine] || 0) + 1;
  }

  return {
    rated_count: ratings.length,
    favorites_count: favorites.length,
    history_count: history.length,
    avg_user_rating: ratings.length ? Number((sum / ratings.length).toFixed(2)) : 0,
    cuisine_distribution: cuisineCounts,
    rating_distribution: starCounts,
    top_ingredients: {}
  };
}

export { KEYS as STORAGE_KEYS };
