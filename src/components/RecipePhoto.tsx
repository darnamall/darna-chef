import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { Language, VerifiedPhoto } from '../types';
import { getTranslations } from '../i18n/translations';

interface RecipePhotoProps {
  photo?: VerifiedPhoto | null;
  alt: string;
  language: Language;
  className?: string;
  eager?: boolean;
}

/**
 * Renders ONLY real, verified locally stored photographs of dishes.
 * If no reusable licensed photograph is available (or fails to load),
 * displays an honest, refined typographic state without substituting unrelated or AI images.
 */
export const RecipePhoto: React.FC<RecipePhotoProps> = ({
  photo,
  alt,
  language,
  className = 'h-40 w-full',
  eager = false,
}) => {
  const [failed, setFailed] = useState(false);
  const t = getTranslations(language);

  if (!photo?.localPath || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`relative overflow-hidden bg-[#F3EEE3] border-b border-[#E5DECB] flex flex-col items-center justify-center gap-1.5 px-4 text-center ${className}`}
      >
        <div className="w-9 h-9 rounded-full bg-white/85 border border-[#E5DECB] flex items-center justify-center text-[#9C6812] shrink-0">
          <ImageOff className="w-4 h-4" />
        </div>
        <span className="font-display text-sm font-bold text-[#0A3D2E] max-w-[240px] leading-snug line-clamp-2">
          {alt}
        </span>
        <span className="text-[10px] font-medium text-[#52625B] max-w-[220px] leading-snug">
          {t.regional.photoUnavailable}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#E5DECB] ${className}`}>
      <img
        src={photo.localPath}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
};
