import React from 'react';
import { Cloud, CloudRain, Compass, MapPin, MessageCircle, Moon, Sun, ThermometerSnowflake } from 'lucide-react';
import {
  CommunityRecipe,
  MealPlanEntry,
  NavSection,
  PantryItem,
  Recipe,
  UserProfile,
  WeatherData,
} from '../types';
import { getTranslations } from '../i18n/translations';
import { TUNISIA_CITIES } from '../data/cities';
import { calculateRecipeAvailability } from '../lib/calculations';
import { BrandLogo } from '../components/BrandLogo';
import { RecipeCard } from '../components/RecipeCard';

interface HomeViewProps {
  profile: UserProfile;
  recipes: Recipe[];
  pantry: PantryItem[];
  mealPlans: MealPlanEntry[];
  communityRecipes: CommunityRecipe[];
  weather: WeatherData;
  onSelectCity: (cityId: string) => void;
  onUseLocation: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onToggleSave: (recipeId: string) => void;
  onOpenAIChef: () => void;
  onNavigate: (
    section: NavSection,
    plannerTab?: 'weekly' | 'nutrition' | 'ramadan',
    recipesTab?: 'tunisian' | 'regional' | 'international'
  ) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  recipes,
  pantry,
  mealPlans,
  communityRecipes,
  weather,
  onSelectCity,
  onUseLocation,
  onSelectRecipe,
  onToggleSave,
  onOpenAIChef,
  onNavigate,
}) => {
  const t = getTranslations(profile.language);
  const chefName = profile.chefName || t.defaultChefName;
  const savedSet = new Set(profile.savedRecipeIds);

  const weatherCondition = weather.available && weather.condition ? weather.condition : 'mild';
  const weatherMessage =
    weatherCondition === 'cold'
      ? t.welcome.weatherCold
      : weatherCondition === 'hot'
      ? t.welcome.weatherHot
      : weatherCondition === 'rainy'
      ? t.welcome.weatherRainy
      : t.welcome.weatherMild;

  const weatherPicks = recipes.filter((r) => r.weatherSuitability.includes(weatherCondition)).slice(0, 6);

  // Prioritize recipes that are available or use expiring ingredients
  const pantryReady = [...recipes]
    .map((recipe) => ({
      recipe,
      avail: calculateRecipeAvailability(recipe, pantry, profile.householdSize),
    }))
    .sort((a, b) => {
      const scoreA = (a.avail.usesExpiringItem ? 10 : 0) + (a.avail.status === 'available' ? 5 : a.avail.status === 'missing_few' ? 2 : 0);
      const scoreB = (b.avail.usesExpiringItem ? 10 : 0) + (b.avail.status === 'available' ? 5 : b.avail.status === 'missing_few' ? 2 : 0);
      return scoreB - scoreA;
    })
    .slice(0, 6)
    .map((x) => x.recipe);

  const tunisianRecipes = recipes.filter((r) => r.cuisine === 'tunisian');
  const tunisianPopular = tunisianRecipes.filter((r) => r.isEveryday || r.isFeatured).slice(0, 6);
  const internationalPicks = recipes.filter((r) => r.cuisine !== 'tunisian');
  const sportsPicks = recipes.filter((r) => r.isSports);
  const quickPicks = tunisianRecipes.filter((r) => r.isQuick).slice(0, 6);
  const todayPick = tunisianRecipes[0] || pantryReady[0] || recipes[0];
  const tunisianPhotoCount = tunisianRecipes.filter((r) => Boolean(r.photo?.localPath)).length;

  const WeatherIcon =
    weatherCondition === 'rainy'
      ? CloudRain
      : weatherCondition === 'cold'
      ? ThermometerSnowflake
      : weatherCondition === 'hot'
      ? Sun
      : Cloud;

  return (
    <div className="space-y-8 pb-8 dc-fade-up">
      {/* Hero Personalized Welcome */}
      <section className="rounded-3xl bg-[#0A3D2E] text-[#FAF7F0] p-5 sm:p-8 relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center gap-3.5">
              <BrandLogo size="lg" className="border-2 border-[#DFB968]/70 shadow-md" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#DFB968]">{t.brandName} · {t.slogan}</p>
                <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold leading-snug text-[#FAF7F0]">
                  {t.welcome.intro(chefName)}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenAIChef}
                className="min-h-[48px] px-5 rounded-xl bg-[#DFB968] text-[#06291F] font-bold text-sm inline-flex items-center gap-2 hover:bg-[#e8ca85] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t.welcome.askChefCta}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectRecipe(todayPick)}
                className="min-h-[48px] px-5 rounded-xl bg-[#FAF7F0]/12 border border-[#FAF7F0]/25 text-[#FAF7F0] font-medium text-sm hover:bg-[#FAF7F0]/20 transition-colors whitespace-nowrap"
              >
                {t.welcome.todayPick}: {todayPick.title[profile.language]}
              </button>
            </div>
          </div>

          {/* Live Weather Card */}
          <div className="lg:col-span-4 rounded-2xl bg-[#06291F]/65 border border-[#DFB968]/25 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#DFB968]">
                <WeatherIcon className="w-4 h-4" />
                <span>{weather.available ? t.welcome.weatherLive : t.welcome.weatherUnavailable}</span>
              </div>
              {weather.available && typeof weather.temperatureC === 'number' && (
                <span className="text-2xl font-bold tabular-nums text-[#FAF7F0]">
                  {weather.temperatureC}°C
                </span>
              )}
            </div>

            <p className="text-xs text-[#FAF7F0]/85 leading-relaxed">{weatherMessage}</p>

            <div className="flex items-center gap-2">
              <select
                value={profile.city}
                onChange={(e) => onSelectCity(e.target.value)}
                aria-label={t.welcome.selectCity}
                className="flex-1 min-h-[40px] px-2.5 rounded-lg bg-[#0A3D2E] border border-[#FAF7F0]/20 text-xs text-[#FAF7F0] focus:outline-none"
              >
                {TUNISIA_CITIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name[profile.language]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onUseLocation}
                title={t.welcome.useLocation}
                aria-label={t.welcome.useLocation}
                className="min-w-[40px] min-h-[40px] rounded-lg bg-[#FAF7F0]/12 hover:bg-[#FAF7F0]/20 flex items-center justify-center shrink-0"
              >
                <MapPin className="w-4 h-4 text-[#DFB968]" />
              </button>
            </div>

            {weather.available && weather.updatedAt && (
              <p className="text-[11px] text-[#FAF7F0]/60 tabular-nums">
                {t.welcome.updatedAt}: {weather.updatedAt.replace('T', ' ').slice(0, 16)} · {weather.source}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Discover Tunisia's 24 Governorates Atlas Banner */}
      <section className="rounded-3xl bg-white border border-[#C6973B]/45 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0A3D2E] text-[#DFB968] flex items-center justify-center shrink-0">
            <Compass className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#9C6812] tabular-nums">
              {t.regional.libraryStats(tunisianRecipes.length, tunisianPhotoCount, 24)}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0A3D2E]">
              {t.regional.title}
            </h2>
            <p className="text-xs text-[#52625B] max-w-xl leading-relaxed">
              {t.regional.subtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('recipes', undefined, 'regional')}
          className="min-h-[46px] px-5 rounded-xl bg-[#0A3D2E] text-[#DFB968] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 hover:bg-[#115E46] transition-colors whitespace-nowrap shrink-0"
        >
          <Compass className="w-4 h-4" />
          <span>{t.regional.openAtlas}</span>
        </button>
      </section>

      {/* Ramadan & Weekly Snapshot Strip */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('planner', 'ramadan')}
          className="text-start rounded-2xl bg-white border border-[#E5DECB] p-5 flex items-center justify-between gap-4 hover:border-[#C6973B] transition-colors"
        >
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#9C6812]">{t.welcome.ramadanBanner}</div>
            <h2 className="font-display text-lg font-bold text-[#0A3D2E]">{t.planner.ramadanTitle}</h2>
            <p className="text-xs text-[#52625B]">{t.planner.ramadanPreview}</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#0A3D2E] text-[#DFB968] flex items-center justify-center shrink-0">
            <Moon className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('planner', 'weekly')}
          className="text-start rounded-2xl bg-white border border-[#E5DECB] p-5 flex items-center justify-between gap-4 hover:border-[#C6973B] transition-colors"
        >
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#115E46]">{t.welcome.weeklySnapshot}</div>
            <h2 className="font-display text-lg font-bold text-[#0A3D2E] tabular-nums">
              {mealPlans.length} / 28 {t.nav.planner}
            </h2>
            <p className="text-xs text-[#52625B]">{t.planner.subtitle}</p>
          </div>
          <span className="text-xs font-semibold text-[#0A3D2E] whitespace-nowrap shrink-0">
            {t.welcome.seeAll} →
          </span>
        </button>
      </section>

      {/* Pantry-Matched Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0A3D2E]">
            {t.welcome.pantrySection}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('pantry')}
            className="text-xs font-semibold text-[#115E46] hover:underline whitespace-nowrap shrink-0"
          >
            {t.nav.pantry}
          </button>
        </div>
        <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
          {pantryReady.map((recipe) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              language={profile.language}
              pantry={pantry}
              householdSize={profile.householdSize}
              isSaved={savedSet.has(recipe.id)}
              onSelect={onSelectRecipe}
              onToggleSave={onToggleSave}
              compact
            />
          ))}
        </div>
      </section>

      {/* Weather-Based Picks */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0A3D2E]">
            {t.welcome.weatherSection}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('recipes')}
            className="text-xs font-semibold text-[#115E46] hover:underline whitespace-nowrap shrink-0"
          >
            {t.welcome.seeAll}
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {weatherPicks.slice(0, 3).map((recipe) => (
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
      </section>

      {/* Popular Tunisian Recipes */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0A3D2E]">
            {t.welcome.tunisianPopular}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('recipes')}
            className="text-xs font-semibold text-[#115E46] hover:underline whitespace-nowrap shrink-0"
          >
            {t.welcome.seeAll}
          </button>
        </div>
        <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
          {tunisianPopular.map((recipe) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              language={profile.language}
              pantry={pantry}
              householdSize={profile.householdSize}
              isSaved={savedSet.has(recipe.id)}
              onSelect={onSelectRecipe}
              onToggleSave={onToggleSave}
              compact
            />
          ))}
        </div>
      </section>

      {/* Quick Meals & Sports Nutrition */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold text-[#0A3D2E]">{t.welcome.quickMeals}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {quickPicks.slice(0, 4).map((recipe) => (
              <button
                key={recipe.id}
                type="button"
                onClick={() => onSelectRecipe(recipe)}
                className="text-start rounded-2xl bg-white border border-[#E5DECB] p-4 hover:border-[#C6973B] transition-colors flex flex-col gap-1"
              >
                <span className="text-xs text-[#52625B] tabular-nums">
                  {recipe.prepMinutes + recipe.cookMinutes} {t.recipes.minutes} · {t.recipes[recipe.difficulty]}
                </span>
                <span className="font-display font-bold text-[#0A3D2E] line-clamp-1">{recipe.title[profile.language]}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#0A3D2E]">{t.welcome.sportsSection}</h2>
            <button
              type="button"
              onClick={() => onNavigate('planner', 'nutrition')}
              className="text-xs font-semibold text-[#115E46] hover:underline"
            >
              {t.welcome.seeAll}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sportsPicks.slice(0, 4).map((recipe) => (
              <button
                key={recipe.id}
                type="button"
                onClick={() => onSelectRecipe(recipe)}
                className="text-start rounded-2xl bg-white border border-[#E5DECB] p-4 hover:border-[#C6973B] transition-colors flex flex-col gap-1"
              >
                <span className="text-xs text-[#115E46] tabular-nums">
                  ~{recipe.nutritionPerServing?.protein ?? 0}g {t.recipes.protein} · ~{recipe.nutritionPerServing?.calories ?? 0} {t.recipes.calories}
                </span>
                <span className="font-display font-bold text-[#0A3D2E] line-clamp-1">{recipe.title[profile.language]}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* International & Community Preview */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-[#0A3D2E]">{t.welcome.internationalSection}</h2>
          <button
            type="button"
            onClick={() => onNavigate('recipes', undefined, 'international')}
            className="text-xs font-semibold text-[#115E46] hover:underline whitespace-nowrap shrink-0"
          >
            {t.welcome.seeAll}
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {internationalPicks.map((recipe) => (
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
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-[#0A3D2E]">{t.welcome.communityLatest}</h2>
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="text-xs font-semibold text-[#115E46] hover:underline whitespace-nowrap shrink-0"
          >
            {t.welcome.seeAll}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {communityRecipes.slice(0, 2).map((cr) => (
            <button
              key={cr.id}
              type="button"
              onClick={() => onNavigate('community')}
              className="text-start rounded-2xl bg-white border border-[#E5DECB] p-5 hover:border-[#C6973B] transition-colors space-y-1.5"
            >
              <div className="text-xs text-[#52625B]">
                {cr.authorName} · {cr.prepMinutes + cr.cookMinutes} {t.recipes.minutes}
                {cr.isDemo ? ` · ${t.community.demoLabel}` : ''}
              </div>
              <h3 className="font-display text-lg font-bold text-[#0A3D2E]">{cr.title}</h3>
              <p className="text-xs text-[#52625B] line-clamp-2">{cr.description}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
