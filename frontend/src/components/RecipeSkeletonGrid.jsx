import React from 'react';

export default function RecipeSkeletonGrid() {
  return (
    <div className="recipe-grid">
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <div key={n} className="skeleton-card" style={{ animationDelay: `${n * 50}ms` }}>
          <div className="skeleton-shimmer" style={{ height: '24px', width: '72%' }} />
          <div style={{ display: 'flex', gap: '8px' }}>
            <div className="skeleton-shimmer" style={{ height: '22px', width: '58px' }} />
            <div className="skeleton-shimmer" style={{ height: '22px', width: '54px' }} />
            <div className="skeleton-shimmer" style={{ height: '22px', width: '76px' }} />
          </div>
          <div className="skeleton-shimmer" style={{ height: '14px', width: '55%', marginTop: '4px' }} />
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
            <div className="skeleton-shimmer" style={{ height: '24px', width: '82px' }} />
            <div className="skeleton-shimmer" style={{ height: '24px', width: '96px' }} />
            <div className="skeleton-shimmer" style={{ height: '24px', width: '70px' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid #fff1f2' }}>
            <div className="skeleton-shimmer" style={{ height: '30px', width: '110px' }} />
            <div className="skeleton-shimmer" style={{ height: '30px', width: '90px' }} />
          </div>
        </div>
      ))}
    </div>
  );
}
