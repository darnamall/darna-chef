import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileCode2,
  History,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  AIRecipeAnalysis,
  Language,
  Recipe,
  RecipeSuggestion,
  SuggestionStatus,
} from '../types';
import {
  deleteRecipeSuggestionAdminCloud,
  fetchAllSuggestionsAdmin,
  updateRecipeSuggestionAdminCloud,
} from '../lib/dataService';
import { normalizeQuery, searchRecipesSmart } from '../lib/recipeSearch';
import { generateRecipeRepairPrompt } from '../lib/repairPromptGenerator';
import { auth } from '../lib/firebase';

const ALL_STATUSES: SuggestionStatus[] = [
  'NEW',
  'UNDER_REVIEW',
  'AI_ANALYZED',
  'PROMPT_GENERATED',
  'IN_PROGRESS',
  'READY_FOR_REVIEW',
  'APPROVED',
  'REJECTED',
  'DUPLICATE',
];

const STATUS_STYLE: Record<SuggestionStatus, string> = {
  NEW: 'bg-[#C6973B]/15 text-[#7A510A] border-[#C6973B]/40',
  UNDER_REVIEW: 'bg-[#115E46]/12 text-[#0A3D2E] border-[#115E46]/30',
  AI_ANALYZED: 'bg-[#0A3D2E]/10 text-[#0A3D2E] border-[#0A3D2E]/30',
  PROMPT_GENERATED: 'bg-[#DFB968]/25 text-[#664409] border-[#C6973B]/50',
  IN_PROGRESS: 'bg-[#115E46]/18 text-[#0A3D2E] border-[#115E46]/40',
  READY_FOR_REVIEW: 'bg-[#DFB968]/35 text-[#06291F] border-[#C6973B]',
  APPROVED: 'bg-[#115E46] text-[#FAF7F0] border-[#115E46]',
  REJECTED: 'bg-[#9C381F]/12 text-[#9C381F] border-[#9C381F]/30',
  DUPLICATE: 'bg-[#F3EEE3] text-[#52625B] border-[#E5DECB]',
};

interface RecipeManagementViewProps {
  language: Language;
  isAuthorizedAdmin: boolean;
  adminUid?: string;
  recipes: Recipe[];
  onSelectRecipe: (recipe: Recipe) => void;
}

