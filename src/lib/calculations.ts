import {
  ActivityLevel,
  Goal,
  NutritionFacts,
  PantryItem,
  Recipe,
  RecipeAvailability,
  RecipeIngredient,
  ShoppingItem,
  Unit,
} from '../types';

import { resolveCanonicalKey } from './ingredientSynonyms';

export function normalizeIngredientKey(value: string): string {
  return resolveCanonicalKey(value);
}

// Convert compatible units to a base unit for accurate math
export function toBaseUnit(quantity: number, unit: Unit): { qty: number; group: 'mass' | 'vol' | 'count' | 'spoon' } {
  switch (unit) {
    case 'kg':
      return { qty: quantity * 1000, group: 'mass' };
    case 'g':
      return { qty: quantity, group: 'mass' };
    case 'l':
      return { qty: quantity * 1000, group: 'vol' };
    case 'ml':
      return { qty: quantity, group: 'vol' };
    case 'cup':
      return { qty: quantity * 240, group: 'vol' };
    case 'tbsp':
      return { qty: quantity * 15, group: 'spoon' };
    case 'tsp':
      return { qty: quantity * 5, group: 'spoon' };
    default:
      return { qty: quantity, group: 'count' };
  }
}

export function formatReadableQuantity(baseQty: number, group: 'mass' | 'vol' | 'count' | 'spoon', fallbackUnit: Unit): { quantity: number; unit: Unit } {
  if (group === 'mass') {
    if (baseQty >= 1000) {
      return { quantity: roundNice(baseQty / 1000), unit: 'kg' };
    }
    return { quantity: roundNice(baseQty), unit: 'g' };
  }
  if (group === 'vol') {
    if (baseQty >= 1000) {
      return { quantity: roundNice(baseQty / 1000), unit: 'l' };
    }
    return { quantity: roundNice(baseQty), unit: 'ml' };
  }
  if (group === 'spoon') {
    if (baseQty >= 15) {
      return { quantity: roundNice(baseQty / 15), unit: 'tbsp' };
    }
    return { quantity: roundNice(baseQty / 5), unit: 'tsp' };
  }
  return { quantity: roundNice(baseQty), unit: fallbackUnit };
}

export function roundNice(n: number): number {
  if (!Number.isFinite(n)) return 0;
  if (n >= 100) return Math.round(n);
  if (n >= 10) return Math.round(n * 10) / 10;
  return Math.round(n * 100) / 100;
}

export function scaleIngredientQuantity(baseQty: number, baseServings: number, targetServings: number): number {
  if (baseServings <= 0) return baseQty;
  return roundNice((baseQty * targetServings) / baseServings);
}

export function scaleNutrition(
  perServing: NutritionFacts | null,
  targetServings: number
): { perServing: NutritionFacts; total: NutritionFacts } | null {
  if (!perServing) return null;
  return {
    perServing,
    total: {
      calories: Math.round(perServing.calories * targetServings),
      protein: Math.round(perServing.protein * targetServings),
      carbs: Math.round(perServing.carbs * targetServings),
      fat: Math.round(perServing.fat * targetServings),
      fiber: Math.round(perServing.fiber * targetServings),
      isEstimated: true,
    },
  };
}

