import React from 'react';
import { DONUT_COLORS } from '../utils/nutrition';

export default function CuisineDonutChart({ distribution }) {
  const entries = Object.entries(distribution || {});
  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  if (total === 0) return null;

  const size = 148;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const segments = entries.reduce((acc, [cuisine, count], idx) => {
    const dash = (count / total) * circumference;
    const prevOffset = acc.length > 0 ? acc[acc.length - 1].nextOffset : 0;
    acc.push({
      cuisine,
      count,
      dash,
      offset: prevOffset,
      nextOffset: prevOffset + dash,
      color: DONUT_COLORS[idx % DONUT_COLORS.length]
    });
    return acc;
  }, []);

  return (
    <div className="donut-wrap">
      <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
          {segments.map((seg) => (
            <circle
              key={seg.cuisine}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={seg.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${seg.dash} ${circumference - seg.dash}`}
              strokeDashoffset={-seg.offset}
              style={{ transition: 'stroke-dasharray 0.5s ease' }}
            />
          ))}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none'
          }}
        >
          <span style={{ fontFamily: 'Playfair Display, serif', fontSize: '20px', fontWeight: 700, color: 'var(--primary-berry)' }}>
            {total}
          </span>
          <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Dishes
          </span>
        </div>
      </div>

      <div className="donut-legend">
        {segments.map((seg) => (
          <div key={seg.cuisine} className="donut-legend-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  background: seg.color,
                  display: 'inline-block'
                }}
              />
              <span style={{ fontWeight: 600, color: 'var(--heading-deep)' }}>{seg.cuisine}</span>
            </div>
            <span style={{ fontWeight: 700, color: 'var(--primary-rose-dark)' }}>
              {seg.count} ({Math.round((seg.count / total) * 100)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
