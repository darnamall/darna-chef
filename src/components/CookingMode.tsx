import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { Language, PantryItem, Recipe, Unit } from '../types';
import { getTranslations } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';
import { scaleIngredientQuantity } from '../lib/calculations';

interface CookingModeProps {
  recipe: Recipe;
  servings: number;
  language: Language;
  chefName: string;
  pantry: PantryItem[];
  onClose: () => void;
  onConfirmDeductions: (deductions: Array<{ normalizedKey: string; name: string; quantity: number; unit: Unit }>) => void;
}

export const CookingMode: React.FC<CookingModeProps> = ({
  recipe,
  servings,
  language,
  chefName,
  pantry,
  onClose,
  onConfirmDeductions,
}) => {
  const t = getTranslations(language);
  const steps = recipe.steps[language];
  const [stepIdx, setStepIdx] = useState(0);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);
  const [showConfirm, setShowConfirm] = useState(false);

  // Simple built-in countdown timer (defaults to 5 minutes)
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  const proposedDeductions = recipe.ingredients
    .map((ing) => ({
      normalizedKey: ing.normalizedKey,
      name: ing.name[language],
      quantity: scaleIngredientQuantity(ing.quantity, recipe.servings, servings),
      unit: ing.unit,
      inPantry: pantry.some((p) => p.normalizedKey === ing.normalizedKey && p.quantity > 0),
    }))
    .filter((d) => d.inPantry);

  const toggleCheck = (key: string) => {
    setCheckedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  return (
    <div className="fixed inset-0 z-[60] bg-[#06291F] text-[#FAF7F0] flex flex-col">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#FAF7F0]/15">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold truncate text-[#DFB968]">{recipe.title[language]}</h2>
            <p className="text-xs text-[#FAF7F0]/75 tabular-nums">
              {t.cooking.stepOf(stepIdx + 1, steps.length)} · {servings} {t.recipes.servings}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.profile.close}
          className="w-11 h-11 rounded-full bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 flex items-center justify-center shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      {/* Progress Bar */}
      <div className="h-1.5 bg-[#FAF7F0]/10 w-full">
        <div
          className="h-full bg-[#DFB968] transition-all duration-200"
          style={{ width: `${((stepIdx + 1) / steps.length) * 100}%` }}
        />
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-5 py-6 max-w-4xl w-full mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col justify-between gap-6">
          <div className="rounded-3xl bg-[#0A3D2E] border border-[#DFB968]/30 p-6 sm:p-8 space-y-4">
            <div className="text-xs font-semibold text-[#DFB968] tabular-nums">
              {t.cooking.stepOf(stepIdx + 1, steps.length)}
            </div>
            <p className="font-display text-2xl sm:text-3xl leading-relaxed text-[#FAF7F0]">
              {steps[stepIdx]}
            </p>
            {recipe.tips[language][0] && (
              <div className="pt-4 border-t border-[#FAF7F0]/15 text-sm text-[#FAF7F0]/80">
                <strong className="text-[#DFB968]">{t.cooking.chefNote} {chefName}: </strong>
                {recipe.tips[language][stepIdx % recipe.tips[language].length]}
              </div>
            )}
          </div>

          {/* Built-in Timer */}
          <div className="rounded-2xl bg-[#0A3D2E] border border-[#FAF7F0]/15 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Timer className="w-5 h-5 text-[#DFB968]" />
              <span className="text-sm font-medium">{t.cooking.timer}</span>
              <span className="text-2xl font-bold tabular-nums text-[#DFB968]">
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {[2, 5, 10].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(m * 60);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F0]/10 text-xs hover:bg-[#FAF7F0]/20 tabular-nums"
                >
                  {m}{t.recipes.minutes}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="min-w-[44px] min-h-[40px] px-3 rounded-lg bg-[#DFB968] text-[#06291F] font-semibold text-xs inline-flex items-center gap-1"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{timerRunning ? t.cooking.pauseTimer : t.cooking.startTimer}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setSecondsLeft(300);
                }}
                aria-label={t.cooking.resetTimer}
                className="w-10 h-10 rounded-lg bg-[#FAF7F0]/10 flex items-center justify-center hover:bg-[#FAF7F0]/20"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Ingredients Checklist */}
        <aside className="rounded-2xl bg-[#0A3D2E] border border-[#FAF7F0]/15 p-4 h-fit">
          <h3 className="text-sm font-semibold text-[#DFB968] mb-3">{t.cooking.ingredientsCheck}</h3>
          <ul className="space-y-2">
            {recipe.ingredients.map((ing) => {
              const checked = checkedKeys.includes(ing.normalizedKey);
              return (
                <li key={ing.normalizedKey}>
                  <button
                    type="button"
                    onClick={() => toggleCheck(ing.normalizedKey)}
                    className={`w-full text-start flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs transition-colors ${
                      checked ? 'bg-[#115E46]/60 line-through opacity-70' : 'bg-[#FAF7F0]/5 hover:bg-[#FAF7F0]/10'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className={`w-4 h-4 rounded border flex items-center justify-center ${checked ? 'bg-[#DFB968] border-[#DFB968] text-[#06291F]' : 'border-[#FAF7F0]/40'}`}>
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      {ing.name[language]}
                    </span>
                    <span className="tabular-nums font-semibold shrink-0">
                      {scaleIngredientQuantity(ing.quantity, recipe.servings, servings)} {t.units[ing.unit]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      </main>

      {/* Bottom Navigation */}
      <footer className="px-5 py-4 pb-safe border-t border-[#FAF7F0]/15 flex items-center justify-between gap-3 max-w-4xl w-full mx-auto">
        <button
          type="button"
          onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          disabled={stepIdx === 0}
          className="min-h-[48px] px-5 rounded-xl bg-[#FAF7F0]/10 text-sm font-medium inline-flex items-center gap-1 disabled:opacity-40"
        >
          <ChevronRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
          <span>{t.cooking.prev}</span>
        </button>

        {stepIdx < steps.length - 1 ? (
          <button
            type="button"
            onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
            className="min-h-[48px] px-6 rounded-xl bg-[#DFB968] text-[#06291F] text-sm font-bold inline-flex items-center gap-1"
          >
            <span>{t.cooking.next}</span>
            <ChevronLeft className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowConfirm(true)}
            className="min-h-[48px] px-6 rounded-xl bg-[#DFB968] text-[#06291F] text-sm font-bold inline-flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>{t.cooking.finish}</span>
          </button>
        )}
      </footer>

      {/* Confirm-Before-Deduct Pantry Modal */}
      {showConfirm && (
        <div className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FAF7F0] text-[#13221C] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <BrandLogo size="sm" />
              <h3 className="font-display text-xl font-bold text-[#0A3D2E]">{t.cooking.confirmTitle}</h3>
            </div>
            <p className="text-sm text-[#52625B]">{t.cooking.confirmDesc}</p>

            {proposedDeductions.length > 0 ? (
              <ul className="divide-y divide-[#E5DECB] max-h-52 overflow-y-auto rounded-xl bg-white border border-[#E5DECB] px-3">
                {proposedDeductions.map((d) => (
                  <li key={d.normalizedKey} className="py-2.5 flex items-center justify-between text-sm">
                    <span>{d.name}</span>
                    <span className="font-semibold text-[#9C381F] tabular-nums">
                      −{d.quantity} {t.units[d.unit]}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#52625B] bg-white rounded-xl p-3 border border-[#E5DECB]">
                {t.pantry.empty}
              </p>
            )}

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  onConfirmDeductions(proposedDeductions);
                  setShowConfirm(false);
                  onClose();
                }}
                className="w-full min-h-[48px] rounded-xl bg-[#0A3D2E] text-white text-sm font-semibold"
              >
                {proposedDeductions.length > 0 ? t.cooking.confirmBtn : t.cooking.finish}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowConfirm(false);
                  onClose();
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#F3EEE3] text-[#0A3D2E] text-sm font-medium"
              >
                {t.cooking.skipDeduct}
              </button>
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="w-full min-h-[40px] text-xs text-[#52625B]"
              >
                {t.cooking.cancelBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
