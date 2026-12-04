import React, { useState } from 'react';
import {
  Sparkles,
  Clock,
  Globe,
  Check,
  Plus,
  Heart,
  ChefHat,
  Play,
  ShoppingBag
} from 'lucide-react';
import StarRating from './StarRating';
import { CULINARY_SUBSTITUTIONS, estimateMacros, getDietBadgeClass } from '../utils/nutrition';

export default function RecipeCard({
  recipe,
  index = 0,
  onView,
  onStartCook,
  onToggleFavorite,
  onLogCook,
  onRate,
  onAddMissing,
  onQuickAddToPantry
}) {
  const matched = recipe.matched_ingredients || [];
  const missing = recipe.missing_ingredients || [];
  const macros = estimateMacros(recipe);
  const [showAllMissing, setShowAllMissing] = useState(false);
  const [showAllMatched, setShowAllMatched] = useState(false);
  const [favPopping, setFavPopping] = useState(false);

  const displayedMatched = showAllMatched ? matched : matched.slice(0, 4);
  const displayedMissing = showAllMissing ? missing : missing.slice(0, 3);

  return (
    <div className="recipe-card" style={{ animationDelay: `${Math.min(index, 12) * 40}ms` }}>
      <div className="recipe-card-title">{recipe.name}</div>

      <div className="badge-row">
        <span className="chic-badge badge-match"><Sparkles size={11} style={{ display: 'inline', marginRight: '3px' }} /> {recipe.match_percentage}%</span>
        <span className="chic-badge badge-time"><Clock size={11} style={{ display: 'inline', marginRight: '3px' }} /> {recipe.minutes}m</span>
        <span className="chic-badge badge-cuisine"><Globe size={11} style={{ display: 'inline', marginRight: '3px' }} /> {recipe.cuisine}</span>
        <span className={`chic-badge ${getDietBadgeClass(recipe.diet)}`}>{recipe.diet}</span>
      </div>

      {/* Mini Macro Bar */}
      <div style={{ margin: '4px 0 10px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)' }}>
          <span><b>{macros.totalCals}</b> kcal</span>
          <span>C: {macros.carbsG}g | P: {macros.proteinG}g | F: {macros.fatG}g</span>
        </div>
        <div
          className="macro-bar"
          style={{ height: '5px', marginTop: '4px' }}
          title={`Carbs ${macros.carbPct}% | Protein ${macros.proteinPct}% | Fat ${macros.fatPct}%`}
        >
          <div className="macro-bar-carb" style={{ width: `${macros.carbPct}%` }} />
          <div className="macro-bar-protein" style={{ width: `${macros.proteinPct}%` }} />
          <div className="macro-bar-fat" style={{ width: `${macros.fatPct}%` }} />
        </div>
      </div>

      {/* Chips */}
      <div style={{ flex: 1, marginBottom: '14px' }}>
        {matched.length > 0 && (
          <div style={{ marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>In Pantry:</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px', marginTop: '3px' }}>
              {displayedMatched.map((m, idx) => (
                <span key={idx} className="chip chip-matched" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <Check size={11} /> {m}
                </span>
              ))}
              {matched.length > 4 && (
                <button
                  type="button"
                  className="chip-toggle-btn chip-toggle-matched"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllMatched(!showAllMatched);
                  }}
                >
                  {showAllMatched ? 'Show less' : `+${matched.length - 4} more`}
                </button>
              )}
            </div>
          </div>
        )}

        {missing.length > 0 && (
          <div>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#9f1239', textTransform: 'uppercase' }}>
              Missing (Click if you have):
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px', marginTop: '3px' }}>
              {displayedMissing.map((m, idx) => {
                const sub = CULINARY_SUBSTITUTIONS[m.toLowerCase()];
                return (
                  <button
                    key={idx}
                    type="button"
                    className="chip chip-missing clickable-chip"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onQuickAddToPantry) onQuickAddToPantry(m, recipe.id);
                    }}
                    title={sub ? `Have ${m}? Click to move to Available (Sub available: ${sub})` : `Have ${m}? Click to move to Available`}
                  >
                    <Plus size={11} color="#be123c" style={{ marginRight: '2px' }} />
                    <span>{m}</span>
                    {sub && <Sparkles size={11} color="#d97706" style={{ marginLeft: '4px' }} />}
                  </button>
                );
              })}
              {missing.length > 3 && (
                <button
                  type="button"
                  className="chip-toggle-btn chip-toggle-missing"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllMissing(!showAllMissing);
                  }}
                >
                  {showAllMissing ? 'Show less' : `+${missing.length - 3} more`}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Actions */}
      <div style={{ borderTop: '1px solid var(--border-soft)', paddingTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            className={favPopping ? 'heart-animate' : ''}
            onClick={() => {
              setFavPopping(true);
              setTimeout(() => setFavPopping(false), 400);
              onToggleFavorite();
            }}
            style={{
              border: 'none',
              background: recipe.is_favorite ? 'var(--blush-bg)' : 'var(--soft-bg)',
              color: recipe.is_favorite ? 'var(--primary-rose)' : '#9ca3af',
              borderRadius: '10px',
              padding: '6px 8px',
              cursor: 'pointer',
              transition: 'transform 0.2s ease, background-color 0.2s ease, color 0.2s ease'
            }}
            title={recipe.is_favorite ? 'Remove Favorite' : 'Add Favorite'}
          >
            <Heart size={16} fill={recipe.is_favorite ? 'var(--primary-rose)' : 'none'} />
          </button>
          <button
            onClick={onLogCook}
            title="Log Cooked Today"
            style={{ border: 'none', background: 'var(--soft-bg)', color: 'var(--primary-rose-dark)', borderRadius: '10px', padding: '6px 8px', cursor: 'pointer' }}
          >
            <ChefHat size={16} />
          </button>
          <button
            onClick={onStartCook}
            title="Start Hands-Free Cook Mode"
            style={{ border: 'none', background: 'var(--soft-bg)', color: 'var(--primary-rose)', borderRadius: '10px', padding: '6px 8px', cursor: 'pointer' }}
          >
            <Play size={16} fill="var(--primary-rose)" />
          </button>
          {missing.length > 0 && (
            <button
              onClick={onAddMissing}
              title="Add missing to shopping list"
              style={{ border: 'none', background: 'var(--soft-bg)', color: 'var(--primary-rose-dark)', borderRadius: '10px', padding: '6px 8px', cursor: 'pointer' }}
            >
              <ShoppingBag size={16} />
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <StarRating value={recipe.user_rating} onRate={onRate} />
          <button className="btn-secondary" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={onView}>
            Recipe
          </button>
        </div>
      </div>
    </div>
  );
}
