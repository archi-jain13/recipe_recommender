import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles,
  Search,
  Heart,
  Calendar,
  ShoppingBag,
  BarChart3,
  Settings,
  Clock,
  CheckCircle2,
  PlusCircle,
  Plus,
  Trash2,
  ChefHat,
  X,
  Star,
  RefreshCw,
  Utensils,
  Leaf,
  Globe,
  BookOpen,
  ShieldCheck,
  Layers,
  Package,
  Compass,
  Award,
  Share2,
  Copy,
  Printer,
  RotateCcw,
  Zap,
  Sun,
  Moon
} from 'lucide-react';
import { API_BASE } from './api';
import { AVAILABLE_CUISINES, PANTRY_CATEGORIES } from './utils/nutrition';
import {
  STORAGE_KEYS,
  computeLocalAnalyticsFallback,
  readLocal,
  saveLocalFavorite,
  saveLocalHistoryEntry,
  saveLocalRating,
  syncLocalFromServer,
  writeLocal
} from './utils/storage';
import RecipeSkeletonGrid from './components/RecipeSkeletonGrid';
import RecipeCard from './components/RecipeCard';
import RecipeDetailModal from './components/RecipeDetailModal';
import CookModeModal from './components/CookModeModal';
import CuisineDonutChart from './components/CuisineDonutChart';

