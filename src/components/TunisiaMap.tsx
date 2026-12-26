import React, { useState } from 'react';
import { GovernorateInfo, Language } from '../types';

interface TunisiaMapProps {
  governorates: GovernorateInfo[];
  selectedId: string;
  recipeCounts: Record<string, number>;
  language: Language;
  onSelect: (govId: string) => void;
}

/**
 * Interactive offline-capable SVG map of Tunisia displaying all 24 governorates.
 * Styled strictly in DARNA CHEF's emerald, royal green, gold, and warm cream palette.
 */
export const TunisiaMap: React.FC<TunisiaMapProps> = ({
  governorates,
  selectedId,
  recipeCounts,
  language,
  onSelect,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const activeGov = governorates.find((g) => g.id === (hoveredId || selectedId)) || governorates[0];

  return (
    <div className="relative flex flex-col items-center justify-center rounded-3xl bg-[#0A3D2E] border border-[#DFB968]/30 p-4 sm:p-6 overflow-hidden">
      {/* Subtle Mediterranean compass watermark */}
      <div className="absolute top-3 start-4 text-[11px] font-medium text-[#DFB968]/80 pointer-events-none select-none">
        {language === 'tn' ? 'البحر الأبيض المتوسط' : language === 'fr' ? 'Mer Méditerranée' : 'Mediterranean Sea'}
      </div>

      <svg
        viewBox="0 0 320 520"
        role="img"
        aria-label={language === 'tn' ? 'خريطة تونس التفاعلية لـ 24 ولاية' : language === 'fr' ? 'Carte interactive des 24 gouvernorats de Tunisie' : 'Interactive map of Tunisia 24 governorates'}
        className="w-full max-w-[300px] sm:max-w-[340px] h-auto select-none"
      >
        <defs>
          <linearGradient id="tnLandGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14694F" />
            <stop offset="60%" stopColor="#115E46" />
            <stop offset="100%" stopColor="#0D4B38" />
          </linearGradient>
        </defs>

        {/* Tunisia Mainland Silhouette (North coast -> Cap Bon -> Sahel -> Gulf of Gabes -> Sahara tip -> Algerian border) */}
        <path
          d="M 102,42 L 136,24 L 166,24 L 188,36 L 198,62 L 214,68 L 248,74 L 258,92 L 246,112 L 222,118 L 218,144 L 232,162 L 252,174 L 260,196 L 246,214 L 230,236 L 228,256 L 214,274 L 196,294 L 184,316 L 192,334 L 218,348 L 246,356 L 262,374 L 248,402 L 232,424 L 208,448 L 192,482 L 172,506 L 154,484 L 122,438 L 96,398 L 66,356 L 34,326 L 34,296 L 62,272 L 72,240 L 66,204 L 68,162 L 60,126 L 66,94 L 84,66 Z"
          fill="url(#tnLandGrad)"
          stroke="#DFB968"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Kerkennah Islands (Sfax) */}
        <ellipse
          cx="248"
          cy="244"
          rx="10"
          ry="4.5"
          transform="rotate(-32 248 244)"
          fill="#14694F"
          stroke="#DFB968"
          strokeWidth="1.2"
          onClick={() => onSelect('sfax')}
          className="cursor-pointer hover:fill-[#C6973B]/50 transition-colors"
        />

        {/* Djerba Island (Médenine) */}
        <path
          d="M 218,334 C 228,326 242,330 240,340 C 238,348 222,350 216,342 Z"
          fill={selectedId === 'medenine' ? '#DFB968' : '#14694F'}
          stroke="#DFB968"
          strokeWidth="1.4"
          onClick={() => onSelect('medenine')}
          className="cursor-pointer hover:fill-[#C6973B]/60 transition-colors"
        />

        {/* Subtle regional latitude dividers */}
        <line x1="68" y1="138" x2="218" y2="138" stroke="#FAF7F0" strokeOpacity="0.1" strokeDasharray="4 4" />
        <line x1="72" y1="244" x2="232" y2="244" stroke="#FAF7F0" strokeOpacity="0.1" strokeDasharray="4 4" />
        <line x1="56" y1="324" x2="216" y2="324" stroke="#FAF7F0" strokeOpacity="0.1" strokeDasharray="4 4" />

        {/* All 24 Governorate Interactive Markers */}
        {governorates.map((gov) => {
          const isSelected = gov.id === selectedId;
          const isHovered = gov.id === hoveredId;
          const r = isSelected ? 7.5 : isHovered ? 6.5 : 4.8;
          return (
            <g
              key={gov.id}
              onClick={() => onSelect(gov.id)}
              onMouseEnter={() => setHoveredId(gov.id)}
              onMouseLeave={() => setHoveredId(null)}
              role="button"
              tabIndex={0}
              aria-label={gov.name[language]}
              aria-pressed={isSelected}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(gov.id);
                }
              }}
              className="cursor-pointer outline-none"
            >
              {/* Generous invisible hit area for touch accessibility */}
              <circle cx={gov.mapX} cy={gov.mapY} r={12} fill="transparent" />

              {isSelected && (
                <circle
                  cx={gov.mapX}
                  cy={gov.mapY}
                  r={12}
                  fill="#DFB968"
                  fillOpacity={0.28}
                  stroke="#DFB968"
                  strokeWidth={1.2}
                />
              )}
              <circle
                cx={gov.mapX}
                cy={gov.mapY}
                r={r}
                fill={isSelected ? '#DFB968' : isHovered ? '#FAF7F0' : '#FAF7F0'}
                stroke="#0A3D2E"
                strokeWidth={isSelected ? 2 : 1.5}
              />
            </g>
          );
        })}

        {/* Dynamic floating label for selected/hovered governorate */}
        {activeGov && (
          <g pointerEvents="none">
            <rect
              x={Math.min(Math.max(activeGov.mapX - 48, 8), 216)}
              y={Math.max(activeGov.mapY - 34, 8)}
              width={96}
              height={22}
              rx={11}
              fill="#FAF7F0"
              stroke="#C6973B"
              strokeWidth={1}
            />
            <text
              x={Math.min(Math.max(activeGov.mapX, 56), 264)}
              y={Math.max(activeGov.mapY - 19, 23)}
              textAnchor="middle"
              fill="#0A3D2E"
              fontSize="11"
              fontWeight="700"
            >
              {activeGov.name[language]}
            </text>
          </g>
        )}
      </svg>

      {/* Active governorate quick caption inside map frame */}
      {activeGov && (
        <div className="mt-2 w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#06291F]/65 border border-[#DFB968]/20 text-xs text-[#FAF7F0]">
          <span className="font-display font-bold text-[#DFB968] truncate">
            {activeGov.name[language]}
          </span>
          <span className="tabular-nums text-[#FAF7F0]/85 shrink-0">
            {recipeCounts[activeGov.id] || 0}{' '}
            {language === 'tn' ? 'وصفات' : language === 'fr' ? 'recettes' : 'recipes'}
          </span>
        </div>
      )}
    </div>
  );
};
