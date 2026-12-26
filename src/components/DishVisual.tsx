import React from 'react';
import { Recipe } from '../types';

const themeStyles: Record<Recipe['visualTheme'], { bg: string; accent: string; plate: string; secondary: string }> = {
  couscous: { bg: 'from-[#0A3D2E] via-[#134E3C] to-[#2B593F]', accent: '#DFB968', plate: '#F5E7C4', secondary: '#C84B31' },
  lablabi: { bg: 'from-[#5A3219] via-[#7A441F] to-[#3B2314]', accent: '#F2C14E', plate: '#F7EFE1', secondary: '#C94A2A' },
  brik: { bg: 'from-[#6B4A1B] via-[#8F6524] to-[#2E3824]', accent: '#F5D076', plate: '#FAF2DF', secondary: '#3E6B48' },
  mloukhia: { bg: 'from-[#06261D] via-[#0F3D2E] to-[#1D4B34]', accent: '#DFB968', plate: '#18382B', secondary: '#C6973B' },
  ojja: { bg: 'from-[#7A251B] via-[#A03421] to-[#3B1E14]', accent: '#F5CB5C', plate: '#FAF3E6', secondary: '#3A7D44' },
  kafteji: { bg: 'from-[#4E5A28] via-[#6D6A2A] to-[#2B3D24]', accent: '#F0B44A', plate: '#FAF5E8', secondary: '#C84B31' },
  chakchouka: { bg: 'from-[#8C2F1E] via-[#B44126] to-[#3B241A]', accent: '#F2D379', plate: '#FAF2E4', secondary: '#4C7A34' },
  tajine: { bg: 'from-[#5B451B] via-[#806324] to-[#1E4032]', accent: '#F3D178', plate: '#F7ECCF', secondary: '#2E6E4E' },
  makrouna: { bg: 'from-[#7D241C] via-[#9E3122] to-[#30271E]', accent: '#EFC96E', plate: '#FAF3E6', secondary: '#2D6A4F' },
  mechouia: { bg: 'from-[#1F4A2F] via-[#346B40] to-[#6B3F22]', accent: '#DFB968', plate: '#F6F2E7', secondary: '#C84B31' },
  bsissa: { bg: 'from-[#5A3F1D] via-[#7A5628] to-[#2D2A1F]', accent: '#E7C26D', plate: '#F7EFE0', secondary: '#A96B33' },
  zlabia: { bg: 'from-[#6B4211] via-[#945D18] to-[#0E3B2C]', accent: '#F5CF6B', plate: '#FAF1DC', secondary: '#8E412E' },
  quinoa: { bg: 'from-[#124536] via-[#1C644C] to-[#2F5D46]', accent: '#E7C878', plate: '#F8F6EE', secondary: '#D97236' },
  lentil: { bg: 'from-[#8C481E] via-[#B05C25] to-[#2B3D2C]', accent: '#F5CE6D', plate: '#FAF2E1', secondary: '#4B7D3E' },
  smoothie: { bg: 'from-[#5A3D28] via-[#8A5D3B] to-[#0D3F2F]', accent: '#F0D08A', plate: '#F9F2E4', secondary: '#B67B43' },
  salad: { bg: 'from-[#134A33] via-[#1F6A4A] to-[#4A7039]', accent: '#EED180', plate: '#F8F6F0', secondary: '#D14938' },
};

interface DishVisualProps {
  theme: Recipe['visualTheme'];
  className?: string;
  compact?: boolean;
}

