import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  BookOpen,
  Calendar,
  Home,
  MessageCircle,
  Package,
  ShoppingCart,
  User as UserIcon,
  Users,
} from 'lucide-react';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase';
import {
  addCommunityCommentCloud,
  addPantryTransactionCloud,
  checkIsAdminRecord,
  DEFAULT_LOCAL_PROFILE,
  deleteMealPlanCloud,
  deletePantryItemCloud,
  deleteShoppingItemCloud,
  fetchCommunityComments,
  fetchCommunityRecipes,
  fetchFollows,
  fetchMealPlans,
  fetchMySuggestions,
  fetchPantryItems,
  fetchPantryTransactions,
  fetchShoppingItems,
  fetchUserProfile,
  loadLocal,
  publishCommunityRecipeCloud,
  reportCommunityRecipeCloud,
  saveLocal,
  saveUserProfileToCloud,
  toggleCommunityLikeCloud,
  toggleFollowCloud,
  upsertMealPlanCloud,
  upsertPantryItem,
  upsertShoppingItemCloud,
} from './lib/dataService';
import {
  CommunityRecipe,
  Language,
  MealPlanEntry,
  NavSection,
  PantryItem,
  PantryTransaction,
  PrayerTimesData,
  ProposedPantryChange,
  Recipe,
  RecipeSuggestion,
  ShoppingItem,
  Unit,
  UserProfile,
  WeatherData,
} from './types';
import { getTranslations, LANGUAGE_META } from './i18n/translations';
import { INITIAL_DEMO_COMMUNITY, INITIAL_DEMO_PANTRY, RECIPES } from './data/recipes';
import { TUNISIA_CITIES } from './data/cities';
import {
  mergeShoppingItems,
  normalizeIngredientKey,
  roundNice,
  toBaseUnit,
} from './lib/calculations';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SplashScreen } from './components/SplashScreen';
import { OnboardingModal } from './components/OnboardingModal';
import { BrandLogo } from './components/BrandLogo';
import { RecipeDetailModal } from './components/RecipeDetailModal';
import { CookingMode } from './components/CookingMode';
import { AIChefDrawer, ActiveRecipeContext } from './components/AIChefDrawer';
import type { LivePantryReceipt, LiveRecipeCatalogSummary } from './hooks/useHayaLive';
import { RecipeSuggestionModal } from './components/RecipeSuggestionModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { apiRequest } from './lib/api';
import { HomeView } from './views/HomeView';
import { RecipesView } from './views/RecipesView';
import { PlannerView } from './views/PlannerView';
import { ShoppingView } from './views/ShoppingView';
import { PantryView } from './views/PantryView';
import { CommunityView } from './views/CommunityView';
import { ProfileView } from './views/ProfileView';
import { RecipeManagementView } from './views/RecipeManagementView';

const NAV_TO_PATH: Record<NavSection, string> = {
  home: '/',
  recipes: '/recipes',
  planner: '/planner',
  shopping: '/shopping',
  pantry: '/pantry',
  community: '/community',
  profile: '/profile',
  admin: '/admin',
};

const PATH_TO_NAV: Record<string, NavSection> = {
  '/': 'home',
  '/home': 'home',
  '/recipes': 'recipes',
  '/planner': 'planner',
  '/shopping': 'shopping',
  '/pantry': 'pantry',
  '/community': 'community',
  '/profile': 'profile',
  '/admin': 'admin',
};

function readInitialNavFromUrl(): NavSection {
  if (typeof window === 'undefined') return 'home';
  const clean = window.location.pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_NAV[clean.toLowerCase()] || 'home';
}

