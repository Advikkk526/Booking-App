import React, { useState } from 'react';
import type { ListingCategory } from '../../packages/shared/types.ts';

interface ListingVisualProps {
  src: string | null;
  alt: string;
  category: ListingCategory;
  className?: string;
}

export const ListingVisual: React.FC<ListingVisualProps> = ({ src, alt, category, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`w-full h-full relative overflow-hidden bg-[#182220] text-white flex flex-col justify-between p-5 ${className}`}
      role="img"
      aria-label={alt}
    >
      <svg
        viewBox="0 0 400 300"
        className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <pattern id="acousticGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#9FC4BC" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="400" height="300" fill="url(#acousticGrid)" />
        {[80, 108, 136, 164, 192, 220, 248, 276, 304, 332].map((x, idx) => {
          const heights = [48, 86, 130, 74, 152, 112, 138, 66, 94, 52];
          const h = heights[idx] || 60;
          return (
            <rect
              key={x}
              x={x}
              y={150 - h / 2}
              width="12"
              height={h}
              rx="6"
              fill="#D4E8E3"
            />
          );
        })}
      </svg>
      <span className="relative text-xs tracking-wide text-[#CFE3DF]">{category}</span>
      <span className="relative font-display text-lg font-semibold leading-snug text-white max-w-[220px]">
        {alt}
      </span>
    </div>
  );
};
