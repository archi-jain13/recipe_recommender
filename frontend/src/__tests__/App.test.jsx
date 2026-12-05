import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import RecipeCard from '../components/RecipeCard';
import RecipeDetailModal from '../components/RecipeDetailModal';
import { estimateMacros, scaleIngredientQuantity } from '../utils/nutrition';
import {
  computeLocalAnalyticsFallback,
  saveLocalFavorite,
  saveLocalHistoryEntry,
  saveLocalRating
} from '../utils/storage';

const sampleRecipe = {
  id: 'food-101',
  name: 'Creamy Tomato Pasta',
  match_percentage: 75,
  minutes: 25,
  cuisine: 'Italian',
  diet: 'Vegetarian',
  calories: 420,
  protein_g: 16,
  fat_g: 12,
  carbs_g: 60,
  matched_ingredients: ['tomato', 'garlic'],
  missing_ingredients: ['cashews', 'basil'],
  ingredients_raw: ['2 cups tomato', '3 cloves garlic', '1/2 cup cashews', '4 leaves basil'],
  steps: ['Boil pasta for 10 minutes.', 'Simmer sauce and toss.'],
  is_favorite: false,
  user_rating: 0
};

describe('Nutrition utilities', () => {
  it('uses real recipe macros when present instead of hardcoded fallback', () => {
    const m = estimateMacros(sampleRecipe);
    expect(m.isMeasured).toBe(true);
    expect(m.proteinG).toBe(16);
    expect(m.fatG).toBe(12);
    expect(m.carbsG).toBe(60);
    expect(m.totalCals).toBe(420);
  });

  it('scales ingredient fractions accurately', () => {
    expect(scaleIngredientQuantity('1/2 cup cashews', 2)).toBe('1 cup cashews');
    expect(scaleIngredientQuantity('1 1/2 tsp salt', 2)).toBe('3 tsp salt');
    expect(scaleIngredientQuantity('2 cups tomato', 1.5)).toBe('3 cups tomato');
  });
});

describe('RecipeCard interactions', () => {
  it('triggers quick add to pantry when clicking a missing ingredient chip', () => {
    const onQuickAdd = vi.fn();
    const onRate = vi.fn();
    render(
      <RecipeCard
        recipe={sampleRecipe}
        onView={vi.fn()}
        onStartCook={vi.fn()}
        onToggleFavorite={vi.fn()}
        onLogCook={vi.fn()}
        onRate={onRate}
        onAddMissing={vi.fn()}
        onQuickAddToPantry={onQuickAdd}
      />
    );

    const cashewsBtn = screen.getByRole('button', { name: /cashews/i });
    fireEvent.click(cashewsBtn);
    expect(onQuickAdd).toHaveBeenCalledWith('cashews', 'food-101');

    const fourStarBtn = screen.getByLabelText('Rate 4 stars');
    fireEvent.click(fourStarBtn);
    expect(onRate).toHaveBeenCalledWith(4);
  });
});

describe('RecipeDetailModal scaling', () => {
  it('allows incrementing servings and moving missing items to available', () => {
    const onServingsChange = vi.fn();
    const onQuickAdd = vi.fn();
    render(
      <RecipeDetailModal
        recipe={sampleRecipe}
        servings={2}
        onServingsChange={onServingsChange}
        onStartCook={vi.fn()}
        onQuickAddToPantry={onQuickAdd}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('420 kcal')).toBeInTheDocument();
    fireEvent.click(screen.getByText('+'));
    expect(onServingsChange).toHaveBeenCalledWith(3);

    const moveButtons = screen.getAllByRole('button', { name: /Move to Available/i });
    expect(moveButtons.length).toBeGreaterThan(0);
    fireEvent.click(moveButtons[0]);
    expect(onQuickAdd).toHaveBeenCalled();
  });
});

describe('Local taste diary persistence', () => {
  it('persists ratings, favorites, and cooking history across resets', () => {
    window.localStorage.clear();
    saveLocalRating('food-101', 'Creamy Tomato Pasta', 5);
    saveLocalRating('food-102', 'Paneer Tikka', 4);
    saveLocalFavorite(sampleRecipe, true);
    saveLocalHistoryEntry({ recipe_id: 'food-101', recipe_name: 'Creamy Tomato Pasta', servings: 2 });

    const summary = computeLocalAnalyticsFallback();
    expect(summary.rated_count).toBe(2);
    expect(summary.favorites_count).toBe(1);
    expect(summary.history_count).toBe(1);
    expect(summary.avg_user_rating).toBe(4.5);

    // Unfavoriting updates persisted favorites cleanly
    saveLocalFavorite(sampleRecipe, false);
    expect(computeLocalAnalyticsFallback().favorites_count).toBe(0);
  });
});
