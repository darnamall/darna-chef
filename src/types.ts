export type Language = 'tn' | 'fr' | 'en';

export type Unit = 'g' | 'kg' | 'ml' | 'l' | 'piece' | 'pack' | 'tbsp' | 'tsp' | 'cup';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type Goal = 'build_muscle' | 'lose_fat' | 'maintain' | 'balanced';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type NavSection =
  | 'home'
  | 'recipes'
  | 'planner'
  | 'shopping'
  | 'pantry'
  | 'community'
  | 'profile'
  | 'admin';

export type LocalizedText = {
  tn: string;
  fr: string;
  en: string;
};

export type NutritionFacts = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  isEstimated: true;
};

export interface RecipeIngredient {
  normalizedKey: string;
  name: LocalizedText;
  quantity: number;
  unit: Unit;
  category: 'produce' | 'meat' | 'dairy' | 'pantry' | 'spices' | 'bakery' | 'beverages';
}

export type ProvenanceType = 'origin' | 'associated' | 'national';

export type VerificationStatus = 'verified' | 'pending_review' | 'needs_correction';

export type NutritionStatus = 'estimated' | 'unavailable';

export type MacroRegion =
  | 'grand_tunis'
  | 'cap_bon'
  | 'north_west'
  | 'north_coast'
  | 'sahel'
  | 'center'
  | 'sfax'
  | 'south_east'
  | 'south_west';

export interface VerifiedPhoto {
  localPath: string;
  sourceUrl: string;
  artist: string;
  license: string;
  licenseUrl?: string;
  commonsFile: string;
  verified: boolean;
  width?: number;
  height?: number;
  sizeKb?: number;
}

export interface GovernorateInfo {
  id: string;
  name: LocalizedText;
  macroRegion: MacroRegion;
  lat: number;
  lon: number;
  /** Approximate SVG coordinate inside a 320x520 Tunisia map viewBox */
  mapX: number;
  mapY: number;
  foodIdentity: LocalizedText;
  traditionalIngredients: {
    tn: string[];
    fr: string[];
    en: string[];
  };
  famousBreads: {
    tn: string[];
    fr: string[];
    en: string[];
  };
  sweetsAndPastries: {
    tn: string[];
    fr: string[];
    en: string[];
  };
  everydayMeals: {
    tn: string[];
    fr: string[];
    en: string[];
  };
  seasonalDishes: {
    tn: string[];
    fr: string[];
    en: string[];
  };
  culinaryFacts: {
    tn: string[];
    fr: string[];
    en: string[];
  };
}

export interface RecipeReviewNote {
  recipeId: string;
  status: VerificationStatus;
  note: string;
  updatedAt: string;
}

export interface Recipe {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  cuisine: 'tunisian' | 'mediterranean' | 'international';
  categories: string[];
  prepMinutes: number;
  cookMinutes: number;
  difficulty: Difficulty;
  servings: number;
  visualTheme:
    | 'couscous'
    | 'lablabi'
    | 'brik'
    | 'mloukhia'
    | 'ojja'
    | 'kafteji'
    | 'chakchouka'
    | 'tajine'
    | 'makrouna'
    | 'mechouia'
    | 'bsissa'
    | 'zlabia'
    | 'quinoa'
    | 'lentil'
    | 'smoothie'
    | 'salad';
  weatherSuitability: Array<'cold' | 'hot' | 'rainy' | 'mild'>;
  dietaryTags: string[];
  ramadanSlot?: 'iftar' | 'suhoor' | 'dessert' | 'drink' | 'eid';
  ingredients: RecipeIngredient[];
  steps: {
    tn: string[];
    fr: string[];
    en: string[];
  };
  tips: {
    tn: string[];
    fr: string[];
    en: string[];
  };
  equipment: {
    tn: string[];
    fr: string[];
    en: string[];
  };
  mistakes: {
    tn: string[];
    fr: string[];
    en: string[];
  };
  nutritionPerServing: NutritionFacts | null;
  nutritionStatus?: NutritionStatus;
  photo?: VerifiedPhoto | null;
  originType?: ProvenanceType;
  governorateIds?: string[];
  source?: string;
  verificationStatus?: VerificationStatus;
  isFeatured?: boolean;
  isQuick?: boolean;
  isSports?: boolean;
  isEveryday?: boolean;
  isSundayFamily?: boolean;
  isSeasonal?: boolean;
  isBread?: boolean;
  isSweet?: boolean;
  isSeafood?: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  chefName: string;
  language: Language;
  city: string;
  householdSize: number;
  dietaryPreferences: string[];
  allergies: string[];
  goal: Goal;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  activityLevel?: ActivityLevel;
  savedRecipeIds: string[];
  notificationsEnabled: boolean;
  onboardingCompleted: boolean;
}