export default function App() {
  const [activeTab, setActiveTab] = useState('find');
  const [theme, setTheme] = useState('blush');
  const [profile, setProfile] = useState({
    diet: 'Vegetarian',
    preferred_cuisines: ['North Indian', 'South Indian', 'Continental'],
    max_weekday_minutes: 30,
    max_weekend_minutes: 60,
    calorie_limit: '',
    embedding_model: 'tfidf',
    excluded_ingredients: [],
    theme: 'blush'
  });

  // State
  const [recipes, setRecipes] = useState([]);
  const [pantryItems, setPantryItems] = useState([]);
  const [shoppingItems, setShoppingItems] = useState([]);
  const [allIngredients, setAllIngredients] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [favoriteCards, setFavoriteCards] = useState([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [mealPlan, setMealPlan] = useState([]);
  const [includeBreakfast, setIncludeBreakfast] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [history, setHistory] = useState([]);
  const [toastMsg, setToastMsg] = useState(null);
  const [loading, setLoading] = useState(false);

  // Modals
  const [selectedRecipe, setSelectedRecipe] = useState(null);
  const [recipeServings, setRecipeServings] = useState(2);
  const [cookModeRecipe, setCookModeRecipe] = useState(null);

  // Search Filters & Sorting
  const [usePantry, setUsePantry] = useState(true);
  const [queryText, setQueryText] = useState('');
  const [dietFilter, setDietFilter] = useState('Vegetarian');
  const [maxMinutes, setMaxMinutes] = useState(30);
  const [selectedCuisine, setSelectedCuisine] = useState('All');
  const [sortBy, setSortBy] = useState('match');
  const [quickFilter, setQuickFilter] = useState('all');
  const [searchAutoOpen, setSearchAutoOpen] = useState(false);
  const searchInputRef = useRef(null);

  // Pantry & Shopping Inputs
  const [newPantryInput, setNewPantryInput] = useState('');
  const [pantryAutoOpen, setPantryAutoOpen] = useState(false);
  const [newPantryCategory, setNewPantryCategory] = useState('Produce');
  const [newPantryDaysLeft, setNewPantryDaysLeft] = useState('');
  const [newPantryUseFirst, setNewPantryUseFirst] = useState(false);
  const [newShoppingInput, setNewShoppingInput] = useState('');

  // Excluded Input in Settings
  const [excludedInput, setExcludedInput] = useState('');

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/profile`);
      const data = await res.json();
      setProfile({
        ...data,
        calorie_limit: data.calorie_limit ?? ''
      });
      setDietFilter(data.diet || 'Vegetarian');
      setMaxMinutes(data.max_weekday_minutes || 30);
      if (data.theme) setTheme(data.theme);
    } catch {
      // Initial offline notice ignored cleanly
    }
  }, []);

  const fetchIngredients = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/ingredients`);
      const data = await res.json();
      setAllIngredients(data.ingredients || []);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const fetchPantry = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/pantry`);
      const data = await res.json();
      const items = data.items || [];
      setPantryItems(items);
      syncLocalFromServer({ pantry: items });
      return items;
    } catch {
      return [];
    }
  }, []);

  const fetchShoppingList = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/shopping-list`);
      const data = await res.json();
      setShoppingItems(data.items || []);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const fetchMealPlan = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/meal-plan`);
      const data = await res.json();
      setMealPlan(data.plan || []);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const fetchFavorites = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/favorites`);
      const data = await res.json();
      const favs = data.favorites || [];
      setFavorites(favs);
      syncLocalFromServer({ favorites: favs });
      return favs;
    } catch {
      return [];
    }
  }, []);

  const loadFavoriteCards = useCallback(async () => {
    setFavoritesLoading(true);
    try {
      const favList = await fetchFavorites();
      const details = await Promise.all(
        favList.map(async (f) => {
          try {
            const res = await fetch(`${API_BASE}/api/recipes/${encodeURIComponent(f.recipe_id)}`);
            if (!res.ok) return null;
            const d = await res.json();
            return d.recipe || null;
          } catch {
            return null;
          }
        })
      );
      setFavoriteCards(details.filter(Boolean));
    } finally {
      setFavoritesLoading(false);
    }
  }, [fetchFavorites]);

  const fetchAnalytics = useCallback(async () => {
    try {
      const [res, histRes, ratRes] = await Promise.all([
        fetch(`${API_BASE}/api/analytics`),
        fetch(`${API_BASE}/api/cooking-history`),
        fetch(`${API_BASE}/api/ratings`)
      ]);
      const data = await res.json();
      const histData = await histRes.json();
      const ratData = await ratRes.json();
      const histList = histData.history || [];
      const ratList = ratData.ratings || [];

      setAnalytics(data);
      setHistory(histList);
      syncLocalFromServer({ ratings: ratList, history: histList });
    } catch {
      setAnalytics((prev) => prev || computeLocalAnalyticsFallback());
    }
  }, []);

  const searchRecipes = useCallback(async () => {
    setLoading(true);
    try {
      const pantryToSend = usePantry ? pantryItems.map((p) => p.ingredient) : [];
      const calCap = profile.calorie_limit ? parseInt(profile.calorie_limit, 10) : null;
      const res = await fetch(`${API_BASE}/api/recommend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pantry_ingredients: pantryToSend,
          query_text: queryText,
          diet: dietFilter,
          cuisines: selectedCuisine === 'All' ? null : [selectedCuisine],
          max_minutes: maxMinutes,
          excluded_ingredients: profile.excluded_ingredients || [],
          calorie_limit: Number.isFinite(calCap) && calCap > 0 ? calCap : null,
          limit: 24
        })
      });
      const data = await res.json();
      setRecipes(data.recipes || []);
    } catch {
      // Keep UI responsive on error
    } finally {
      setLoading(false);
    }
  }, [usePantry, pantryItems, queryText, dietFilter, selectedCuisine, maxMinutes, profile.excluded_ingredients, profile.calorie_limit]);

  const fetchForYou = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/for-you?limit=24`);
      const data = await res.json();
      setRecipes(data.recipes || []);
    } catch {
      // Keep UI responsive on error
    } finally {
      setLoading(false);
    }
  }, []);

  // Bootstrap session: restore persisted browser state if ephemeral host (e.g. Render Free) reset DB
  const bootstrapAndSync = useCallback(async () => {
    try {
      const [ratRes, favRes, histRes, panRes, profRes] = await Promise.all([
        fetch(`${API_BASE}/api/ratings`),
        fetch(`${API_BASE}/api/favorites`),
        fetch(`${API_BASE}/api/cooking-history`),
        fetch(`${API_BASE}/api/pantry`),
        fetch(`${API_BASE}/api/profile`)
      ]);

      const serverRatings = (await ratRes.json()).ratings || [];
      const serverFavs = (await favRes.json()).favorites || [];
      const serverHistory = (await histRes.json()).history || [];
      const serverPantry = (await panRes.json()).items || [];
      const serverProfile = await profRes.json();

      const localRatings = readLocal(STORAGE_KEYS.ratings, []);
      const localFavs = readLocal(STORAGE_KEYS.favorites, []);
      const localHistory = readLocal(STORAGE_KEYS.history, []);
      const localPantry = readLocal(STORAGE_KEYS.pantry, []);
      const localProfile = readLocal(STORAGE_KEYS.profile, null);

      const serverLooksReset =
        serverRatings.length === 0 &&
        serverFavs.length === 0 &&
        serverHistory.length === 0 &&
        serverPantry.length === 0;

      if (serverRatings.length === 0 && localRatings.length > 0) {
        for (const r of localRatings) {
          await fetch(`${API_BASE}/api/ratings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              recipe_id: String(r.recipe_id),
              recipe_name: r.recipe_name,
              rating: Number(r.rating)
            })
          });
        }
      }

      if (serverFavs.length === 0 && localFavs.length > 0) {
        for (const f of localFavs) {
          await fetch(`${API_BASE}/api/favorites/toggle`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              recipe_id: String(f.recipe_id),
              recipe_name: f.recipe_name,
              cuisine: f.cuisine || '',
              diet: f.diet || ''
            })
          });
        }
      }

      if (serverHistory.length === 0 && localHistory.length > 0) {
        // Replay oldest-first so newest entries keep highest IDs
        for (const h of [...localHistory].reverse()) {
          await fetch(`${API_BASE}/api/cooking-history`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              recipe_id: String(h.recipe_id),
              recipe_name: h.recipe_name,
              servings: h.servings || 2,
              cooked_date: h.cooked_date
            })
          });
        }
      }

      if (serverPantry.length === 0 && localPantry.length > 0) {
        for (const p of localPantry) {
          await fetch(`${API_BASE}/api/pantry`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ingredient: p.ingredient,
              category: p.category || 'Pantry Staples',
              days_left: p.days_left ?? null,
              use_first: Boolean(p.use_first)
            })
          });
        }
      }

      if (serverLooksReset && localProfile) {
        await fetch(`${API_BASE}/api/profile`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(localProfile)
        });
      } else if (serverProfile) {
        syncLocalFromServer({
          ratings: serverRatings,
          favorites: serverFavs,
          history: serverHistory,
          pantry: serverPantry,
          profile: serverProfile
        });
      }
    } catch {
      // Fallback gracefully if server is waking up
    }

    await Promise.all([
      fetchProfile(),
      fetchPantry(),
      fetchIngredients(),
      fetchShoppingList(),
      fetchMealPlan(),
      fetchFavorites(),
      fetchAnalytics()
    ]);
    await searchRecipes();
  }, [fetchProfile, fetchPantry, fetchIngredients, fetchShoppingList, fetchMealPlan, fetchFavorites, fetchAnalytics, searchRecipes]);

  // Initial Data Fetch & Recommendations (runs once on mount)
  useEffect(() => {
    const timer = setTimeout(() => {
      void bootstrapAndSync();
    }, 0);
    return () => clearTimeout(timer);
    // Intentionally runs only on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync theme attribute on root element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Global keyboard shortcuts (Escape closes modals, '/' focuses search)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        if (cookModeRecipe) setCookModeRecipe(null);
        else if (selectedRecipe) setSelectedRecipe(null);
        setSearchAutoOpen(false);
        setPantryAutoOpen(false);
      } else if (e.key === '/' && !isTyping && activeTab === 'find') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cookModeRecipe, selectedRecipe, activeTab]);

  // Tab switch handler avoids calling setState synchronously inside useEffect
  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'find') {
      void searchRecipes();
    } else if (nextTab === 'for-you') {
      void fetchForYou();
    } else if (nextTab === 'favorites') {
      void loadFavoriteCards();
    } else if (nextTab === 'analytics') {
      void fetchAnalytics();
    }
  };

  const toggleTheme = () => {
    const nextTheme = theme === 'blush' ? 'cozy' : 'blush';
    setTheme(nextTheme);
    setProfile((prev) => ({ ...prev, theme: nextTheme }));
  };

  const openRecipeById = async (recipeId) => {
    try {
      const res = await fetch(`${API_BASE}/api/recipes/${encodeURIComponent(recipeId)}`);
      if (!res.ok) {
        showToast('Recipe details unavailable');
        return;
      }
      const data = await res.json();
      if (data.recipe) {
        setSelectedRecipe(data.recipe);
        setRecipeServings(2);
      }
    } catch {
      showToast('Could not load recipe details');
    }
  };

  const toggleFavorite = async (recipe) => {
    try {
      const res = await fetch(`${API_BASE}/api/favorites/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipe_id: String(recipe.id),
          recipe_name: recipe.name,
          cuisine: recipe.cuisine || '',
          diet: recipe.diet || ''
        })
      });
      if (!res.ok) throw new Error('Favorite update failed');
      const data = await res.json();
      saveLocalFavorite(recipe, data.is_favorite);
      setRecipes((prev) =>
        prev.map((r) => (String(r.id) === String(recipe.id) ? { ...r, is_favorite: data.is_favorite } : r))
      );
      setFavoriteCards((prev) =>
        data.is_favorite ? prev : prev.filter((r) => String(r.id) !== String(recipe.id))
      );
      void fetchFavorites();
      void fetchAnalytics();
      showToast(data.is_favorite ? 'Added to saved favorites' : 'Removed from favorites');
    } catch {
      showToast('Could not update favorites');
    }
  };

  const logCooking = async (recipe) => {
    try {
      const servingsUsed = recipeServings || 2;
      const res = await fetch(`${API_BASE}/api/cooking-history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipe_id: String(recipe.id),
          recipe_name: recipe.name,
          servings: servingsUsed
        })
      });
      if (!res.ok) throw new Error('Cooking log failed');
      saveLocalHistoryEntry({
        recipe_id: String(recipe.id),
        recipe_name: recipe.name,
        servings: servingsUsed
      });
      void fetchAnalytics();
      showToast(`Logged ${recipe.name} to cooking diary`);
    } catch {
      showToast('Could not log cooking history');
    }
  };

  const rateRecipe = async (recipe, rating) => {
    try {
      const numRating = parseInt(rating, 10);
      const res = await fetch(`${API_BASE}/api/ratings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipe_id: String(recipe.id),
          recipe_name: recipe.name,
          rating: numRating
        })
      });
      if (!res.ok) throw new Error('Rating save failed');
      saveLocalRating(recipe.id, recipe.name, numRating);
      setRecipes((prev) =>
        prev.map((r) => (String(r.id) === String(recipe.id) ? { ...r, user_rating: numRating } : r))
      );
      setFavoriteCards((prev) =>
        prev.map((r) => (String(r.id) === String(recipe.id) ? { ...r, user_rating: numRating } : r))
      );
      void fetchAnalytics();
      showToast(`Rated ${numRating} stars. Taste vector updated.`);
    } catch {
      showToast('Could not save rating');
    }
  };

  const addMissingToShoppingList = async (missingItems) => {
    try {
      for (const item of missingItems) {
        await fetch(`${API_BASE}/api/shopping-list`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ingredient: item })
        });
      }
      void fetchShoppingList();
      showToast(`Added ${missingItems.length} missing items to shopping list`);
    } catch {
      showToast('Could not update shopping list');
    }
  };

  const handleQuickAddToPantry = async (ingredientName) => {
    try {
      const res = await fetch(`${API_BASE}/api/pantry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ingredient: ingredientName, category: 'Pantry Staples' })
      });
      const data = await res.json();
      const norm = (data.ingredient || ingredientName).toLowerCase().trim();

      void fetchPantry();

      const moveIngredientInRecipe = (r) => {
        if (!r) return r;
        const matched = r.matched_ingredients || [];
        const missing = r.missing_ingredients || [];
        const foundMissing = missing.find(
          (item) => item.toLowerCase() === norm || item.toLowerCase().includes(norm) || norm.includes(item.toLowerCase())
        );
        if (!foundMissing) return r;
        const nextMissing = missing.filter((item) => item !== foundMissing);
        const nextMatched = [...matched, foundMissing];
        const nextCoverage = nextMatched.length / (nextMatched.length + nextMissing.length);
        const penalty = Math.min(0.4, 0.05 * nextMissing.length);
        const matchPercentage = Math.round(Math.max(0, nextCoverage * (1 - penalty)) * 100);
        return {
          ...r,
          matched_ingredients: nextMatched,
          missing_ingredients: nextMissing,
          match_percentage: matchPercentage
        };
      };

      setRecipes((prev) => prev.map(moveIngredientInRecipe));
      setFavoriteCards((prev) => prev.map(moveIngredientInRecipe));
      setSelectedRecipe((curr) => (curr ? moveIngredientInRecipe(curr) : null));

      showToast(`Added "${norm}" to your pantry! Moved to Available.`);
    } catch {
      showToast('Could not add ingredient to pantry');
    }
  };

  const handleAddPantry = async (e) => {
    e.preventDefault();
    if (!newPantryInput.trim()) return;
    try {
      const days = newPantryDaysLeft ? parseInt(newPantryDaysLeft, 10) : null;
      const res = await fetch(`${API_BASE}/api/pantry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ingredient: newPantryInput,
          category: newPantryCategory,
          days_left: days,
          use_first: newPantryUseFirst
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Added ${newPantryInput} to pantry`);
        setNewPantryInput('');
        setNewPantryDaysLeft('');
        setNewPantryUseFirst(false);
        void fetchPantry();
      } else {
        showToast('Item already exists in pantry');
      }
    } catch {
      showToast('Could not add pantry item');
    }
  };

  const handleTogglePantryUseFirst = async (ingredient) => {
    try {
      const res = await fetch(`${API_BASE}/api/pantry/${encodeURIComponent(ingredient)}/toggle-use-first`, {
        method: 'POST'
      });
      const data = await res.json();
      void fetchPantry();
      showToast(data.use_first ? `Marked ${ingredient} as Use First (Zero-Waste)` : `Removed priority from ${ingredient}`);
    } catch {
      showToast('Could not update pantry priority');
    }
  };

  const handleRemovePantry = async (ingredient) => {
    try {
      await fetch(`${API_BASE}/api/pantry/${encodeURIComponent(ingredient)}`, { method: 'DELETE' });
      void fetchPantry();
    } catch {
      showToast('Could not remove pantry item');
    }
  };

  const handleBulkPantry = async (items) => {
    try {
      const res = await fetch(`${API_BASE}/api/pantry/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ingredients: items, category: 'Pantry Staples' })
      });
      const data = await res.json();
      showToast(`Added ${data.added_count} starter essentials`);
      void fetchPantry();
    } catch {
      showToast('Could not add starter pack');
    }
  };

  const handleGeneratePlan = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/meal-plan/generate?include_breakfast=${includeBreakfast}`, {
        method: 'POST'
      });
      const data = await res.json();
      setMealPlan(data.plan || []);
      showToast('New balanced 7-day meal plan generated');
    } catch {
      showToast('Could not generate meal plan');
    }
  };

  const handlePlanToShopping = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/meal-plan/to-shopping-list`, { method: 'POST' });
      const data = await res.json();
      void fetchShoppingList();
      showToast(`Added ${data.added_count} meal plan items to shopping list`);
    } catch {
      showToast('Could not sync meal plan to shopping list');
    }
  };

  const handleClearPlan = async () => {
    try {
      await fetch(`${API_BASE}/api/meal-plan`, { method: 'DELETE' });
      setMealPlan([]);
      showToast('Cleared meal plan');
    } catch {
      showToast('Could not clear meal plan');
    }
  };

  const handleAddShoppingItem = async (e) => {
    e.preventDefault();
    const val = newShoppingInput.trim();
    if (!val) return;
    try {
      await fetch(`${API_BASE}/api/shopping-list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ingredient: val })
      });
      setNewShoppingInput('');
      void fetchShoppingList();
      showToast(`Added "${val}" to shopping list`);
    } catch {
      showToast('Could not add shopping item');
    }
  };

  const handleRemoveShoppingItem = async (id, e) => {
    if (e) e.stopPropagation();
    try {
      await fetch(`${API_BASE}/api/shopping-list/${id}`, { method: 'DELETE' });
      void fetchShoppingList();
    } catch {
      showToast('Could not remove shopping item');
    }
  };

  const handleMoveBoughtToPantry = async () => {
    const bought = shoppingItems.filter((i) => i.is_bought);
    if (!bought.length) return;
    try {
      await fetch(`${API_BASE}/api/pantry/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ingredients: bought.map((i) => i.ingredient),
          category: 'Pantry Staples'
        })
      });
      await fetch(`${API_BASE}/api/shopping-list-bought`, { method: 'DELETE' });
      void fetchPantry();
      void fetchShoppingList();
      showToast(`Moved ${bought.length} purchased item(s) to pantry`);
    } catch {
      showToast('Could not move items to pantry');
    }
  };

  const handleToggleShopping = async (id) => {
    try {
      await fetch(`${API_BASE}/api/shopping-list/${id}/toggle`, { method: 'POST' });
      void fetchShoppingList();
    } catch {
      showToast('Could not toggle shopping item');
    }
  };

  const handleClearBoughtShopping = async () => {
    try {
      await fetch(`${API_BASE}/api/shopping-list-bought`, { method: 'DELETE' });
      void fetchShoppingList();
      showToast('Cleared purchased items');
    } catch {
      showToast('Could not clear bought items');
    }
  };

  const copyShoppingListFormatted = () => {
    if (!shoppingItems.length) return;
    const text =
      'FlavorCraft Grocery Checklist:\n' +
      shoppingItems.map((i) => `[${i.is_bought ? 'X' : ' '}] ${i.ingredient}`).join('\n');
    void navigator.clipboard.writeText(text);
    showToast('Copied checklist to clipboard (Notes & Tasks ready)');
  };

  const shareShoppingListWhatsApp = () => {
    if (!shoppingItems.length) return;
    const text = encodeURIComponent(
      'FlavorCraft Grocery List:\n' +
        shoppingItems.map((i) => `${i.is_bought ? 'Done: ' : 'Buy: '} ${i.ingredient}`).join('\n')
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      const calNum = profile.calorie_limit ? parseInt(profile.calorie_limit, 10) : null;
      const payload = {
        ...profile,
        calorie_limit: Number.isFinite(calNum) && calNum > 0 ? calNum : null,
        theme
      };
      const res = await fetch(`${API_BASE}/api/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Profile save failed');
      writeLocal(STORAGE_KEYS.profile, payload);
      showToast('Preferences saved successfully');
    } catch {
      showToast('Could not save preferences');
    }
  };

  const togglePreferredCuisine = (cuisine) => {
    setProfile((prev) => {
      const curr = prev.preferred_cuisines || [];
      const next = curr.includes(cuisine) ? curr.filter((c) => c !== cuisine) : [...curr, cuisine];
      return { ...prev, preferred_cuisines: next };
    });
  };

  const addExcludedIngredient = () => {
    const val = excludedInput.trim().toLowerCase();
    if (!val) return;
    if (!(profile.excluded_ingredients || []).includes(val)) {
      setProfile((prev) => ({
        ...prev,
        excluded_ingredients: [...(prev.excluded_ingredients || []), val]
      }));
      setExcludedInput('');
    }
  };

  const removeExcludedIngredient = (ing) => {
    setProfile((prev) => ({
      ...prev,
      excluded_ingredients: (prev.excluded_ingredients || []).filter((i) => i !== ing)
    }));
  };

  // Autocomplete suggestions for Search input
  const lastSearchToken = queryText.split(',').pop().trim().toLowerCase();
  const searchSuggestions =
    lastSearchToken.length >= 1
      ? allIngredients.filter((ing) => ing.toLowerCase().includes(lastSearchToken)).slice(0, 7)
      : [];

  const applySearchSuggestion = (ing) => {
    const parts = queryText.split(',');
    parts[parts.length - 1] = (parts.length > 1 ? ' ' : '') + ing;
    setQueryText(parts.join(',') + ', ');
    setSearchAutoOpen(false);
    searchInputRef.current?.focus();
  };

  // Autocomplete suggestions for Pantry input
  const pantryTerm = newPantryInput.trim().toLowerCase();
  const pantrySuggestions =
    pantryTerm.length >= 1
      ? allIngredients.filter((ing) => ing.toLowerCase().includes(pantryTerm)).slice(0, 7)
      : [];

  // Sorted & Quick-Filtered Recipes
  const getDisplayedRecipes = (sourceList) => {
    let list = [...(sourceList || [])];
    if (quickFilter === 'ready') {
      list = list.filter((r) => (r.missing_ingredients || []).length <= 2);
    } else if (quickFilter === 'favorites') {
      list = list.filter((r) => r.is_favorite);
    }
    if (sortBy === 'time') {
      list.sort((a, b) => (a.minutes || 999) - (b.minutes || 999));
    } else if (sortBy === 'missing') {
      list.sort((a, b) => (a.missing_ingredients || []).length - (b.missing_ingredients || []).length);
    } else if (sortBy === 'calories') {
      list.sort((a, b) => (a.calories || 9999) - (b.calories || 9999));
    } else {
      list.sort((a, b) => (b.match_percentage || 0) - (a.match_percentage || 0));
    }
    return list;
  };

  const displayedRecipes = getDisplayedRecipes(recipes);

  // Group Pantry Items by Category
  const groupedPantry = pantryItems.reduce((acc, item) => {
    const cat = item.category || 'Pantry Staples';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item);
    return acc;
  }, {});

  return (
    <div className="app-container">
      {/* Toast Notification */}
      {toastMsg && (
        <div key={toastMsg} className="toast-banner">
          <Sparkles size={16} /> {toastMsg}
        </div>
      )}

      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div>
          <div className="brand-title">
            <span className="brand-sparkle"><Sparkles size={22} color="var(--primary-rose)" /></span> FlavorCraft
          </div>
          <div className="brand-subtitle">Culinary Sanctuary & Taste Muse</div>
        </div>

        <nav className="nav-menu">
          <button
            className={`nav-item ${activeTab === 'find' ? 'active' : ''}`}
            onClick={() => handleTabChange('find')}
          >
            <Search size={18} /> Find Recipes
          </button>
          <button
            className={`nav-item ${activeTab === 'for-you' ? 'active' : ''}`}
            onClick={() => handleTabChange('for-you')}
          >
            <Sparkles size={18} /> For You (Taste Muse)
          </button>
          <button
            className={`nav-item ${activeTab === 'favorites' ? 'active' : ''}`}
            onClick={() => handleTabChange('favorites')}
          >
            <Heart size={18} /> Saved Favorites
            {favorites.length > 0 && <span className="nav-badge">{favorites.length}</span>}
          </button>
          <button
            className={`nav-item ${activeTab === 'pantry' ? 'active' : ''}`}
            onClick={() => handleTabChange('pantry')}
          >
            <Package size={18} /> Pantry & Groceries
          </button>
          <button
            className={`nav-item ${activeTab === 'meal-plan' ? 'active' : ''}`}
            onClick={() => handleTabChange('meal-plan')}
          >
            <Calendar size={18} /> 7-Day Meal Plan
          </button>
          <button
            className={`nav-item ${activeTab === 'analytics' ? 'active' : ''}`}
            onClick={() => handleTabChange('analytics')}
          >
            <BarChart3 size={18} /> Taste Diary & Analytics
          </button>
          <button
            className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => handleTabChange('settings')}
          >
            <Settings size={18} /> Settings & Preferences
          </button>
        </nav>

        <div className="sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Leaf size={14} color="#166534" /> <span><b>Diet:</b> {profile.diet}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
            <Clock size={14} color="var(--primary-rose-dark)" /> <span><b>Weekday Max:</b> {profile.max_weekday_minutes} min</span>
          </div>
          <div style={{ marginTop: '8px', fontSize: '11px', opacity: 0.85, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ShieldCheck size={13} color="var(--primary-rose-dark)" /> 100% Private local engine
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="main-content">
        {/* Top Hero Banner */}
        <div className="hero-banner">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
            <div className="hero-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <ChefHat size={28} color="var(--primary-rose)" /> FlavorCraft <span style={{ fontSize: '16px', fontWeight: 500, opacity: 0.85 }}>| Recipe Intelligence</span>
            </div>
            <button
              className="btn-secondary"
              onClick={toggleTheme}
              style={{ padding: '6px 14px', fontSize: '12.5px', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              {theme === 'cozy' ? <Sun size={15} color="#d97706" /> : <Moon size={15} color="#f43f5e" />}
              {theme === 'cozy' ? 'Theme: Cozy Kitchen' : 'Theme: Blush Rose'}
            </button>
          </div>

          <div className="hero-subtitle">
            Private, nourishing recipe suggestions crafted directly around what is in your pantry and your personal palate.
          </div>
          <div className="pill-row">
            <span className="chic-pill"><Leaf size={13} style={{ marginRight: '6px' }} /> Diet: <b>{profile.diet}</b></span>
            <span className="chic-pill"><Clock size={13} style={{ marginRight: '6px' }} /> Quick Weekday Cap: <b>{profile.max_weekday_minutes} min</b></span>
            <span className="chic-pill"><Compass size={13} style={{ marginRight: '6px' }} /> Palette: <b>{(profile.preferred_cuisines || []).slice(0, 3).join(', ')}</b></span>
            <span className="chic-pill"><Package size={13} style={{ marginRight: '6px' }} /> Stored Pantry: <b>{pantryItems.length} items</b></span>
            {profile.calorie_limit && (
              <span className="chic-pill">Max Calories: <b>{profile.calorie_limit} kcal</b></span>
            )}
            {pantryItems.some((i) => i.use_first || (i.days_left !== null && i.days_left <= 3)) && (
              <span className="chic-pill" style={{ background: '#fef2f2', borderColor: '#fca5a5', color: '#991b1b' }}>
                <Zap size={13} style={{ marginRight: '4px' }} /> Zero-Waste Active
              </span>
            )}
          </div>
        </div>

        {/* PAGE 1: FIND RECIPES */}
        {activeTab === 'find' && (
          <div key="tab-find" className="tab-panel-enter">
            <div className="panel-card" style={{ marginBottom: '28px' }}>
              <div className="search-filter-grid">
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 600, color: 'var(--primary-berry)', marginBottom: '12px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={usePantry}
                      onChange={(e) => setUsePantry(e.target.checked)}
                      style={{ accentColor: 'var(--primary-rose)' }}
                    />
                    Use my stored kitchen pantry ({pantryItems.length} ingredients ready)
                  </label>

                  <div style={{ marginBottom: '14px' }}>
                    <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 600, color: 'var(--primary-rose-dark)', marginBottom: '6px' }}>
                      <span>Add ingredients on hand right now:</span>
                      <span style={{ fontSize: '11px', opacity: 0.75, fontWeight: 500 }}>Press / to focus</span>
                    </label>
                    <div className="autocomplete-wrap">
                      <input
                        ref={searchInputRef}
                        type="text"
                        className="input-text"
                        placeholder="e.g. paneer, onion, tomato, garlic, rice..."
                        value={queryText}
                        onFocus={() => setSearchAutoOpen(true)}
                        onBlur={() => setTimeout(() => setSearchAutoOpen(false), 160)}
                        onChange={(e) => {
                          setQueryText(e.target.value);
                          setSearchAutoOpen(true);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            setSearchAutoOpen(false);
                            void searchRecipes();
                          }
                        }}
                      />
                      {searchAutoOpen && searchSuggestions.length > 0 && (
                        <div className="autocomplete-dropdown">
                          {searchSuggestions.map((ing) => (
                            <button
                              key={ing}
                              type="button"
                              className="autocomplete-item"
                              onMouseDown={() => applySearchSuggestion(ing)}
                            >
                              <span>{ing}</span>
                              <Plus size={13} color="var(--primary-rose)" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--primary-rose-dark)', marginBottom: '4px' }}>
                        Diet Filter
                      </label>
                      <select
                        className="select-box"
                        value={dietFilter}
                        onChange={(e) => setDietFilter(e.target.value)}
                      >
                        <option value="Vegetarian">Vegetarian</option>
                        <option value="Vegan">Vegan</option>
                        <option value="Non-Vegetarian">Non-Vegetarian</option>
                        <option value="Any">All Diets</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--primary-rose-dark)', marginBottom: '4px' }}>
                        Cuisine Focus
                      </label>
                      <select
                        className="select-box"
                        value={selectedCuisine}
                        onChange={(e) => setSelectedCuisine(e.target.value)}
                      >
                        <option value="All">All Cuisines</option>
                        {AVAILABLE_CUISINES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--primary-rose-dark)', marginBottom: '4px' }}>
                      Max Cooking Time: <b>{maxMinutes} mins</b>
                    </label>
                    <input
                      type="range"
                      min="10"
                      max="90"
                      step="5"
                      value={maxMinutes}
                      onChange={(e) => setMaxMinutes(Number(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--primary-rose)' }}
                    />
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn-primary" onClick={searchRecipes} disabled={loading}>
                  <Search size={16} /> {loading ? 'Matching...' : 'Find Matching Recipes'}
                </button>
              </div>
            </div>

            <div className="toolbar-row">
              <h3 style={{ fontFamily: 'Playfair Display, serif', fontSize: '22px', color: 'var(--primary-berry)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                <Sparkles size={20} color="var(--primary-rose)" /> Suggested Recipes ({displayedRecipes.length})
              </h3>

              <div className="filter-pill-group">
                <button
                  type="button"
                  className={`filter-pill ${quickFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setQuickFilter('all')}
                >
                  All
                </button>
                <button
                  type="button"
                  className={`filter-pill ${quickFilter === 'ready' ? 'active' : ''}`}
                  onClick={() => setQuickFilter('ready')}
                >
                  <CheckCircle2 size={13} /> Ready Now (&le;2 missing)
                </button>
                <button
                  type="button"
                  className={`filter-pill ${quickFilter === 'favorites' ? 'active' : ''}`}
                  onClick={() => setQuickFilter('favorites')}
                >
                  <Heart size={13} /> Favorites
                </button>

                <select
                  className="select-box"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  style={{ width: 'auto', padding: '6px 12px', fontSize: '12.5px', borderRadius: '20px' }}
                  title="Sort Recipes"
                >
                  <option value="match">Sort: Best Match %</option>
                  <option value="time">Sort: Fastest Prep</option>
                  <option value="missing">Sort: Fewest Missing</option>
                  <option value="calories">Sort: Lowest Calories</option>
                </select>
              </div>
            </div>

            {loading ? (
              <RecipeSkeletonGrid />
            ) : displayedRecipes.length > 0 ? (
              <div className="recipe-grid">
                {displayedRecipes.map((r, idx) => (
                  <RecipeCard
                    key={r.id}
                    recipe={r}
                    index={idx}
                    onView={() => { setSelectedRecipe(r); setRecipeServings(2); }}
                    onStartCook={() => setCookModeRecipe(r)}
                    onToggleFavorite={() => toggleFavorite(r)}
                    onLogCook={() => logCooking(r)}
                    onRate={(stars) => rateRecipe(r, stars)}
                    onAddMissing={() => addMissingToShoppingList(r.missing_ingredients || [])}
                    onQuickAddToPantry={handleQuickAddToPantry}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state-card">
                <Utensils size={38} color="var(--primary-rose)" style={{ margin: '0 auto 12px auto', display: 'block', opacity: 0.7 }} />
                <h3 style={{ fontFamily: 'Playfair Display, serif', color: 'var(--primary-berry)', marginBottom: '6px' }}>
                  No Recipes Match These Filters
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '16px' }}>
                  Try raising your max cooking time, switching cuisine to All, or resetting quick filters.
                </p>
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setQuickFilter('all');
                    setSelectedCuisine('All');
                    setMaxMinutes(60);
                    setQueryText('');
                  }}
                >
                  <RotateCcw size={15} /> Reset Filters
                </button>
              </div>
            )}
          </div>
        )}

        {/* PAGE 2: FOR YOU */}
        {activeTab === 'for-you' && (
          <div key="tab-for-you" className="tab-panel-enter">
            <div className="toolbar-row">
              <div>
                <h2 style={{ fontFamily: 'Playfair Display, serif', fontSize: '26px', color: 'var(--primary-berry)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Sparkles size={24} color="var(--primary-rose)" /> Your Personalized Taste Muse
                </h2>
                <p style={{ color: 'var(--primary-rose-dark)', fontSize: '14px' }}>
                  Curated exclusively from your favorite cuisines, ratings, and cooking frequency.
                </p>
              </div>
              <div className="filter-pill-group">
                <select
                  className="select-box"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  style={{ width: 'auto', padding: '7px 12px', fontSize: '12.5px', borderRadius: '14px' }}
                >
                  <option value="match">Sort: Best Match %</option>
                  <option value="time">Sort: Fastest Prep</option>
                  <option value="missing">Sort: Fewest Missing</option>
                  <option value="calories">Sort: Lowest Calories</option>
                </select>
                <button className="btn-secondary" onClick={fetchForYou} disabled={loading}>
                  <RefreshCw size={16} className={loading ? 'spin-icon' : ''} /> Refresh Feed
                </button>
              </div>
            </div>

            {loading ? (
              <RecipeSkeletonGrid />
            ) : displayedRecipes.length > 0 ? (
              <div className="recipe-grid">
                {displayedRecipes.map((r, idx) => (
                  <RecipeCard
                    key={r.id}
                    recipe={r}
                    index={idx}
                    onView={() => { setSelectedRecipe(r); setRecipeServings(2); }}
                    onStartCook={() => setCookModeRecipe(r)}
                    onToggleFavorite={() => toggleFavorite(r)}
                    onLogCook={() => logCooking(r)}
                    onRate={(stars) => rateRecipe(r, stars)}
                    onAddMissing={() => addMissingToShoppingList(r.missing_ingredients || [])}
                    onQuickAddToPantry={handleQuickAddToPantry}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state-card">
                <Sparkles size={38} color="var(--primary-rose)" style={{ margin: '0 auto 12px auto', display: 'block', opacity: 0.7 }} />
                <h3 style={{ fontFamily: 'Playfair Display, serif', color: 'var(--primary-berry)', marginBottom: '6px' }}>
                  No Personalized Matches Yet
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '16px' }}>
                  Try relaxing quick filters or rate a few dishes to personalize your feed.
                </p>
                <button className="btn-secondary" onClick={() => { setQuickFilter('all'); void fetchForYou(); }}>
                  <RefreshCw size={15} /> Reload Feed
                </button>
              </div>
            )}
          </div>
        )}

        {/* PAGE 2B: SAVED FAVORITES */}
        {activeTab === 'favorites' && (
          <div key="tab-favorites" className="tab-panel-enter">
            <div className="toolbar-row">
              <div>
                <h2 style={{ fontFamily: 'Playfair Display, serif', fontSize: '26px', color: 'var(--primary-berry)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Heart size={24} color="var(--primary-rose)" fill="var(--primary-rose)" /> Saved Favorites ({favoriteCards.length})
                </h2>
                <p style={{ color: 'var(--primary-rose-dark)', fontSize: '14px' }}>
                  Your bookmarked go-to recipes with live pantry match calculation.
                </p>
              </div>
              <button className="btn-secondary" onClick={loadFavoriteCards} disabled={favoritesLoading}>
                <RefreshCw size={16} className={favoritesLoading ? 'spin-icon' : ''} /> Refresh
              </button>
            </div>

            {favoritesLoading ? (
              <RecipeSkeletonGrid />
            ) : favoriteCards.length > 0 ? (
              <div className="recipe-grid">
                {favoriteCards.map((r, idx) => (
                  <RecipeCard
                    key={r.id}
                    recipe={r}
                    index={idx}
                    onView={() => { setSelectedRecipe(r); setRecipeServings(2); }}
                    onStartCook={() => setCookModeRecipe(r)}
                    onToggleFavorite={() => toggleFavorite(r)}
                    onLogCook={() => logCooking(r)}
                    onRate={(stars) => rateRecipe(r, stars)}
                    onAddMissing={() => addMissingToShoppingList(r.missing_ingredients || [])}
                    onQuickAddToPantry={handleQuickAddToPantry}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state-card">
                <Heart size={38} color="var(--primary-rose)" style={{ margin: '0 auto 12px auto', display: 'block', opacity: 0.7 }} />
                <h3 style={{ fontFamily: 'Playfair Display, serif', color: 'var(--primary-berry)', marginBottom: '6px' }}>
                  No Saved Favorites Yet
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '16px' }}>
                  Tap the heart icon on any recipe card to build your personal cookbook collection!
                </p>
                <button className="btn-primary" onClick={() => handleTabChange('find')}>
                  <Search size={15} /> Explore Recipes
                </button>
              </div>
            )}
          </div>
        )}

        {/* PAGE 3: MY PANTRY & GROCERIES */}
        {activeTab === 'pantry' && (
          <div key="tab-pantry" className="tab-panel-enter">
            <h2 style={{ fontFamily: 'Playfair Display, serif', fontSize: '26px', color: 'var(--primary-berry)', marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Package size={24} color="var(--primary-rose)" /> Pantry & Grocery Management
            </h2>

            <div className="pantry-split-grid">
              {/* Pantry Section */}
              <div className="panel-card">
                <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--primary-berry)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Layers size={18} color="var(--primary-rose)" /> Kitchen Inventory ({pantryItems.length})
                </h3>

                <form onSubmit={handleAddPantry} style={{ marginBottom: '16px' }}>
                  <div className="pantry-form-grid">
                    <div className="autocomplete-wrap">
                      <input
                        type="text"
                        className="input-text"
                        placeholder="Ingredient (e.g. cherry tomatoes, paneer)"
                        value={newPantryInput}
                        onFocus={() => setPantryAutoOpen(true)}
                        onBlur={() => setTimeout(() => setPantryAutoOpen(false), 160)}
                        onChange={(e) => {
                          setNewPantryInput(e.target.value);
                          setPantryAutoOpen(true);
                        }}
                      />
                      {pantryAutoOpen && pantrySuggestions.length > 0 && (
                        <div className="autocomplete-dropdown">
                          {pantrySuggestions.map((ing) => (
                            <button
                              key={ing}
                              type="button"
                              className="autocomplete-item"
                              onMouseDown={() => {
                                setNewPantryInput(ing);
                                setPantryAutoOpen(false);
                              }}
                            >
                              <span>{ing}</span>
                              <Plus size={13} color="var(--primary-rose)" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <select
                      className="select-box"
                      value={newPantryCategory}
                      onChange={(e) => setNewPantryCategory(e.target.value)}
                    >
                      <option value="Produce">Produce</option>
                      <option value="Dairy & Eggs">Dairy & Eggs</option>
                      <option value="Spices & Seasoning">Spices</option>
                      <option value="Grains & Pulses">Grains</option>
                      <option value="Pantry Staples">Staples</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      className="input-text"
                      placeholder="Days left"
                      title="Optional: Days before expiration"
                      value={newPantryDaysLeft}
                      onChange={(e) => setNewPantryDaysLeft(e.target.value)}
                    />
                    <button type="submit" className="btn-primary" style={{ whiteSpace: 'nowrap' }}>
                      <PlusCircle size={16} /> Add
                    </button>
                  </div>

                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 600, color: 'var(--primary-rose-dark)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={newPantryUseFirst}
                      onChange={(e) => setNewPantryUseFirst(e.target.checked)}
                      style={{ accentColor: 'var(--primary-rose)' }}
                    />
                    <Zap size={13} color="var(--primary-rose)" /> Prioritize as &quot;Use First&quot; (Zero-Waste boost)
                  </label>
                </form>

                {/* 1-Click Starter Packs */}
                <div style={{ marginBottom: '22px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--primary-rose-dark)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <PlusCircle size={13} color="var(--primary-rose)" /> 1-Click Starter Packs:
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    <button
                      className="btn-secondary"
                      onClick={() =>
                        handleBulkPantry([
                          'paneer', 'onion', 'tomato', 'ginger', 'garlic',
                          'garam masala', 'cumin seed', 'turmeric', 'butter', 'ghee'
                        ])
                      }
                    >
                      North Indian Essentials
                    </button>
                    <button
                      className="btn-secondary"
                      onClick={() =>
                        handleBulkPantry([
                          'toor dal', 'mustard seed', 'curry leaf', 'tamarind',
                          'coconut', 'sambar powder', 'rice', 'urad dal', 'sesame oil'
                        ])
                      }
                    >
                      South Indian Essentials
                    </button>
                    <button
                      className="btn-secondary"
                      onClick={() =>
                        handleBulkPantry([
                          'pasta', 'garlic', 'olive oil', 'parmesan cheese',
                          'mushroom', 'butter', 'black pepper', 'avocado'
                        ])
                      }
                    >
                      Continental Essentials
                    </button>
                  </div>
                </div>

                {/* Current Items Grouped by Category */}
                <div style={{ maxHeight: '380px', overflowY: 'auto', paddingRight: '4px' }}>
                  {pantryItems.length > 0 ? (
                    [...PANTRY_CATEGORIES, ...Object.keys(groupedPantry).filter((c) => !PANTRY_CATEGORIES.includes(c))].map((cat) => {
                      const items = groupedPantry[cat];
                      if (!items || items.length === 0) return null;
                      return (
                        <div key={cat} className="pantry-category-group">
                          <div className="pantry-category-header">
                            <span>{cat}</span>
                            <span>{items.length}</span>
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {items.map((item) => {
                              const isExpiring = item.days_left !== null && item.days_left <= 3;
                              return (
                                <span
                                  key={item.id}
                                  className="chip chip-matched"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    border: item.use_first || isExpiring ? '1.5px solid var(--primary-rose)' : undefined,
                                    background: item.use_first ? 'var(--blush-bg)' : undefined
                                  }}
                                >
                                  <button
                                    onClick={() => handleTogglePantryUseFirst(item.ingredient)}
                                    title="Click to toggle Use First (Zero-Waste Priority)"
                                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                                  >
                                    <Zap size={13} color={item.use_first ? 'var(--primary-rose)' : '#9ca3af'} fill={item.use_first ? 'var(--primary-rose)' : 'none'} />
                                  </button>
                                  <span>{item.ingredient}</span>
                                  {item.days_left !== null && (
                                    <span style={{ fontSize: '10px', background: isExpiring ? '#fee2e2' : '#f3f4f6', color: isExpiring ? '#b91c1c' : '#4b5563', padding: '1px 5px', borderRadius: '6px', fontWeight: 600 }}>
                                      {item.days_left}d left
                                    </span>
                                  )}
                                  <button
                                    onClick={() => handleRemovePantry(item.ingredient)}
                                    title={`Remove ${item.ingredient}`}
                                    style={{ border: 'none', background: 'transparent', color: '#991b1b', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                                  >
                                    <X size={12} />
                                  </button>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{ color: 'var(--primary-rose-dark)', fontStyle: 'italic', fontSize: '13.5px' }}>
                      Your pantry is empty. Use the quick starter packs above!
                    </div>
                  )}
                </div>
              </div>

              {/* Shopping List Section */}
              <div className="panel-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--primary-berry)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                    <ShoppingBag size={18} color="var(--primary-rose)" /> Shopping List ({shoppingItems.length})
                  </h3>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {shoppingItems.length > 0 && (
                      <>
                        <button
                          className="btn-secondary"
                          style={{ padding: '4px 8px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                          onClick={copyShoppingListFormatted}
                          title="Copy formatted checklist to clipboard"
                        >
                          <Copy size={12} /> Copy
                        </button>
                        <button
                          className="btn-secondary"
                          style={{ padding: '4px 8px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                          onClick={shareShoppingListWhatsApp}
                          title="Send to WhatsApp"
                        >
                          <Share2 size={12} /> WhatsApp
                        </button>
                      </>
                    )}
                    {shoppingItems.some((i) => i.is_bought) && (
                      <>
                        <button
                          className="btn-primary"
                          style={{ padding: '4px 10px', fontSize: '11px' }}
                          onClick={handleMoveBoughtToPantry}
                          title="Add purchased items to your pantry and clear them"
                        >
                          <Package size={12} /> Move Bought to Pantry
                        </button>
                        <button className="btn-secondary" style={{ padding: '4px 8px', fontSize: '11px' }} onClick={handleClearBoughtShopping}>
                          Clear Done
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Quick Add to Shopping List */}
                <form onSubmit={handleAddShoppingItem} style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
                  <input
                    type="text"
                    className="input-text"
                    placeholder="Add grocery item..."
                    value={newShoppingInput}
                    onChange={(e) => setNewShoppingInput(e.target.value)}
                  />
                  <button type="submit" className="btn-secondary" style={{ whiteSpace: 'nowrap', padding: '8px 14px' }}>
                    <Plus size={15} /> Add
                  </button>
                </form>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto' }}>
                  {shoppingItems.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleToggleShopping(item.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '10px 14px',
                        borderRadius: '12px',
                        background: item.is_bought ? 'var(--blush-bg)' : 'var(--soft-bg)',
                        border: '1px solid var(--border-medium)',
                        cursor: 'pointer',
                        textDecoration: item.is_bought ? 'line-through' : 'none',
                        color: item.is_bought ? '#9ca3af' : 'var(--heading-deep)',
                        fontSize: '14px',
                        fontWeight: 500,
                        transition: 'background-color 0.2s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(item.is_bought)}
                          readOnly
                          style={{ accentColor: 'var(--primary-rose)' }}
                        />
                        <span>{item.ingredient}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleRemoveShoppingItem(item.id, e)}
                        title="Remove item"
                        style={{ border: 'none', background: 'transparent', color: '#991b1b', cursor: 'pointer', padding: '2px', display: 'inline-flex' }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  {shoppingItems.length === 0 && (
                    <div style={{ color: 'var(--primary-rose-dark)', fontStyle: 'italic', fontSize: '13.5px', padding: '16px 0' }}>
                      Shopping list is clear! Items added from missing recipes or meal plans will appear here.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PAGE 4: 7-DAY MEAL PLANNER */}
        {activeTab === 'meal-plan' && (
          <div key="tab-meal-plan" className="tab-panel-enter">
            <div className="toolbar-row">
              <div>
                <h2 style={{ fontFamily: 'Playfair Display, serif', fontSize: '26px', color: 'var(--primary-berry)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Calendar size={24} color="var(--primary-rose)" /> 7-Day Balanced Meal Planner
                </h2>
                <p style={{ color: 'var(--primary-rose-dark)', fontSize: '14px' }}>
                  Monday-Sunday plan respecting your weekday {profile.max_weekday_minutes}-minute limit. Click any meal to open its recipe!
                </p>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600, color: 'var(--primary-berry)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={includeBreakfast}
                    onChange={(e) => setIncludeBreakfast(e.target.checked)}
                    style={{ accentColor: 'var(--primary-rose)' }}
                  />
                  Include Breakfast
                </label>
                <button className="btn-primary" onClick={handleGeneratePlan}>
                  <Sparkles size={16} /> Generate Plan
                </button>
                <button className="btn-secondary" onClick={handlePlanToShopping}>
                  <ShoppingBag size={16} /> Send Missing to Shopping
                </button>
                {mealPlan.length > 0 && (
                  <>
                    <button className="btn-secondary" onClick={() => window.print()} title="Print or Save PDF menu">
                      <Printer size={16} /> Print Menu
                    </button>
                    <button className="btn-secondary" onClick={handleClearPlan}>
                      <Trash2 size={16} /> Clear
                    </button>
                  </>
                )}
              </div>
            </div>

            {mealPlan.length > 0 ? (
              <div className="week-grid">
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, dayIdx) => {
                  const daySlots = mealPlan.filter((s) => s.day_of_week === day);
                  return (
                    <div key={day} className="day-column" style={{ animationDelay: `${dayIdx * 55}ms` }}>
                      <div className="day-header">{day.slice(0, 3)}</div>
                      {daySlots.map((slot, idx) => (
                        <div
                          key={idx}
                          className="meal-slot meal-slot-clickable"
                          onClick={() => openRecipeById(slot.recipe_id)}
                          title="Click to view full recipe & start Cook Mode"
                        >
                          <div className="meal-type">{slot.meal_type}</div>
                          <div className="meal-recipe">{slot.recipe_name}</div>
                          <div style={{ fontSize: '11px', color: 'var(--primary-rose-dark)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={11} color="var(--primary-rose-dark)" /> {slot.minutes || 30}m | {slot.cuisine}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state-card">
                <Utensils size={38} color="var(--primary-rose)" style={{ margin: '0 auto 12px auto', display: 'block', opacity: 0.7 }} />
                <h3 style={{ fontFamily: 'Playfair Display, serif', color: 'var(--primary-berry)', marginBottom: '6px' }}>No Active Meal Plan</h3>
                <p style={{ color: 'var(--primary-rose-dark)', marginBottom: '18px', fontSize: '14px' }}>
                  Click &quot;Generate Plan&quot; above to create an automated 7-day culinary schedule tailored to your pantry!
                </p>
                <button className="btn-primary" onClick={handleGeneratePlan}>
                  <Sparkles size={16} /> Generate 7-Day Plan
                </button>
              </div>
            )}
          </div>
        )}

        {/* PAGE 5: TASTE DIARY & ANALYTICS */}
        {activeTab === 'analytics' && analytics && (
          <div key="tab-analytics" className="tab-panel-enter">
            <h2 style={{ fontFamily: 'Playfair Display, serif', fontSize: '26px', color: 'var(--primary-berry)', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <BarChart3 size={24} color="var(--primary-rose)" /> Taste Diary & Palate Analytics
            </h2>

            <div className="analytics-metrics-grid">
              <div className="metric-card" style={{ animationDelay: '0ms' }}>
                <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--primary-berry)', fontFamily: 'Playfair Display, serif' }}>
                  {analytics.rated_count}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '13px', fontWeight: 600, color: 'var(--primary-rose-dark)' }}>
                  <Star size={14} color="var(--primary-rose)" fill="var(--primary-rose)" /> Rated Dishes
                </div>
              </div>
              <div className="metric-card" style={{ animationDelay: '60ms' }}>
                <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--primary-berry)', fontFamily: 'Playfair Display, serif' }}>
                  {analytics.favorites_count}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '13px', fontWeight: 600, color: 'var(--primary-rose-dark)' }}>
                  <Heart size={14} color="var(--primary-rose)" fill="var(--primary-rose)" /> Saved Favorites
                </div>
              </div>
              <div className="metric-card" style={{ animationDelay: '120ms' }}>
                <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--primary-berry)', fontFamily: 'Playfair Display, serif' }}>
                  {analytics.history_count}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '13px', fontWeight: 600, color: 'var(--primary-rose-dark)' }}>
                  <ChefHat size={14} color="var(--primary-rose)" /> Meals Cooked
                </div>
              </div>
              <div className="metric-card" style={{ animationDelay: '180ms' }}>
                <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--primary-berry)', fontFamily: 'Playfair Display, serif' }}>
                  {analytics.avg_user_rating ? `${analytics.avg_user_rating} / 5` : 'N/A'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '13px', fontWeight: 600, color: 'var(--primary-rose-dark)' }}>
                  <Sparkles size={14} color="var(--primary-rose)" /> Your Avg Score
                </div>
              </div>
            </div>

            <div className="analytics-charts-grid">
              <div className="panel-card">
                <h3 style={{ fontFamily: 'Playfair Display, serif', fontSize: '18px', color: 'var(--primary-berry)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Globe size={18} color="var(--primary-rose)" /> Favorite Cuisines Breakdown
                </h3>
                {Object.keys(analytics.cuisine_distribution || {}).length > 0 ? (
                  <CuisineDonutChart distribution={analytics.cuisine_distribution} />
                ) : (
                  <div style={{ color: 'var(--primary-rose-dark)', fontStyle: 'italic' }}>Rate or favorite recipes to view your cuisine breakdown.</div>
                )}
              </div>

              <div className="panel-card">
                <h3 style={{ fontFamily: 'Playfair Display, serif', fontSize: '18px', color: 'var(--primary-berry)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Star size={18} color="var(--primary-rose)" /> Rating Distribution
                </h3>
                {analytics.rated_count > 0 ? (
                  <div>
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = analytics.rating_distribution?.[star] || 0;
                      const maxCount = Math.max(1, ...Object.values(analytics.rating_distribution || { 5: 1 }));
                      const pct = Math.round((count / maxCount) * 100);
                      return (
                        <div key={star} className="bar-row">
                          <div className="bar-label-row">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              {star} <Star size={12} fill="#f59e0b" color="#f59e0b" />
                            </span>
                            <span>{count} {count === 1 ? 'dish' : 'dishes'}</span>
                          </div>
                          <div className="bar-track">
                            <div className="bar-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ color: 'var(--primary-rose-dark)', fontStyle: 'italic' }}>Rate recipes to see your personal rating curve.</div>
                )}
              </div>
            </div>

            <div className="panel-card" style={{ marginBottom: '28px' }}>
              <h3 style={{ fontFamily: 'Playfair Display, serif', fontSize: '18px', color: 'var(--primary-berry)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Award size={18} color="var(--primary-rose)" /> Top Loved Ingredients
              </h3>
              {Object.keys(analytics.top_ingredients || {}).length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {Object.entries(analytics.top_ingredients).map(([ing, count]) => (
                    <span key={ing} className="chic-pill">
                      {ing} <b style={{ color: 'var(--primary-rose)' }}>({count})</b>
                    </span>
                  ))}
                </div>
              ) : (
                <div style={{ color: 'var(--primary-rose-dark)', fontStyle: 'italic' }}>Favorite recipes to analyze your most loved ingredients.</div>
              )}
            </div>

            {history.length > 0 && (
              <div className="panel-card">
                <h3 style={{ fontFamily: 'Playfair Display, serif', fontSize: '18px', color: 'var(--primary-berry)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <BookOpen size={18} color="var(--primary-rose)" /> Cooking Diary Logs
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {history.map((h) => (
                    <div
                      key={h.id}
                      onClick={() => openRecipeById(h.recipe_id)}
                      className="meal-slot-clickable"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '10px 14px',
                        background: 'var(--soft-bg)',
                        borderRadius: '12px',
                        border: '1px solid var(--border-medium)',
                        transition: 'transform 0.15s ease'
                      }}
                    >
                      <div>
                        <b>{h.recipe_name}</b> <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>({h.servings} servings)</span>
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--primary-rose-dark)', fontWeight: 600 }}>{h.cooked_date}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PAGE 6: SETTINGS */}
        {activeTab === 'settings' && (
          <div key="tab-settings" className="tab-panel-enter" style={{ maxWidth: '680px' }}>
            <h2 style={{ fontFamily: 'Playfair Display, serif', fontSize: '26px', color: 'var(--primary-berry)', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Settings size={24} color="var(--primary-rose)" /> Settings & Taste Configuration
            </h2>

            <form onSubmit={handleSaveProfile} className="panel-card" style={{ padding: '28px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--primary-berry)', marginBottom: '6px' }}>
                  Dietary Preference
                </label>
                <select
                  className="select-box"
                  value={profile.diet}
                  onChange={(e) => setProfile({ ...profile, diet: e.target.value })}
                >
                  <option value="Vegetarian">Vegetarian</option>
                  <option value="Vegan">Vegan</option>
                  <option value="Non-Vegetarian">Non-Vegetarian</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--primary-berry)', marginBottom: '8px' }}>
                  Preferred Cuisines (Taste Muse Palette)
                </label>
                <div className="filter-pill-group">
                  {AVAILABLE_CUISINES.map((c) => {
                    const isSelected = (profile.preferred_cuisines || []).includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        className={`filter-pill ${isSelected ? 'active' : ''}`}
                        onClick={() => togglePreferredCuisine(c)}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--primary-berry)', marginBottom: '6px' }}>
                  Max Weekday Prep Time: <b>{profile.max_weekday_minutes} min</b>
                </label>
                <input
                  type="range"
                  min="15"
                  max="60"
                  step="5"
                  value={profile.max_weekday_minutes}
                  onChange={(e) => setProfile({ ...profile, max_weekday_minutes: Number(e.target.value) })}
                  style={{ width: '100%', accentColor: 'var(--primary-rose)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--primary-berry)', marginBottom: '6px' }}>
                  Max Weekend Prep Time: <b>{profile.max_weekend_minutes} min</b>
                </label>
                <input
                  type="range"
                  min="30"
                  max="120"
                  step="10"
                  value={profile.max_weekend_minutes}
                  onChange={(e) => setProfile({ ...profile, max_weekend_minutes: Number(e.target.value) })}
                  style={{ width: '100%', accentColor: 'var(--primary-rose)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--primary-berry)', marginBottom: '6px' }}>
                  Max Calories per Dish (Optional)
                </label>
                <input
                  type="number"
                  min="100"
                  max="2000"
                  step="50"
                  className="input-text"
                  placeholder="Leave blank for no calorie cap (e.g. 500)"
                  value={profile.calorie_limit ?? ''}
                  onChange={(e) => setProfile({ ...profile, calorie_limit: e.target.value })}
                />
              </div>

              {/* Excluded Ingredients / Allergies */}
              <div>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--primary-berry)', marginBottom: '6px' }}>
                  Ingredients to Exclude / Allergies / Dislikes:
                </label>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  <input
                    type="text"
                    className="input-text"
                    placeholder="e.g. peanuts, cilantro, eggplant"
                    value={excludedInput}
                    onChange={(e) => setExcludedInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addExcludedIngredient(); } }}
                  />
                  <button type="button" className="btn-secondary" onClick={addExcludedIngredient}>
                    Add
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {(profile.excluded_ingredients || []).map((ing) => (
                    <span key={ing} className="chip chip-missing" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      {ing}
                      <button type="button" onClick={() => removeExcludedIngredient(ing)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#991b1b', padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  {(!profile.excluded_ingredients || profile.excluded_ingredients.length === 0) && (
                    <span style={{ fontSize: '12px', color: '#9ca3af', fontStyle: 'italic' }}>None excluded. Recipes will include all ingredients.</span>
                  )}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--primary-berry)', marginBottom: '6px' }}>
                  Visual Theme Palate
                </label>
                <select
                  className="select-box"
                  value={theme}
                  onChange={(e) => { setTheme(e.target.value); setProfile({ ...profile, theme: e.target.value }); }}
                >
                  <option value="blush">Blush Rose & Gold (Signature Aesthetic)</option>
                  <option value="cozy">Cozy Kitchen (Warm Amber & Terracotta)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--primary-berry)', marginBottom: '6px' }}>
                  Recommendation Model Mode
                </label>
                <select
                  className="select-box"
                  value={profile.embedding_model}
                  onChange={(e) => setProfile({ ...profile, embedding_model: e.target.value })}
                >
                  <option value="tfidf">TF-IDF Vectorizer (Fast, Lightweight, Default)</option>
                  <option value="sentence-transformers">Sentence-Transformers (Dense Semantic Embeddings)</option>
                </select>
              </div>

              <button type="submit" className="btn-primary" style={{ marginTop: '10px' }}>
                Save Preferences
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Detail Modal with Serving Scaler & Macro Distribution */}
      {selectedRecipe && (
        <RecipeDetailModal
          recipe={selectedRecipe}
          servings={recipeServings}
          onServingsChange={setRecipeServings}
          onStartCook={() => {
            const r = selectedRecipe;
            setSelectedRecipe(null);
            setCookModeRecipe(r);
          }}
          onQuickAddToPantry={handleQuickAddToPantry}
          onClose={() => setSelectedRecipe(null)}
        />
      )}

      {/* Hands-Free Cook Mode Focus View */}
      {cookModeRecipe && (
        <CookModeModal
          recipe={cookModeRecipe}
          initialServings={recipeServings}
          onLogCook={() => logCooking(cookModeRecipe)}
          onClose={() => setCookModeRecipe(null)}
        />
      )}
    </div>
  );
}