export function isExpiringSoon(expirationDate?: string, daysThreshold = 4): boolean {
  if (!expirationDate) return false;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const exp = new Date(expirationDate);
  if (Number.isNaN(exp.getTime())) return false;
  const diffDays = (exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays <= daysThreshold;
}

export function daysUntilExpiration(expirationDate?: string): number | null {
  if (!expirationDate) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const exp = new Date(expirationDate);
  if (Number.isNaN(exp.getTime())) return null;
  return Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

// Compute exact pantry availability for a recipe scaled to targetServings
export function calculateRecipeAvailability(
  recipe: Recipe,
  pantry: PantryItem[],
  targetServings: number
): RecipeAvailability {
  const pantryByKey = new Map<string, PantryItem[]>();
  for (const item of pantry) {
    if (item.quantity <= 0) continue;
    const keys = new Set([
      item.normalizedKey,
      resolveCanonicalKey(item.normalizedKey),
      resolveCanonicalKey(item.name),
    ]);
    for (const k of keys) {
      const list = pantryByKey.get(k) || [];
      if (!list.includes(item)) list.push(item);
      pantryByKey.set(k, list);
    }
  }

  let matchedCount = 0;
  let usesExpiringItem = false;
  const missingIngredients: RecipeAvailability['missingIngredients'] = [];

  for (const ing of recipe.ingredients) {
    const requiredQty = scaleIngredientQuantity(ing.quantity, recipe.servings, targetServings);
    const reqBase = toBaseUnit(requiredQty, ing.unit);
    const candidates =
      pantryByKey.get(ing.normalizedKey) ||
      pantryByKey.get(resolveCanonicalKey(ing.normalizedKey)) ||
      pantryByKey.get(resolveCanonicalKey(ing.name.fr)) ||
      pantryByKey.get(resolveCanonicalKey(ing.name.tn)) ||
      [];

    let availableInGroup = 0;
    let hasExpiring = false;

    for (const c of candidates) {
      const cBase = toBaseUnit(c.quantity, c.unit);
      if (cBase.group === reqBase.group) {
        availableInGroup += cBase.qty;
        if (isExpiringSoon(c.expirationDate, 5)) {
          hasExpiring = true;
        }
      }
    }

    if (availableInGroup >= reqBase.qty * 0.95) {
      matchedCount += 1;
      if (hasExpiring) usesExpiringItem = true;
    } else {
      const availDisplay = formatReadableQuantity(availableInGroup, reqBase.group, ing.unit);
      missingIngredients.push({
        normalizedKey: ing.normalizedKey,
        name: ing.name,
        requiredQty,
        availableQty: availDisplay.quantity,
        unit: ing.unit,
        category: ing.category,
      });
    }
  }

  const totalCount = recipe.ingredients.length;
  let status: RecipeAvailability['status'] = 'unavailable';
  if (missingIngredients.length === 0) {
    status = 'available';
  } else if (missingIngredients.length <= 3 && matchedCount > 0) {
    status = 'missing_few';
  }

  return {
    status,
    matchedCount,
    totalCount,
    missingIngredients,
    usesExpiringItem,
  };
}

// Smart shopping list aggregation (combines duplicate ingredients cleanly)
export function mergeShoppingItems(
  existing: ShoppingItem[],
  additions: Array<{
    name: string;
    normalizedKey: string;
    quantity: number;
    unit: Unit;
    category: RecipeIngredient['category'];
    sourceRecipeId?: string;
  }>
): { updated: ShoppingItem[]; touchedIds: string[] } {
  const result = existing.map((item) => ({ ...item, sourceRecipeIds: [...item.sourceRecipeIds] }));
  const touchedIds = new Set<string>();

  for (const add of additions) {
    if (add.quantity <= 0) continue;
    const addBase = toBaseUnit(add.quantity, add.unit);
    const matchIndex = result.findIndex((item) => {
      if (item.purchased) return false;
      if (item.normalizedKey !== add.normalizedKey) return false;
      const itemBase = toBaseUnit(item.quantity, item.unit);
      return itemBase.group === addBase.group;
    });

    if (matchIndex >= 0) {
      const target = result[matchIndex];
      const existingBase = toBaseUnit(target.quantity, target.unit);
      const total = existingBase.qty + addBase.qty;
      const formatted = formatReadableQuantity(total, existingBase.group, target.unit);
      target.quantity = formatted.quantity;
      target.unit = formatted.unit;
      if (add.sourceRecipeId && !target.sourceRecipeIds.includes(add.sourceRecipeId)) {
        target.sourceRecipeIds.push(add.sourceRecipeId);
        if (target.sourceRecipeIds.length > 20) {
          target.sourceRecipeIds = target.sourceRecipeIds.slice(-20);
        }
      }
      target.updatedAt = new Date().toISOString();
      touchedIds.add(target.id);
    } else {
      const id = `shop_${add.normalizedKey.slice(0, 24)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const formatted = formatReadableQuantity(addBase.qty, addBase.group, add.unit);
      result.push({
        id,
        name: add.name,
        normalizedKey: add.normalizedKey,
        quantity: formatted.quantity,
        unit: formatted.unit,
        category: add.category,
        purchased: false,
        addedToPantry: false,
        sourceRecipeIds: add.sourceRecipeId ? [add.sourceRecipeId] : [],
        updatedAt: new Date().toISOString(),
      });
      touchedIds.add(id);
    }
  }

  return { updated: result, touchedIds: Array.from(touchedIds) };
}

// Compute estimated daily nutrition targets (Mifflin-St Jeor — non-medical estimate)
export function calculateDailyNutritionTargets(params: {
  age: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: Goal;
}): { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number } {
  const { age, heightCm, weightKg, activityLevel, goal } = params;
  // Neutral average BMR offset between male/female standard constants
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age - 78;
  const multipliers: Record<ActivityLevel, number> = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    active: 1.725,
    very_active: 1.9,
  };
  let tdee = bmr * (multipliers[activityLevel] || 1.375);

  if (goal === 'lose_fat') tdee -= 400;
  if (goal === 'build_muscle') tdee += 280;

  const calories = Math.max(1200, Math.round(tdee));
  const proteinPerKg = goal === 'build_muscle' ? 1.8 : goal === 'lose_fat' ? 1.6 : 1.2;
  const proteinG = Math.round(weightKg * proteinPerKg);
  const fatG = Math.round((calories * 0.27) / 9);
  const carbsG = Math.max(60, Math.round((calories - proteinG * 4 - fatG * 9) / 4));
  const fiberG = Math.round((calories / 1000) * 14);

  return { calories, proteinG, carbsG, fatG, fiberG };
}

export function getTodayDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getWeekDateKeys(startOffsetDays = 0): string[] {
  const keys: string[] = [];
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  base.setDate(base.getDate() + startOffsetDays);
  for (let i = 0; i < 7; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }
  return keys;
}