export interface PantryItem {
  id: string;
  name: string;
  normalizedKey: string;
  quantity: number;
  unit: Unit;
  category: 'produce' | 'meat' | 'dairy' | 'pantry' | 'spices' | 'bakery' | 'beverages';
  expirationDate?: string;
  updatedAt?: string;
}

export interface PantryTransaction {
  id: string;
  itemName: string;
  type: 'purchase' | 'cook_deduct' | 'manual_add' | 'manual_deduct' | 'correction';
  delta: number;
  unit: Unit;
  note?: string;
  createdAt: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  normalizedKey: string;
  quantity: number;
  unit: Unit;
  category: 'produce' | 'meat' | 'dairy' | 'pantry' | 'spices' | 'bakery' | 'beverages';
  purchased: boolean;
  addedToPantry: boolean;
  sourceRecipeIds: string[];
  updatedAt?: string;
}

export interface MealPlanEntry {
  id: string;
  dateKey: string;
  slot: MealSlot;
  recipeId: string;
  recipeTitle: string;
  servings: number;
}

export interface CommunityRecipe {
  id: string;
  authorUid: string;
  authorName: string;
  title: string;
  description: string;
  cuisine: string;
  category: string;
  difficulty: Difficulty;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  ingredients: Array<{ name: string; quantity: number; unit: Unit }>;
  steps: string[];
  originalRecipeId?: string;
  originalAuthorName?: string;
  likesCount: number;
  ratingSum: number;
  ratingCount: number;
  reportsCount: number;
  status: 'active' | 'flagged';
  createdAt: string;
  isDemo?: boolean;
}

export interface CommunityComment {
  id: string;
  authorUid: string;
  authorName: string;
  text: string;
  rating: number;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

export interface WeatherData {
  available: boolean;
  temperatureC?: number;
  weatherCode?: number;
  windSpeedKmh?: number;
  condition?: 'hot' | 'cold' | 'rainy' | 'mild';
  updatedAt?: string;
  source?: string;
  error?: string;
}

export interface PrayerTimesData {
  available: boolean;
  city?: string;
  readableDate?: string;
  hijriDate?: string;
  hijriMonthNumber?: number;
  isRamadan?: boolean;
  timings?: {
    Imsak: string;
    Fajr: string;
    Dhuhr: string;
    Asr: string;
    Maghrib: string;
    Isha: string;
  };
  source?: string;
  error?: string;
}

export interface ProposedPantryChange {
  matchedItemId?: string;
  ingredientName: string;
  action: 'deduct' | 'add';
  quantity: number;
  unit: Unit;
}

export type AvailabilityStatus = 'available' | 'missing_few' | 'unavailable';

export interface RecipeAvailability {
  status: AvailabilityStatus;
  matchedCount: number;
  totalCount: number;
  missingIngredients: Array<{
    normalizedKey: string;
    name: LocalizedText;
    requiredQty: number;
    availableQty: number;
    unit: Unit;
    category: RecipeIngredient['category'];
  }>;
  usesExpiringItem: boolean;
}

export type SuggestionStatus =
  | 'NEW'
  | 'UNDER_REVIEW'
  | 'AI_ANALYZED'
  | 'PROMPT_GENERATED'
  | 'IN_PROGRESS'
  | 'READY_FOR_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'DUPLICATE';

export interface SuggestionReviewEntry {
  status: SuggestionStatus;
  note: string;
  actorUid: string;
  at: string;
}

export interface SuggestionCatalogMatch {
  id: string;
  title: string;
  cuisine: string;
  reason: string;
}

export interface AIRecipeAnalysis {
  normalizedName: string;
  languageDetected: string;
  synonyms: string[];
  regionalPossibilities: string[];
  catalogMatches: SuggestionCatalogMatch[];
  isDuplicateLikely: boolean;
  duplicateCandidateId?: string;
  isRegionalVariation: boolean;
  extractedIngredients: string[];
  extractedStepsSummary: string;
  missingInformation: string[];
  claimsToVerify: string[];
  verifiedFacts: string[];
  userProvidedInfo: string[];
  aiSuggestions: string[];
  ownerSummary: string;
  analyzedAt: string;
}

export interface RecipeSuggestion {
  id: string;
  submitterUid: string;
  submitterEmail?: string;
  submitterName?: string;
  originalName: string;
  normalizedName: string;
  alternativeNames?: string;
  regionInfo?: string;
  cuisineHint?: 'tunisian' | 'international' | 'unknown';
  description?: string;
  ingredients?: string;
  instructions?: string;
  photoUrls?: string[];
  notes?: string;
  status: SuggestionStatus;
  reviewHistory: SuggestionReviewEntry[];
  adminNotes?: string;
  aiAnalysis?: AIRecipeAnalysis;
  repairPrompt?: string;
  repairPromptUpdatedAt?: string;
  duplicateOfRecipeId?: string;
  approvedRecipeId?: string;
  finalDecision?: string;
  createdAt: string;
  updatedAt: string;
}

