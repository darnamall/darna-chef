import React, { useEffect } from 'react';
import { BrandLogo } from './BrandLogo';
import { Language } from '../types';
import { getTranslations } from '../i18n/translations';

interface SplashScreenProps {
  language: Language;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ language, onFinish }) => {
  const t = getTranslations(language);

  useEffect(() => {
    const timer = window.setTimeout(onFinish, 1250);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0A3D2E] text-[#FAF7F0] px-6"
      role="status"
      aria-label="DARNA CHEF"
    >
      <div className="dc-fade-up flex flex-col items-center text-center gap-4">
        <div className="p-2 rounded-full border border-[#DFB968]/40">
          <BrandLogo size="xl" />
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-wide text-[#DFB968]">
          {t.brandName}
        </h1>
        <p className="text-base sm:text-lg text-[#FAF7F0]/85 max-w-xs">
          {t.slogan}
        </p>
      </div>
    </div>
  );
};
