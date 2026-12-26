import React, { useMemo, useState } from 'react';
import { Calendar, Moon, Plus, ShoppingCart, Sparkles, Trash2 } from 'lucide-react';
import {
  ActivityLevel,
  Goal,
  MealPlanEntry,
  MealSlot,
  PantryItem,
  PrayerTimesData,
  Recipe,
  ShoppingItem,
  UserProfile,
} from '../types';
import { getTranslations } from '../i18n/translations';
import {
  calculateDailyNutritionTargets,
  getWeekDateKeys,
  scaleIngredientQuantity,
} from '../lib/calculations';
import { TUNISIA_CITIES } from '../data/cities';

interface PlannerViewProps {
  profile: UserProfile;
  recipes: Recipe[];
  pantry: PantryItem[];
  mealPlans: MealPlanEntry[];
  prayerTimes: PrayerTimesData;
  initialTab?: 'weekly' | 'nutrition' | 'ramadan';
  onSetMeal: (entry: MealPlanEntry) => void;
  onRemoveMeal: (planId: string) => void;
  onGenerateWeekPlan: (entries: MealPlanEntry[]) => void;
  onAddIngredientsToShopping: (items: Array<Omit<ShoppingItem, 'id' | 'purchased' | 'addedToPantry'>>) => void;
  onUpdateProfile: (updates: Partial<UserProfile>) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onSelectCity: (cityId: string) => void;
}