export const RecipeManagementView: React.FC<RecipeManagementViewProps> = ({
  language,
  isAuthorizedAdmin,
  adminUid,
  recipes,
  onSelectRecipe,
}) => {
  const [suggestions, setSuggestions] = useState<RecipeSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | SuggestionStatus>('ALL');
  const [searchFilter, setSearchFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Editable draft state for currently selected suggestion
  const [editName, setEditName] = useState('');
  const [editAltNames, setEditAltNames] = useState('');
  const [editRegion, setEditRegion] = useState('');
  const [editCuisine, setEditCuisine] = useState<'tunisian' | 'international' | 'unknown'>('tunisian');
  const [editDesc, setEditDesc] = useState('');
  const [editIng, setEditIng] = useState('');
  const [editSteps, setEditSteps] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [editDuplicateId, setEditDuplicateId] = useState('');
  const [editApprovedId, setEditApprovedId] = useState('');
  const [editFinalDecision, setEditFinalDecision] = useState('');

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const l = language === 'fr'
    ? {
        heading: 'Gestion des recettes',
        subheading: 'Espace propriétaire vérifié — révision des suggestions, analyse IA et génération de prompts de réparation.',
        deniedTitle: 'Accès refusé',
        deniedDesc: 'Cette section est réservée exclusivement au compte propriétaire autorisé de DARNA CHEF.',
        refresh: 'Actualiser',
        all: 'Tout',
        searchPlaceholder: 'Rechercher une suggestion...',
        empty: 'Aucune suggestion dans cette catégorie.',
        selectPrompt: 'Sélectionnez une suggestion pour inspecter ses détails, lancer l’analyse IA ou générer un prompt.',
        statusLabels: {
          NEW: 'Nouvelles',
          UNDER_REVIEW: 'En révision',
          AI_ANALYZED: 'Analysées IA',
          PROMPT_GENERATED: 'Prompt généré',
          IN_PROGRESS: 'En cours',
          READY_FOR_REVIEW: 'Prêtes à vérifier',
          APPROVED: 'Approuvées',
          REJECTED: 'Rejetées',
          DUPLICATE: 'Doublons',
        } as Record<SuggestionStatus, string>,
        saveDetails: 'Enregistrer les modifications',
        analyzeBtn: 'Analyser avec l’IA',
        analyzing: 'Analyse en cours...',
        analysisTitle: 'Analyse structurée IA',
        verifiedFacts: 'Faits vérifiés (catalogue)',
        userProvided: 'Fourni par l’utilisateur',
        aiSuggestions: 'Suggestions IA (à vérifier)',
        claimsToVerify: 'Points à vérifier',
        missingInfo: 'Informations manquantes',
        promptSection: 'Générateur de prompt de réparation IA',
        promptNotice: 'Le prompt est stocké avec la suggestion. Il n’est jamais exécuté automatiquement : copiez-le manuellement dans Google AI Studio.',
        genPrompt: 'Générer le prompt de réparation IA',
        regenPrompt: 'Régénérer le prompt',
        savePrompt: 'Sauvegarder le prompt modifié',
        copyPrompt: 'Copier le prompt',
        copied: 'Copié',
        markInProgress: 'Marquer En cours',
        markReady: 'Marquer Prête à vérifier',
        approveBtn: 'Approuver la recette',
        rejectBtn: 'Rejeter',
        duplicateBtn: 'Marquer Doublon',
        reviewHistory: 'Historique de révision',
        deleteBtn: 'Supprimer',
        duplicateLinkLabel: 'ID recette existante (doublon)',
        approvedLinkLabel: 'ID recette intégrée (catalogue officiel)',
        finalDecisionLabel: 'Décision finale (visible pour l’utilisateur)',
        adminNotesLabel: 'Notes administratives (internes)',
        approvalNote: 'Important : approuver enregistre la décision dans Firestore. Le catalogue officiel TypeScript est mis à jour manuellement via le prompt dans Google AI Studio.',
        savedOk: 'Enregistré',
        editDetailsTitle: 'Détails de la suggestion (modifiables)',
      }
    : language === 'en'
    ? {
        heading: 'RECIPE MANAGEMENT',
        subheading: 'Verified Owner Admin workspace — suggestion review, AI analysis, and repair prompt generation.',
        deniedTitle: 'Access Restricted',
        deniedDesc: 'Only the authenticated and authorized DARNA CHEF Owner Admin account may access this section.',
        refresh: 'Refresh',
        all: 'All',
        searchPlaceholder: 'Search suggestions...',
        empty: 'No suggestions in this status.',
        selectPrompt: 'Select a suggestion to inspect details, run AI analysis, or generate a repair prompt.',
        statusLabels: {
          NEW: 'New',
          UNDER_REVIEW: 'Under Review',
          AI_ANALYZED: 'AI Analyzed',
          PROMPT_GENERATED: 'Prompt Generated',
          IN_PROGRESS: 'In Progress',
          READY_FOR_REVIEW: 'Ready for Review',
          APPROVED: 'Approved',
          REJECTED: 'Rejected',
          DUPLICATE: 'Duplicates',
        } as Record<SuggestionStatus, string>,
        saveDetails: 'Save details & notes',
        analyzeBtn: 'Analyze with AI',
        analyzing: 'Analyzing...',
        analysisTitle: 'Structured AI Analysis',
        verifiedFacts: 'Verified facts (from catalog)',
        userProvided: 'User-provided information',
        aiSuggestions: 'AI suggestions (verify before publishing)',
        claimsToVerify: 'Claims requiring verification',
        missingInfo: 'Missing information',
        promptSection: 'AI Recipe Repair Prompt Generator',
        promptNotice: 'Generated prompts are stored with this suggestion and are NOT auto-executed. Copy manually into Google AI Studio when ready.',
        genPrompt: 'GENERATE AI REPAIR PROMPT',
        regenPrompt: 'Regenerate Prompt',
        savePrompt: 'Save Edited Prompt',
        copyPrompt: 'Copy Prompt',
        copied: 'Copied',
        markInProgress: 'Mark as In Progress',
        markReady: 'Mark as Ready for Review',
        approveBtn: 'Approve Recipe',
        rejectBtn: 'Reject Suggestion',
        duplicateBtn: 'Mark as Duplicate',
        reviewHistory: 'Review History',
        deleteBtn: 'Delete',
        duplicateLinkLabel: 'Existing catalog recipe ID (duplicate link)',
        approvedLinkLabel: 'Integrated catalog recipe ID',
        finalDecisionLabel: 'Final decision note (visible to submitter)',
        adminNotesLabel: 'Administrative notes (owner only)',
        approvalNote: 'Note: approving updates the suggestion status in Firestore. The bundled TypeScript catalog is updated manually using the copied repair prompt in Google AI Studio.',
        savedOk: 'Saved',
        editDetailsTitle: 'Suggestion Details (Editable)',
      }
    : {
        heading: 'إدارة الوصفات',
        subheading: 'فضاء المالك المعتمد — مراجعة الاقتراحات، التحليل بالذكاء الاصطناعي، وتوليد برومبت الإصلاح.',
        deniedTitle: 'ممنوع الدخول',
        deniedDesc: 'القسم هذا مخصّص فقط لحساب مالك دارنا شيف الموثّق والمصرّح له.',
        refresh: 'تحديث',
        all: 'الكل',
        searchPlaceholder: 'لوّج في الاقتراحات...',
        empty: 'ما فماش اقتراحات في الحالة هاذي.',
        selectPrompt: 'اختار اقتراح باش تشوف تفاصيلو، تحللو بالذكاء الاصطناعي، ولا تولّدلو برومبت الإصلاح.',
        statusLabels: {
          NEW: 'جديدة',
          UNDER_REVIEW: 'قيد المراجعة',
          AI_ANALYZED: 'محلّلة',
          PROMPT_GENERATED: 'برومبت جاهز',
          IN_PROGRESS: 'قيد الإصلاح',
          READY_FOR_REVIEW: 'جاهزة للتثبيت',
          APPROVED: 'مقبولة',
          REJECTED: 'مرفوضة',
          DUPLICATE: 'مكرّرة',
        } as Record<SuggestionStatus, string>,
        saveDetails: 'احفظ التعديلات والملاحظات',
        analyzeBtn: 'حلّل بالذكاء الاصطناعي',
        analyzing: 'جاري التحليل...',
        analysisTitle: 'التحليل المنظّم بالذكاء الاصطناعي',
        verifiedFacts: 'معلومات مؤكّدة (من المكتبة)',
        userProvided: 'معلومات من المستخدم',
        aiSuggestions: 'اقتراحات الذكاء (تحتاج تثبيت)',
        claimsToVerify: 'نقاط لازم التثبّت منها',
        missingInfo: 'معلومات ناقصة',
        promptSection: 'مولّد برومبت الإصلاح بالذكاء الاصطناعي',
        promptNotice: 'البرومبت يتحفظ مع الاقتراح وما يتنفّذش أوتوماتيكياً. انسخو يدوياً وحطّو في Google AI Studio وقت تحب.',
        genPrompt: 'ولّد برومبت الإصلاح بالذكاء',
        regenPrompt: 'أعد التوليد',
        savePrompt: 'احفظ البرومبت المعدّل',
        copyPrompt: 'انسخ البرومبت',
        copied: 'تم النسخ',
        markInProgress: 'حوّلها: قيد الإصلاح',
        markReady: 'حوّلها: جاهزة للتثبيت',
        approveBtn: 'اقبل الوصفة',
        rejectBtn: 'ارفض الاقتراح',
        duplicateBtn: 'علّمها كمكرّرة',
        reviewHistory: 'سجلّ المراجعة',
        deleteBtn: 'احذف',
        duplicateLinkLabel: 'معرّف الوصفة الموجودة (للمكرّرة)',
        approvedLinkLabel: 'معرّف الوصفة في المكتبة الرسمية',
        finalDecisionLabel: 'القرار النهائي (يظهر للمقترح)',
        adminNotesLabel: 'ملاحظات إدارية (داخلية)',
        approvalNote: 'تنبيه: القبول يسجّل القرار في Firestore. الموسوعة الرسمية المدمجة تتحدّث يدوياً عبر نسخ البرومبت إلى Google AI Studio.',
        savedOk: 'تم الحفظ',
        editDetailsTitle: 'تفاصيل الاقتراح (قابلة للتعديل)',
      };

  const catalogCounts = useMemo(() => {
    const tunisian = recipes.filter((r) => r.cuisine === 'tunisian').length;
    const international = recipes.length - tunisian;
    const photos = recipes.filter((r) => Boolean(r.photo?.localPath)).length;
    return { tunisian, international, photos };
  }, [recipes]);

  const notify = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => setActionToast(null), 2600);
  };

  const loadSuggestions = async () => {
    if (!isAuthorizedAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchAllSuggestionsAdmin();
      setSuggestions(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      console.error('[RecipeManagementView load]', err);
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load suggestions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSuggestions();
  }, [isAuthorizedAdmin]);

  const selected = useMemo(
    () => suggestions.find((s) => s.id === selectedId) || null,
    [suggestions, selectedId]
  );

  // Sync draft editor fields when selected suggestion changes
  useEffect(() => {
    if (!selected) return;
    setEditName(selected.originalName);
    setEditAltNames(selected.alternativeNames || '');
    setEditRegion(selected.regionInfo || '');
    setEditCuisine(selected.cuisineHint || 'tunisian');
    setEditDesc(selected.description || '');
    setEditIng(selected.ingredients || '');
    setEditSteps(selected.instructions || '');
    setEditNotes(selected.notes || '');
    setEditAdminNotes(selected.adminNotes || '');
    setEditPrompt(selected.repairPrompt || '');
    setEditDuplicateId(selected.duplicateOfRecipeId || selected.aiAnalysis?.duplicateCandidateId || '');
    setEditApprovedId(selected.approvedRecipeId || '');
    setEditFinalDecision(selected.finalDecision || '');
  }, [selected?.id]);

  const statusCounts = useMemo(() => {
    const counts: Record<SuggestionStatus, number> = {
      NEW: 0,
      UNDER_REVIEW: 0,
      AI_ANALYZED: 0,
      PROMPT_GENERATED: 0,
      IN_PROGRESS: 0,
      READY_FOR_REVIEW: 0,
      APPROVED: 0,
      REJECTED: 0,
      DUPLICATE: 0,
    };
    for (const s of suggestions) counts[s.status] = (counts[s.status] || 0) + 1;
    return counts;
  }, [suggestions]);

  const filteredList = useMemo(() => {
    const q = normalizeQuery(searchFilter);
    return suggestions.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (q) {
        const hay = normalizeQuery(
          `${s.originalName} ${s.alternativeNames || ''} ${s.regionInfo || ''} ${s.submitterEmail || ''} ${s.id}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [suggestions, statusFilter, searchFilter]);

  const patchLocal = (updated: RecipeSuggestion) => {
    setSuggestions((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
  };

  if (!isAuthorizedAdmin) {
    return (
      <div className="max-w-xl mx-auto py-12 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-full bg-[#9C381F]/12 text-[#9C381F] flex items-center justify-center">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0A3D2E]">{l.deniedTitle}</h1>
        <p className="text-sm text-[#52625B]">{l.deniedDesc}</p>
      </div>
    );
  }

  const applyUpdate = async (
    updates: Parameters<typeof updateRecipeSuggestionAdminCloud>[1],
    nextStatus: SuggestionStatus,
    historyNote: string,
    busyKey: string
  ) => {
    if (!selected || !adminUid) return;
    setBusyAction(busyKey);
    setErrorMsg(null);
    try {
      const updated = await updateRecipeSuggestionAdminCloud(
        selected,
        { ...updates, status: nextStatus },
        {
          status: nextStatus,
          note: historyNote,
          actorUid: adminUid,
          at: new Date().toISOString(),
        }
      );
      patchLocal(updated);
      notify(l.savedOk);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveDetails = async () => {
    if (!selected) return;
    const cleanName = editName.trim() || selected.originalName;
    await applyUpdate(
      {
        originalName: cleanName,
        normalizedName: normalizeQuery(cleanName) || cleanName.toLowerCase(),
        alternativeNames: editAltNames,
        regionInfo: editRegion,
        cuisineHint: editCuisine,
        description: editDesc,
        ingredients: editIng,
        instructions: editSteps,
        notes: editNotes,
        adminNotes: editAdminNotes,
        duplicateOfRecipeId: editDuplicateId || undefined,
        approvedRecipeId: editApprovedId || undefined,
        finalDecision: editFinalDecision,
      },
      selected.status === 'NEW' ? 'UNDER_REVIEW' : selected.status,
      'Owner updated suggestion details and administrative notes',
      'save'
    );
  };

  const handleAnalyzeAI = async () => {
    if (!selected || !adminUid) return;
    setBusyAction('analyze');
    setErrorMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken(true);
      if (!token) throw new Error('Missing Firebase auth token.');

      // Build smart candidate matches from the real official catalog
      const queryCombined = `${selected.originalName} ${selected.alternativeNames || ''}`;
      const matchRes = searchRecipesSmart(queryCombined, recipes, []);
      const candidates = [...matchRes.exactMatches, ...matchRes.similarMatches]
        .slice(0, 10)
        .map((r) => ({
          id: r.id,
          titleTn: r.title.tn,
          titleFr: r.title.fr,
          titleEn: r.title.en,
          cuisine: r.cuisine,
          governorates: r.governorateIds || [],
        }));

      const resp = await fetch('/api/admin/analyze-suggestion', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          suggestion: {
            originalName: editName || selected.originalName,
            alternativeNames: editAltNames || selected.alternativeNames,
            regionInfo: editRegion || selected.regionInfo,
            cuisineHint: editCuisine,
            description: editDesc || selected.description,
            ingredients: editIng || selected.ingredients,
            instructions: editSteps || selected.instructions,
            notes: editNotes || selected.notes,
            photoUrls: selected.photoUrls || [],
          },
          catalogCandidates: candidates,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.analysis) {
        throw new Error(data.message || data.error || 'AI analysis failed.');
      }

      const analysis = data.analysis as AIRecipeAnalysis;
      const updated = await updateRecipeSuggestionAdminCloud(
        selected,
        { aiAnalysis: analysis, status: 'AI_ANALYZED' },
        {
          status: 'AI_ANALYZED',
          note: `AI analysis completed (${analysis.catalogMatches?.length || 0} catalog matches checked)`,
          actorUid: adminUid,
          at: new Date().toISOString(),
        }
      );
      patchLocal(updated);
      if (analysis.duplicateCandidateId && !editDuplicateId) {
        setEditDuplicateId(analysis.duplicateCandidateId);
      }
      notify(l.savedOk);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI analysis failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGeneratePrompt = async (isRegen = false) => {
    if (!selected) return;
    const latestView: RecipeSuggestion = {
      ...selected,
      originalName: editName || selected.originalName,
      alternativeNames: editAltNames,
      regionInfo: editRegion,
      cuisineHint: editCuisine,
      description: editDesc,
      ingredients: editIng,
      instructions: editSteps,
      notes: editNotes,
      adminNotes: editAdminNotes,
    };
    const promptText = generateRecipeRepairPrompt(latestView, catalogCounts);
    setEditPrompt(promptText);
    await applyUpdate(
      {
        repairPrompt: promptText,
        repairPromptUpdatedAt: new Date().toISOString(),
      },
      'PROMPT_GENERATED',
      isRegen ? 'Owner regenerated AI repair prompt' : 'Owner generated AI repair prompt',
      'genPrompt'
    );
  };

  const handleSavePrompt = async () => {
    if (!selected || !editPrompt.trim()) return;
    await applyUpdate(
      {
        repairPrompt: editPrompt,
        repairPromptUpdatedAt: new Date().toISOString(),
      },
      selected.status,
      'Owner edited and saved AI repair prompt',
      'savePrompt'
    );
  };

  const handleCopyPrompt = async () => {
    if (!editPrompt.trim()) return;
    try {
      await navigator.clipboard.writeText(editPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('Clipboard copy blocked by browser.');
    }
  };

  const handleDelete = async () => {
    if (!selected) return;
    setBusyAction('delete');
    try {
      await deleteRecipeSuggestionAdminCloud(selected.id);
      setSuggestions((prev) => prev.filter((s) => s.id !== selected.id));
      setSelectedId(null);
      notify(l.savedOk);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6 pb-10 dc-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#115E46]">
            <ShieldCheck className="w-4 h-4" />
            <span>Owner Admin</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D2E]">{l.heading}</h1>
          <p className="text-xs text-[#52625B] max-w-2xl">{l.subheading}</p>
        </div>

        <button
          type="button"
          onClick={loadSuggestions}
          className="min-h-[40px] px-4 rounded-xl bg-white border border-[#E5DECB] text-xs font-semibold text-[#0A3D2E] inline-flex items-center gap-1.5 hover:border-[#C6973B]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{l.refresh}</span>
        </button>
      </div>

      {actionToast && (
        <div className="rounded-xl bg-[#0A3D2E] text-[#FAF7F0] px-4 py-2 text-xs font-semibold inline-flex items-center gap-2">
          <Check className="w-4 h-4 text-[#DFB968]" />
          <span>{actionToast}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-[#9C381F]/10 border border-[#9C381F]/30 px-4 py-3 text-xs text-[#9C381F] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* All 9 Status Filters / Counts */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 ${
            statusFilter === 'ALL'
              ? 'bg-[#0A3D2E] text-[#FAF7F0] border-[#0A3D2E]'
              : 'bg-white text-[#52625B] border-[#E5DECB]'
          }`}
        >
          {l.all} ({suggestions.length})
        </button>
        {ALL_STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              statusFilter === st
                ? 'bg-[#0A3D2E] text-[#DFB968] border-[#0A3D2E]'
                : 'bg-white text-[#52625B] border-[#E5DECB] hover:border-[#C6973B]'
            }`}
          >
            {l.statusLabels[st]} ({statusCounts[st]})
          </button>
        ))}
      </div>

      {/* Main Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#52625B] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="search"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder={l.searchPlaceholder}
              className="w-full min-h-[44px] ps-10 pe-3 rounded-xl bg-white border border-[#E5DECB] text-xs focus:border-[#0A3D2E] focus:outline-none"
            />
          </div>

          <div className="space-y-2 max-h-[70vh] overflow-y-auto pe-1">
            {loading ? (
              <div className="rounded-2xl bg-white border border-[#E5DECB] p-6 text-center text-xs text-[#52625B]">
                ...
              </div>
            ) : filteredList.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#E5DECB] p-6 text-center text-xs text-[#52625B]">
                {l.empty}
              </div>
            ) : (
              filteredList.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className={`w-full text-start p-3.5 rounded-2xl border transition-colors space-y-1.5 ${
                    selectedId === s.id
                      ? 'bg-[#0A3D2E] text-[#FAF7F0] border-[#0A3D2E]'
                      : 'bg-white text-[#13221C] border-[#E5DECB] hover:border-[#C6973B]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-sm leading-snug">{s.originalName}</span>
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${STATUS_STYLE[s.status]}`}>
                      {l.statusLabels[s.status]}
                    </span>
                  </div>
                  <div className={`text-[11px] flex flex-wrap gap-x-3 gap-y-0.5 ${selectedId === s.id ? 'text-[#FAF7F0]/75' : 'text-[#52625B]'}`}>
                    {s.regionInfo && <span>{s.regionInfo}</span>}
                    <span>{s.createdAt.slice(0, 10)}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-8">
          {!selected ? (
            <div className="rounded-2xl bg-white border border-[#E5DECB] p-10 text-center text-sm text-[#52625B]">
              {l.selectPrompt}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top Meta & Status Bar */}
              <div className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0A3D2E]">{selected.originalName}</h2>
                    <div className="text-[11px] text-[#52625B] flex flex-wrap gap-x-3 gap-y-1 mt-1">
                      <span>ID: <code className="font-mono">{selected.id}</code></span>
                      {selected.submitterName && <span>{selected.submitterName}</span>}
                      {selected.submitterEmail && <span dir="ltr">{selected.submitterEmail}</span>}
                    </div>
                  </div>
                  <span className={`px-3 py-1 rounded-lg border text-xs font-bold ${STATUS_STYLE[selected.status]}`}>
                    {l.statusLabels[selected.status]}
                  </span>
                </div>

                {/* Quick Status Workflow Buttons */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#F3EEE3]">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={handleAnalyzeAI}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#0A3D2E] text-[#DFB968] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#115E46] disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{busyAction === 'analyze' ? l.analyzing : l.analyzeBtn}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => applyUpdate({}, 'IN_PROGRESS', 'Owner marked suggestion In Progress', 'inprog')}
                    className="min-h-[38px] px-3 rounded-xl bg-[#F3EEE3] text-[#0A3D2E] text-xs font-semibold hover:bg-[#E5DECB]"
                  >
                    {l.markInProgress}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => applyUpdate({}, 'READY_FOR_REVIEW', 'Owner marked suggestion Ready for Review', 'ready')}
                    className="min-h-[38px] px-3 rounded-xl bg-[#DFB968]/25 text-[#06291F] text-xs font-semibold hover:bg-[#DFB968]/40"
                  >
                    {l.markReady}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      applyUpdate(
                        {
                          approvedRecipeId: editApprovedId || undefined,
                          finalDecision: editFinalDecision || 'Approved for official DARNA CHEF catalog integration.',
                        },
                        'APPROVED',
                        `Approved recipe${editApprovedId ? ` (${editApprovedId})` : ''}`,
                        'approve'
                      )
                    }
                    className="min-h-[38px] px-3 rounded-xl bg-[#115E46] text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{l.approveBtn}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      applyUpdate(
                        {
                          duplicateOfRecipeId: editDuplicateId || undefined,
                          finalDecision: editFinalDecision || `Duplicate of ${editDuplicateId || 'existing catalog entry'}`,
                        },
                        'DUPLICATE',
                        `Marked duplicate${editDuplicateId ? ` of ${editDuplicateId}` : ''}`,
                        'dup'
                      )
                    }
                    className="min-h-[38px] px-3 rounded-xl bg-white border border-[#E5DECB] text-[#52625B] text-xs font-semibold"
                  >
                    {l.duplicateBtn}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      applyUpdate(
                        { finalDecision: editFinalDecision || 'Not accepted into the catalog at this time.' },
                        'REJECTED',
                        'Owner rejected suggestion',
                        'reject'
                      )
                    }
                    className="min-h-[38px] px-3 rounded-xl bg-[#9C381F]/10 text-[#9C381F] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{l.rejectBtn}</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#52625B]">{l.approvalNote}</p>
              </div>

              {/* AI Structured Analysis Panel */}
              {selected.aiAnalysis && (
                <div className="rounded-2xl bg-white border border-[#C6973B]/50 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-[#0A3D2E] inline-flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#9C6812]" />
                      <span>{l.analysisTitle}</span>
                    </h3>
                    <span className="text-[11px] text-[#52625B]">{selected.aiAnalysis.analyzedAt?.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                  <p className="text-xs text-[#13221C] bg-[#FAF7F0] rounded-xl p-3 border border-[#E5DECB]">
                    {selected.aiAnalysis.ownerSummary}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-[#FAF7F0] p-3 space-y-1">
                      <div className="font-bold text-[#115E46]">{l.verifiedFacts}</div>
                      <ul className="list-disc ps-4 space-y-0.5 text-[#13221C]">
                        {(selected.aiAnalysis.verifiedFacts?.length ? selected.aiAnalysis.verifiedFacts : ['—']).map((x, i) => <li key={i}>{x}</li>)}
                      </ul>
                    </div>
                    <div className="rounded-xl bg-[#FAF7F0] p-3 space-y-1">
                      <div className="font-bold text-[#0A3D2E]">{l.userProvided}</div>
                      <ul className="list-disc ps-4 space-y-0.5 text-[#13221C]">
                        {(selected.aiAnalysis.userProvidedInfo?.length ? selected.aiAnalysis.userProvidedInfo : ['—']).map((x, i) => <li key={i}>{x}</li>)}
                      </ul>
                    </div>
                    <div className="rounded-xl bg-[#FAF7F0] p-3 space-y-1">
                      <div className="font-bold text-[#9C6812]">{l.aiSuggestions}</div>
                      <ul className="list-disc ps-4 space-y-0.5 text-[#13221C]">
                        {(selected.aiAnalysis.aiSuggestions?.length ? selected.aiAnalysis.aiSuggestions : ['—']).map((x, i) => <li key={i}>{x}</li>)}
                      </ul>
                    </div>
                    <div className="rounded-xl bg-[#9C381F]/6 p-3 space-y-1">
                      <div className="font-bold text-[#9C381F]">{l.claimsToVerify}</div>
                      <ul className="list-disc ps-4 space-y-0.5 text-[#13221C]">
                        {(selected.aiAnalysis.claimsToVerify?.length ? selected.aiAnalysis.claimsToVerify : ['—']).map((x, i) => <li key={i}>{x}</li>)}
                      </ul>
                    </div>
                  </div>
                  {selected.aiAnalysis.missingInformation?.length > 0 && (
                    <div className="text-xs space-y-1">
                      <div className="font-bold text-[#0A3D2E]">{l.missingInfo}:</div>
                      <p className="text-[#52625B]">{selected.aiAnalysis.missingInformation.join(' • ')}</p>
                    </div>
                  )}
                  {selected.aiAnalysis.catalogMatches?.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {selected.aiAnalysis.catalogMatches.map((m) => {
                        const rec = recipes.find((x) => x.id === m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => rec && onSelectRecipe(rec)}
                            className="px-2.5 py-1 rounded-lg bg-[#F3EEE3] border border-[#E5DECB] text-[11px] font-semibold text-[#0A3D2E] hover:border-[#C6973B]"
                          >
                            {m.id} ({m.cuisine})
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* AI Repair Prompt Generator & Editor */}
              <div className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#0A3D2E] inline-flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-[#9C6812]" />
                    <span>{l.promptSection}</span>
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => handleGeneratePrompt(Boolean(editPrompt))}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-xs font-semibold hover:bg-[#115E46]"
                    >
                      {editPrompt ? l.regenPrompt : l.genPrompt}
                    </button>
                    {editPrompt && (
                      <>
                        <button
                          type="button"
                          onClick={handleCopyPrompt}
                          className="min-h-[38px] px-3.5 rounded-xl bg-[#DFB968] text-[#06291F] text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          {copied ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                          <span>{copied ? l.copied : l.copyPrompt}</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={handleSavePrompt}
                          className="min-h-[38px] px-3.5 rounded-xl bg-[#F3EEE3] border border-[#E5DECB] text-[#0A3D2E] text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{l.savePrompt}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-[#52625B]">{l.promptNotice}</p>
                {editPrompt && (
                  <textarea
                    rows={12}
                    dir="ltr"
                    maxLength={15000}
                    value={editPrompt}
                    onChange={(e) => setEditPrompt(e.target.value)}
                    className="w-full p-3.5 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] font-mono text-[11px] leading-relaxed text-[#13221C] focus:border-[#0A3D2E] focus:outline-none"
                  />
                )}
              </div>

              {/* Editable Suggestion Details & Admin Notes */}
              <div className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-3.5">
                <h3 className="font-display text-base font-bold text-[#0A3D2E]">{l.editDetailsTitle}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <input value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={120} placeholder="Original name" className="min-h-[42px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB]" />
                  <input value={editAltNames} onChange={(e) => setEditAltNames(e.target.value)} maxLength={300} placeholder="Alternative names" className="min-h-[42px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB]" />
                  <input value={editRegion} onChange={(e) => setEditRegion(e.target.value)} maxLength={200} placeholder="Region / city / governorate" className="min-h-[42px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB]" />
                  <select value={editCuisine} onChange={(e) => setEditCuisine(e.target.value as 'tunisian' | 'international' | 'unknown')} className="min-h-[42px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB]">
                    <option value="tunisian">Tunisian</option>
                    <option value="international">International</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </div>
                <textarea rows={2} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} maxLength={1500} placeholder="Description" className="w-full p-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <textarea rows={3} value={editIng} onChange={(e) => setEditIng(e.target.value)} maxLength={2500} placeholder="Ingredients" className="w-full p-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs" />
                  <textarea rows={3} value={editSteps} onChange={(e) => setEditSteps(e.target.value)} maxLength={4000} placeholder="Instructions" className="w-full p-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs" />
                </div>
                <textarea rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} maxLength={1500} placeholder="User notes" className="w-full p-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs" />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#F3EEE3]">
                  <div>
                    <label className="block text-[11px] font-medium text-[#52625B] mb-1">{l.duplicateLinkLabel}</label>
                    <input value={editDuplicateId} onChange={(e) => setEditDuplicateId(e.target.value)} maxLength={128} dir="ltr" placeholder="couscous-allouch" className="w-full min-h-[40px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#52625B] mb-1">{l.approvedLinkLabel}</label>
                    <input value={editApprovedId} onChange={(e) => setEditApprovedId(e.target.value)} maxLength={128} dir="ltr" placeholder="new-recipe-id" className="w-full min-h-[40px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] font-mono text-xs" />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#52625B] mb-1">{l.adminNotesLabel}</label>
                  <textarea rows={2} value={editAdminNotes} onChange={(e) => setEditAdminNotes(e.target.value)} maxLength={3000} className="w-full p-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#52625B] mb-1">{l.finalDecisionLabel}</label>
                  <input value={editFinalDecision} onChange={(e) => setEditFinalDecision(e.target.value)} maxLength={1000} className="w-full min-h-[40px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs" />
                </div>

                {selected.photoUrls && selected.photoUrls.length > 0 && (
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-[#0A3D2E]">Photo references:</div>
                    <ul className="space-y-1">
                      {selected.photoUrls.map((u) => (
                        <li key={u} dir="ltr">
                          <a href={u} target="_blank" rel="noopener noreferrer" className="text-[#115E46] underline break-all">
                            {u}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={handleSaveDetails}
                    className="min-h-[42px] px-5 rounded-xl bg-[#0A3D2E] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{l.saveDetails}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={handleDelete}
                    className="min-h-[42px] px-4 rounded-xl bg-[#9C381F]/10 text-[#9C381F] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{l.deleteBtn}</span>
                  </button>
                </div>
              </div>

              {/* Review History Timeline */}
              <div className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-2.5">
                <h3 className="font-display text-sm font-bold text-[#0A3D2E] inline-flex items-center gap-2">
                  <History className="w-4 h-4 text-[#9C6812]" />
                  <span>{l.reviewHistory}</span>
                </h3>
                <ul className="divide-y divide-[#F3EEE3] text-xs">
                  {[...selected.reviewHistory].reverse().map((h, idx) => (
                    <li key={`${h.at}-${idx}`} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-[#0A3D2E]">{l.statusLabels[h.status] || h.status}</span>
                        <span className="text-[#52625B] ms-2">{h.note}</span>
                      </div>
                      <span className="text-[10px] text-[#52625B] tabular-nums">{h.at.slice(0, 16).replace('T', ' ')}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
