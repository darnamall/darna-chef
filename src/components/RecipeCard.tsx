import React from 'react';
import { Bookmark, Clock } from 'lucide-react';
import { Language, PantryItem, Recipe } from '../types';
import { getTranslations } from '../i18n/translations';
import { RecipePhoto } from './RecipePhoto';
import { calculateRecipeAvailability } from '../lib/calculations';
import { GOVERNORATE_BY_ID } from '../data/tunisiaGovernorates';

interface RecipeCardProps {
  recipe: Recipe;
  language: Language;
  pantry: PantryItem[];
  householdSize: number;
  isSaved: boolean;
  onSelect: (recipe: Recipe) => void;
  onToggleSave: (recipeId: string) => void;
  compact?: boolean;
}

export const RecipeCard: React.FC<RecipeCardProps> = ({
  recipe,
  language,
  pantry,
  householdSize,
  isSaved,
  onSelect,
  onToggleSave,
  compact = false,
}) => {
  const t = getTranslations(language);
  const avail = calculateRecipeAvailability(recipe, pantry, householdSize);
  const totalTime = recipe.prepMinutes + recipe.cookMinutes;

  const statusText =
    avail.status === 'available'
      ? t.recipes.availableNow
      : avail.status === 'missing_few'
      ? t.recipes.missingFew
      : t.recipes.unavailable;

  const statusColor =
    avail.status === 'available'
      ? 'text-[#115E46]'
      : avail.status === 'missing_few'
      ? 'text-[#9C6812]'
      : 'text-[#6A7671]';

  const primaryGovId = recipe.governorateIds?.[0];
  const primaryGovName = primaryGovId ? GOVERNORATE_BY_ID[primaryGovId]?.name[language] : null;
  const originText =
    recipe.originType === 'origin' && primaryGovName
      ? primaryGovName
      : recipe.originType === 'associated' && primaryGovName
      ? primaryGovName
      : t.recipes[recipe.cuisine];

  return (
    <article
      className={`group rounded-2xl bg-white border border-[#E5DECB] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 ${
        compact ? 'min-w-[260px] max-w-[280px] shrink-0' : 'w-full'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(recipe)}
        className="text-start w-full flex flex-col flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A3D2E]"
      >
        <RecipePhoto
          photo={recipe.photo}
          alt={recipe.title[language]}
          language={language}
          className={compact ? 'h-36 w-full' : 'h-44 w-full'}
        />
        <div className="p-4 flex flex-col flex-1 gap-1.5">
          <div className="flex items-center gap-1.5 text-xs text-[#52625B] tabular-nums truncate">
            <span className="text-[#9C6812] font-medium truncate">{originText}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 shrink-0">
              <Clock className="w-3.5 h-3.5" />
              {totalTime} {t.recipes.minutes}
            </span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0">{t.recipes[recipe.difficulty]}</span>
          </div>

          <h3 className="font-display text-lg font-bold text-[#0A3D2E] leading-snug line-clamp-1">
            {recipe.title[language]}
          </h3>

          {!compact && (
            <p className="text-xs text-[#52625B] leading-relaxed line-clamp-2">
              {recipe.description[language]}
            </p>
          )}

          <div className="mt-auto pt-2 flex items-center justify-between gap-2 text-xs">
            <span className={`font-medium truncate ${statusColor}`}>{statusText}</span>
            {recipe.nutritionPerServing && (
              <span className="text-[#52625B] tabular-nums shrink-0">
                ~{recipe.nutritionPerServing.calories} {t.recipes.calories}
              </span>
            )}
          </div>
        </div>
      </button>

      <div className="px-4 pb-3 pt-0 flex items-center justify-between border-t border-[#F3EEE3]">
        <span className="text-xs text-[#52625B] truncate py-2">
          {avail.usesExpiringItem ? t.recipes.usesExpiring : `${recipe.servings} ${t.recipes.servings}`}
        </span>
        <button
          type="button"
          onClick={() => onToggleSave(recipe.id)}
          aria-label={isSaved ? t.recipes.saved : t.recipes.save}
          className="min-w-[44px] min-h-[40px] flex items-center justify-end text-[#0A3D2E] hover:text-[#C6973B] transition-colors"
        >
          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#C6973B] text-[#C6973B]' : ''}`} />
        </button>
      </div>
    </article>
  );
};
