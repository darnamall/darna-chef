import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, LogIn, Plus, Trash2, X } from 'lucide-react';
import { Language, Recipe, RecipeSuggestion } from '../types';
import { normalizeQuery, searchRecipesSmart } from '../lib/recipeSearch';
import { createRecipeSuggestionCloud, isValidHttpUrl } from '../lib/dataService';
import { BrandLogo } from './BrandLogo';

interface RecipeSuggestionModalProps {
  isOpen: boolean;
  initialName?: string;
  language: Language;
  isSignedIn: boolean;
  currentUserUid?: string;
  currentUserEmail?: string | null;
  currentUserName?: string;
  recipes: Recipe[];
  existingUserSuggestions: RecipeSuggestion[];
  onClose: () => void;
  onSignIn: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onSubmitted: (suggestion: RecipeSuggestion) => void;
}

export const RecipeSuggestionModal: React.FC<RecipeSuggestionModalProps> = ({
  isOpen,
  initialName = '',
  language,
  isSignedIn,
  currentUserUid,
  currentUserEmail,
  currentUserName,
  recipes,
  existingUserSuggestions,
  onClose,
  onSignIn,
  onSelectRecipe,
  onSubmitted,
}) => {
  const [originalName, setOriginalName] = useState(initialName);
  const [alternativeNames, setAlternativeNames] = useState('');
  const [regionInfo, setRegionInfo] = useState('');
  const [cuisineHint, setCuisineHint] = useState<'tunisian' | 'international' | 'unknown'>('tunisian');
  const [description, setDescription] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [instructions, setInstructions] = useState('');
  const [photoInput, setPhotoInput] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<RecipeSuggestion | null>(null);

  // Sync initial name whenever opened with a new query
  React.useEffect(() => {
    if (isOpen) {
      setOriginalName(initialName);
      setErrorMsg(null);
      setSubmittedRecord(null);
    }
  }, [isOpen, initialName]);

  const c = language === 'fr'
    ? {
        title: 'Suggérer une recette à DARNA CHEF',
        subtitle: 'Seul le nom du plat est obligatoire. Tous les autres champs sont facultatifs.',
        signInTitle: 'Connectez-vous pour proposer une recette',
        signInDesc: 'La connexion Google permet de sauvegarder votre suggestion dans la base de données et de suivre son statut.',
        signInBtn: 'Se connecter avec Google',
        nameLabel: 'Nom de la recette',
        required: 'obligatoire',
        namePlaceholder: 'Ex : Couscous au poulpe, Koucha, Sourdough...',
        altLabel: 'Autres noms ou noms locaux (arabe tunisien, français, etc.)',
        altPlaceholder: 'Ex : أسماء بديلة أو جهوية',
        regionLabel: 'Ville, village, île, gouvernorat ou région',
        regionPlaceholder: 'Ex : Djerba, Testour, Kef, Kerkennah...',
        cuisineLabel: 'Cuisine',
        cuisineTn: 'Tunisienne',
        cuisineIntl: 'Internationale',
        cuisineUnknown: 'Autre / Inconnue',
        descLabel: 'Description (optionnel)',
        descPlaceholder: 'Courte présentation du plat et quand il est préparé...',
        ingLabel: 'Ingrédients connus (optionnel)',
        ingPlaceholder: 'Un ingrédient par ligne ou séparés par des virgules',
        stepsLabel: 'Instructions de préparation (optionnel)',
        stepsPlaceholder: 'Décrivez les étapes que vous connaissez...',
        photosLabel: 'Liens de photos (optionnel, https://)',
        photoPlaceholder: 'https://exemple.com/photo.jpg',
        addPhoto: 'Ajouter',
        invalidPhoto: 'Veuillez saisir un lien commençant par http:// ou https://',
        notesLabel: 'Notes personnelles ou historiques (optionnel)',
        notesPlaceholder: 'Souvenir familial, origine connue, astuce...',
        similarCatalog: 'Recettes déjà proches dans DARNA CHEF :',
        similarNote: 'Si votre proposition est une variante régionale distincte, vous pouvez quand même la soumettre.',
        dupUserError: 'Vous avez déjà soumis une recette identique pour cette même région. Ajoutez une région différente s’il s’agit d’une variante.',
        nameError: 'Le nom de la recette doit contenir au moins 2 caractères.',
        submitBtn: 'Envoyer ma suggestion',
        submitting: 'Envoi en cours...',
        successTitle: 'Merci pour votre contribution !',
        successDesc: 'Votre suggestion a été enregistrée pour vérification par l’équipe DARNA CHEF. Vous pouvez suivre son statut dans votre profil.',
        refLabel: 'Référence',
        close: 'Fermer',
      }
    : language === 'en'
    ? {
        title: 'Suggest a Recipe to DARNA CHEF',
        subtitle: 'Only the recipe name is required. Every other field is optional.',
        signInTitle: 'Sign in to submit a suggestion',
        signInDesc: 'Signing in with Google saves your suggestion to the database so you can track its review status.',
        signInBtn: 'Sign in with Google',
        nameLabel: 'Recipe name',
        required: 'required',
        namePlaceholder: 'e.g. Couscous with octopus, regional bread, pastry...',
        altLabel: 'Alternative or local names (Tunisian Arabic, French, etc.)',
        altPlaceholder: 'Alternative spellings or dialect names',
        regionLabel: 'City, village, island, governorate, or region',
        regionPlaceholder: 'e.g. Djerba, Testour, El Kef, Kerkennah...',
        cuisineLabel: 'Cuisine',
        cuisineTn: 'Tunisian',
        cuisineIntl: 'International',
        cuisineUnknown: 'Other / Unknown',
        descLabel: 'Description (optional)',
        descPlaceholder: 'Brief overview of the dish and occasion...',
        ingLabel: 'Ingredients if known (optional)',
        ingPlaceholder: 'One ingredient per line or comma-separated',
        stepsLabel: 'Preparation instructions if known (optional)',
        stepsPlaceholder: 'Share the preparation steps you know...',
        photosLabel: 'Photo links (optional, https://)',
        photoPlaceholder: 'https://example.com/photo.jpg',
        addPhoto: 'Add',
        invalidPhoto: 'Please enter a valid http:// or https:// image URL.',
        notesLabel: 'Personal or historical notes (optional)',
        notesPlaceholder: 'Family tradition, regional story, or tips...',
        similarCatalog: 'Similar dishes already in DARNA CHEF:',
        similarNote: 'If yours is a distinct regional variation, you may still submit it.',
        dupUserError: 'You already submitted this exact recipe name for the same region. Add a different region if it is a variation.',
        nameError: 'Please enter at least 2 characters for the recipe name.',
        submitBtn: 'Submit suggestion',
        submitting: 'Submitting...',
        successTitle: 'Thank you for your contribution!',
        successDesc: 'Your recipe suggestion has been saved for owner review. You can track its status anytime inside your Profile.',
        refLabel: 'Reference ID',
        close: 'Close',
      }
    : {
        title: 'اقترح وصفة لدارنا شيف',
        subtitle: 'اسم الوصفة هو الوحيد الإجباري. باقي الخانات الكل اختيارية.',
        signInTitle: 'سجّل الدخول باش تقترح وصفة',
        signInDesc: 'الدخول بحساب Google يحفظ اقتراحك في قاعدة البيانات ويخلّيك تتابع حالته في كل وقت.',
        signInBtn: 'سجّل الدخول بحساب Google',
        nameLabel: 'اسم الوصفة',
        required: 'إجباري',
        namePlaceholder: 'مثال: كسكسي بالقرنيط، كوشة، خبز تقليدي...',
        altLabel: 'أسماء بديلة أو محلية (دارجة، فرنسي، وغيرها)',
        altPlaceholder: 'أسماء أخرى لنفس الأكلة أو لهجات جهوية',
        regionLabel: 'المدينة، القرية، الجزيرة، الولاية أو الجهة',
        regionPlaceholder: 'مثال: جربة، تستور، الكاف، قرقنة...',
        cuisineLabel: 'نوع المطبخ',
        cuisineTn: 'تونسي',
        cuisineIntl: 'عالمي',
        cuisineUnknown: 'آخر / غير محدد',
        descLabel: 'وصف مختصر (اختياري)',
        descPlaceholder: 'شنوّة هي الأكلة ووقتاش نطيّبوها عادة...',
        ingLabel: 'المكونات كان تعرفها (اختياري)',
        ingPlaceholder: 'مكون في كل سطر أو مفصولين بفاصلة',
        stepsLabel: 'طريقة التحضير كان تعرفها (اختياري)',
        stepsPlaceholder: 'اكتب الخطوات اللي تعرفها...',
        photosLabel: 'روابط صور (اختياري، https://)',
        photoPlaceholder: 'https://example.com/photo.jpg',
        addPhoto: 'زيد',
        invalidPhoto: 'حط رابط صحيح يبدأ بـ http:// أو https://',
        notesLabel: 'ملاحظات شخصية أو تاريخية (اختياري)',
        notesPlaceholder: 'حكاية عائلية، سرّ بنّة، أو معلومة على الجهة...',
        similarCatalog: 'وصفات قريبة موجودة ديجا في دارنا شيف:',
        similarNote: 'كان اقتراحك طريقة جهوية مختلفة، تنجم تبعثو عادي.',
        dupUserError: 'إنت بعثت قبل نفس اسم الوصفة لنفس الجهة. بدّل الجهة كانها طريقة مختلفة.',
        nameError: 'لازم اسم الوصفة يكون حرفين على الأقل.',
        submitBtn: 'ابعث الاقتراح',
        submitting: 'جاري الإرسال...',
        successTitle: 'يعطيك الصحّة على مساهمتك!',
        successDesc: 'اقتراحك تسجّل للمراجعة من عند صاحب دارنا شيف. تنجم تتابع حالته ديما من حسابك الشخصي.',
        refLabel: 'رقم المرجع',
        close: 'سكّر',
      };

  const similarCatalogMatches = useMemo(() => {
    const clean = originalName.trim();
    if (clean.length < 3) return [];
    const res = searchRecipesSmart(clean, recipes, []);
    return res.exactMatches.slice(0, 3);
  }, [originalName, recipes]);

  if (!isOpen) return null;

  const handleAddPhotoUrl = () => {
    const clean = photoInput.trim();
    if (!clean) return;
    if (!isValidHttpUrl(clean)) {
      setErrorMsg(c.invalidPhoto);
      return;
    }
    if (photoUrls.length < 5 && !photoUrls.includes(clean)) {
      setPhotoUrls((prev) => [...prev, clean]);
    }
    setPhotoInput('');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isSignedIn || !currentUserUid) {
      setErrorMsg(c.signInDesc);
      return;
    }

    const trimmedName = originalName.trim();
    if (trimmedName.length < 2) {
      setErrorMsg(c.nameError);
      return;
    }

    const normalizedName = normalizeQuery(trimmedName) || trimmedName.toLowerCase();
    const normRegion = normalizeQuery(regionInfo);

    // Prevent accidental duplicate submission for same recipe + same region
    const alreadyExists = existingUserSuggestions.some(
      (s) =>
        s.normalizedName === normalizedName &&
        normalizeQuery(s.regionInfo || '') === normRegion &&
        s.status !== 'REJECTED'
    );
    if (alreadyExists) {
      setErrorMsg(c.dupUserError);
      return;
    }

    setSubmitting(true);
    try {
      const saved = await createRecipeSuggestionCloud({
        submitterUid: currentUserUid,
        submitterEmail: currentUserEmail,
        submitterName: currentUserName,
        originalName: trimmedName,
        normalizedName,
        alternativeNames,
        regionInfo,
        cuisineHint,
        description,
        ingredients,
        instructions,
        photoUrls,
        notes,
      });
      setSubmittedRecord(saved);
      onSubmitted(saved);
      setAlternativeNames('');
      setRegionInfo('');
      setDescription('');
      setIngredients('');
      setInstructions('');
      setPhotoUrls([]);
      setPhotoInput('');
      setNotes('');
    } catch (err) {
      console.error('[RecipeSuggestionModal submit]', err);
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#06291F]/60 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[90vh] bg-[#FAF7F0] rounded-3xl border border-[#E5DECB] shadow-2xl flex flex-col overflow-hidden dc-sheet-up">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0A3D2E] text-[#FAF7F0] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" className="border border-[#DFB968]/60 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#DFB968] truncate">{c.title}</h2>
              <p className="text-[11px] text-[#FAF7F0]/80 truncate">{c.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={c.close}
            className="w-10 h-10 rounded-full bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {submittedRecord ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#115E46]/12 text-[#115E46] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="font-display text-2xl font-bold text-[#0A3D2E]">{c.successTitle}</h3>
              <p className="text-sm text-[#52625B] max-w-md mx-auto leading-relaxed">{c.successDesc}</p>
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#E5DECB] text-xs">
                <span className="text-[#52625B]">{c.refLabel}:</span>
                <code className="font-mono font-bold text-[#0A3D2E]">{submittedRecord.id}</code>
              </div>
              <div>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-6 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-sm font-semibold hover:bg-[#115E46]"
                >
                  {c.close}
                </button>
              </div>
            </div>
          ) : !isSignedIn ? (
            <div className="py-8 text-center space-y-4">
              <BrandLogo size="lg" className="mx-auto border-2 border-[#DFB968]/60" />
              <h3 className="font-display text-xl font-bold text-[#0A3D2E]">{c.signInTitle}</h3>
              <p className="text-sm text-[#52625B] max-w-md mx-auto">{c.signInDesc}</p>
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[46px] px-6 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#115E46]"
              >
                <LogIn className="w-4 h-4 text-[#DFB968]" />
                <span>{c.signInBtn}</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="rounded-xl bg-[#9C381F]/10 border border-[#9C381F]/30 p-3 flex items-start gap-2 text-xs text-[#9C381F]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Mandatory Recipe Name */}
              <div>
                <label className="block text-xs font-semibold text-[#0A3D2E] mb-1">
                  {c.nameLabel} <span className="text-[#9C381F]">* ({c.required})</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={originalName}
                  onChange={(e) => setOriginalName(e.target.value)}
                  placeholder={c.namePlaceholder}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
                />
              </div>

              {/* Duplicate / Similar Catalog Hint */}
              {similarCatalogMatches.length > 0 && (
                <div className="rounded-2xl bg-[#F3EEE3] border border-[#C6973B]/60 p-3.5 space-y-2">
                  <div className="text-xs font-bold text-[#0A3D2E]">{c.similarCatalog}</div>
                  <div className="flex flex-wrap gap-2">
                    {similarCatalogMatches.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectRecipe(r);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white border border-[#E5DECB] text-xs font-semibold text-[#0A3D2E] hover:border-[#C6973B]"
                      >
                        {r.title[language]}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#52625B]">{c.similarNote}</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#52625B] mb-1">{c.altLabel}</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={alternativeNames}
                    onChange={(e) => setAlternativeNames(e.target.value)}
                    placeholder={c.altPlaceholder}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#52625B] mb-1">{c.cuisineLabel}</label>
                  <select
                    value={cuisineHint}
                    onChange={(e) => setCuisineHint(e.target.value as 'tunisian' | 'international' | 'unknown')}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
                  >
                    <option value="tunisian">{c.cuisineTn}</option>
                    <option value="international">{c.cuisineIntl}</option>
                    <option value="unknown">{c.cuisineUnknown}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52625B] mb-1">{c.regionLabel}</label>
                <input
                  type="text"
                  maxLength={200}
                  value={regionInfo}
                  onChange={(e) => setRegionInfo(e.target.value)}
                  placeholder={c.regionPlaceholder}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52625B] mb-1">{c.descLabel}</label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={c.descPlaceholder}
                  className="w-full p-3 rounded-xl bg-white border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#52625B] mb-1">{c.ingLabel}</label>
                  <textarea
                    rows={3}
                    maxLength={2500}
                    value={ingredients}
                    onChange={(e) => setIngredients(e.target.value)}
                    placeholder={c.ingPlaceholder}
                    className="w-full p-3 rounded-xl bg-white border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#52625B] mb-1">{c.stepsLabel}</label>
                  <textarea
                    rows={3}
                    maxLength={4000}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder={c.stepsPlaceholder}
                    className="w-full p-3 rounded-xl bg-white border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52625B] mb-1">{c.photosLabel}</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    maxLength={500}
                    value={photoInput}
                    onChange={(e) => setPhotoInput(e.target.value)}
                    placeholder={c.photoPlaceholder}
                    className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhotoUrl}
                    disabled={photoUrls.length >= 5}
                    className="min-h-[42px] px-4 rounded-xl bg-[#F3EEE3] border border-[#E5DECB] text-xs font-semibold text-[#0A3D2E] inline-flex items-center gap-1 hover:border-[#C6973B] disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{c.addPhoto}</span>
                  </button>
                </div>
                {photoUrls.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {photoUrls.map((u) => (
                      <li key={u} className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E5DECB] text-xs">
                        <span className="truncate text-[#52625B]" dir="ltr">{u}</span>
                        <button
                          type="button"
                          onClick={() => setPhotoUrls((prev) => prev.filter((x) => x !== u))}
                          className="text-[#9C381F] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52625B] mb-1">{c.notesLabel}</label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={c.notesPlaceholder}
                  className="w-full p-3 rounded-xl bg-white border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex flex-wrap justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-5 rounded-xl bg-white border border-[#E5DECB] text-xs font-semibold text-[#52625B]"
                >
                  {c.close}
                </button>
                <button
                  type="submit"
                  disabled={submitting || originalName.trim().length < 2}
                  className="min-h-[44px] px-6 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-sm font-semibold hover:bg-[#115E46] disabled:opacity-50"
                >
                  {submitting ? c.submitting : c.submitBtn}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
