import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AIRecipeAnalysis,
  CommunityComment,
  CommunityRecipe,
  MealPlanEntry,
  PantryItem,
  PantryTransaction,
  RecipeSuggestion,
  ShoppingItem,
  SuggestionReviewEntry,
  SuggestionStatus,
  UserProfile,
} from '../types';

const LS_PREFIX = 'darna_chef_v1_';

export const DEFAULT_LOCAL_PROFILE: UserProfile = {
  uid: 'guest',
  displayName: 'DARNA',
  chefName: 'Haya',
  language: 'fr',
  city: 'tunis',
  householdSize: 4,
  dietaryPreferences: [],
  allergies: [],
  goal: 'balanced',
  age: 30,
  heightCm: 170,
  weightKg: 70,
  activityLevel: 'moderate',
  savedRecipeIds: ['couscous-allouch', 'brik-oeuf-thon'],
  notificationsEnabled: false,
  onboardingCompleted: false,
};

// Local storage helpers (for guest mode and offline caching)
export function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors gracefully
  }
}

// Sanitize Firestore IDs to match ^[a-zA-Z0-9_-]{1,128}$
export function safeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now().toString(36)}`;
}

// USER PROFILE
export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `userProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userProfiles', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: d.uid,
      displayName: d.displayName || 'DARNA User',
      chefName: d.chefName || 'Haya',
      language: d.language || 'fr',
      city: d.city || 'tunis',
      householdSize: d.householdSize || 4,
      dietaryPreferences: Array.isArray(d.dietaryPreferences) ? d.dietaryPreferences : [],
      allergies: Array.isArray(d.allergies) ? d.allergies : [],
      goal: d.goal || 'balanced',
      age: d.age ?? 30,
      heightCm: d.heightCm ?? 170,
      weightKg: d.weightKg ?? 70,
      activityLevel: d.activityLevel || 'moderate',
      savedRecipeIds: Array.isArray(d.savedRecipeIds) ? d.savedRecipeIds : [],
      notificationsEnabled: Boolean(d.notificationsEnabled),
      onboardingCompleted: Boolean(d.onboardingCompleted),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserProfileToCloud(profile: UserProfile, isCreate = false): Promise<void> {
  const path = `userProfiles/${profile.uid}`;
  const payload = {
    uid: profile.uid,
    displayName: profile.displayName.slice(0, 80) || 'DARNA User',
    chefName: profile.chefName.slice(0, 40) || 'Haya',
    language: profile.language,
    city: (profile.city || 'tunis').slice(0, 60),
    householdSize: Math.min(20, Math.max(1, Math.round(profile.householdSize || 4))),
    dietaryPreferences: profile.dietaryPreferences.slice(0, 20),
    allergies: profile.allergies.slice(0, 30),
    goal: profile.goal,
    age: Math.min(120, Math.max(10, Math.round(profile.age || 30))),
    heightCm: Math.min(250, Math.max(80, Number(profile.heightCm || 170))),
    weightKg: Math.min(300, Math.max(20, Number(profile.weightKg || 70))),
    activityLevel: profile.activityLevel || 'moderate',
    savedRecipeIds: profile.savedRecipeIds.slice(0, 100),
    notificationsEnabled: Boolean(profile.notificationsEnabled),
    onboardingCompleted: Boolean(profile.onboardingCompleted),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isCreate) {
      await setDoc(doc(db, 'userProfiles', profile.uid), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'userProfiles', profile.uid), payload);
    }
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

