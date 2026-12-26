import React, { useMemo, useState } from 'react';
import { Check, Compass, Flag, Globe, MessageCircle, PlusCircle, Search, SlidersHorizontal, UtensilsCrossed } from 'lucide-react';
import { Difficulty, PantryItem, Recipe, RecipeReviewNote, UserProfile } from '../types';
import { getTranslations } from '../i18n/translations';
import { calculateRecipeAvailability } from '../lib/calculations';
import { loadLocal, saveLocal } from '../lib/dataService';
import { searchRecipesSmart } from '../lib/recipeSearch';
import { RecipeCard } from '../components/RecipeCard';
import { RegionalView } from './RegionalView';
import { TUNISIA_GOVERNORATES } from '../data/tunisiaGovernorates';

export type RecipesSectionTab = 'tunisian' | 'regional' | 'international';

interface RecipeSuggestion {
  id: string;
  query: string;
  tab: RecipesSectionTab;
  createdAt: string;
}

interface RecipesViewProps {
  profile: UserProfile;
  recipes: Recipe[];
  pantry: PantryItem[];
  initialTab?: RecipesSectionTab;
  initialGovernorateId?: string;
  onSelectRecipe: (recipe: Recipe) => void;
  onToggleSave: (recipeId: string) => void;
  onAskChefWithQuery?: (query: string) => void;
  onOpenSuggestModal?: (prefillName: string) => void;
}

const TUNISIAN_FILTERS = [
  'all',
  'everyday',
  'sunday',
  'quick',
  'bread',
  'seafood',
  'soup',
  'salad',
  'sweet',
  'drink',
  'ramadan',
  'seasonal',
  'breakfast',
  'lunch',
  'dinner',
  'vegetarian',
] as const;

const INTL_FILTERS = ['all', 'mediterranean', 'international', 'quick', 'sports', 'soup', 'salad', 'sweet', 'drink'] as const;

