import React, { useState } from 'react';
import { BrandLogo } from './BrandLogo';
import { getTranslations, LANGUAGE_META } from '../i18n/translations';
import { Goal, Language, UserProfile } from '../types';
import { TUNISIA_CITIES } from '../data/cities';

interface OnboardingModalProps {
  profile: UserProfile;
  isSignedIn: boolean;
  onSignIn: () => void;
  onChangeLanguage: (lang: Language) => void;
  onComplete: (updates: Partial<UserProfile>) => void;
}

const CHEF_SUGGESTIONS: Record<Language, string[]> = {
  tn: ['هيا', 'مريم', 'لولو', 'شيفينا'],
  fr: ['Haya', 'Mariem', 'Loulou', 'Chefina'],
  en: ['Haya', 'Mariem', 'Loulou', 'Chefina'],
};

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  profile,
  isSignedIn,
  onSignIn,
  onChangeLanguage,
  onComplete,
}) => {
  const t = getTranslations(profile.language);
  const [chefName, setChefName] = useState(profile.chefName || t.defaultChefName);
  const [householdSize, setHouseholdSize] = useState(profile.householdSize || 4);
  const [goal, setGoal] = useState<Goal>(profile.goal || 'balanced');
  const [city, setCity] = useState(profile.city || 'tunis');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chefName.trim() || t.defaultChefName;
    onComplete({
      chefName: trimmed.slice(0, 40),
      householdSize: Math.min(20, Math.max(1, householdSize)),
      goal,
      city,
      onboardingCompleted: true,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#06291F]/70 backdrop-blur-sm p-0 sm:p-6">
      <div className="dc-sheet-up w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FAF7F0] text-[#13221C] border border-[#E5DECB] p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo size="lg" className="border-2 border-[#C6973B]/60 mb-3" />
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D2E]">
            {t.onboarding.title}
          </h2>
          <p className="text-sm text-[#52625B] mt-1 max-w-sm">
            {t.onboarding.subtitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Language selector (French default for new visitors) */}
          <div>
            <label className="block text-sm font-semibold text-[#0A3D2E] mb-2">
              {t.onboarding.chooseLanguage}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['tn', 'fr', 'en'] as Language[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => {
                    onChangeLanguage(lang);
                    const prevDefaults = ['هيا', 'Haya'];
                    if (!chefName.trim() || prevDefaults.includes(chefName.trim())) {
                      setChefName(getTranslations(lang).defaultChefName);
                    }
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap ${
                    profile.language === lang
                      ? 'bg-[#0A3D2E] text-[#FAF7F0] border-[#0A3D2E]'
                      : 'bg-white text-[#13221C] border-[#E5DECB] hover:border-[#C6973B]'
                  }`}
                >
                  {LANGUAGE_META[lang].flag} {LANGUAGE_META[lang].label}
                </button>
              ))}
            </div>
          </div>

          {/* Personalized chef name */}
          <div>
            <label htmlFor="onboarding-chef-name" className="block text-sm font-semibold text-[#0A3D2E] mb-1">
              {t.onboarding.chefNameQuestion}
            </label>
            <p className="text-xs text-[#52625B] mb-2">{t.onboarding.chefNameHint}</p>
            <input
              id="onboarding-chef-name"
              type="text"
              maxLength={40}
              value={chefName}
              onChange={(e) => setChefName(e.target.value)}
              placeholder={t.onboarding.chefNamePlaceholder}
              className="w-full min-h-[46px] px-4 rounded-xl bg-white border border-[#E5DECB] focus:border-[#0A3D2E] focus:outline-none text-sm"
            />
            <div className="flex flex-wrap gap-2 mt-2">
              {CHEF_SUGGESTIONS[profile.language].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setChefName(suggestion)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    chefName === suggestion
                      ? 'bg-[#C6973B]/20 text-[#0A3D2E] border border-[#C6973B]'
                      : 'bg-[#F3EEE3] text-[#52625B] hover:text-[#0A3D2E]'
                  }`}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          {/* Household size & city */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="onboarding-household" className="block text-sm font-semibold text-[#0A3D2E] mb-1">
                {t.onboarding.householdLabel}
              </label>
              <div className="flex items-center gap-2 bg-white border border-[#E5DECB] rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setHouseholdSize((n) => Math.max(1, n - 1))}
                  className="w-10 h-10 rounded-lg bg-[#F3EEE3] text-[#0A3D2E] font-bold text-lg hover:bg-[#E5DECB]"
                >
                  −
                </button>
                <span id="onboarding-household" className="flex-1 text-center font-semibold tabular-nums">
                  {householdSize}
                </span>
                <button
                  type="button"
                  onClick={() => setHouseholdSize((n) => Math.min(20, n + 1))}
                  className="w-10 h-10 rounded-lg bg-[#F3EEE3] text-[#0A3D2E] font-bold text-lg hover:bg-[#E5DECB]"
                >
                  +
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="onboarding-city" className="block text-sm font-semibold text-[#0A3D2E] mb-1">
                {t.onboarding.cityLabel}
              </label>
              <select
                id="onboarding-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl bg-white border border-[#E5DECB] focus:border-[#0A3D2E] focus:outline-none text-sm"
              >
                {TUNISIA_CITIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name[profile.language]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Goal */}
          <div>
            <label className="block text-sm font-semibold text-[#0A3D2E] mb-2">
              {t.onboarding.goalLabel}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['balanced', 'build_muscle', 'lose_fat', 'maintain'] as Goal[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGoal(g)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium transition-colors ${
                    goal === g
                      ? 'bg-[#115E46] text-white border-[#115E46]'
                      : 'bg-white text-[#13221C] border-[#E5DECB] hover:border-[#C6973B]'
                  }`}
                >
                  {t.goals[g]}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#0A3D2E] text-[#FAF7F0] font-semibold text-sm hover:bg-[#115E46] transition-colors"
            >
              {t.onboarding.startBtn}
            </button>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setChefName(t.defaultChefName);
                  onComplete({
                    chefName: t.defaultChefName,
                    householdSize,
                    goal,
                    city,
                    onboardingCompleted: true,
                  });
                }}
                className="text-xs font-medium text-[#52625B] hover:text-[#0A3D2E] py-2"
              >
                {t.onboarding.skipName}
              </button>

              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-xs font-semibold text-[#115E46] hover:underline py-2"
                >
                  {t.onboarding.signInGoogle}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