function DarnaChefApp() {
  const [showSplash, setShowSplash] = useState(true);
  const [activeNav, setActiveNavState] = useState<NavSection>(() => readInitialNavFromUrl());
  const [plannerTab, setPlannerTab] = useState<'weekly' | 'nutrition' | 'ramadan'>('weekly');
  const [recipesTab, setRecipesTab] = useState<'tunisian' | 'regional' | 'international'>('tunisian');

  const setActiveNav = useCallback((section: NavSection) => {
    setActiveNavState(section);
    if (typeof window !== 'undefined') {
      const targetPath = NAV_TO_PATH[section] || '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ nav: section }, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActiveNavState(readInitialNavFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(() =>
    loadLocal<UserProfile>('profile', DEFAULT_LOCAL_PROFILE)
  );
  const [pantry, setPantry] = useState<PantryItem[]>(() =>
    loadLocal<PantryItem[]>('pantry', INITIAL_DEMO_PANTRY)
  );
  const [transactions, setTransactions] = useState<PantryTransaction[]>(() =>
    loadLocal<PantryTransaction[]>('transactions', [])
  );
  const [shopping, setShopping] = useState<ShoppingItem[]>(() =>
    loadLocal<ShoppingItem[]>('shopping', [])
  );
  const [mealPlans, setMealPlans] = useState<MealPlanEntry[]>(() =>
    loadLocal<MealPlanEntry[]>('mealPlans', [])
  );
  const [communityRecipes, setCommunityRecipes] = useState<CommunityRecipe[]>(INITIAL_DEMO_COMMUNITY);
  const [likedIds, setLikedIds] = useState<string[]>(() => loadLocal<string[]>('likedIds', []));
  const [followedUids, setFollowedUids] = useState<string[]>([]);

  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [cookingSession, setCookingSession] = useState<{ recipe: Recipe; servings: number } | null>(null);
  const [aiChefOpen, setAiChefOpen] = useState(false);
  const [aiChefPrefill, setAiChefPrefill] = useState<string | null>(null);
  const [aiChefRecipeContext, setAiChefRecipeContext] = useState<ActiveRecipeContext | null>(null);
  const [suggestModalOpen, setSuggestModalOpen] = useState(false);
  const [suggestPrefillName, setSuggestPrefillName] = useState('');
  const [mySuggestions, setMySuggestions] = useState<RecipeSuggestion[]>([]);
  const [isOwnerAdmin, setIsOwnerAdmin] = useState(false);
  const [globalToast, setGlobalToast] = useState<string | null>(null);

  const [weather, setWeather] = useState<WeatherData>({ available: false });
  const [prayerTimes, setPrayerTimes] = useState<PrayerTimesData>({ available: false });

  const t = getTranslations(profile.language);

  const showToast = useCallback((msg: string) => {
    setGlobalToast(msg);
    window.setTimeout(() => setGlobalToast(null), 2600);
  }, []);

  // Keep <html lang dir> synchronized with selected language
  useEffect(() => {
    const meta = LANGUAGE_META[profile.language] || LANGUAGE_META.fr;
    document.documentElement.dir = meta.dir;
    document.documentElement.lang = meta.htmlLang;
  }, [profile.language]);

  // Persist local cache cleanly
  useEffect(() => {
    if (!fbUser) {
      saveLocal('profile', profile);
    }
  }, [profile, fbUser]);

  useEffect(() => {
    if (!fbUser) saveLocal('pantry', pantry);
  }, [pantry, fbUser]);

  useEffect(() => {
    if (!fbUser) saveLocal('transactions', transactions);
  }, [transactions, fbUser]);

  useEffect(() => {
    if (!fbUser) saveLocal('shopping', shopping);
  }, [shopping, fbUser]);

  useEffect(() => {
    if (!fbUser) saveLocal('mealPlans', mealPlans);
  }, [mealPlans, fbUser]);

  useEffect(() => {
    saveLocal('likedIds', likedIds);
  }, [likedIds]);

  // Boot Firestore connection check & Auth state listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      setAuthReady(true);

      if (user) {
        try {
          let cloudProfile = await fetchUserProfile(user.uid);
          if (!cloudProfile) {
            const localPref = loadLocal<UserProfile>('profile', DEFAULT_LOCAL_PROFILE);
            cloudProfile = {
              ...localPref,
              uid: user.uid,
              displayName: user.displayName || localPref.displayName || 'DARNA User',
            };
            await saveUserProfileToCloud(cloudProfile, true);
          }
          setProfile(cloudProfile);

          const [cPantry, cTx, cShop, cPlans, cFollows, cMySugs, adminDocOk] = await Promise.all([
            fetchPantryItems(user.uid),
            fetchPantryTransactions(user.uid),
            fetchShoppingItems(user.uid),
            fetchMealPlans(user.uid),
            fetchFollows(user.uid),
            fetchMySuggestions(user.uid).catch(() => []),
            checkIsAdminRecord(user.uid),
          ]);
          setPantry(cPantry);
          setTransactions(cTx);
          setShopping(cShop);
          setMealPlans(cPlans);
          setFollowedUids(cFollows);
          setMySuggestions(cMySugs);

          // Server-side cryptographic verification of Owner Admin ID token (never frontend email compare)
          let serverAuthorized = false;
          try {
            const idToken = await user.getIdToken();
            const statusData = await apiRequest<{ authorized?: boolean }>('/api/admin/status', {
              authToken: idToken,
              timeoutMs: 10000,
            });
            serverAuthorized = Boolean(statusData.authorized);
          } catch {
            serverAuthorized = false;
          }
          setIsOwnerAdmin(serverAuthorized || adminDocOk);
        } catch (err) {
          console.error('[DARNA CHEF Cloud Sync]', err);
        }
      } else {
        setIsOwnerAdmin(false);
        setMySuggestions([]);
      }
    });
    return () => unsub();
  }, []);

  // Load community recipes (public)
  useEffect(() => {
    if (!authReady) return;
    fetchCommunityRecipes()
      .then((cloudList) => {
        if (cloudList.length > 0) {
          setCommunityRecipes([...cloudList, ...INITIAL_DEMO_COMMUNITY]);
        } else {
          setCommunityRecipes(INITIAL_DEMO_COMMUNITY);
        }
      })
      .catch(() => {
        setCommunityRecipes(INITIAL_DEMO_COMMUNITY);
      });
  }, [authReady]);

  // Fetch live Weather & Prayer times for selected city
  const loadCityEnvironment = useCallback(async (cityId: string, overrideLat?: number, overrideLon?: number) => {
    const cityObj = TUNISIA_CITIES.find((c) => c.id === cityId) || TUNISIA_CITIES[0];
    const lat = overrideLat ?? cityObj.lat;
    const lon = overrideLon ?? cityObj.lon;

    try {
      const wData = await apiRequest<WeatherData>(`/api/weather?lat=${lat}&lon=${lon}`, {
        timeoutMs: 12000,
      });
      setWeather(wData);
    } catch {
      setWeather({ available: false });
    }

    try {
      const pData = await apiRequest<PrayerTimesData>(
        `/api/prayer-times?city=${encodeURIComponent(cityObj.apiCity)}&country=Tunisia`,
        { timeoutMs: 12000 }
      );
      setPrayerTimes(pData);
    } catch {
      setPrayerTimes({ available: false });
    }
  }, []);

  useEffect(() => {
    loadCityEnvironment(profile.city);
  }, [profile.city, loadCityEnvironment]);

  const handleUseLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        loadCityEnvironment(profile.city, pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        loadCityEnvironment(profile.city);
      }
    );
  };

  // Profile actions
  const handleUpdateProfile = async (updates: Partial<UserProfile>) => {
    const next = { ...profile, ...updates };
    setProfile(next);
    saveLocal('profile', next);
    if (fbUser) {
      await saveUserProfileToCloud({ ...next, uid: fbUser.uid }, false).catch(() => {});
    }
  };

  const handleChangeLanguage = (lang: Language) => {
    handleUpdateProfile({ language: lang });
  };

  const handleToggleSaveRecipe = (recipeId: string) => {
    const exists = profile.savedRecipeIds.includes(recipeId);
    const nextSaved = exists
      ? profile.savedRecipeIds.filter((id) => id !== recipeId)
      : [...profile.savedRecipeIds, recipeId];
    handleUpdateProfile({ savedRecipeIds: nextSaved });
  };

  // Auth actions
  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('[SignIn error]', err);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setProfile(loadLocal<UserProfile>('profile', DEFAULT_LOCAL_PROFILE));
    setPantry(loadLocal<PantryItem[]>('pantry', INITIAL_DEMO_PANTRY));
    setShopping(loadLocal<ShoppingItem[]>('shopping', []));
    setMealPlans(loadLocal<MealPlanEntry[]>('mealPlans', []));
    setTransactions(loadLocal<PantryTransaction[]>('transactions', []));
    setFollowedUids([]);
    setMySuggestions([]);
    setIsOwnerAdmin(false);
    if (activeNav === 'admin') setActiveNav('home');
  };

  // Shopping actions (smart aggregation)
  const handleAddIngredientsToShopping = async (
    additions: Array<Omit<ShoppingItem, 'id' | 'purchased' | 'addedToPantry'>>
  ) => {
    const { updated, touchedIds } = mergeShoppingItems(
      shopping,
      additions.map((a) => ({
        name: a.name,
        normalizedKey: a.normalizedKey,
        quantity: a.quantity,
        unit: a.unit,
        category: a.category,
        sourceRecipeId: a.sourceRecipeIds?.[0],
      }))
    );
    setShopping(updated);
    if (fbUser) {
      for (const tid of touchedIds) {
        const item = updated.find((i) => i.id === tid);
        if (item) {
          await upsertShoppingItemCloud(fbUser.uid, item).catch(() => {});
        }
      }
    }
  };

  const handleUpdateShoppingQty = async (itemId: string, qty: number) => {
    const next = shopping.map((i) => (i.id === itemId ? { ...i, quantity: qty } : i));
    setShopping(next);
    const changed = next.find((i) => i.id === itemId);
    if (fbUser && changed) await upsertShoppingItemCloud(fbUser.uid, changed).catch(() => {});
  };

  const handleToggleShoppingPurchased = async (itemId: string) => {
    const next = shopping.map((i) => (i.id === itemId ? { ...i, purchased: !i.purchased } : i));
    setShopping(next);
    const changed = next.find((i) => i.id === itemId);
    if (fbUser && changed) await upsertShoppingItemCloud(fbUser.uid, changed).catch(() => {});
  };

  const handleDeleteShoppingItem = async (itemId: string) => {
    setShopping((prev) => prev.filter((i) => i.id !== itemId));
    if (fbUser) await deleteShoppingItemCloud(fbUser.uid, itemId).catch(() => {});
  };

  const handleClearPurchased = async () => {
    const toRemove = shopping.filter((i) => i.purchased);
    setShopping((prev) => prev.filter((i) => !i.purchased));
    if (fbUser) {
      for (const item of toRemove) {
        await deleteShoppingItemCloud(fbUser.uid, item.id).catch(() => {});
      }
    }
  };

  // Explicit confirm: Move purchased shopping item to Pantry
  const handleConfirmMoveToPantry = async (shopItem: ShoppingItem) => {
    await handleAddPantryItem({
      name: shopItem.name,
      normalizedKey: shopItem.normalizedKey,
      quantity: shopItem.quantity,
      unit: shopItem.unit,
      category: shopItem.category,
    }, 'purchase');

    const nextShop = shopping.map((i) => (i.id === shopItem.id ? { ...i, addedToPantry: true } : i));
    setShopping(nextShop);
    const changed = nextShop.find((i) => i.id === shopItem.id);
    if (fbUser && changed) await upsertShoppingItemCloud(fbUser.uid, changed).catch(() => {});
    showToast(t.shopping.addedToPantry);
  };

  // Pantry actions with traceable transaction history & real error reporting
  const getAuthToken = useCallback(async () => {
    if (!fbUser) return null;
    try {
      return await fbUser.getIdToken();
    } catch {
      return null;
    }
  }, [fbUser]);

  const recipeCatalogSummaries = useMemo<LiveRecipeCatalogSummary[]>(
    () =>
      RECIPES.map((r) => ({
        id: r.id,
        title: r.title[profile.language],
        cuisine: r.cuisine,
        servings: r.servings,
        ingredients: r.ingredients.map((ing) => ({
          normalizedKey: ing.normalizedKey,
          name: ing.name[profile.language],
          quantity: ing.quantity,
          unit: ing.unit,
        })),
      })),
    [profile.language]
  );

  const handleHayaPantrySynced = useCallback(
    (nextPantry: PantryItem[], receipt?: LivePantryReceipt) => {
      setPantry(nextPantry);
      if (receipt?.ok && ['add', 'update', 'consume', 'return', 'remove'].includes(receipt.action)) {
        showToast(receipt.summary);
        if (fbUser) {
          void fetchPantryTransactions(fbUser.uid)
            .then((txs) => setTransactions(txs))
            .catch(() => {});
        }
      }
    },
    [fbUser, showToast]
  );

  const recordTx = async (tx: Omit<PantryTransaction, 'id' | 'createdAt'>) => {
    const entry: PantryTransaction = {
      id: `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ...tx,
      createdAt: new Date().toISOString(),
    };
    setTransactions((prev) => [entry, ...prev].slice(0, 120));
    if (fbUser) {
      try {
        await addPantryTransactionCloud(fbUser.uid, entry);
      } catch {
        // Transaction ledger write failed — pantry item error is surfaced on primary write
      }
    }
  };

  const handleAddPantryItem = async (
    item: Omit<PantryItem, 'id'>,
    txType: PantryTransaction['type'] = 'manual_add'
  ) => {
    const existing = pantry.find((p) => p.normalizedKey === item.normalizedKey);
    if (existing) {
      const exBase = toBaseUnit(existing.quantity, existing.unit);
      const addBase = toBaseUnit(item.quantity, item.unit);
      if (exBase.group === addBase.group) {
        const nextQty = existing.unit === item.unit ? roundNice(existing.quantity + item.quantity) : roundNice((exBase.qty + addBase.qty) / toBaseUnit(1, existing.unit).qty);
        const updated = { ...existing, quantity: nextQty, expirationDate: item.expirationDate || existing.expirationDate };
        if (fbUser) {
          try {
            await upsertPantryItem(fbUser.uid, updated, true);
          } catch {
            showToast(
              profile.language === 'tn'
                ? 'ما نجّمتش نحفظ التغيير في المونة توّة.'
                : profile.language === 'en'
                ? 'Could not save pantry change right now.'
                : 'Impossible d’enregistrer la modification du garde-manger.'
            );
            return;
          }
        }
        setPantry((prev) => prev.map((p) => (p.id === existing.id ? updated : p)));
        await recordTx({ itemName: existing.name, type: txType, delta: item.quantity, unit: item.unit });
        return;
      }
    }

    const newItem: PantryItem = {
      id: `pn_${item.normalizedKey.slice(0, 20)}_${Date.now().toString(36)}`,
      ...item,
    };
    if (fbUser) {
      try {
        await upsertPantryItem(fbUser.uid, newItem, false);
      } catch {
        showToast(
              profile.language === 'tn'
                ? 'ما نجّمتش نحفظ التغيير في المونة توّة.'
                : profile.language === 'en'
                ? 'Could not save pantry change right now.'
                : 'Impossible d’enregistrer la modification du garde-manger.'
            );
        return;
      }
    }
    setPantry((prev) => [newItem, ...prev]);
    await recordTx({ itemName: newItem.name, type: txType, delta: newItem.quantity, unit: newItem.unit });
  };

  const handleAdjustPantryItem = async (
    item: PantryItem,
    delta: number,
    txType: PantryTransaction['type'],
    note?: string
  ) => {
    const nextQty = Math.max(0, roundNice(item.quantity + delta));
    const updated = { ...item, quantity: nextQty };
    if (fbUser) {
      try {
        await upsertPantryItem(fbUser.uid, updated, true);
      } catch {
        showToast(
              profile.language === 'tn'
                ? 'ما نجّمتش نحفظ التغيير في المونة توّة.'
                : profile.language === 'en'
                ? 'Could not save pantry change right now.'
                : 'Impossible d’enregistrer la modification du garde-manger.'
            );
        return;
      }
    }
    setPantry((prev) => prev.map((p) => (p.id === item.id ? updated : p)));
    await recordTx({ itemName: item.name, type: txType, delta, unit: item.unit, note });
  };

  const handleDeletePantryItem = async (itemId: string) => {
    if (fbUser) {
      try {
        await deletePantryItemCloud(fbUser.uid, itemId);
      } catch {
                showToast(
          profile.language === 'tn'
            ? 'ما نجّمتش نحذف المكوّن توّة.'
            : profile.language === 'en'
            ? 'Could not remove pantry item right now.'
            : 'Impossible de supprimer l’ingrédient du garde-manger.'
        );
        return;
      }
    }
    setPantry((prev) => prev.filter((p) => p.id !== itemId));
  };

  // Confirm deductions after cooking finishes
  const handleConfirmCookingDeductions = async (
    deductions: Array<{ normalizedKey: string; name: string; quantity: number; unit: Unit }>
  ) => {
    for (const d of deductions) {
      const target = pantry.find((p) => p.normalizedKey === d.normalizedKey);
      if (!target) continue;
      const tBase = toBaseUnit(target.quantity, target.unit);
      const dBase = toBaseUnit(d.quantity, d.unit);
      if (tBase.group === dBase.group) {
        const deductInTargetUnit = roundNice(dBase.qty / toBaseUnit(1, target.unit).qty);
        await handleAdjustPantryItem(target, -deductInTargetUnit, 'cook_deduct', cookingSession?.recipe.title[profile.language]);
      }
    }
    showToast(t.cooking.doneMsg);
  };

  // Confirm natural-language pantry changes proposed by AI
  const handleApplyProposedChanges = async (changes: ProposedPantryChange[]) => {
    for (const ch of changes) {
      const matched = ch.matchedItemId
        ? pantry.find((p) => p.id === ch.matchedItemId)
        : pantry.find((p) => p.normalizedKey === normalizeIngredientKey(ch.ingredientName));

      if (ch.action === 'add') {
        await handleAddPantryItem(
          {
            name: ch.ingredientName,
            normalizedKey: matched?.normalizedKey || normalizeIngredientKey(ch.ingredientName),
            quantity: ch.quantity,
            unit: ch.unit,
            category: matched?.category || 'pantry',
          },
          'manual_add'
        );
      } else if (matched) {
        const mBase = toBaseUnit(matched.quantity, matched.unit);
        const dBase = toBaseUnit(ch.quantity, ch.unit);
        const deltaUnit = mBase.group === dBase.group
          ? roundNice(dBase.qty / toBaseUnit(1, matched.unit).qty)
          : ch.quantity;
        await handleAdjustPantryItem(matched, -deltaUnit, 'manual_deduct');
      }
    }
    showToast(t.cooking.doneMsg);
  };

  // Meal Plan actions
  const handleSetMeal = async (entry: MealPlanEntry) => {
    setMealPlans((prev) => [...prev.filter((m) => m.id !== entry.id), entry]);
    if (fbUser) await upsertMealPlanCloud(fbUser.uid, entry).catch(() => {});
  };

  const handleRemoveMeal = async (planId: string) => {
    setMealPlans((prev) => prev.filter((m) => m.id !== planId));
    if (fbUser) await deleteMealPlanCloud(fbUser.uid, planId).catch(() => {});
  };

  const handleGenerateWeekPlan = async (entries: MealPlanEntry[]) => {
    setMealPlans(entries);
    if (fbUser) {
      for (const e of entries) {
        await upsertMealPlanCloud(fbUser.uid, e).catch(() => {});
      }
    }
  };

  // Community actions
  const handlePublishCommunity = async (
    payload: Omit<CommunityRecipe, 'id' | 'createdAt' | 'likesCount' | 'ratingSum' | 'ratingCount' | 'reportsCount' | 'status'>
  ) => {
    if (!fbUser) return;
    const newId = await publishCommunityRecipeCloud(payload);
    const created: CommunityRecipe = {
      id: newId,
      ...payload,
      likesCount: 0,
      ratingSum: 0,
      ratingCount: 0,
      reportsCount: 0,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    setCommunityRecipes((prev) => [created, ...prev]);
    showToast(t.profile.savedToast);
  };

  const handleToggleLike = async (recipeId: string) => {
    if (!fbUser) return;
    const alreadyLiked = likedIds.includes(recipeId);
    setLikedIds((prev) => (alreadyLiked ? prev.filter((id) => id !== recipeId) : [...prev, recipeId]));
    setCommunityRecipes((prev) =>
      prev.map((r) => (r.id === recipeId ? { ...r, likesCount: Math.max(0, r.likesCount + (alreadyLiked ? -1 : 1)) } : r))
    );
    await toggleCommunityLikeCloud(recipeId, fbUser.uid, alreadyLiked).catch(() => {});
  };

  const handleToggleFollow = async (creatorUid: string, creatorName: string) => {
    if (!fbUser) return;
    const isFollowing = followedUids.includes(creatorUid);
    setFollowedUids((prev) => (isFollowing ? prev.filter((id) => id !== creatorUid) : [...prev, creatorUid]));
    await toggleFollowCloud(fbUser.uid, creatorUid, creatorName, isFollowing).catch(() => {});
  };

  const desktopNavItems: Array<{ id: NavSection; label: string }> = [
    { id: 'home', label: t.nav.home },
    { id: 'recipes', label: t.nav.recipes },
    { id: 'planner', label: t.nav.planner },
    { id: 'shopping', label: t.nav.shopping },
    { id: 'pantry', label: t.nav.pantry },
    { id: 'community', label: t.nav.community },
    { id: 'profile', label: t.nav.profile },
    ...(isOwnerAdmin
      ? [
          {
            id: 'admin' as NavSection,
            label:
              profile.language === 'fr'
                ? 'Gestion'
                : profile.language === 'en'
                ? 'Manage'
                : 'الإدارة',
          },
        ]
      : []),
  ];

  const mobileNavItems: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'recipes', label: t.nav.recipes, icon: BookOpen },
    { id: 'planner', label: t.nav.planner, icon: Calendar },
    { id: 'shopping', label: t.nav.shopping, icon: ShoppingCart },
    { id: 'pantry', label: t.nav.pantry, icon: Package },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F0] text-[#13221C] flex flex-col">
      {showSplash && <SplashScreen language={profile.language} onFinish={() => setShowSplash(false)} />}

      {/* Top Navigation Bar (Compact 56px mobile, clean 3-zone desktop) */}
      <header className="sticky top-0 z-30 h-14 lg:h-16 bg-[#FAF7F0]/95 backdrop-blur-md border-b border-[#E5DECB]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 lg:gap-8">
          <button
            type="button"
            onClick={() => setActiveNav('home')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <BrandLogo size="sm" />
            <span className="font-display text-lg font-bold text-[#0A3D2E] whitespace-nowrap">
              {t.brandName}
            </span>
          </button>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#52625B]">
            {desktopNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeNav === item.id
                    ? 'text-[#0A3D2E] border-[#C6973B] font-semibold'
                    : 'border-transparent hover:text-[#0A3D2E]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('community')}
              aria-label={t.nav.community}
              className="lg:hidden min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#0A3D2E] hover:bg-[#F3EEE3]"
            >
              <Users className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('profile')}
              aria-label={t.nav.profile}
              className="lg:hidden min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#0A3D2E] hover:bg-[#F3EEE3]"
            >
              <UserIcon className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setAiChefOpen(true)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#115E46] whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4 text-[#DFB968]" />
              <span className="hidden sm:inline">{profile.chefName || t.defaultChefName}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-10">
        {globalToast && (
          <div role="status" className="fixed top-20 start-1/2 -translate-x-1/2 z-50 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] px-5 py-2.5 text-xs font-semibold shadow-xl">
            {globalToast}
          </div>
        )}

        {activeNav === 'home' && (
          <HomeView
            profile={profile}
            recipes={RECIPES}
            pantry={pantry}
            mealPlans={mealPlans}
            communityRecipes={communityRecipes}
            weather={weather}
            onSelectCity={(cityId) => handleUpdateProfile({ city: cityId })}
            onUseLocation={handleUseLocation}
            onSelectRecipe={(r) => setSelectedRecipe(r)}
            onToggleSave={handleToggleSaveRecipe}
            onOpenAIChef={() => setAiChefOpen(true)}
            onNavigate={(section, pTab, rTab) => {
              if (pTab) setPlannerTab(pTab);
              if (rTab) setRecipesTab(rTab);
              setActiveNav(section);
            }}
          />
        )}

        {activeNav === 'recipes' && (
          <RecipesView
            key={recipesTab}
            profile={profile}
            recipes={RECIPES}
            pantry={pantry}
            initialTab={recipesTab}
            onSelectRecipe={(r) => setSelectedRecipe(r)}
            onToggleSave={handleToggleSaveRecipe}
            onAskChefWithQuery={(dishQuery) => {
              const prompt =
                profile.language === 'fr'
                  ? `Peux-tu me préparer la recette authentique de : « ${dishQuery} » avec ingrédients et étapes ?`
                  : profile.language === 'en'
                  ? `Can you give me the authentic recipe for "${dishQuery}" with ingredients and step-by-step instructions?`
                  : `تنجم تحضّرلي وصفة أصيلة متاع « ${dishQuery} » بالمكونات والخطوات الكاملة؟`;
              setAiChefPrefill(prompt);
              setAiChefOpen(true);
            }}
            onOpenSuggestModal={(prefillName) => {
              setSuggestPrefillName(prefillName);
              setSuggestModalOpen(true);
            }}
          />
        )}

        {activeNav === 'planner' && (
          <PlannerView
            profile={profile}
            recipes={RECIPES}
            pantry={pantry}
            mealPlans={mealPlans}
            prayerTimes={prayerTimes}
            initialTab={plannerTab}
            onSetMeal={handleSetMeal}
            onRemoveMeal={handleRemoveMeal}
            onGenerateWeekPlan={handleGenerateWeekPlan}
            onAddIngredientsToShopping={handleAddIngredientsToShopping}
            onUpdateProfile={handleUpdateProfile}
            onSelectRecipe={(r) => setSelectedRecipe(r)}
            onSelectCity={(cityId) => handleUpdateProfile({ city: cityId })}
          />
        )}

        {activeNav === 'shopping' && (
          <ShoppingView
            profile={profile}
            items={shopping}
            onAddManual={(item) => handleAddIngredientsToShopping([item])}
            onUpdateQty={handleUpdateShoppingQty}
            onTogglePurchased={handleToggleShoppingPurchased}
            onConfirmMoveToPantry={handleConfirmMoveToPantry}
            onDeleteItem={handleDeleteShoppingItem}
            onClearPurchased={handleClearPurchased}
          />
        )}

        {activeNav === 'pantry' && (
          <PantryView
            profile={profile}
            items={pantry}
            transactions={transactions}
            onAddItem={(item) => handleAddPantryItem(item, 'manual_add')}
            onAdjustItem={handleAdjustPantryItem}
            onDeleteItem={handleDeletePantryItem}
            onApplyProposedChanges={handleApplyProposedChanges}
          />
        )}

        {activeNav === 'community' && (
          <CommunityView
            profile={profile}
            isSignedIn={Boolean(fbUser)}
            recipes={communityRecipes}
            likedIds={likedIds}
            followedUids={followedUids}
            onSignIn={handleSignIn}
            onPublish={handlePublishCommunity}
            onToggleLike={handleToggleLike}
            onToggleFollow={handleToggleFollow}
            onLoadComments={async (id) => (id.startsWith('demo_') ? [] : fetchCommunityComments(id))}
            onAddComment={async (id, text, rating) => {
              if (!fbUser) return;
              await addCommunityCommentCloud(id, {
                authorUid: fbUser.uid,
                authorName: profile.displayName,
                text,
                rating,
              });
            }}
            onReport={async (id, reason) => {
              if (!fbUser) return;
              await reportCommunityRecipeCloud(id, fbUser.uid, reason);
            }}
          />
        )}

        {activeNav === 'profile' && (
          <ProfileView
            profile={profile}
            isSignedIn={Boolean(fbUser)}
            isOwnerAdmin={isOwnerAdmin}
            userEmail={fbUser?.email}
            recipes={RECIPES}
            mySuggestions={mySuggestions}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onUpdateProfile={handleUpdateProfile}
            onChangeLanguage={handleChangeLanguage}
            onSelectRecipe={(r) => setSelectedRecipe(r)}
            onOpenAdmin={() => setActiveNav('admin')}
            onOpenSuggestModal={() => {
              setSuggestPrefillName('');
              setSuggestModalOpen(true);
            }}
          />
        )}

        {activeNav === 'admin' && (
          <RecipeManagementView
            language={profile.language}
            isAuthorizedAdmin={isOwnerAdmin}
            adminUid={fbUser?.uid}
            recipes={RECIPES}
            onSelectRecipe={(r) => setSelectedRecipe(r)}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation (64px height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 start-0 end-0 z-40 h-16 pb-safe bg-white/95 backdrop-blur-md border-t border-[#E5DECB] grid grid-cols-5 items-center"
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#0A3D2E] font-bold' : 'text-[#52625B]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] leading-none truncate max-w-[68px]">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Overlays & Modals */}
      {!showSplash && !profile.onboardingCompleted && (
        <OnboardingModal
          profile={profile}
          isSignedIn={Boolean(fbUser)}
          onSignIn={handleSignIn}
          onChangeLanguage={handleChangeLanguage}
          onComplete={(updates) => handleUpdateProfile(updates)}
        />
      )}

      {selectedRecipe && (
        <RecipeDetailModal
          recipe={selectedRecipe}
          language={profile.language}
          chefName={profile.chefName || t.defaultChefName}
          pantry={pantry}
          initialServings={profile.householdSize}
          isSaved={profile.savedRecipeIds.includes(selectedRecipe.id)}
          onClose={() => setSelectedRecipe(null)}
          onToggleSave={handleToggleSaveRecipe}
          onAddIngredientsToShopping={handleAddIngredientsToShopping}
          onStartCooking={(recipe, servings) => {
            setSelectedRecipe(null);
            setCookingSession({ recipe, servings });
          }}
          onAskHaya={(recipe, servings) => {
            const lang = profile.language;
            setAiChefRecipeContext({
              title: recipe.title[lang],
              servings,
              prepMinutes: recipe.prepMinutes,
              cookMinutes: recipe.cookMinutes,
              ingredients: recipe.ingredients.map((i) => `${i.name[lang]} (${i.quantity} ${t.units[i.unit]})`),
              tips: recipe.tips[lang],
            });
            setAiChefPrefill(
              lang === 'fr'
                ? `J’ai une question sur la recette « ${recipe.title[lang]} » :`
                : lang === 'en'
                ? `I have a question about "${recipe.title[lang]}":`
                : `عندي سؤال على وصفة « ${recipe.title[lang]} »:`
            );
            setSelectedRecipe(null);
            setAiChefOpen(true);
          }}
        />
      )}

      {cookingSession && (
        <CookingMode
          recipe={cookingSession.recipe}
          servings={cookingSession.servings}
          language={profile.language}
          chefName={profile.chefName || t.defaultChefName}
          userName={profile.displayName}
          pantry={pantry}
          recipeCatalog={recipeCatalogSummaries}
          getAuthToken={getAuthToken}
          onPantrySynced={handleHayaPantrySynced}
          onClose={() => setCookingSession(null)}
          onConfirmDeductions={handleConfirmCookingDeductions}
        />
      )}

      <AIChefDrawer
        isOpen={aiChefOpen}
        profile={profile}
        pantry={pantry}
        recipeCatalog={recipeCatalogSummaries}
        getAuthToken={getAuthToken}
        onPantrySynced={handleHayaPantrySynced}
        prefillPrompt={aiChefPrefill}
        activeRecipe={aiChefRecipeContext}
        onPrefillConsumed={() => setAiChefPrefill(null)}
        onClose={() => {
          setAiChefOpen(false);
          setAiChefRecipeContext(null);
        }}
      />

      <RecipeSuggestionModal
        isOpen={suggestModalOpen}
        initialName={suggestPrefillName}
        language={profile.language}
        isSignedIn={Boolean(fbUser)}
        currentUserUid={fbUser?.uid}
        currentUserEmail={fbUser?.email}
        currentUserName={profile.displayName}
        recipes={RECIPES}
        existingUserSuggestions={mySuggestions}
        onClose={() => setSuggestModalOpen(false)}
        onSignIn={handleSignIn}
        onSelectRecipe={(r) => setSelectedRecipe(r)}
        onSubmitted={(sug) => setMySuggestions((prev) => [sug, ...prev])}
      />

      <OfflineIndicator language={profile.language} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DarnaChefApp />
    </ErrorBoundary>
  );
}
