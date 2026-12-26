import React, { useMemo, useState } from 'react';
import { BookOpen, Compass, MapPin, Sparkles, Wheat } from 'lucide-react';
import { MacroRegion, PantryItem, ProvenanceType, Recipe, UserProfile } from '../types';
import { getTranslations } from '../i18n/translations';
import { GOVERNORATE_BY_ID, TUNISIA_GOVERNORATES } from '../data/tunisiaGovernorates';
import { TunisiaMap } from '../components/TunisiaMap';
import { RecipeCard } from '../components/RecipeCard';

interface RegionalViewProps {
  profile: UserProfile;
  tunisianRecipes: Recipe[];
  pantry: PantryItem[];
  initialGovernorateId?: string;
  onSelectRecipe: (recipe: Recipe) => void;
  onToggleSave: (recipeId: string) => void;
}

const MACRO_ORDER: MacroRegion[] = [
  'grand_tunis',
  'north_coast',
  'cap_bon',
  'north_west',
  'sahel',
  'center',
  'sfax',
  'south_east',
  'south_west',
];

export const RegionalView: React.FC<RegionalViewProps> = ({
  profile,
  tunisianRecipes,
  pantry,
  initialGovernorateId = 'tunis',
  onSelectRecipe,
  onToggleSave,
}) => {
  const t = getTranslations(profile.language);
  const lang = profile.language;
  const savedSet = new Set(profile.savedRecipeIds);

  const [selectedGovId, setSelectedGovId] = useState<string>(
    GOVERNORATE_BY_ID[initialGovernorateId] ? initialGovernorateId : 'tunis'
  );
  const [originFilter, setOriginFilter] = useState<'all' | ProvenanceType>('all');

  const selectedGov = GOVERNORATE_BY_ID[selectedGovId] || TUNISIA_GOVERNORATES[0];

  const recipeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const gov of TUNISIA_GOVERNORATES) {
      counts[gov.id] = tunisianRecipes.filter((r) => r.governorateIds?.includes(gov.id)).length;
    }
    return counts;
  }, [tunisianRecipes]);

  const govRecipes = useMemo(() => {
    return tunisianRecipes
      .filter((r) => r.governorateIds?.includes(selectedGov.id))
      .filter((r) => (originFilter === 'all' ? true : r.originType === originFilter))
      .sort((a, b) => {
        const rank = (type?: ProvenanceType) => (type === 'origin' ? 0 : type === 'associated' ? 1 : 2);
        return rank(a.originType) - rank(b.originType);
      });
  }, [tunisianRecipes, selectedGov.id, originFilter]);

  const photoCount = useMemo(
    () => tunisianRecipes.filter((r) => Boolean(r.photo?.localPath)).length,
    [tunisianRecipes]
  );

  const groupedGovernorates = useMemo(() => {
    return MACRO_ORDER.map((region) => ({
      region,
      label: t.regional.macroRegions[region],
      items: TUNISIA_GOVERNORATES.filter((g) => g.macroRegion === region),
    }));
  }, [t.regional.macroRegions]);

  const handleSelectGov = (id: string) => {
    setSelectedGovId(id);
    setOriginFilter('all');
  };

  return (
    <div className="space-y-8 pb-8 dc-fade-up">
      {/* Header Banner */}
      <section className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#9C6812]">
          <Compass className="w-4 h-4" />
          <span>{t.regional.allGovernorates}</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0A3D2E]">
          {t.regional.title}
        </h1>
        <p className="text-sm text-[#52625B] max-w-2xl leading-relaxed">{t.regional.subtitle}</p>
        <p className="text-xs font-medium text-[#115E46] tabular-nums">
          {t.regional.libraryStats(tunisianRecipes.length, photoCount, TUNISIA_GOVERNORATES.length)}
        </p>
      </section>

      {/* Interactive Map + Quick 24-Governorate Selector */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5">
          <TunisiaMap
            governorates={TUNISIA_GOVERNORATES}
            selectedId={selectedGov.id}
            recipeCounts={recipeCounts}
            language={lang}
            onSelect={handleSelectGov}
          />
        </div>

        <div className="lg:col-span-7 space-y-4">
          <p className="text-xs font-medium text-[#52625B]">{t.regional.selectPrompt}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {groupedGovernorates.map((group) => (
              <div
                key={group.region}
                className="rounded-2xl bg-white border border-[#E5DECB] p-3.5 space-y-2"
              >
                <div className="text-xs font-bold text-[#9C6812]">{group.label}</div>
                <div className="flex flex-wrap gap-1.5">
                  {group.items.map((gov) => {
                    const active = gov.id === selectedGov.id;
                    return (
                      <button
                        key={gov.id}
                        type="button"
                        onClick={() => handleSelectGov(gov.id)}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors border ${
                          active
                            ? 'bg-[#0A3D2E] text-[#DFB968] border-[#0A3D2E]'
                            : 'bg-[#FAF7F0] text-[#13221C] border-[#E5DECB] hover:border-[#C6973B]'
                        }`}
                      >
                        {gov.name[lang]}
                        <span className={`ms-1.5 text-[10px] tabular-nums ${active ? 'text-[#FAF7F0]/80' : 'text-[#52625B]'}`}>
                          ({recipeCounts[gov.id] || 0})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Selected Governorate Culinary Profile */}
      <section className="rounded-3xl bg-white border border-[#E5DECB] p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F3EEE3] pb-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#115E46]">
              <MapPin className="w-3.5 h-3.5" />
              <span>{t.regional.macroRegions[selectedGov.macroRegion]}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D2E]">
              {selectedGov.name[lang]}
            </h2>
            <p className="text-sm text-[#52625B] max-w-2xl leading-relaxed">
              {selectedGov.foodIdentity[lang]}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FAF7F0] border border-[#E5DECB] px-4 py-3 text-center shrink-0">
            <div className="text-2xl font-bold text-[#0A3D2E] tabular-nums">
              {recipeCounts[selectedGov.id] || 0}
            </div>
            <div className="text-[11px] text-[#52625B]">
              {lang === 'tn' ? 'وصفات موثّقة' : lang === 'fr' ? 'recettes vérifiées' : 'verified recipes'}
            </div>
          </div>
        </div>

        {/* Regional Heritage Details Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-[#FAF7F0] p-4 space-y-2">
            <h3 className="text-xs font-bold text-[#0A3D2E] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#C6973B]" />
              {t.regional.ingredients}
            </h3>
            <ul className="space-y-1 text-xs text-[#52625B]">
              {selectedGov.traditionalIngredients[lang].map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-[#FAF7F0] p-4 space-y-2">
            <h3 className="text-xs font-bold text-[#0A3D2E] flex items-center gap-1.5">
              <Wheat className="w-3.5 h-3.5 text-[#C6973B]" />
              {t.regional.breads}
            </h3>
            <ul className="space-y-1 text-xs text-[#52625B]">
              {selectedGov.famousBreads[lang].map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-[#FAF7F0] p-4 space-y-2">
            <h3 className="text-xs font-bold text-[#0A3D2E] flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#C6973B]" />
              {t.regional.sweets}
            </h3>
            <ul className="space-y-1 text-xs text-[#52625B]">
              {selectedGov.sweetsAndPastries[lang].map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-[#FAF7F0] p-4 space-y-2">
            <h3 className="text-xs font-bold text-[#0A3D2E]">{t.regional.everyday}</h3>
            <ul className="space-y-1 text-xs text-[#52625B]">
              {selectedGov.everydayMeals[lang].map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-[#FAF7F0] p-4 space-y-2">
            <h3 className="text-xs font-bold text-[#0A3D2E]">{t.regional.seasonal}</h3>
            <ul className="space-y-1 text-xs text-[#52625B]">
              {selectedGov.seasonalDishes[lang].map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-[#0A3D2E] text-[#FAF7F0] p-4 space-y-2">
            <h3 className="text-xs font-bold text-[#DFB968]">{t.regional.facts}</h3>
            <ul className="space-y-1.5 text-xs text-[#FAF7F0]/90 leading-relaxed">
              {selectedGov.culinaryFacts[lang].map((fact, idx) => (
                <li key={idx}>• {fact}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Recipes Linked to This Governorate */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0A3D2E]">
            {t.regional.recipesHeading} — {selectedGov.name[lang]}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {([
              ['all', t.regional.originFilterAll],
              ['origin', t.regional.originFilterOrigin],
              ['associated', t.regional.originFilterAssociated],
              ['national', t.regional.originFilterNational],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setOriginFilter(key)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                  originFilter === key
                    ? 'bg-[#0A3D2E] text-[#FAF7F0] border-[#0A3D2E]'
                    : 'bg-white text-[#52625B] border-[#E5DECB] hover:border-[#C6973B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {govRecipes.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E5DECB] p-8 text-center text-sm text-[#52625B]">
            {t.recipes.noResults}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {govRecipes.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                language={lang}
                pantry={pantry}
                householdSize={profile.householdSize}
                isSaved={savedSet.has(recipe.id)}
                onSelect={onSelectRecipe}
                onToggleSave={onToggleSave}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
