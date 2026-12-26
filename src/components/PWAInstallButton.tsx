import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types';
import { getTranslations } from '../i18n/translations';

interface PWAInstallButtonProps {
  language: Language;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ language, className = '' }) => {
  const t = getTranslations(language);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-sm font-medium hover:bg-[#115E46] transition-colors whitespace-nowrap shrink-0 ${className}`}
      >
        <Download className="w-4 h-4" />
        <span>{t.profile.installBtn}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#C6973B] text-[#0A3D2E] bg-white text-sm font-medium hover:bg-[#F3EEE3] transition-colors whitespace-nowrap shrink-0 ${className}`}
        >
          <Download className="w-4 h-4" />
          <span>{t.profile.installBtn}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 border border-[#E5DECB] shadow-xl">
              <h3 className="text-lg font-bold text-[#0A3D2E]">{t.profile.iosGuideTitle}</h3>
              <p className="mt-2 text-sm text-[#52625B] whitespace-pre-line">{t.profile.iosGuideBody}</p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[44px] rounded-xl bg-[#0A3D2E] text-white text-sm font-medium"
              >
                {t.profile.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