const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export const PlannerView: React.FC<PlannerViewProps> = ({
  profile,
  recipes,
  mealPlans,
  prayerTimes,
  initialTab = 'weekly',
  onSetMeal,
  onRemoveMeal,
  onGenerateWeekPlan,
  onAddIngredientsToShopping,
  onUpdateProfile,
  onSelectRecipe,
  onSelectCity,
}) => {
  const t = getTranslations(profile.language);
  const [tab, setTab] = useState<'weekly' | 'nutrition' | 'ramadan'>(initialTab);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [pickerSlot, setPickerSlot] = useState<MealSlot | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Nutrition calculator form state
  const [age, setAge] = useState(profile.age ?? 30);
  const [heightCm, setHeightCm] = useState(profile.heightCm ?? 170);
  const [weightKg, setWeightKg] = useState(profile.weightKg ?? 70);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(profile.activityLevel ?? 'moderate');
  const [goal, setGoal] = useState<Goal>(profile.goal ?? 'balanced');

  const weekKeys = useMemo(() => getWeekDateKeys(0), []);
  const activeDateKey = weekKeys[selectedDayIdx];

  const targets = useMemo(
    () => calculateDailyNutritionTargets({ age, heightCm, weightKg, activityLevel, goal }),
    [age, heightCm, weightKg, activityLevel, goal]
  );

  const dayEntries = mealPlans.filter((m) => m.dateKey === activeDateKey);

  const dayNutrition = useMemo(() => {
    return dayEntries.reduce(
      (acc, entry) => {
        const rec = recipes.find((r) => r.id === entry.recipeId);
        if (!rec?.nutritionPerServing) return acc;
        return {
          calories: acc.calories + rec.nutritionPerServing.calories,
          protein: acc.protein + rec.nutritionPerServing.protein,
          carbs: acc.carbs + rec.nutritionPerServing.carbs,
          fat: acc.fat + rec.nutritionPerServing.fat,
        };
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [dayEntries, recipes]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const handleAutoGenerate = () => {
    const breakfastPool = recipes.filter((r) => r.categories.includes('breakfast'));
    const mainPool = recipes.filter((r) => r.categories.includes('lunch') || r.categories.includes('dinner'));
    const snackPool = recipes.filter((r) => r.categories.includes('drink') || r.categories.includes('dessert') || r.categories.includes('salad'));

    const generated: MealPlanEntry[] = [];
    weekKeys.forEach((dateKey, dIdx) => {
      const pick = (pool: Recipe[], offset: number) => pool[(dIdx + offset) % pool.length] || recipes[0];
      const bf = pick(breakfastPool, 0);
      const ln = pick(mainPool, 1);
      const dn = pick(mainPool, 3);
      const sn = pick(snackPool, 0);
      [
        { slot: 'breakfast' as MealSlot, r: bf },
        { slot: 'lunch' as MealSlot, r: ln },
        { slot: 'dinner' as MealSlot, r: dn },
        { slot: 'snack' as MealSlot, r: sn },
      ].forEach(({ slot, r }) => {
        generated.push({
          id: `mp_${dateKey}_${slot}`,
          dateKey,
          slot,
          recipeId: r.id,
          recipeTitle: r.title[profile.language],
          servings: profile.householdSize,
        });
      });
    });

    onGenerateWeekPlan(generated);
    showToast(t.planner.generatedMsg);
  };

  const handleSendPlanToShopping = () => {
    const items: Array<Omit<ShoppingItem, 'id' | 'purchased' | 'addedToPantry'>> = [];
    for (const entry of mealPlans) {
      const rec = recipes.find((r) => r.id === entry.recipeId);
      if (!rec) continue;
      for (const ing of rec.ingredients) {
        items.push({
          name: ing.name[profile.language],
          normalizedKey: ing.normalizedKey,
          quantity: scaleIngredientQuantity(ing.quantity, rec.servings, entry.servings),
          unit: ing.unit,
          category: ing.category,
          sourceRecipeIds: [rec.id],
        });
      }
    }
    if (items.length === 0) return;
    onAddIngredientsToShopping(items);
    showToast(t.planner.shoppingAddedMsg);
  };

  const formatDayLabel = (dateKey: string) => {
    const d = new Date(`${dateKey}T12:00:00`);
    const locale = profile.language === 'fr' ? 'fr-FR' : profile.language === 'en' ? 'en-US' : 'ar-TN';
    return {
      weekday: d.toLocaleDateString(locale, { weekday: 'short' }),
      dayNum: d.getDate(),
    };
  };

  const iftarRecipes = recipes.filter((r) => r.ramadanSlot === 'iftar');
  const suhoorRecipes = recipes.filter((r) => r.ramadanSlot === 'suhoor');
  const ramadanSweetDrinks = recipes.filter((r) => r.ramadanSlot === 'dessert' || r.ramadanSlot === 'drink');

  return (
    <div className="space-y-6 pb-8 dc-fade-up">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D2E]">{t.planner.title}</h1>
        <p className="text-sm text-[#52625B]">{t.planner.subtitle}</p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F3EEE3] w-fit">
        {([
          { id: 'weekly', label: t.planner.tabWeekly },
          { id: 'nutrition', label: t.planner.tabNutrition },
          { id: 'ramadan', label: t.planner.tabRamadan },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === item.id ? 'bg-white text-[#0A3D2E] shadow-sm' : 'text-[#52625B] hover:text-[#0A3D2E]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {toast && (
        <div role="status" className="rounded-xl bg-[#115E46] text-white text-xs font-medium px-4 py-3">
          {toast}
        </div>
      )}

      {/* WEEKLY PLANNER */}
      {tab === 'weekly' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleAutoGenerate}
              className="min-h-[44px] px-4 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#115E46]"
            >
              <Sparkles className="w-4 h-4 text-[#DFB968]" />
              <span>{t.planner.generateWeek}</span>
            </button>
            <button
              type="button"
              onClick={handleSendPlanToShopping}
              disabled={mealPlans.length === 0}
              className="min-h-[44px] px-4 rounded-xl border border-[#C6973B] bg-white text-[#0A3D2E] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#C6973B]/10 disabled:opacity-40"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>{t.planner.addToShopping}</span>
            </button>
          </div>

          {/* Horizontal Day Selector */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {weekKeys.map((dk, idx) => {
              const label = formatDayLabel(dk);
              return (
                <button
                  key={dk}
                  type="button"
                  onClick={() => setSelectedDayIdx(idx)}
                  className={`min-w-[64px] min-h-[64px] rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 ${
                    selectedDayIdx === idx
                      ? 'bg-[#0A3D2E] text-[#FAF7F0] border-[#0A3D2E]'
                      : 'bg-white text-[#13221C] border-[#E5DECB] hover:border-[#C6973B]'
                  }`}
                >
                  <span className="text-[11px] opacity-80">{label.weekday}</span>
                  <span className="text-lg font-bold tabular-nums">{label.dayNum}</span>
                </button>
              );
            })}
          </div>

          {/* Day Totals */}
          <div className="rounded-2xl bg-white border border-[#E5DECB] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div>
              <div className="text-xs text-[#52625B]">{t.planner.dailyCalories}</div>
              <div className="text-lg font-bold text-[#0A3D2E] tabular-nums">
                {dayNutrition.calories} <span className="text-xs font-normal text-[#52625B]">/ {targets.calories}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#52625B]">{t.planner.dailyProtein}</div>
              <div className="text-lg font-bold text-[#0A3D2E] tabular-nums">
                {dayNutrition.protein}g <span className="text-xs font-normal text-[#52625B]">/ {targets.proteinG}g</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#52625B]">{t.planner.dailyCarbs}</div>
              <div className="text-lg font-bold text-[#0A3D2E] tabular-nums">
                {dayNutrition.carbs}g
              </div>
            </div>
            <div>
              <div className="text-xs text-[#52625B]">{t.planner.dailyFat}</div>
              <div className="text-lg font-bold text-[#0A3D2E] tabular-nums">
                {dayNutrition.fat}g
              </div>
            </div>
          </div>

          {/* Meal Slots */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SLOTS.map((slot) => {
              const entry = dayEntries.find((m) => m.slot === slot);
              const rec = entry ? recipes.find((r) => r.id === entry.recipeId) : null;
              return (
                <div key={slot} className="rounded-2xl bg-white border border-[#E5DECB] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#115E46] inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {t.planner[slot]}
                    </span>
                    {entry && (
                      <button
                        type="button"
                        onClick={() => onRemoveMeal(entry.id)}
                        aria-label={t.planner.clearSlot}
                        className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#52625B] hover:text-[#9C381F]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {rec ? (
                    <button
                      type="button"
                      onClick={() => onSelectRecipe(rec)}
                      className="text-start space-y-1 hover:opacity-85"
                    >
                      <h3 className="font-display text-lg font-bold text-[#0A3D2E]">{rec.title[profile.language]}</h3>
                      <p className="text-xs text-[#52625B] tabular-nums">
                        {entry?.servings} {t.recipes.servings} · ~{rec.nutritionPerServing?.calories ?? 0} {t.recipes.calories}
                      </p>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPickerSlot(slot)}
                      className="min-h-[56px] rounded-xl border border-dashed border-[#C6973B]/70 text-xs font-semibold text-[#0A3D2E] inline-flex items-center justify-center gap-1.5 hover:bg-[#FAF7F0]"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{t.planner.emptySlot}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* NUTRITION & SPORTS */}
      {tab === 'nutrition' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#0A3D2E]">{t.planner.nutritionTitle}</h2>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#52625B] mb-1">{t.planner.age}</label>
                <input
                  type="number"
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value) || 25)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E5DECB] bg-[#FAF7F0] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[#52625B] mb-1">{t.planner.height}</label>
                <input
                  type="number"
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value) || 170)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E5DECB] bg-[#FAF7F0] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[#52625B] mb-1">{t.planner.weight}</label>
                <input
                  type="number"
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value) || 70)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E5DECB] bg-[#FAF7F0] text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#52625B] mb-1">{t.planner.activity}</label>
              <select
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E5DECB] bg-[#FAF7F0] text-sm"
              >
                {(['sedentary', 'light', 'moderate', 'active', 'very_active'] as ActivityLevel[]).map((lvl) => (
                  <option key={lvl} value={lvl}>{t.activity[lvl]}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#52625B] mb-2">{t.planner.goal}</label>
              <div className="grid grid-cols-2 gap-2">
                {(['build_muscle', 'lose_fat', 'maintain', 'balanced'] as Goal[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGoal(g)}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold ${
                      goal === g ? 'bg-[#0A3D2E] text-white border-[#0A3D2E]' : 'bg-[#FAF7F0] border-[#E5DECB]'
                    }`}
                  >
                    {t.goals[g]}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onUpdateProfile({ age, heightCm, weightKg, activityLevel, goal });
                showToast(t.profile.savedToast);
              }}
              className="w-full min-h-[46px] rounded-xl bg-[#115E46] text-white text-sm font-semibold"
            >
              {t.planner.saveTargets}
            </button>
            <p className="text-xs text-[#52625B]">{t.recipes.nutritionDisclaimer}</p>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl bg-[#0A3D2E] text-[#FAF7F0] p-6 space-y-4">
              <div className="text-xs text-[#DFB968]">{t.goals[goal]}</div>
              <div className="text-4xl font-bold tabular-nums">
                {targets.calories} <span className="text-base font-normal text-[#FAF7F0]/75">{t.recipes.calories}</span>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#FAF7F0]/15 text-center">
                <div>
                  <div className="text-xl font-bold text-[#DFB968] tabular-nums">{targets.proteinG}g</div>
                  <div className="text-xs text-[#FAF7F0]/75">{t.planner.dailyProtein}</div>
                </div>
                <div>
                  <div className="text-xl font-bold text-[#DFB968] tabular-nums">{targets.carbsG}g</div>
                  <div className="text-xs text-[#FAF7F0]/75">{t.planner.dailyCarbs}</div>
                </div>
                <div>
                  <div className="text-xl font-bold text-[#DFB968] tabular-nums">{targets.fatG}g</div>
                  <div className="text-xs text-[#FAF7F0]/75">{t.planner.dailyFat}</div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5DECB] p-4 space-y-2">
              <h3 className="font-semibold text-sm text-[#0A3D2E]">{t.welcome.sportsSection}</h3>
              {recipes.filter((r) => r.isSports).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSelectRecipe(r)}
                  className="w-full text-start p-3 rounded-xl bg-[#FAF7F0] hover:bg-[#F3EEE3] flex items-center justify-between gap-2 text-sm"
                >
                  <span className="font-medium text-[#0A3D2E]">{r.title[profile.language]}</span>
                  <span className="text-xs text-[#115E46] tabular-nums shrink-0">
                    {r.nutritionPerServing?.protein}g P · {r.nutritionPerServing?.calories} kcal
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* RAMADAN CALENDAR & LIVE PRAYER TIMES */}
      {tab === 'ramadan' && (
        <div className="space-y-6">
          <div className="rounded-3xl bg-[#0A3D2E] text-[#FAF7F0] p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-xs text-[#DFB968]">
                  <Moon className="w-4 h-4" />
                  <span>{prayerTimes.isRamadan ? t.planner.ramadanActive : t.planner.ramadanPreview}</span>
                </div>
                <h2 className="font-display text-2xl font-bold">{t.planner.ramadanTitle}</h2>
                {prayerTimes.hijriDate && (
                  <p className="text-xs text-[#FAF7F0]/80">{prayerTimes.hijriDate} · {prayerTimes.source}</p>
                )}
              </div>

              <select
                value={profile.city}
                onChange={(e) => onSelectCity(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06291F] border border-[#DFB968]/30 text-xs text-[#FAF7F0]"
              >
                {TUNISIA_CITIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.name[profile.language]}</option>
                ))}
              </select>
            </div>

            {prayerTimes.available && prayerTimes.timings ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2">
                {[
                  { label: t.planner.imsak, time: prayerTimes.timings.Imsak },
                  { label: t.planner.fajr, time: prayerTimes.timings.Fajr },
                  { label: t.planner.dhuhr, time: prayerTimes.timings.Dhuhr },
                  { label: t.planner.asr, time: prayerTimes.timings.Asr },
                  { label: t.planner.maghrib, time: prayerTimes.timings.Maghrib },
                  { label: t.planner.isha, time: prayerTimes.timings.Isha },
                ].map((pt) => (
                  <div key={pt.label} className="rounded-xl bg-[#06291F]/65 border border-[#FAF7F0]/10 p-3 text-center">
                    <div className="text-[11px] text-[#FAF7F0]/75">{pt.label}</div>
                    <div className="text-base font-bold text-[#DFB968] tabular-nums mt-0.5">{pt.time}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#FAF7F0]/80">{t.planner.prayerUnavailable}</p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[#E5DECB] p-4 space-y-2">
              <h3 className="font-display text-lg font-bold text-[#0A3D2E]">{t.planner.iftarPicks}</h3>
              {iftarRecipes.map((r) => (
                <button key={r.id} type="button" onClick={() => onSelectRecipe(r)} className="w-full text-start p-2.5 rounded-xl bg-[#FAF7F0] hover:bg-[#F3EEE3] text-sm font-medium text-[#0A3D2E]">
                  {r.title[profile.language]}
                </button>
              ))}
            </div>
            <div className="rounded-2xl bg-white border border-[#E5DECB] p-4 space-y-2">
              <h3 className="font-display text-lg font-bold text-[#0A3D2E]">{t.planner.suhoorPicks}</h3>
              {suhoorRecipes.map((r) => (
                <button key={r.id} type="button" onClick={() => onSelectRecipe(r)} className="w-full text-start p-2.5 rounded-xl bg-[#FAF7F0] hover:bg-[#F3EEE3] text-sm font-medium text-[#0A3D2E]">
                  {r.title[profile.language]}
                </button>
              ))}
            </div>
            <div className="rounded-2xl bg-white border border-[#E5DECB] p-4 space-y-2">
              <h3 className="font-display text-lg font-bold text-[#0A3D2E]">{t.planner.ramadanDesserts}</h3>
              {ramadanSweetDrinks.map((r) => (
                <button key={r.id} type="button" onClick={() => onSelectRecipe(r)} className="w-full text-start p-2.5 rounded-xl bg-[#FAF7F0] hover:bg-[#F3EEE3] text-sm font-medium text-[#0A3D2E]">
                  {r.title[profile.language]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Recipe Picker Modal */}
      {pickerSlot && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="dc-sheet-up w-full sm:max-w-lg max-h-[80vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FAF7F0] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-[#0A3D2E]">
                {t.planner.chooseMeal} · {t.planner[pickerSlot]}
              </h3>
              <button type="button" onClick={() => setPickerSlot(null)} className="text-xs font-semibold text-[#52625B] px-3 py-2">
                {t.profile.close}
              </button>
            </div>
            <div className="space-y-2">
              {recipes.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onSetMeal({
                      id: `mp_${activeDateKey}_${pickerSlot}`,
                      dateKey: activeDateKey,
                      slot: pickerSlot,
                      recipeId: r.id,
                      recipeTitle: r.title[profile.language],
                      servings: profile.householdSize,
                    });
                    setPickerSlot(null);
                  }}
                  className="w-full text-start p-3 rounded-xl bg-white border border-[#E5DECB] hover:border-[#C6973B] flex items-center justify-between gap-2"
                >
                  <span className="font-medium text-sm text-[#0A3D2E]">{r.title[profile.language]}</span>
                  <span className="text-xs text-[#52625B] tabular-nums shrink-0">
                    {r.prepMinutes + r.cookMinutes} {t.recipes.minutes}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