export const RecipesView: React.FC<RecipesViewProps> = ({
  profile,
  recipes,
  pantry,
  initialTab = 'tunisian',
  initialGovernorateId,
  onSelectRecipe,
  onToggleSave,
  onAskChefWithQuery,
  onOpenSuggestModal,
}) => {
  const t = getTranslations(profile.language);
  const chefName = profile.chefName || t.defaultChefName;
  const [sectionTab, setSectionTab] = useState<RecipesSectionTab>(initialTab);
  const [queryText, setQueryText] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [difficulty, setDifficulty] = useState<'all' | Difficulty>('all');
  const [maxMinutes, setMaxMinutes] = useState<number>(200);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [showReviewQueue, setShowReviewQueue] = useState(false);
  const [suggestions, setSuggestions] = useState<RecipeSuggestion[]>(() =>
    loadLocal<RecipeSuggestion[]>('recipeSuggestions', [])
  );

  const savedSet = new Set(profile.savedRecipeIds);

  const tunisianRecipes = useMemo(
    () => recipes.filter((r) => r.cuisine === 'tunisian'),
    [recipes]
  );

  const internationalRecipes = useMemo(
    () => recipes.filter((r) => r.cuisine !== 'tunisian'),
    [recipes]
  );

  const reviewNotes = useMemo(
    () => loadLocal<RecipeReviewNote[]>('recipeReviews', []),
    [showReviewQueue]
  );

  const photoCount = useMemo(
    () => tunisianRecipes.filter((r) => Boolean(r.photo?.localPath)).length,
    [tunisianRecipes]
  );

  const activePool = sectionTab === 'international' ? internationalRecipes : tunisianRecipes;
  const otherPool = sectionTab === 'international' ? tunisianRecipes : internationalRecipes;

  const baseFilteredPool = useMemo(() => {
    return activePool.filter((r) => {
      if (selectedFilter !== 'all') {
        if (selectedFilter === 'everyday' && !r.isEveryday) return false;
        else if (selectedFilter === 'sunday' && !r.isSundayFamily) return false;
        else if (selectedFilter === 'bread' && !r.isBread) return false;
        else if (selectedFilter === 'seafood' && !r.isSeafood && !r.categories.includes('seafood')) return false;
        else if (selectedFilter === 'sweet' && !r.isSweet && !r.categories.includes('dessert')) return false;
        else if (selectedFilter === 'seasonal' && !r.isSeasonal) return false;
        else if (
          !['everyday', 'sunday', 'bread', 'seafood', 'sweet', 'seasonal'].includes(selectedFilter) &&
          !r.categories.includes(selectedFilter) &&
          r.cuisine !== selectedFilter
        ) {
          return false;
        }
      }
      if (difficulty !== 'all' && r.difficulty !== difficulty) return false;
      if (r.prepMinutes + r.cookMinutes > maxMinutes) return false;
      if (onlyAvailable) {
        const av = calculateRecipeAvailability(r, pantry, profile.householdSize);
        if (av.status !== 'available') return false;
      }
      return true;
    });
  }, [activePool, selectedFilter, difficulty, maxMinutes, onlyAvailable, pantry, profile.householdSize]);

  const searchResult = useMemo(
    () => searchRecipesSmart(queryText, baseFilteredPool, otherPool),
    [queryText, baseFilteredPool, otherPool]
  );

  const filtered = searchResult.exactMatches;
  const trimmedQuery = queryText.trim();
  const isAlreadySuggested = trimmedQuery.length > 0 && suggestions.some(
    (s) => s.query.toLowerCase() === trimmedQuery.toLowerCase()
  );

  const handleSuggestMissingRecipe = () => {
    const clean = trimmedQuery;
    if (!clean || isAlreadySuggested) return;
    const entry: RecipeSuggestion = {
      id: `sug_${Date.now()}`,
      query: clean,
      tab: sectionTab,
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...suggestions].slice(0, 50);
    setSuggestions(next);
    saveLocal('recipeSuggestions', next);
  };

  const getFilterLabel = (key: string): string => {
    if (key === 'everyday') return t.regional.catEveryday;
    if (key === 'sunday') return t.regional.catSunday;
    if (key === 'bread') return t.regional.catBread;
    if (key === 'seafood') return t.regional.catSeafood;
    if (key === 'sweet') return t.regional.catSweet;
    if (key === 'seasonal') return t.regional.catSeasonal;
    return (t.recipes as Record<string, string>)[key] || key;
  };

  const copy = profile.language === 'fr'
    ? {
        notFoundTitle: (q: string) => `« ${q} » n’est pas encore dans cet onglet`,
        notFoundDesc: 'Voici des résultats proches, ou demandez au chef personnel de vous la préparer et proposez-la pour le catalogue.',
        askChefBtn: (q: string) => `Demander à ${chefName} : « ${q} »`,
        suggestBtn: 'Vous ne trouvez pas cette recette ? Suggérez-la à DARNA CHEF.',
        suggestedDone: 'Suggestion enregistrée localement',
        otherTabTitle: sectionTab === 'international' ? 'Trouvé dans la cuisine tunisienne' : 'Trouvé dans la cuisine internationale',
        switchTabBtn: 'Ouvrir l’onglet',
        similarTitle: 'Recettes proches ou similaires',
        suggestionsHeading: 'Recettes suggérées par vous',
        filterNoResults: 'Aucune recette ne correspond à ces filtres. Essayez de réinitialiser les filtres.',
        resetFilters: 'Réinitialiser les filtres',
      }
    : profile.language === 'en'
    ? {
        notFoundTitle: (q: string) => `"${q}" is not in this tab yet`,
        notFoundDesc: 'Browse related matches below, ask your personal chef to prepare it, or suggest it for the catalog.',
        askChefBtn: (q: string) => `Ask ${chefName} for "${q}"`,
        suggestBtn: "Can't find this recipe? Suggest it to DARNA CHEF.",
        suggestedDone: 'Suggestion saved locally',
        otherTabTitle: sectionTab === 'international' ? 'Found in Tunisian Cuisine' : 'Found in International Recipes',
        switchTabBtn: 'Switch tab',
        similarTitle: 'Similar & related recipes',
        suggestionsHeading: 'Your suggested dishes',
        filterNoResults: 'No recipes match the current filters. Try resetting them.',
        resetFilters: 'Reset filters',
      }
    : {
        notFoundTitle: (q: string) => `« ${q} » مازالت مش موجودة في القسم هذا`,
        notFoundDesc: 'هاوم وصفات قريبة، وتنجم تسأل الشيف متاعك يحضّرهالك ولا تقترح نزيدوها للموسوعة.',
        askChefBtn: (q: string) => `اسأل ${chefName} يحضّرلك « ${q} »`,
        suggestBtn: 'ما لقيتش الوصفة هاذي؟ اقترحها لدارنا شيف.',
        suggestedDone: 'تم حفظ اقتراحك للمراجعة',
        otherTabTitle: sectionTab === 'international' ? 'لقيناها في المطبخ التونسي' : 'لقيناها في الوصفات العالمية',
        switchTabBtn: 'افتح القسم',
        similarTitle: 'وصفات قريبة أو تشبهلها',
        suggestionsHeading: 'اقتراحاتك لوصفات جديدة',
        filterNoResults: 'ما فماش وصفات تطابق الفلترات الحالية. جرّب رجّع الفلترات.',
        resetFilters: 'رجّع كل الوصفات',
      };

  const handleTabChange = (next: RecipesSectionTab) => {
    setSectionTab(next);
    setSelectedFilter('all');
    setQueryText('');
  };

  return (
    <div className="space-y-6 pb-8 dc-fade-up">
      {/* Section Header + Library Truthful Progress */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D2E]">
            {sectionTab === 'regional'
              ? t.regional.title
              : sectionTab === 'international'
              ? t.regional.tabInternational
              : t.regional.tabTunisian}
          </h1>
          <p className="text-xs text-[#115E46] font-medium tabular-nums">
            {t.regional.libraryStats(tunisianRecipes.length, photoCount, TUNISIA_GOVERNORATES.length)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowReviewQueue((v) => !v)}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-white border border-[#E5DECB] text-xs font-medium text-[#52625B] hover:border-[#C6973B] hover:text-[#0A3D2E]"
        >
          <Flag className="w-3.5 h-3.5" />
          <span>{t.regional.reviewQueueTitle}</span>
          {(reviewNotes.length + suggestions.length) > 0 && (
            <span className="tabular-nums text-[#9C6812] font-bold">({reviewNotes.length + suggestions.length})</span>
          )}
        </button>
      </div>

      {/* Review Queue Drawer (Lightweight Architecture for Ongoing Verification) */}
      {showReviewQueue && (
        <div className="rounded-2xl bg-white border border-[#E5DECB] p-4 space-y-3">
          <div className="text-xs font-bold text-[#0A3D2E]">{t.regional.reviewQueueTitle}</div>
          <p className="text-xs text-[#52625B]">{t.regional.targetProgress}</p>
          {reviewNotes.length === 0 ? (
            <p className="text-xs text-[#52625B] italic">{t.regional.reviewQueueEmpty}</p>
          ) : (
            <ul className="divide-y divide-[#F3EEE3]">
              {reviewNotes.map((rn) => {
                const rec = recipes.find((x) => x.id === rn.recipeId);
                return (
                  <li key={rn.recipeId} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-[#0A3D2E]">
                        {rec ? rec.title[profile.language] : rn.recipeId}
                      </span>
                      <p className="text-[#52625B]">{rn.note}</p>
                    </div>
                    <span className="text-[11px] text-[#9C6812]">{t.regional.needsCorrection}</span>
                  </li>
                );
              })}
            </ul>
          )}

          {suggestions.length > 0 && (
            <div className="pt-2 border-t border-[#E5DECB] space-y-1.5">
              <div className="text-xs font-bold text-[#0A3D2E]">
                {copy.suggestionsHeading} ({suggestions.length})
              </div>
              <ul className="flex flex-wrap gap-2">
                {suggestions.map((sug) => (
                  <li
                    key={sug.id}
                    className="px-2.5 py-1 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs font-medium text-[#0A3D2E]"
                  >
                    {sug.query}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Primary Section Tabs: Tunisian (Default) | Regional Map (24) | International */}
      <div className="flex gap-2 p-1.5 rounded-2xl bg-[#F3EEE3] overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => handleTabChange('tunisian')}
          className={`flex-1 min-w-[140px] min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
            sectionTab === 'tunisian'
              ? 'bg-[#0A3D2E] text-[#FAF7F0] shadow-sm'
              : 'text-[#52625B] hover:text-[#0A3D2E]'
          }`}
        >
          <UtensilsCrossed className="w-4 h-4 shrink-0" />
          <span>{t.regional.tabTunisian} ({tunisianRecipes.length})</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('regional')}
          className={`flex-1 min-w-[140px] min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
            sectionTab === 'regional'
              ? 'bg-[#0A3D2E] text-[#DFB968] shadow-sm'
              : 'text-[#52625B] hover:text-[#0A3D2E]'
          }`}
        >
          <Compass className="w-4 h-4 shrink-0" />
          <span>{t.regional.tabRegional} (24)</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('international')}
          className={`flex-1 min-w-[140px] min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
            sectionTab === 'international'
              ? 'bg-[#0A3D2E] text-[#FAF7F0] shadow-sm'
              : 'text-[#52625B] hover:text-[#0A3D2E]'
          }`}
        >
          <Globe className="w-4 h-4 shrink-0" />
          <span>{t.regional.tabInternational} ({internationalRecipes.length})</span>
        </button>
      </div>

      {/* Regional 24-Governorate Atlas View */}
      {sectionTab === 'regional' ? (
        <RegionalView
          profile={profile}
          tunisianRecipes={tunisianRecipes}
          pantry={pantry}
          initialGovernorateId={initialGovernorateId}
          onSelectRecipe={onSelectRecipe}
          onToggleSave={onToggleSave}
        />
      ) : (
        <>
          {/* Search & Filters */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#52625B] absolute top-1/2 -translate-y-1/2 start-4 pointer-events-none" />
              <input
                type="search"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={t.recipes.searchPlaceholder}
                className="w-full min-h-[48px] ps-11 pe-4 rounded-2xl bg-white border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {(sectionTab === 'international' ? INTL_FILTERS : TUNISIAN_FILTERS).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedFilter(cat)}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                    selectedFilter === cat
                      ? 'bg-[#0A3D2E] text-[#FAF7F0] border-[#0A3D2E]'
                      : 'bg-white text-[#52625B] border-[#E5DECB] hover:border-[#C6973B] hover:text-[#0A3D2E]'
                  }`}
                >
                  {getFilterLabel(cat)}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <SlidersHorizontal className="w-4 h-4 text-[#52625B] shrink-0" />
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'all' | Difficulty)}
                className="min-h-[40px] px-3 rounded-xl bg-white border border-[#E5DECB] text-[#13221C] focus:outline-none"
              >
                <option value="all">{t.recipes.filterAllDiff}</option>
                <option value="easy">{t.recipes.easy}</option>
                <option value="medium">{t.recipes.medium}</option>
                <option value="hard">{t.recipes.hard}</option>
              </select>

              <select
                value={maxMinutes}
                onChange={(e) => setMaxMinutes(Number(e.target.value))}
                className="min-h-[40px] px-3 rounded-xl bg-white border border-[#E5DECB] text-[#13221C] focus:outline-none"
              >
                <option value={200}>{t.recipes.totalTime}: {t.recipes.all}</option>
                <option value={25}>≤ 25 {t.recipes.minutes}</option>
                <option value={45}>≤ 45 {t.recipes.minutes}</option>
                <option value={75}>≤ 75 {t.recipes.minutes}</option>
              </select>

              <button
                type="button"
                onClick={() => setOnlyAvailable((v) => !v)}
                className={`min-h-[40px] px-3.5 rounded-xl border font-medium transition-colors whitespace-nowrap ${
                  onlyAvailable
                    ? 'bg-[#115E46] text-white border-[#115E46]'
                    : 'bg-white text-[#0A3D2E] border-[#E5DECB]'
                }`}
              >
                {t.recipes.filterAvailable}
              </button>

              <span className="ms-auto text-[#52625B] tabular-nums">
                {filtered.length} / {activePool.length}
              </span>
            </div>
          </div>

          {/* Results Grid — Smart Fallback Ensures Search Never Dead-Ends */}
          {filtered.length === 0 ? (
            <div className="space-y-6">
              {trimmedQuery ? (
                <div className="rounded-2xl bg-white border border-[#E5DECB] p-6 space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold text-[#0A3D2E]">
                      {copy.notFoundTitle(trimmedQuery)}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#52625B]">
                      {copy.notFoundDesc}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {onAskChefWithQuery && (
                      <button
                        type="button"
                        onClick={() => onAskChefWithQuery(trimmedQuery)}
                        className="min-h-[42px] px-4 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#115E46]"
                      >
                        <MessageCircle className="w-4 h-4 text-[#DFB968]" />
                        <span>{copy.askChefBtn(trimmedQuery)}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenSuggestModal
                          ? onOpenSuggestModal(trimmedQuery)
                          : handleSuggestMissingRecipe()
                      }
                      disabled={!onOpenSuggestModal && isAlreadySuggested}
                      className={`min-h-[42px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                        !onOpenSuggestModal && isAlreadySuggested
                          ? 'bg-[#F3EEE3] text-[#115E46] border-[#C6973B]'
                          : 'bg-[#FAF7F0] text-[#0A3D2E] border-[#C6973B] hover:bg-[#F3EEE3]'
                      }`}
                    >
                      {!onOpenSuggestModal && isAlreadySuggested ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <PlusCircle className="w-4 h-4 text-[#9C6812]" />
                      )}
                      <span>{!onOpenSuggestModal && isAlreadySuggested ? copy.suggestedDone : copy.suggestBtn}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-white border border-[#E5DECB] p-8 text-center space-y-3">
                  <p className="text-sm text-[#52625B]">{copy.filterNoResults}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFilter('all');
                      setDifficulty('all');
                      setMaxMinutes(200);
                      setOnlyAvailable(false);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-xs font-semibold"
                  >
                    {copy.resetFilters}
                  </button>
                </div>
              )}

              {trimmedQuery && searchResult.otherCuisineMatches.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-[#0A3D2E]">
                      {copy.otherTabTitle} ({searchResult.otherCuisineMatches.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSectionTab(sectionTab === 'international' ? 'tunisian' : 'international')}
                      className="text-xs font-semibold text-[#9C6812] hover:underline"
                    >
                      {copy.switchTabBtn}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {searchResult.otherCuisineMatches.map((recipe) => (
                      <RecipeCard
                        key={recipe.id}
                        recipe={recipe}
                        language={profile.language}
                        pantry={pantry}
                        householdSize={profile.householdSize}
                        isSaved={savedSet.has(recipe.id)}
                        onSelect={onSelectRecipe}
                        onToggleSave={onToggleSave}
                      />
                    ))}
                  </div>
                </div>
              )}

              {trimmedQuery && searchResult.similarMatches.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0A3D2E]">
                    {copy.similarTitle}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {searchResult.similarMatches.map((recipe) => (
                      <RecipeCard
                        key={recipe.id}
                        recipe={recipe}
                        language={profile.language}
                        pantry={pantry}
                        householdSize={profile.householdSize}
                        isSaved={savedSet.has(recipe.id)}
                        onSelect={onSelectRecipe}
                        onToggleSave={onToggleSave}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filtered.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    language={profile.language}
                    pantry={pantry}
                    householdSize={profile.householdSize}
                    isSaved={savedSet.has(recipe.id)}
                    onSelect={onSelectRecipe}
                    onToggleSave={onToggleSave}
                  />
                ))}
              </div>
              {trimmedQuery && onOpenSuggestModal && (
                <div className="rounded-2xl bg-[#F3EEE3] border border-[#E5DECB] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#52625B]">{copy.suggestBtn}</span>
                  <button
                    type="button"
                    onClick={() => onOpenSuggestModal(trimmedQuery)}
                    className="min-h-[38px] px-4 rounded-xl bg-white border border-[#C6973B] text-xs font-semibold text-[#0A3D2E] inline-flex items-center gap-1.5 hover:bg-[#FAF7F0]"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-[#9C6812]" />
                    <span>{copy.suggestBtn}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
