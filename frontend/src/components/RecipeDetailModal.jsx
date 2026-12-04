import React from 'react';
import { X, Sparkles, Clock, Globe, Play, Flame, Check, Plus } from 'lucide-react';
import {
  CULINARY_SUBSTITUTIONS,
  estimateMacros,
  getDietBadgeClass,
  scaleIngredientQuantity
} from '../utils/nutrition';

export default function RecipeDetailModal({
  recipe,
  servings,
  onServingsChange,
  onStartCook,
  onQuickAddToPantry,
  onClose
}) {
  const macros = estimateMacros(recipe);
  const factor = servings / 2;
  const ingredients = recipe.ingredients_raw || recipe.ingredients || [];
  const missingList = recipe.missing_ingredients || [];
  const matchedList = recipe.matched_ingredients || [];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '720px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
          <div>
            <h2 style={{ fontFamily: 'Playfair Display, serif', fontSize: '24px', color: 'var(--heading-deep)', margin: 0 }}>
              {recipe.name}
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{ border: 'none', background: 'var(--blush-bg)', color: 'var(--primary-berry)', padding: '6px', borderRadius: '12px', cursor: 'pointer' }}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <div className="badge-row">
            <span className="chic-badge badge-match"><Sparkles size={12} style={{ marginRight: '4px' }} /> {recipe.match_percentage}% Match</span>
            <span className="chic-badge badge-time"><Clock size={12} style={{ marginRight: '4px' }} /> {recipe.minutes} mins</span>
            <span className="chic-badge badge-cuisine"><Globe size={12} style={{ marginRight: '4px' }} /> {recipe.cuisine}</span>
            <span className={`chic-badge ${getDietBadgeClass(recipe.diet)}`}>{recipe.diet}</span>
          </div>

          <button className="btn-primary" onClick={onStartCook} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Play size={15} fill="#ffffff" /> Hands-Free Cook Mode
          </button>
        </div>

        {/* Serving Size Scaler & Nutrition Macros */}
        <div style={{ background: 'var(--soft-bg)', border: '1px solid var(--border-medium)', borderRadius: '16px', padding: '14px 18px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--primary-berry)' }}>Serving Size:</span>
              <button className="stepper-btn" onClick={() => onServingsChange(Math.max(1, servings - 1))}>-</button>
              <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--heading-deep)', minWidth: '30px', textAlign: 'center' }}>{servings}</span>
              <button className="stepper-btn" onClick={() => onServingsChange(Math.min(12, servings + 1))}>+</button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '12px', fontWeight: 600, flexWrap: 'wrap' }}>
              <span style={{ color: 'var(--primary-rose-dark)' }}><Flame size={13} style={{ display: 'inline', marginRight: '2px' }} /> {Math.round(macros.totalCals * factor)} kcal</span>
              <span style={{ color: '#0284c7' }}>Carbs: {Math.round(macros.carbsG * factor)}g</span>
              <span style={{ color: '#be123c' }}>Protein: {Math.round(macros.proteinG * factor)}g</span>
              <span style={{ color: '#d97706' }}>Fat: {Math.round(macros.fatG * factor)}g</span>
            </div>
          </div>
          <div
            className="macro-bar"
            title={`Macro Split: ${macros.carbPct}% Carbs | ${macros.proteinPct}% Protein | ${macros.fatPct}% Fat`}
          >
            <div className="macro-bar-carb" style={{ width: `${macros.carbPct}%` }} />
            <div className="macro-bar-protein" style={{ width: `${macros.proteinPct}%` }} />
            <div className="macro-bar-fat" style={{ width: `${macros.fatPct}%` }} />
          </div>
        </div>

        {/* Ingredients with Substitutions & Quick Add */}
        <div style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--primary-berry)', margin: 0 }}>Ingredients ({servings} servings)</h4>
            <span style={{ fontSize: '12px', color: 'var(--primary-berry)', fontStyle: 'italic' }}>Click any missing item to add to your pantry</span>
          </div>
          <ul style={{ paddingLeft: '0', listStyle: 'none', color: 'var(--text-main)', fontSize: '14px', lineHeight: 1.7, margin: 0 }}>
            {ingredients.map((ing, idx) => {
              const scaled = scaleIngredientQuantity(ing, factor);
              const lower = ing.toLowerCase();
              let subText = null;
              for (const [key, val] of Object.entries(CULINARY_SUBSTITUTIONS)) {
                if (lower.includes(key)) {
                  subText = val;
                  break;
                }
              }

              const isMatched = matchedList.some(
                (m) => lower.includes(m.toLowerCase()) || m.toLowerCase().includes(lower)
              );
              const matchingMissing = missingList.find(
                (m) => lower.includes(m.toLowerCase()) || m.toLowerCase().includes(lower)
              );

              return (
                <li
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 10px',
                    borderBottom: '1px solid var(--border-soft)',
                    borderRadius: '8px',
                    background: idx % 2 === 0 ? 'var(--soft-bg)' : '#ffffff',
                    marginBottom: '2px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                    <span style={{ fontWeight: 500 }}>{scaled}</span>
                    {subText && (
                      <span
                        title={`Culinary Substitute: ${subText}`}
                        style={{
                          fontSize: '11px',
                          background: '#fef3c7',
                          color: '#92400e',
                          border: '1px solid #fde68a',
                          padding: '1px 6px',
                          borderRadius: '6px',
                          cursor: 'help'
                        }}
                      >
                        Sub: {subText}
                      </span>
                    )}
                  </div>
                  <div>
                    {isMatched ? (
                      <span className="chip chip-matched" style={{ fontSize: '11px', padding: '2px 8px', margin: 0, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <Check size={11} /> In Pantry
                      </span>
                    ) : matchingMissing ? (
                      <button
                        type="button"
                        className="chip chip-missing clickable-chip"
                        style={{ fontSize: '11px', padding: '2px 8px', margin: 0 }}
                        onClick={() => onQuickAddToPantry && onQuickAddToPantry(matchingMissing, recipe.id)}
                        title={`Have ${matchingMissing}? Click to move to Available (In Pantry)`}
                      >
                        <Plus size={11} color="#be123c" /> Move to Available
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--primary-berry)', marginBottom: '8px' }}>Preparation Steps</h4>
          <ol style={{ paddingLeft: '20px', color: 'var(--text-main)', fontSize: '14px', lineHeight: 1.6 }}>
            {(recipe.steps || []).map((step, idx) => (
              <li key={idx} style={{ marginBottom: '8px' }}>{step}</li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