export const DishVisual: React.FC<DishVisualProps> = ({ theme, className = '', compact = false }) => {
  const s = themeStyles[theme] || themeStyles.couscous;

  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${s.bg} ${className}`}>
      {/* Subtle Tunisian geometric tile lattice */}
      <svg
        className="absolute inset-0 w-full h-full opacity-[0.09]"
        viewBox="0 0 120 120"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`tile-${theme}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M12 0 L24 12 L12 24 L0 12 Z" fill="none" stroke={s.accent} strokeWidth="0.7" />
            <circle cx="12" cy="12" r="2.2" fill={s.accent} />
          </pattern>
        </defs>
        <rect width="120" height="120" fill={`url(#tile-${theme})`} />
      </svg>

      {/* Crafted artisanal culinary plate illustration */}
      <div className="absolute inset-0 flex items-center justify-center">
        <svg
          viewBox="0 0 160 120"
          className={`${compact ? 'w-32 h-24' : 'w-44 h-32'} drop-shadow-md`}
          aria-hidden="true"
        >
          {/* Outer plate rim */}
          <ellipse cx="80" cy="66" rx="54" ry="34" fill={s.accent} opacity="0.28" />
          <ellipse cx="80" cy="64" rx="48" ry="29" fill={s.plate} stroke={s.accent} strokeWidth="2.5" />
          <ellipse cx="80" cy="64" rx="39" ry="22" fill="none" stroke={s.accent} strokeWidth="0.8" strokeDasharray="3 3" opacity="0.7" />

          {/* Theme-specific food motif */}
          {theme === 'brik' ? (
            <g>
              <polygon points="48,72 82,42 112,72" fill="#D99B29" stroke="#9C6812" strokeWidth="1.5" />
              <polygon points="56,70 82,48 104,70" fill="#E8B64C" opacity="0.75" />
              <circle cx="98" cy="52" r="6" fill="#F2D349" />
              <path d="M62 76 Q70 72 78 76" stroke="#3E6B48" strokeWidth="2" fill="none" strokeLinecap="round" />
            </g>
          ) : theme === 'couscous' ? (
            <g>
              <ellipse cx="80" cy="64" rx="31" ry="16" fill="#E9C46A" />
              <ellipse cx="80" cy="61" rx="22" ry="11" fill="#D98A3C" opacity="0.75" />
              <circle cx="68" cy="62" r="5" fill="#C84B31" />
              <circle cx="92" cy="61" r="4.5" fill="#C84B31" />
              <circle cx="80" cy="58" r="5.5" fill="#F4D58D" />
              <circle cx="74" cy="67" r="3" fill="#4C7A34" />
              <circle cx="88" cy="67" r="3" fill="#4C7A34" />
            </g>
          ) : theme === 'smoothie' ? (
            <g>
              <path d="M62 32 H98 L92 86 H68 Z" fill="#EFE4CC" stroke={s.accent} strokeWidth="2" />
              <path d="M64 46 H96 L91 84 H69 Z" fill="#B67B43" />
              <ellipse cx="80" cy="46" rx="16" ry="4" fill="#EBD5B0" />
              <line x1="88" y1="22" x2="82" y2="50" stroke={s.accent} strokeWidth="2.5" strokeLinecap="round" />
            </g>
          ) : theme === 'ojja' || theme === 'chakchouka' ? (
            <g>
              <ellipse cx="80" cy="64" rx="32" ry="17" fill="#C84B31" />
              <circle cx="68" cy="62" r="7" fill="#FFFDF7" />
              <circle cx="68" cy="62" r="3.2" fill="#F4B400" />
              <circle cx="91" cy="64" r="7" fill="#FFFDF7" />
              <circle cx="91" cy="64" r="3.2" fill="#F4B400" />
              <path d="M76 54 Q82 52 86 56" stroke="#3A7D44" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            </g>
          ) : theme === 'zlabia' ? (
            <g>
              <polygon points="56,64 68,52 80,64 68,76" fill="#C88220" stroke="#8C5312" strokeWidth="1.2" />
              <polygon points="78,64 90,52 102,64 90,76" fill="#D9982F" stroke="#8C5312" strokeWidth="1.2" />
              <polygon points="67,56 79,44 91,56 79,68" fill="#E9B44C" stroke="#8C5312" strokeWidth="1.2" />
            </g>
          ) : theme === 'salad' || theme === 'mechouia' || theme === 'quinoa' ? (
            <g>
              <ellipse cx="80" cy="64" rx="31" ry="17" fill="#3B7A4A" opacity="0.88" />
              <circle cx="67" cy="61" r="5" fill={s.secondary} />
              <circle cx="92" cy="63" r="5" fill={s.secondary} />
              <circle cx="80" cy="68" r="4.5" fill="#F2D07A" />
              <circle cx="77" cy="57" r="4" fill="#FFF8E8" />
              <circle cx="87" cy="57" r="3.5" fill="#FFF8E8" />
            </g>
          ) : (
            <g>
              <ellipse cx="80" cy="64" rx="31" ry="16" fill={theme === 'mloukhia' ? '#0C2D20' : s.secondary} />
              <ellipse cx="80" cy="61" rx="22" ry="9" fill={s.accent} opacity="0.35" />
              <circle cx="71" cy="63" r="4.5" fill={s.accent} opacity="0.7" />
              <circle cx="90" cy="62" r="4" fill={s.plate} opacity="0.55" />
            </g>
          )}

          {/* Subtle steam arcs */}
          <path d="M70 30 Q67 22 71 16" stroke={s.accent} strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.55" />
          <path d="M84 26 Q81 18 85 12" stroke={s.accent} strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.45" />
        </svg>
      </div>
    </div>
  );
};
