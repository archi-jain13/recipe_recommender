import React, { useState } from 'react';
import { Star } from 'lucide-react';

export default function StarRating({ value, onRate }) {
  const [hovered, setHovered] = useState(0);
  const active = hovered || Number(value) || 0;

  return (
    <div className="star-rating" title="Rate this dish (1-5 stars)">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          className="star-btn"
          onMouseEnter={() => setHovered(star)}
          onMouseLeave={() => setHovered(0)}
          onClick={(e) => {
            e.stopPropagation();
            onRate(star);
          }}
          aria-label={`Rate ${star} stars`}
        >
          <Star
            size={14}
            color={star <= active ? '#f59e0b' : '#d1d5db'}
            fill={star <= active ? '#f59e0b' : 'none'}
          />
        </button>
      ))}
    </div>
  );
}