// PANTRY
export async function fetchPantryItems(uid: string): Promise<PantryItem[]> {
  const path = `userProfiles/${uid}/pantryItems`;
  try {
    const q = query(
      collection(db, 'userProfiles', uid, 'pantryItems'),
      where('ownerId', '==', uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name,
        normalizedKey: data.normalizedKey,
        quantity: data.quantity,
        unit: data.unit,
        category: data.category,
        expirationDate: data.expirationDate || undefined,
      } as PantryItem;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertPantryItem(uid: string, item: PantryItem, existsAlready = false): Promise<void> {
  const id = safeDocId(item.id);
  const path = `userProfiles/${uid}/pantryItems/${id}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    name: item.name.slice(0, 80),
    normalizedKey: item.normalizedKey.slice(0, 80),
    quantity: Math.max(0, Number(item.quantity)),
    unit: item.unit,
    category: item.category.slice(0, 40),
    updatedAt: serverTimestamp(),
  };
  if (item.expirationDate) {
    payload.expirationDate = item.expirationDate.slice(0, 20);
  }
  try {
    if (existsAlready) {
      const updatePayload = { ...payload };
      delete updatePayload.ownerId;
      await updateDoc(doc(db, 'userProfiles', uid, 'pantryItems', id), updatePayload);
    } else {
      await setDoc(doc(db, 'userProfiles', uid, 'pantryItems', id), payload);
    }
  } catch (err) {
    handleFirestoreError(err, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deletePantryItemCloud(uid: string, itemId: string): Promise<void> {
  const id = safeDocId(itemId);
  const path = `userProfiles/${uid}/pantryItems/${id}`;
  try {
    await deleteDoc(doc(db, 'userProfiles', uid, 'pantryItems', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchPantryTransactions(uid: string): Promise<PantryTransaction[]> {
  const path = `userProfiles/${uid}/pantryTransactions`;
  try {
    const q = query(
      collection(db, 'userProfiles', uid, 'pantryTransactions'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        itemName: data.itemName,
        type: data.type,
        delta: data.delta,
        unit: data.unit,
        note: data.note,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      } as PantryTransaction;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addPantryTransactionCloud(uid: string, tx: Omit<PantryTransaction, 'createdAt'>): Promise<void> {
  const id = safeDocId(tx.id);
  const path = `userProfiles/${uid}/pantryTransactions/${id}`;
  try {
    await setDoc(doc(db, 'userProfiles', uid, 'pantryTransactions', id), {
      ownerId: uid,
      itemName: tx.itemName.slice(0, 80),
      type: tx.type,
      delta: Number(tx.delta),
      unit: tx.unit,
      ...(tx.note ? { note: tx.note.slice(0, 200) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// SHOPPING LIST
export async function fetchShoppingItems(uid: string): Promise<ShoppingItem[]> {
  const path = `userProfiles/${uid}/shoppingItems`;
  try {
    const q = query(
      collection(db, 'userProfiles', uid, 'shoppingItems'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name,
        normalizedKey: data.normalizedKey,
        quantity: data.quantity,
        unit: data.unit,
        category: data.category,
        purchased: Boolean(data.purchased),
        addedToPantry: Boolean(data.addedToPantry),
        sourceRecipeIds: Array.isArray(data.sourceRecipeIds) ? data.sourceRecipeIds : [],
      } as ShoppingItem;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertShoppingItemCloud(uid: string, item: ShoppingItem): Promise<void> {
  const id = safeDocId(item.id);
  const path = `userProfiles/${uid}/shoppingItems/${id}`;
  try {
    await setDoc(doc(db, 'userProfiles', uid, 'shoppingItems', id), {
      ownerId: uid,
      name: item.name.slice(0, 80),
      normalizedKey: item.normalizedKey.slice(0, 80),
      quantity: Math.max(0.01, Number(item.quantity)),
      unit: item.unit,
      category: item.category.slice(0, 40),
      purchased: Boolean(item.purchased),
      addedToPantry: Boolean(item.addedToPantry),
      sourceRecipeIds: item.sourceRecipeIds.slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteShoppingItemCloud(uid: string, itemId: string): Promise<void> {
  const id = safeDocId(itemId);
  const path = `userProfiles/${uid}/shoppingItems/${id}`;
  try {
    await deleteDoc(doc(db, 'userProfiles', uid, 'shoppingItems', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// MEAL PLAN
export async function fetchMealPlans(uid: string): Promise<MealPlanEntry[]> {
  const path = `userProfiles/${uid}/mealPlans`;
  try {
    const q = query(
      collection(db, 'userProfiles', uid, 'mealPlans'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        dateKey: data.dateKey,
        slot: data.slot,
        recipeId: data.recipeId,
        recipeTitle: data.recipeTitle,
        servings: data.servings,
      } as MealPlanEntry;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertMealPlanCloud(uid: string, entry: MealPlanEntry): Promise<void> {
  const id = safeDocId(entry.id);
  const path = `userProfiles/${uid}/mealPlans/${id}`;
  try {
    await setDoc(doc(db, 'userProfiles', uid, 'mealPlans', id), {
      ownerId: uid,
      dateKey: entry.dateKey,
      slot: entry.slot,
      recipeId: entry.recipeId.slice(0, 128),
      recipeTitle: entry.recipeTitle.slice(0, 120),
      servings: Math.min(30, Math.max(1, Math.round(entry.servings))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteMealPlanCloud(uid: string, planId: string): Promise<void> {
  const id = safeDocId(planId);
  const path = `userProfiles/${uid}/mealPlans/${id}`;
  try {
    await deleteDoc(doc(db, 'userProfiles', uid, 'mealPlans', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// COMMUNITY RECIPES
export async function fetchCommunityRecipes(): Promise<CommunityRecipe[]> {
  const path = 'communityRecipes';
  try {
    const q = query(
      collection(db, 'communityRecipes'),
      where('status', '==', 'active'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorUid: data.authorUid,
        authorName: data.authorName,
        title: data.title,
        description: data.description,
        cuisine: data.cuisine,
        category: data.category,
        difficulty: data.difficulty,
        prepMinutes: data.prepMinutes,
        cookMinutes: data.cookMinutes,
        servings: data.servings,
        ingredients: Array.isArray(data.ingredients) ? data.ingredients : [],
        steps: Array.isArray(data.steps) ? data.steps : [],
        originalRecipeId: data.originalRecipeId,
        originalAuthorName: data.originalAuthorName,
        likesCount: data.likesCount ?? 0,
        ratingSum: data.ratingSum ?? 0,
        ratingCount: data.ratingCount ?? 0,
        reportsCount: data.reportsCount ?? 0,
        status: data.status,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      } as CommunityRecipe;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function publishCommunityRecipeCloud(recipe: Omit<CommunityRecipe, 'id' | 'createdAt' | 'likesCount' | 'ratingSum' | 'ratingCount' | 'reportsCount' | 'status'>): Promise<string> {
  const id = `cr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `communityRecipes/${id}`;
  const payload: Record<string, unknown> = {
    authorUid: recipe.authorUid,
    authorName: recipe.authorName.slice(0, 80),
    title: recipe.title.slice(0, 120),
    description: recipe.description.slice(0, 800),
    cuisine: recipe.cuisine.slice(0, 40),
    category: recipe.category.slice(0, 40),
    difficulty: recipe.difficulty,
    prepMinutes: Math.max(0, Math.min(600, Math.round(recipe.prepMinutes))),
    cookMinutes: Math.max(0, Math.min(1440, Math.round(recipe.cookMinutes))),
    servings: Math.max(1, Math.min(30, Math.round(recipe.servings))),
    ingredients: recipe.ingredients.slice(0, 50),
    steps: recipe.steps.slice(0, 30),
    likesCount: 0,
    ratingSum: 0,
    ratingCount: 0,
    reportsCount: 0,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (recipe.originalRecipeId) {
    payload.originalRecipeId = recipe.originalRecipeId.slice(0, 128);
  }
  if (recipe.originalAuthorName) {
    payload.originalAuthorName = recipe.originalAuthorName.slice(0, 80);
  }

  try {
    await setDoc(doc(db, 'communityRecipes', id), payload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleCommunityLikeCloud(recipeId: string, userId: string, isLiked: boolean): Promise<void> {
  const id = safeDocId(recipeId);
  const path = `communityRecipes/${id}/likes/${userId}`;
  try {
    const batch = writeBatch(db);
    const likeRef = doc(db, 'communityRecipes', id, 'likes', userId);
    const recipeRef = doc(db, 'communityRecipes', id);
    if (isLiked) {
      batch.delete(likeRef);
      batch.update(recipeRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
    } else {
      batch.set(likeRef, { userId, createdAt: serverTimestamp() });
      batch.update(recipeRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchCommunityComments(recipeId: string): Promise<CommunityComment[]> {
  const id = safeDocId(recipeId);
  const path = `communityRecipes/${id}/comments`;
  try {
    const q = query(collection(db, 'communityRecipes', id, 'comments'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorUid: data.authorUid,
        authorName: data.authorName,
        text: data.text,
        rating: data.rating,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      } as CommunityComment;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addCommunityCommentCloud(
  recipeId: string,
  comment: { authorUid: string; authorName: string; text: string; rating: number }
): Promise<void> {
  const id = safeDocId(recipeId);
  const cid = `cm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `communityRecipes/${id}/comments/${cid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'communityRecipes', id, 'comments', cid), {
      authorUid: comment.authorUid,
      authorName: comment.authorName.slice(0, 80),
      text: comment.text.slice(0, 500),
      rating: Math.max(1, Math.min(5, Math.round(comment.rating))),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'communityRecipes', id), {
      ratingSum: increment(Math.max(1, Math.min(5, Math.round(comment.rating)))),
      ratingCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function reportCommunityRecipeCloud(recipeId: string, reporterUid: string, reason: string): Promise<void> {
  const id = safeDocId(recipeId);
  const rid = `rp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `communityRecipes/${id}/reports/${rid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'communityRecipes', id, 'reports', rid), {
      reporterUid,
      reason: reason.slice(0, 300),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'communityRecipes', id), {
      reportsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchFollows(followerUid: string): Promise<string[]> {
  const path = 'follows';
  try {
    const q = query(collection(db, 'follows'), where('followerUid', '==', followerUid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data().creatorUid as string);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function toggleFollowCloud(
  followerUid: string,
  creatorUid: string,
  creatorName: string,
  isFollowing: boolean
): Promise<void> {
  const followId = safeDocId(`${followerUid}_${creatorUid}`);
  const path = `follows/${followId}`;
  try {
    if (isFollowing) {
      await deleteDoc(doc(db, 'follows', followId));
    } else {
      await setDoc(doc(db, 'follows', followId), {
        followerUid,
        creatorUid,
        creatorName: creatorName.slice(0, 80),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// RECIPE SUGGESTIONS & OWNER ADMIN
function mapSuggestionDoc(id: string, d: Record<string, unknown>): RecipeSuggestion {
  const tsToIso = (val: unknown): string => {
    if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      return (val as { toDate: () => Date }).toDate().toISOString();
    }
    return typeof val === 'string' ? val : new Date().toISOString();
  };
  return {
    id,
    submitterUid: String(d.submitterUid || ''),
    submitterEmail: typeof d.submitterEmail === 'string' ? d.submitterEmail : undefined,
    submitterName: typeof d.submitterName === 'string' ? d.submitterName : undefined,
    originalName: String(d.originalName || ''),
    normalizedName: String(d.normalizedName || ''),
    alternativeNames: typeof d.alternativeNames === 'string' ? d.alternativeNames : undefined,
    regionInfo: typeof d.regionInfo === 'string' ? d.regionInfo : undefined,
    cuisineHint: d.cuisineHint === 'tunisian' || d.cuisineHint === 'international' || d.cuisineHint === 'unknown' ? d.cuisineHint : undefined,
    description: typeof d.description === 'string' ? d.description : undefined,
    ingredients: typeof d.ingredients === 'string' ? d.ingredients : undefined,
    instructions: typeof d.instructions === 'string' ? d.instructions : undefined,
    photoUrls: Array.isArray(d.photoUrls) ? d.photoUrls.filter((x): x is string => typeof x === 'string') : undefined,
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    status: (typeof d.status === 'string' ? d.status : 'NEW') as SuggestionStatus,
    reviewHistory: Array.isArray(d.reviewHistory) ? (d.reviewHistory as SuggestionReviewEntry[]) : [],
    adminNotes: typeof d.adminNotes === 'string' ? d.adminNotes : undefined,
    aiAnalysis: d.aiAnalysis && typeof d.aiAnalysis === 'object' ? (d.aiAnalysis as AIRecipeAnalysis) : undefined,
    repairPrompt: typeof d.repairPrompt === 'string' ? d.repairPrompt : undefined,
    repairPromptUpdatedAt: typeof d.repairPromptUpdatedAt === 'string' ? d.repairPromptUpdatedAt : undefined,
    duplicateOfRecipeId: typeof d.duplicateOfRecipeId === 'string' ? d.duplicateOfRecipeId : undefined,
    approvedRecipeId: typeof d.approvedRecipeId === 'string' ? d.approvedRecipeId : undefined,
    finalDecision: typeof d.finalDecision === 'string' ? d.finalDecision : undefined,
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function checkIsAdminRecord(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists() && snap.data()?.role === 'owner_admin';
  } catch {
    return false;
  }
}

export async function fetchMySuggestions(uid: string): Promise<RecipeSuggestion[]> {
  const path = 'recipeSuggestions';
  try {
    const q = query(
      collection(db, 'recipeSuggestions'),
      where('submitterUid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSuggestionDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllSuggestionsAdmin(): Promise<RecipeSuggestion[]> {
  const path = 'recipeSuggestions';
  try {
    const q = query(collection(db, 'recipeSuggestions'), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSuggestionDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createRecipeSuggestionCloud(input: {
  submitterUid: string;
  submitterEmail?: string | null;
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
}): Promise<RecipeSuggestion> {
  const id = `sg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `recipeSuggestions/${id}`;
  const nowIso = new Date().toISOString();

  const initialHistory: SuggestionReviewEntry[] = [
    {
      status: 'NEW',
      note: 'User submitted recipe suggestion',
      actorUid: input.submitterUid,
      at: nowIso,
    },
  ];

  const payload: Record<string, unknown> = {
    submitterUid: input.submitterUid,
    originalName: input.originalName.trim().slice(0, 120),
    normalizedName: input.normalizedName.trim().slice(0, 120),
    status: 'NEW',
    reviewHistory: initialHistory,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.submitterEmail && input.submitterEmail.trim()) {
    payload.submitterEmail = input.submitterEmail.trim().slice(0, 120);
  }
  if (input.submitterName && input.submitterName.trim()) {
    payload.submitterName = input.submitterName.trim().slice(0, 80);
  }
  if (input.alternativeNames && input.alternativeNames.trim()) {
    payload.alternativeNames = input.alternativeNames.trim().slice(0, 300);
  }
  if (input.regionInfo && input.regionInfo.trim()) {
    payload.regionInfo = input.regionInfo.trim().slice(0, 200);
  }
  if (input.cuisineHint) {
    payload.cuisineHint = input.cuisineHint;
  }
  if (input.description && input.description.trim()) {
    payload.description = input.description.trim().slice(0, 1500);
  }
  if (input.ingredients && input.ingredients.trim()) {
    payload.ingredients = input.ingredients.trim().slice(0, 2500);
  }
  if (input.instructions && input.instructions.trim()) {
    payload.instructions = input.instructions.trim().slice(0, 4000);
  }
  const safeUrls = (input.photoUrls || [])
    .map((u) => u.trim())
    .filter((u) => u.length > 0 && u.length <= 500 && isValidHttpUrl(u))
    .slice(0, 5);
  if (safeUrls.length > 0) {
    payload.photoUrls = safeUrls;
  }
  if (input.notes && input.notes.trim()) {
    payload.notes = input.notes.trim().slice(0, 1500);
  }

  try {
    await setDoc(doc(db, 'recipeSuggestions', id), payload);
    return mapSuggestionDoc(id, {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateRecipeSuggestionAdminCloud(
  suggestion: RecipeSuggestion,
  updates: Partial<
    Pick<
      RecipeSuggestion,
      | 'originalName'
      | 'normalizedName'
      | 'alternativeNames'
      | 'regionInfo'
      | 'cuisineHint'
      | 'description'
      | 'ingredients'
      | 'instructions'
      | 'photoUrls'
      | 'notes'
      | 'status'
      | 'adminNotes'
      | 'aiAnalysis'
      | 'repairPrompt'
      | 'repairPromptUpdatedAt'
      | 'duplicateOfRecipeId'
      | 'approvedRecipeId'
      | 'finalDecision'
    >
  >,
  historyEntry: SuggestionReviewEntry
): Promise<RecipeSuggestion> {
  const id = safeDocId(suggestion.id);
  const path = `recipeSuggestions/${id}`;
  const nextHistory = [...suggestion.reviewHistory, historyEntry].slice(-40);
  const cleanPayload: Record<string, unknown> = {
    reviewHistory: nextHistory,
    updatedAt: serverTimestamp(),
  };

  const assignBoundedStr = (key: string, val: string | undefined, max: number) => {
    if (typeof val === 'string' && val.trim().length > 0) {
      cleanPayload[key] = val.trim().slice(0, max);
    }
  };

  if (updates.originalName !== undefined) assignBoundedStr('originalName', updates.originalName, 120);
  if (updates.normalizedName !== undefined) assignBoundedStr('normalizedName', updates.normalizedName, 120);
  if (updates.alternativeNames !== undefined) assignBoundedStr('alternativeNames', updates.alternativeNames, 300);
  if (updates.regionInfo !== undefined) assignBoundedStr('regionInfo', updates.regionInfo, 200);
  if (updates.cuisineHint !== undefined) cleanPayload.cuisineHint = updates.cuisineHint;
  if (updates.description !== undefined) assignBoundedStr('description', updates.description, 1500);
  if (updates.ingredients !== undefined) assignBoundedStr('ingredients', updates.ingredients, 2500);
  if (updates.instructions !== undefined) assignBoundedStr('instructions', updates.instructions, 4000);
  if (updates.notes !== undefined) assignBoundedStr('notes', updates.notes, 1500);
  if (updates.photoUrls !== undefined) {
    cleanPayload.photoUrls = updates.photoUrls
      .map((u) => u.trim())
      .filter((u) => u.length > 0 && u.length <= 500 && isValidHttpUrl(u))
      .slice(0, 5);
  }
  if (updates.status !== undefined) cleanPayload.status = updates.status;
  if (updates.adminNotes !== undefined) cleanPayload.adminNotes = updates.adminNotes.trim().slice(0, 3000);
  if (updates.aiAnalysis !== undefined) cleanPayload.aiAnalysis = updates.aiAnalysis;
  if (updates.repairPrompt !== undefined) cleanPayload.repairPrompt = updates.repairPrompt.slice(0, 15000);
  if (updates.repairPromptUpdatedAt !== undefined) {
    cleanPayload.repairPromptUpdatedAt = updates.repairPromptUpdatedAt.slice(0, 40);
  }
  if (updates.duplicateOfRecipeId !== undefined) {
    assignBoundedStr('duplicateOfRecipeId', updates.duplicateOfRecipeId, 128);
  }
  if (updates.approvedRecipeId !== undefined) {
    assignBoundedStr('approvedRecipeId', updates.approvedRecipeId, 128);
  }
  if (updates.finalDecision !== undefined) {
    cleanPayload.finalDecision = updates.finalDecision.trim().slice(0, 1000);
  }

  try {
    await updateDoc(doc(db, 'recipeSuggestions', id), cleanPayload);
    return mapSuggestionDoc(id, {
      ...suggestion,
      ...cleanPayload,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteRecipeSuggestionAdminCloud(suggestionId: string): Promise<void> {
  const id = safeDocId(suggestionId);
  const path = `recipeSuggestions/${id}`;
  try {
    await deleteDoc(doc(db, 'recipeSuggestions', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

