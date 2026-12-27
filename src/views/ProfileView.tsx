import React, { useEffect, useState } from 'react';
import { Bell, ClipboardList, LogIn, LogOut, PlusCircle, ShieldCheck } from 'lucide-react';
import { Goal, Language, Recipe, RecipeSuggestion, SuggestionStatus, UserProfile } from '../types';
import { getTranslations, LANGUAGE_META } from '../i18n/translations';
import { TUNISIA_CITIES } from '../data/cities';
import { BrandLogo } from '../components/BrandLogo';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { LegalPages } from '../components/LegalPages';

interface ProfileViewProps {
  profile: UserProfile;
  isSignedIn: boolean;
  isOwnerAdmin?: boolean;
  userEmail?: string | null;
  recipes: Recipe[];
  mySuggestions?: RecipeSuggestion[];
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateProfile: (updates: Partial<UserProfile>) => void;
  onChangeLanguage: (lang: Language) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onOpenAdmin?: () => void;
  onOpenSuggestModal?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  isSignedIn,
  isOwnerAdmin = false,
  userEmail,
  recipes,
  mySuggestions = [],
  onSignIn,
  onSignOut,
  onUpdateProfile,
  onChangeLanguage,
  onSelectRecipe,
  onOpenAdmin,
  onOpenSuggestModal,
}) => {
  const statusLabel = (s: SuggestionStatus): string => {
    if (profile.language === 'fr') {
      const m: Record<SuggestionStatus, string> = {
        NEW: 'Nouvelle',
        UNDER_REVIEW: 'En révision',
        AI_ANALYZED: 'Analysée IA',
        PROMPT_GENERATED: 'En préparation',
        IN_PROGRESS: 'En cours',
        READY_FOR_REVIEW: 'Vérification finale',
        APPROVED: 'Approuvée',
        REJECTED: 'Rejetée',
        DUPLICATE: 'Doublon',
      };
      return m[s];
    }
    if (profile.language === 'en') {
      const m: Record<SuggestionStatus, string> = {
        NEW: 'New',
        UNDER_REVIEW: 'Under Review',
        AI_ANALYZED: 'Analyzed',
        PROMPT_GENERATED: 'Prepared',
        IN_PROGRESS: 'In Progress',
        READY_FOR_REVIEW: 'Final Check',
        APPROVED: 'Approved',
        REJECTED: 'Rejected',
        DUPLICATE: 'Duplicate',
      };
      return m[s];
    }
    const m: Record<SuggestionStatus, string> = {
      NEW: 'جديدة',
      UNDER_REVIEW: 'قيد المراجعة',
      AI_ANALYZED: 'تم تحليلها',
      PROMPT_GENERATED: 'قيد الإعداد',
      IN_PROGRESS: 'قيد الإصلاح',
      READY_FOR_REVIEW: 'مراجعة أخيرة',
      APPROVED: 'مقبولة',
      REJECTED: 'مرفوضة',
      DUPLICATE: 'مكرّرة',
    };
    return m[s];
  };

  const sugCopy = profile.language === 'fr'
    ? {
        adminTitle: 'Gestion des recettes',
        adminDesc: 'Examinez les suggestions des utilisateurs, lancez l’analyse IA et générez des prompts de réparation.',
        adminBtn: 'Ouvrir Gestion des recettes',
        myTitle: 'Mes suggestions de recettes',
        myEmpty: 'Vous n’avez pas encore proposé de recette.',
        signInHint: 'Connectez-vous pour suivre le statut de vos suggestions.',
        newBtn: 'Suggérer une recette',
      }
    : profile.language === 'en'
    ? {
        adminTitle: 'RECIPE MANAGEMENT',
        adminDesc: 'Review user recipe suggestions, run AI analysis, and generate personalized repair prompts.',
        adminBtn: 'Open Recipe Management',
        myTitle: 'My Recipe Suggestions',
        myEmpty: 'You have not submitted any recipe suggestions yet.',
        signInHint: 'Sign in with Google to submit and track your recipe suggestions.',
        newBtn: 'Suggest a recipe',
      }
    : {
        adminTitle: 'إدارة الوصفات',
        adminDesc: 'راجع اقتراحات المستخدمين، حلّلها بالذكاء الاصطناعي، وولّد برومبت الإصلاح.',
        adminBtn: 'افتح إدارة الوصفات',
        myTitle: 'اقتراحاتي للوصفات',
        myEmpty: 'ما بعثتش أي اقتراح وصفة للّحظة.',
        signInHint: 'سجّل الدخول باش تبعث اقتراحات وتتابع حالتها.',
        newBtn: 'اقترح وصفة',
      };
  const t = getTranslations(profile.language);
  const [chefName, setChefName] = useState(profile.chefName);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [householdSize, setHouseholdSize] = useState(profile.householdSize);
  const [city, setCity] = useState(profile.city);
  const [goal, setGoal] = useState<Goal>(profile.goal);
  const [allergiesText, setAllergiesText] = useState(profile.allergies.join(', '));
  const [dietText, setDietText] = useState(profile.dietaryPreferences.join(', '));
  const [savedToast, setSavedToast] = useState(false);

  // Sync form inputs whenever profile updates asynchronously (e.g., after Firestore cloud sign-in)
  useEffect(() => {
    setChefName(profile.chefName);
    setDisplayName(profile.displayName);
    setHouseholdSize(profile.householdSize);
    setCity(profile.city);
    setGoal(profile.goal);
    setAllergiesText(profile.allergies.join(', '));
    setDietText(profile.dietaryPreferences.join(', '));
  }, [profile]);

  const savedRecipes = recipes.filter((r) => profile.savedRecipeIds.includes(r.id));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      displayName: displayName.trim() || profile.displayName,
      chefName: chefName.trim() || t.defaultChefName,
      householdSize: Math.min(20, Math.max(1, householdSize)),
      city,
      goal,
      allergies: allergiesText.split(',').map((s) => s.trim()).filter(Boolean),
      dietaryPreferences: dietText.split(',').map((s) => s.trim()).filter(Boolean),
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2400);
  };

  const handleEnableNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    onUpdateProfile({ notificationsEnabled: perm === 'granted' });
  };

  return (
    <div className="space-y-6 pb-8 dc-fade-up max-w-4xl">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D2E]">{t.profile.title}</h1>
        <p className="text-xs text-[#52625B] inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#115E46]" />
          <span>{t.profile.dataNote}</span>
        </p>
      </div>

      {/* Account Card */}
      <section className="rounded-3xl bg-[#0A3D2E] text-[#FAF7F0] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <BrandLogo size="lg" className="border-2 border-[#DFB968]/70" />
          <div>
            <h2 className="font-display text-xl font-bold text-[#DFB968]">{profile.displayName}</h2>
            <p className="text-xs text-[#FAF7F0]/80">
              {isSignedIn ? t.profile.syncedLabel : t.profile.guestLabel}
            </p>
            {userEmail && <p className="text-xs text-[#FAF7F0]/65 mt-0.5">{userEmail}</p>}
          </div>
        </div>
        {isSignedIn ? (
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[44px] px-4 rounded-xl bg-[#FAF7F0]/12 border border-[#FAF7F0]/25 text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#FAF7F0]/20"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.profile.signOutBtn}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="min-h-[44px] px-5 rounded-xl bg-[#DFB968] text-[#06291F] text-xs font-bold inline-flex items-center gap-2 hover:bg-[#e8ca85]"
          >
            <LogIn className="w-4 h-4" />
            <span>{t.profile.signInBtn}</span>
          </button>
        )}
      </section>

      {/* Language Selector */}
      <section className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-3">
        <h3 className="font-semibold text-sm text-[#0A3D2E]">{t.profile.languageSection}</h3>
        <div className="grid grid-cols-3 gap-2">
          {(['tn', 'fr', 'en'] as Language[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => onChangeLanguage(lang)}
              className={`min-h-[46px] px-3 rounded-xl border text-sm font-semibold transition-colors ${
                profile.language === lang
                  ? 'bg-[#0A3D2E] text-white border-[#0A3D2E]'
                  : 'bg-[#FAF7F0] text-[#13221C] border-[#E5DECB] hover:border-[#C6973B]'
              }`}
            >
              {LANGUAGE_META[lang].flag} {LANGUAGE_META[lang].label}
            </button>
          ))}
        </div>
      </section>

      {/* Editable Chef Name & Household Preferences */}
      <form onSubmit={handleSave} className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-4">
        <h3 className="font-semibold text-sm text-[#0A3D2E]">{t.profile.householdSection}</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#52625B] mb-1">{t.profile.chefNameSection}</label>
            <input
              type="text"
              maxLength={40}
              value={chefName}
              onChange={(e) => setChefName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[#52625B] mb-1">
              {profile.language === 'fr'
                ? 'Votre prénom / nom'
                : profile.language === 'en'
                ? 'Your name'
                : 'اسمك'}
            </label>
            <input
              type="text"
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[#52625B] mb-1">{t.onboarding.householdLabel}</label>
            <input
              type="number"
              min={1}
              max={20}
              value={householdSize}
              onChange={(e) => setHouseholdSize(Number(e.target.value) || 1)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-[#52625B] mb-1">{t.onboarding.cityLabel}</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm"
            >
              {TUNISIA_CITIES.map((c) => <option key={c.id} value={c.id}>{c.name[profile.language]}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#52625B] mb-1">{t.onboarding.goalLabel}</label>
            <select
              value={goal}
              onChange={(e) => setGoal(e.target.value as Goal)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm"
            >
              {(['balanced', 'build_muscle', 'lose_fat', 'maintain'] as Goal[]).map((g) => (
                <option key={g} value={g}>{t.goals[g]}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs text-[#52625B] mb-1">{t.profile.dietPlaceholder}</label>
          <input
            type="text"
            value={dietText}
            onChange={(e) => setDietText(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm"
          />
        </div>

        <div>
          <label className="block text-xs text-[#52625B] mb-1">{t.profile.allergiesPlaceholder}</label>
          <input
            type="text"
            value={allergiesText}
            onChange={(e) => setAllergiesText(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm"
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="min-h-[46px] px-6 rounded-xl bg-[#0A3D2E] text-white text-sm font-semibold hover:bg-[#115E46]"
          >
            {t.profile.saveProfile}
          </button>
          {savedToast && <span className="text-xs font-semibold text-[#115E46]">✓ {t.profile.savedToast}</span>}
        </div>
      </form>

      {/* Notifications & PWA Install */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-[#E5DECB] p-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-sm text-[#0A3D2E] inline-flex items-center gap-1.5">
              <Bell className="w-4 h-4" />
              {t.profile.notificationsTitle}
            </h3>
            <p className="text-xs text-[#52625B] mt-1">{t.profile.notificationsDesc}</p>
          </div>
          <button
            type="button"
            onClick={handleEnableNotifications}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold shrink-0 ${
              profile.notificationsEnabled ? 'bg-[#115E46]/15 text-[#115E46]' : 'bg-[#0A3D2E] text-white'
            }`}
          >
            {profile.notificationsEnabled ? t.profile.notificationsOn : t.profile.enableNotifications}
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5DECB] p-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-sm text-[#0A3D2E]">{t.profile.installTitle}</h3>
            <p className="text-xs text-[#52625B] mt-1">{t.slogan}</p>
          </div>
          <PWAInstallButton language={profile.language} />
        </div>
      </div>

      {/* Official legal and application information */}
      <LegalPages language={profile.language} />

      {/* Owner Admin Entry (shown strictly when server-verified) */}
      {isOwnerAdmin && onOpenAdmin && (
        <section className="rounded-2xl bg-[#0A3D2E] text-[#FAF7F0] border border-[#C6973B]/60 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-[#DFB968] inline-flex items-center gap-2">
              <ShieldCheck className="w-5 h-5" />
              <span>{sugCopy.adminTitle}</span>
            </h3>
            <p className="text-xs text-[#FAF7F0]/80 max-w-xl">{sugCopy.adminDesc}</p>
          </div>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="min-h-[44px] px-5 rounded-xl bg-[#DFB968] text-[#06291F] text-xs font-bold hover:bg-[#e8ca85] shrink-0"
          >
            {sugCopy.adminBtn}
          </button>
        </section>
      )}

      {/* User's Own Recipe Suggestions Status Tracker */}
      <section className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-sm text-[#0A3D2E] inline-flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#9C6812]" />
            <span>{sugCopy.myTitle} ({mySuggestions.length})</span>
          </h3>
          {onOpenSuggestModal && (
            <button
              type="button"
              onClick={onOpenSuggestModal}
              className="min-h-[36px] px-3.5 rounded-xl bg-[#FAF7F0] border border-[#C6973B] text-xs font-semibold text-[#0A3D2E] inline-flex items-center gap-1.5 hover:bg-[#F3EEE3]"
            >
              <PlusCircle className="w-3.5 h-3.5 text-[#9C6812]" />
              <span>{sugCopy.newBtn}</span>
            </button>
          )}
        </div>
        {!isSignedIn ? (
          <p className="text-xs text-[#52625B]">{sugCopy.signInHint}</p>
        ) : mySuggestions.length === 0 ? (
          <p className="text-xs text-[#52625B]">{sugCopy.myEmpty}</p>
        ) : (
          <ul className="divide-y divide-[#F3EEE3]">
            {mySuggestions.map((s) => (
              <li key={s.id} className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="font-semibold text-[#0A3D2E]">{s.originalName}</div>
                  <div className="text-[11px] text-[#52625B]">
                    {s.regionInfo ? `${s.regionInfo} · ` : ''}{s.createdAt.slice(0, 10)}
                  </div>
                  {s.finalDecision && (
                    <div className="text-[11px] text-[#115E46]">{s.finalDecision}</div>
                  )}
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#F3EEE3] border border-[#E5DECB] text-[10px] font-bold text-[#0A3D2E] shrink-0">
                  {statusLabel(s.status)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Saved Recipes */}
      <section className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-3">
        <h3 className="font-semibold text-sm text-[#0A3D2E]">
          {t.profile.savedRecipes} ({savedRecipes.length})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {savedRecipes.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRecipe(r)}
              className="text-start p-3 rounded-xl bg-[#FAF7F0] hover:bg-[#F3EEE3] text-sm font-medium text-[#0A3D2E]"
            >
              {r.title[profile.language]}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
