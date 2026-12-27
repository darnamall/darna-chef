import React, { useMemo, useState } from 'react';
import { Bookmark, CheckCircle2, ChefHat, Clock, ExternalLink, Flag, MapPin, MessageCircle, Minus, Plus, ShoppingCart, X } from 'lucide-react';
import { Language, PantryItem, Recipe, RecipeReviewNote, ShoppingItem } from '../types';
import { getTranslations } from '../i18n/translations';
import { RecipePhoto } from './RecipePhoto';
import { GOVERNORATE_BY_ID } from '../data/tunisiaGovernorates';
import { loadLocal, saveLocal } from '../lib/dataService';
import {
  calculateRecipeAvailability,
  scaleIngredientQuantity,
  scaleNutrition,
} from '../lib/calculations';

interface RecipeDetailModalProps {
  recipe: Recipe;
  language: Language;
  chefName: string;
  pantry: PantryItem[];
  initialServings: number;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (recipeId: string) => void;
  onAddIngredientsToShopping: (items: Array<Omit<ShoppingItem, 'id' | 'purchased' | 'addedToPantry'>>) => void;
  onStartCooking: (recipe: Recipe, servings: number) => void;
  onAskHaya?: (recipe: Recipe, servings: number) => void;
}

export const RecipeDetailModal: React.FC<RecipeDetailModalProps> = ({
  recipe,
  language,
  chefName,
  pantry,
  initialServings,
  isSaved,
  onClose,
  onToggleSave,
  onAddIngredientsToShopping,
  onStartCooking,
  onAskHaya,
}) => {
  const t = getTranslations(language);
  const [servings, setServings] = useState(Math.max(1, initialServings || recipe.servings));
  const [nutritionMode, setNutritionMode] = useState<'per' | 'total'>('per');
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);
  const [showReviewBox, setShowReviewBox] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewSavedMsg, setReviewSavedMsg] = useState(false);

  const handleSaveReviewNote = () => {
    if (!reviewNote.trim()) return;
    const existing = loadLocal<RecipeReviewNote[]>('recipeReviews', []);
    const next: RecipeReviewNote[] = [
      {
        recipeId: recipe.id,
        status: 'needs_correction',
        note: reviewNote.trim(),
        updatedAt: new Date().toISOString(),
      },
      ...existing.filter((r) => r.recipeId !== recipe.id),
    ];
    saveLocal('recipeReviews', next);
    setReviewNote('');
    setShowReviewBox(false);
    setReviewSavedMsg(true);
    window.setTimeout(() => setReviewSavedMsg(false), 3000);
  };

  const originBadgeLabel =
    recipe.originType === 'origin'
      ? t.regional.originBadge
      : recipe.originType === 'associated'
      ? t.regional.associatedBadge
      : recipe.originType === 'national'
      ? t.regional.nationalBadge
      : null;

  const governorateNames = (recipe.governorateIds || [])
    .map((id) => GOVERNORATE_BY_ID[id]?.name[language])
    .filter(Boolean) as string[];

  const availability = useMemo(
    () => calculateRecipeAvailability(recipe, pantry, servings),
    [recipe, pantry, servings]
  );

  const nutrition = useMemo(
    () => scaleNutrition(recipe.nutritionPerServing, servings),
    [recipe.nutritionPerServing, servings]
  );

  const activeNutrition = nutrition ? (nutritionMode === 'per' ? nutrition.perServing : nutrition.total) : null;

  const handleAddAll = () => {
    const items = recipe.ingredients.map((ing) => ({
      name: ing.name[language],
      normalizedKey: ing.normalizedKey,
      quantity: scaleIngredientQuantity(ing.quantity, recipe.servings, servings),
      unit: ing.unit,
      category: ing.category,
      sourceRecipeIds: [recipe.id],
    }));
    onAddIngredientsToShopping(items);
    setAddedFeedback(t.recipes.addToShopping);
    window.setTimeout(() => setAddedFeedback(null), 2200);
  };

  const handleAddMissing = () => {
    const items = availability.missingIngredients.map((m) => ({
      name: m.name[language],
      normalizedKey: m.normalizedKey,
      quantity: Math.max(0.1, Math.round((m.requiredQty - m.availableQty) * 100) / 100),
      unit: m.unit,
      category: m.category,
      sourceRecipeIds: [recipe.id],
    }));
    if (items.length === 0) return;
    onAddIngredientsToShopping(items);
    setAddedFeedback(t.recipes.addMissingToShopping);
    window.setTimeout(() => setAddedFeedback(null), 2200);
  };

  const availLabel =
    availability.status === 'available'
      ? t.recipes.availableNow
      : availability.status === 'missing_few'
      ? t.recipes.missingFew
      : t.recipes.unavailable;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#06291F]/70 backdrop-blur-sm p-0 sm:p-4">
      <div className="dc-sheet-up w-full sm:max-w-3xl max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FAF7F0] border border-[#E5DECB] shadow-2xl">
        {/* Top Media Header */}
        <div className="relative">
          <RecipePhoto
            photo={recipe.photo}
            alt={recipe.title[language]}
            language={language}
            className="h-56 sm:h-72 w-full"
            eager
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06291F]/85 via-[#06291F]/25 to-transparent pointer-events-none" />
          <button
            type="button"
            onClick={onClose}
            aria-label={t.profile.close}
            className="absolute top-3 end-3 w-11 h-11 rounded-full bg-white/90 text-[#0A3D2E] flex items-center justify-center shadow hover:bg-white"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="absolute bottom-4 start-5 end-5 text-[#FAF7F0]">
            <div className="text-xs text-[#DFB968] mb-1">
              {t.recipes[recipe.cuisine]} · {t.recipes[recipe.difficulty]} · {recipe.prepMinutes + recipe.cookMinutes} {t.recipes.minutes}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
              {recipe.title[language]}
            </h2>
          </div>
        </div>

        <div className="p-5 sm:p-7 space-y-6">
          <p className="text-sm text-[#52625B] leading-relaxed">{recipe.description[language]}</p>

          {/* Verified Photo Attribution & Regional Provenance */}
          {(originBadgeLabel || governorateNames.length > 0 || recipe.photo?.sourceUrl) && (
            <div className="rounded-2xl bg-white border border-[#E5DECB] p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-[#0A3D2E] font-semibold">
                  {originBadgeLabel && (
                    <span className="inline-flex items-center gap-1 text-[#9C6812]">
                      <MapPin className="w-3.5 h-3.5" />
                      {originBadgeLabel}
                    </span>
                  )}
                  {recipe.verificationStatus === 'verified' && (
                    <span className="inline-flex items-center gap-1 text-[#115E46]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.regional.verifiedRecipe}
                    </span>
                  )}
                  {recipe.verificationStatus === 'pending_review' && (
                    <span className="inline-flex items-center gap-1 text-[#9C6812]">
                      <Flag className="w-3.5 h-3.5" />
                      {t.regional.pendingReview}
                    </span>
                  )}
                </div>
                {governorateNames.length > 0 && (
                  <span className="text-[#52625B]">{governorateNames.join(' · ')}</span>
                )}
              </div>

              {recipe.source && (
                <div className="text-[#52625B]">
                  <span className="font-semibold text-[#13221C]">{t.regional.sourceLabel}:</span>{' '}
                  {recipe.source}
                </div>
              )}

              {recipe.photo?.sourceUrl && (
                <div className="pt-2 border-t border-[#F3EEE3] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52625B]">
                  <span>
                    {t.regional.photoCredit}: {recipe.photo.artist} · {t.regional.photoLicense}:{' '}
                    {recipe.photo.licenseUrl ? (
                      <a
                        href={recipe.photo.licenseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-[#0A3D2E]"
                      >
                        {recipe.photo.license}
                      </a>
                    ) : (
                      recipe.photo.license
                    )}
                  </span>
                  <a
                    href={recipe.photo.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#115E46] hover:underline"
                  >
                    Wikimedia Commons
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Timing & Availability row */}
          <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#E5DECB] text-center">
            <div>
              <div className="text-xs text-[#52625B]">{t.recipes.prepTime}</div>
              <div className="text-sm font-bold text-[#0A3D2E] tabular-nums inline-flex items-center gap-1 mt-0.5">
                <Clock className="w-3.5 h-3.5" /> {recipe.prepMinutes} {t.recipes.minutes}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#52625B]">{t.recipes.cookTime}</div>
              <div className="text-sm font-bold text-[#0A3D2E] tabular-nums mt-0.5">
                {recipe.cookMinutes} {t.recipes.minutes}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#52625B]">{t.recipes.totalTime}</div>
              <div className="text-sm font-bold text-[#0A3D2E] tabular-nums mt-0.5">
                {recipe.prepMinutes + recipe.cookMinutes} {t.recipes.minutes}
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onStartCooking(recipe, servings)}
              className="flex-1 min-w-[180px] min-h-[48px] px-5 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#115E46] transition-colors"
            >
              <ChefHat className="w-4 h-4" />
              <span>{t.recipes.startCooking}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(recipe.id)}
              className={`min-h-[48px] px-4 rounded-xl border text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                isSaved
                  ? 'bg-[#C6973B]/15 border-[#C6973B] text-[#0A3D2E]'
                  : 'bg-white border-[#E5DECB] text-[#13221C] hover:border-[#C6973B]'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#C6973B] text-[#C6973B]' : ''}`} />
              <span>{isSaved ? t.recipes.saved : t.recipes.save}</span>
            </button>

            {onAskHaya && (
              <button
                type="button"
                onClick={() => onAskHaya(recipe, servings)}
                className="min-h-[48px] px-4 rounded-xl border border-[#0A3D2E]/30 bg-white text-[#0A3D2E] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#F3EEE3] transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#9C6812]" />
                <span>{chefName}</span>
              </button>
            )}
          </div>

          {/* Serving Calculator */}
          <section className="rounded-2xl bg-white border border-[#E5DECB] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[#0A3D2E] text-sm">{t.recipes.servingCalc}</h3>
                <p className="text-xs text-[#52625B] tabular-nums">
                  {t.recipes.originalRecipe} {recipe.servings} {t.recipes.servings} · {availLabel} ({availability.matchedCount}/{availability.totalCount})
                </p>
              </div>
              <div className="flex items-center gap-2 bg-[#F3EEE3] rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setServings((s) => Math.max(1, s - 1))}
                  className="w-10 h-10 rounded-lg bg-white text-[#0A3D2E] flex items-center justify-center hover:bg-[#FAF7F0]"
                  aria-label="Decrease servings"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="min-w-[60px] text-center font-bold text-[#0A3D2E] tabular-nums">
                  {servings} {t.recipes.servings}
                </span>
                <button
                  type="button"
                  onClick={() => setServings((s) => Math.min(24, s + 1))}
                  className="w-10 h-10 rounded-lg bg-white text-[#0A3D2E] flex items-center justify-center hover:bg-[#FAF7F0]"
                  aria-label="Increase servings"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scaled Ingredients List */}
            <div>
              <h4 className="font-semibold text-sm text-[#0A3D2E] mb-2">{t.recipes.ingredients}</h4>
              <ul className="divide-y divide-[#F3EEE3]">
                {recipe.ingredients.map((ing) => {
                  const scaled = scaleIngredientQuantity(ing.quantity, recipe.servings, servings);
                  const isMissing = availability.missingIngredients.some(
                    (m) => m.normalizedKey === ing.normalizedKey
                  );
                  return (
                    <li key={ing.normalizedKey} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                      <span className={isMissing ? 'text-[#52625B]' : 'text-[#13221C] font-medium'}>
                        {ing.name[language]}
                        {isMissing && (
                          <span className="ms-2 text-xs text-[#9C6812]">({t.pantry.deductLabel === 'تنقيص' ? 'ناقص' : language === 'fr' ? 'manquant' : 'missing'})</span>
                        )}
                      </span>
                      <span className="font-semibold text-[#0A3D2E] tabular-nums shrink-0">
                        {scaled} {t.units[ing.unit]}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={handleAddAll}
                className="min-h-[44px] px-4 rounded-xl bg-[#F3EEE3] text-[#0A3D2E] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#E5DECB]"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>{t.recipes.addToShopping}</span>
              </button>
              {availability.missingIngredients.length > 0 && (
                <button
                  type="button"
                  onClick={handleAddMissing}
                  className="min-h-[44px] px-4 rounded-xl border border-[#C6973B] text-[#0A3D2E] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#C6973B]/10"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>{t.recipes.addMissingToShopping} ({availability.missingIngredients.length})</span>
                </button>
              )}
              {addedFeedback && (
                <span className="text-xs font-semibold text-[#115E46] self-center px-2">
                  ✓ {addedFeedback}
                </span>
              )}
            </div>
          </section>

          {/* Preparation Steps */}
          <section className="space-y-3">
            <h3 className="font-display text-xl font-bold text-[#0A3D2E]">{t.recipes.steps}</h3>
            <ol className="space-y-3">
              {recipe.steps[language].map((step, idx) => (
                <li key={idx} className="flex gap-3 p-3.5 rounded-2xl bg-white border border-[#E5DECB]">
                  <span className="w-7 h-7 rounded-full bg-[#0A3D2E] text-[#DFB968] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <p className="text-sm text-[#13221C] leading-relaxed">{step}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* Nutrition Facts (Estimated or Honestly Unavailable) */}
          {activeNutrition ? (
            <section className="rounded-2xl bg-white border border-[#E5DECB] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm text-[#0A3D2E]">{t.recipes.nutrition}</h3>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F3EEE3]">
                  <button
                    type="button"
                    onClick={() => setNutritionMode('per')}
                    className={`px-3 py-1 rounded-md text-xs font-medium ${
                      nutritionMode === 'per' ? 'bg-white text-[#0A3D2E] shadow-sm' : 'text-[#52625B]'
                    }`}
                  >
                    {t.recipes.perServing}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNutritionMode('total')}
                    className={`px-3 py-1 rounded-md text-xs font-medium ${
                      nutritionMode === 'total' ? 'bg-white text-[#0A3D2E] shadow-sm' : 'text-[#52625B]'
                    }`}
                  >
                    {t.recipes.totalRecipe}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                {[
                  { label: t.recipes.calories, value: `${activeNutrition.calories}` },
                  { label: t.recipes.protein, value: `${activeNutrition.protein} g` },
                  { label: t.recipes.carbs, value: `${activeNutrition.carbs} g` },
                  { label: t.recipes.fat, value: `${activeNutrition.fat} g` },
                  { label: t.recipes.fiber, value: `${activeNutrition.fiber} g` },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl bg-[#FAF7F0] p-3">
                    <div className="text-lg font-bold text-[#0A3D2E] tabular-nums">{stat.value}</div>
                    <div className="text-xs text-[#52625B]">{stat.label}</div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-[#52625B]">{t.recipes.nutritionDisclaimer}</p>
            </section>
          ) : (
            <section className="rounded-2xl bg-white border border-[#E5DECB] p-4 text-xs text-[#52625B]">
              <span className="font-semibold text-[#0A3D2E]">{t.recipes.nutrition}:</span>{' '}
              {t.regional.nutritionUnavailable}
            </section>
          )}

          {/* Tips, Equipment & Common Mistakes */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[#E5DECB] p-4 space-y-2">
              <h4 className="font-semibold text-sm text-[#0A3D2E]">
                {t.recipes.tips} ({chefName})
              </h4>
              <ul className="space-y-1.5 text-xs text-[#52625B] leading-relaxed">
                {recipe.tips[language].map((tip, i) => (
                  <li key={i}>• {tip}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-white border border-[#E5DECB] p-4 space-y-2">
              <h4 className="font-semibold text-sm text-[#0A3D2E]">{t.recipes.equipment}</h4>
              <ul className="space-y-1.5 text-xs text-[#52625B] leading-relaxed">
                {recipe.equipment[language].map((eq, i) => (
                  <li key={i}>• {eq}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-white border border-[#E5DECB] p-4 space-y-2">
              <h4 className="font-semibold text-sm text-[#0A3D2E]">{t.recipes.mistakes}</h4>
              <ul className="space-y-1.5 text-xs text-[#52625B] leading-relaxed">
                {recipe.mistakes[language].map((m, i) => (
                  <li key={i}>• {m}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Recipe Review & Correction Helper */}
          <div className="pt-2 border-t border-[#E5DECB] space-y-2">
            <button
              type="button"
              onClick={() => setShowReviewBox((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52625B] hover:text-[#0A3D2E]"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{t.regional.flagForReview}</span>
            </button>
            {reviewSavedMsg && (
              <p className="text-xs font-semibold text-[#115E46]">✓ {t.regional.reviewSaved}</p>
            )}
            {showReviewBox && (
              <div className="rounded-2xl bg-white border border-[#E5DECB] p-3.5 space-y-2.5">
                <textarea
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder={t.regional.reviewPlaceholder}
                  rows={2}
                  className="w-full rounded-xl bg-[#FAF7F0] border border-[#E5DECB] p-2.5 text-xs focus:outline-none focus:border-[#0A3D2E]"
                />
                <button
                  type="button"
                  onClick={handleSaveReviewNote}
                  className="min-h-[38px] px-4 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-xs font-semibold hover:bg-[#115E46]"
                >
                  {t.regional.reviewSave}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
