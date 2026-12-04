// Smart Culinary Substitutions Engine
export const CULINARY_SUBSTITUTIONS = {
  'buttermilk': '1 cup milk + 1 tbsp lemon juice or white vinegar (let sit 5 min)',
  'heavy cream': '3/4 cup milk + 1/3 cup melted butter, or soaked blended cashews',
  'sour cream': 'Plain Greek yogurt or hung curd with a dash of lemon juice',
  'paneer': 'Extra-firm pressed tofu or pressed ricotta salata',
  'tofu': 'Paneer, tempeh, or firm chickpea flour fudge (shan tofu)',
  'butter': 'Ghee, coconut oil, or extra virgin olive oil',
  'ghee': 'Clarified butter or warm coconut oil',
  'garam masala': '1 part cumin + 1 part coriander + 1/2 part cardamom & cinnamon',
  'curry leaf': 'Kaffir lime leaf or bay leaf with fresh lime zest',
  'parmesan cheese': 'Nutritional yeast or grated pecorino / sharp white cheddar',
  'olive oil': 'Avocado oil or neutral sunflower oil with a dash of lemon',
  'soy sauce': 'Tamari or coconut aminos',
  'coconut milk': 'Cashew milk or heavy cream with a drop of coconut extract',
  'egg': '1 tbsp flaxseed meal + 3 tbsp water (flax egg) or 1/4 cup unsweetened applesauce',
  'brown sugar': 'White sugar + 1 tsp molasses or pure maple syrup',
  'tomato': 'Canned whole peeled tomatoes or 2 tbsp tomato paste + 1/4 cup water',
  'garlic': '1/8 tsp garlic powder per clove or minced shallots',
  'ginger': '1/4 tsp ground dried ginger or fresh galangal'
};

export const PANTRY_CATEGORIES = [
  'Produce',
  'Dairy & Eggs',
  'Spices & Seasoning',
  'Grains & Pulses',
  'Pantry Staples'
];

export const AVAILABLE_CUISINES = [
  'North Indian',
  'South Indian',
  'Continental',
  'Italian',
  'Asian',
  'Mexican',
  'Mediterranean'
];

export const DONUT_COLORS = ['#f43f5e', '#fb7185', '#f59e0b', '#a855f7', '#06b6d4', '#10b981', '#ec4899'];

// Web Audio API synthesized culinary chime
export function playTimerChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.setValueAtTime(880.0, ctx.currentTime + 0.18); // A5
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.2);
  } catch {
    // Audio chime is best-effort only
  }
}

// Dynamically scale quantities inside ingredient strings in a single pass
export function scaleIngredientQuantity(rawString, factor) {
  if (factor === 1 || !rawString || typeof rawString !== 'string') return rawString;

  const formatNum = (val) => {
    const rounded = Math.round(val * 100) / 100;
    return Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(1).replace(/\.0$/, '');
  };

  return rawString.replace(
    /\b(\d+)\s+(\d+)\/(\d+)\b|\b(\d+)\/(\d+)\b|\b(\d+(?:\.\d+)?)\b/g,
    (match, w, mn, md, fn, fd, plain) => {
      if (w !== undefined) {
        const val = (parseFloat(w) + parseFloat(mn) / parseFloat(md)) * factor;
        return formatNum(val);
      }
      if (fn !== undefined) {
        const val = (parseFloat(fn) / parseFloat(fd)) * factor;
        return formatNum(val);
      }
      if (plain !== undefined) {
        return formatNum(parseFloat(plain) * factor);
      }
      return match;
    }
  );
}

/**
 * Extracts real macro grams from dataset fields (`protein_g`, `fat_g`, `carbs_g`)
 * when available, falling back cleanly to calorie-ratio estimates.
 */
export function estimateMacros(recipeOrCalories) {
  const isObj = recipeOrCalories && typeof recipeOrCalories === 'object';
  const rawCals = isObj ? recipeOrCalories.calories : recipeOrCalories;
  const cals = rawCals && rawCals > 0 ? Number(rawCals) : 350;

  const hasReal =
    isObj &&
    (Number(recipeOrCalories.protein_g) > 0 ||
      Number(recipeOrCalories.fat_g) > 0 ||
      Number(recipeOrCalories.carbs_g) > 0);

  const proteinG = hasReal ? Math.round(Number(recipeOrCalories.protein_g) || 0) : Math.round((cals * 0.2) / 4);
  const fatG = hasReal ? Math.round(Number(recipeOrCalories.fat_g) || 0) : Math.round((cals * 0.3) / 9);
  const carbsG = hasReal ? Math.round(Number(recipeOrCalories.carbs_g) || 0) : Math.round((cals * 0.5) / 4);

  const macroKcal = Math.max(1, carbsG * 4 + proteinG * 4 + fatG * 9);
  const carbPct = Math.round(((carbsG * 4) / macroKcal) * 100);
  const proteinPct = Math.round(((proteinG * 4) / macroKcal) * 100);
  const fatPct = Math.max(0, 100 - carbPct - proteinPct);

  return {
    proteinG,
    fatG,
    carbsG,
    totalCals: Math.round(cals),
    carbPct,
    proteinPct,
    fatPct,
    isMeasured: Boolean(hasReal)
  };
}

export function getDietBadgeClass(diet) {
  const d = (diet || '').toLowerCase();
  if (d.includes('non-veg') || d.includes('non veg')) return 'badge-diet-nonveg';
  if (d.includes('vegan')) return 'badge-diet-vegan';
  return 'badge-diet-veg';
}
