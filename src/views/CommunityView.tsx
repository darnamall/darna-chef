import React, { useState } from 'react';
import { Flag, GitBranch, Heart, MessageSquare, Plus, Sparkles, Star, UserPlus, X } from 'lucide-react';
import { CommunityComment, CommunityRecipe, Difficulty, Unit, UserProfile } from '../types';
import { getTranslations } from '../i18n/translations';
import { BrandLogo } from '../components/BrandLogo';
import { ApiError, apiRequest } from '../lib/api';

interface CommunityViewProps {
  profile: UserProfile;
  isSignedIn: boolean;
  recipes: CommunityRecipe[];
  likedIds: string[];
  followedUids: string[];
  onSignIn: () => void;
  onPublish: (recipe: Omit<CommunityRecipe, 'id' | 'createdAt' | 'likesCount' | 'ratingSum' | 'ratingCount' | 'reportsCount' | 'status'>) => Promise<void>;
  onToggleLike: (recipeId: string) => void;
  onToggleFollow: (creatorUid: string, creatorName: string) => void;
  onLoadComments: (recipeId: string) => Promise<CommunityComment[]>;
  onAddComment: (recipeId: string, text: string, rating: number) => Promise<void>;
  onReport: (recipeId: string, reason: string) => Promise<void>;
}

export const CommunityView: React.FC<CommunityViewProps> = ({
  profile,
  isSignedIn,
  recipes,
  likedIds,
  followedUids,
  onSignIn,
  onPublish,
  onToggleLike,
  onToggleFollow,
  onLoadComments,
  onAddComment,
  onReport,
}) => {
  const t = getTranslations(profile.language);
  const [showPublish, setShowPublish] = useState(false);
  const [variationOf, setVariationOf] = useState<CommunityRecipe | null>(null);
  const [activeCommentsId, setActiveCommentsId] = useState<string | null>(null);
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [rating, setRating] = useState(5);
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Publish form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [cuisine, setCuisine] = useState('tunisian');
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [prepMinutes, setPrepMinutes] = useState(15);
  const [cookMinutes, setCookMinutes] = useState(30);
  const [servings, setServings] = useState(4);
  const [ingredientsText, setIngredientsText] = useState('');
  const [stepsText, setStepsText] = useState('');
  const [aiDesc, setAiDesc] = useState('');
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<{ base64: string; mime: string } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const openPublishModal = (original?: CommunityRecipe) => {
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    if (original) {
      setVariationOf(original);
      setTitle(`${original.title} (${t.community.variationOf})`);
      setDescription(original.description);
      setCuisine(original.cuisine);
      setDifficulty(original.difficulty);
      setPrepMinutes(original.prepMinutes);
      setCookMinutes(original.cookMinutes);
      setServings(original.servings);
      setIngredientsText(original.ingredients.map((i) => `${i.name} | ${i.quantity} | ${i.unit}`).join('\n'));
      setStepsText(original.steps.join('\n'));
    } else {
      setVariationOf(null);
      setTitle('');
      setDescription('');
      setIngredientsText('');
      setStepsText('');
    }
    setAiDesc('');
    setPhotoPreview(null);
    setDraftError(null);
    setShowPublish(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1];
      if (base64) {
        setPhotoPreview({ base64, mime: file.type || 'image/jpeg' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateDraft = async () => {
    if (!aiDesc.trim() && !photoPreview) return;
    setDraftLoading(true);
    setDraftError(null);
    try {
      const data = await apiRequest<{
        draft?: {
          title?: string;
          description?: string;
          difficulty?: Difficulty;
          prepMinutes?: number;
          cookMinutes?: number;
          servings?: number;
          ingredients?: Array<{ name: string; quantity: number; unit: string }>;
          steps?: string[];
        };
      }>('/api/chef/draft-recipe', {
        method: 'POST',
        timeoutMs: 30000,
        body: {
          description: aiDesc.trim(),
          language: profile.language,
          imageBase64: photoPreview?.base64,
          imageMimeType: photoPreview?.mime,
        },
      });
      if (data.draft) {
        const d = data.draft;
        setTitle(d.title || title);
        setDescription(d.description || description);
        if (d.difficulty) setDifficulty(d.difficulty);
        if (d.prepMinutes) setPrepMinutes(Number(d.prepMinutes));
        if (d.cookMinutes) setCookMinutes(Number(d.cookMinutes));
        if (d.servings) setServings(Number(d.servings));
        if (Array.isArray(d.ingredients)) {
          setIngredientsText(
            d.ingredients
              .map((i: { name: string; quantity: number; unit: string }) => `${i.name} | ${i.quantity} | ${i.unit}`)
              .join('\n')
          );
        }
        if (Array.isArray(d.steps)) {
          setStepsText(d.steps.join('\n'));
        }
        showToast(t.community.reviewBeforePublish);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'GEMINI_NOT_CONFIGURED') {
        setDraftError(t.chef.aiUnavailable);
      } else if (err instanceof ApiError) {
        setDraftError(err.message || t.chef.aiUnavailable);
      } else {
        setDraftError(t.chef.aiUnavailable);
      }
    } finally {
      setDraftLoading(false);
    }
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedIngs = ingredientsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [n, q, u] = line.split('|').map((s) => s.trim());
        const validUnits: Unit[] = ['g', 'kg', 'ml', 'l', 'piece', 'pack', 'tbsp', 'tsp', 'cup'];
        const unit: Unit = validUnits.includes(u as Unit) ? (u as Unit) : 'piece';
        return { name: n || line, quantity: Number(q) || 1, unit };
      });
    const parsedSteps = stepsText.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!title.trim() || !description.trim() || parsedIngs.length === 0 || parsedSteps.length === 0) return;

    await onPublish({
      authorUid: profile.uid,
      authorName: profile.displayName,
      title: title.trim(),
      description: description.trim(),
      cuisine,
      category: 'dinner',
      difficulty,
      prepMinutes,
      cookMinutes,
      servings,
      ingredients: parsedIngs,
      steps: parsedSteps,
      originalRecipeId: variationOf?.id,
      originalAuthorName: variationOf?.authorName,
    });
    setShowPublish(false);
  };

  const openComments = async (recipeId: string) => {
    if (activeCommentsId === recipeId) {
      setActiveCommentsId(null);
      return;
    }
    setActiveCommentsId(recipeId);
    const loaded = await onLoadComments(recipeId);
    setComments(loaded);
  };

  return (
    <div className="space-y-6 pb-8 dc-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D2E]">{t.community.title}</h1>
          <p className="text-sm text-[#52625B]">{t.community.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => openPublishModal()}
          className="min-h-[46px] px-5 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#115E46] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{t.community.publishBtn}</span>
        </button>
      </div>

      {!isSignedIn && (
        <div className="rounded-2xl bg-[#F3EEE3] border border-[#E5DECB] p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#0A3D2E]">{t.community.signInToPublish}</p>
          <button
            type="button"
            onClick={onSignIn}
            className="min-h-[40px] px-4 rounded-xl bg-[#0A3D2E] text-white text-xs font-semibold"
          >
            {t.profile.signInBtn}
          </button>
        </div>
      )}

      {toast && (
        <div role="status" className="rounded-xl bg-[#115E46] text-white text-xs font-medium px-4 py-2.5">
          {toast}
        </div>
      )}

      {/* Community Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {recipes.map((r) => {
          const liked = likedIds.includes(r.id);
          const followed = followedUids.includes(r.authorUid);
          const avg = r.ratingCount > 0 ? (r.ratingSum / r.ratingCount).toFixed(1) : '—';

          return (
            <article key={r.id} className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-4 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BrandLogo size="xs" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0A3D2E] truncate">{r.authorName}</div>
                    <div className="text-[11px] text-[#52625B] tabular-nums">
                      {r.prepMinutes + r.cookMinutes} {t.recipes.minutes} · {t.recipes[r.difficulty]}
                      {r.isDemo ? ` · ${t.community.demoLabel}` : ''}
                    </div>
                  </div>
                </div>
                {r.authorUid !== profile.uid && !r.isDemo && (
                  <button
                    type="button"
                    onClick={() => (isSignedIn ? onToggleFollow(r.authorUid, r.authorName) : onSignIn())}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border ${
                      followed ? 'bg-[#0A3D2E] text-white border-[#0A3D2E]' : 'bg-[#FAF7F0] text-[#0A3D2E] border-[#E5DECB]'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{followed ? t.community.following : t.community.follow}</span>
                  </button>
                )}
              </div>

              {r.originalAuthorName && (
                <div className="text-xs text-[#9C6812] inline-flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>{t.community.variationOf}: {r.originalAuthorName}</span>
                </div>
              )}

              <div>
                <h2 className="font-display text-xl font-bold text-[#0A3D2E]">{r.title}</h2>
                <p className="text-sm text-[#52625B] mt-1 leading-relaxed">{r.description}</p>
              </div>

              <div className="space-y-1 text-xs text-[#13221C]">
                {r.ingredients.slice(0, 4).map((ing, i) => (
                  <div key={i} className="flex justify-between py-1 border-b border-[#F3EEE3]">
                    <span>{ing.name}</span>
                    <span className="tabular-nums font-semibold">{ing.quantity} {t.units[ing.unit]}</span>
                  </div>
                ))}
              </div>

              <div className="mt-auto pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#F3EEE3]">
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => (isSignedIn && !r.isDemo ? onToggleLike(r.id) : isSignedIn ? null : onSignIn())}
                    className={`min-h-[38px] inline-flex items-center gap-1 font-medium ${liked ? 'text-[#9C381F]' : 'text-[#52625B]'}`}
                  >
                    <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">{r.likesCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openComments(r.id)}
                    className="min-h-[38px] inline-flex items-center gap-1 text-[#52625B] font-medium"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>{t.community.comments}</span>
                  </button>

                  <span className="inline-flex items-center gap-1 text-[#9C6812] tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-current" /> {avg}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openPublishModal(r)}
                    className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-[#115E46] hover:bg-[#F3EEE3] inline-flex items-center gap-1"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>{t.community.createVariation}</span>
                  </button>
                  {!r.isDemo && (
                    <button
                      type="button"
                      onClick={() => (isSignedIn ? setReportTargetId(r.id) : onSignIn())}
                      aria-label={t.community.report}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#52625B] hover:text-[#9C381F]"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {activeCommentsId === r.id && (
                <div className="pt-3 border-t border-[#E5DECB] space-y-3">
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {comments.map((cm) => (
                      <div key={cm.id} className="rounded-xl bg-[#FAF7F0] p-2.5 text-xs">
                        <div className="font-semibold text-[#0A3D2E] flex justify-between">
                          <span>{cm.authorName}</span>
                          <span className="text-[#9C6812] tabular-nums">{cm.rating}/5</span>
                        </div>
                        <p className="text-[#52625B] mt-0.5">{cm.text}</p>
                      </div>
                    ))}
                  </div>
                  {isSignedIn && !r.isDemo && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!commentText.trim()) return;
                        await onAddComment(r.id, commentText.trim(), rating);
                        setCommentText('');
                        const refreshed = await onLoadComments(r.id);
                        setComments(refreshed);
                      }}
                      className="flex gap-2"
                    >
                      <select
                        value={rating}
                        onChange={(e) => setRating(Number(e.target.value))}
                        className="px-2 rounded-lg border border-[#E5DECB] text-xs"
                      >
                        {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}★</option>)}
                      </select>
                      <input
                        type="text"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder={t.community.commentPlaceholder}
                        className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#FAF7F0] border border-[#E5DECB] text-xs"
                      />
                      <button type="submit" className="px-3 rounded-lg bg-[#0A3D2E] text-white text-xs font-semibold">
                        {t.community.sendComment}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Publish / Variation Modal */}
      {showPublish && (
        <div className="fixed inset-0 z-50 bg-[#06291F]/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="dc-sheet-up w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FAF7F0] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[#0A3D2E]">
                {variationOf ? `${t.community.variationOf}: ${variationOf.authorName}` : t.community.publishBtn}
              </h2>
              <button type="button" onClick={() => setShowPublish(false)} className="w-10 h-10 rounded-full hover:bg-[#E5DECB] flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* AI-Assisted Draft */}
            <div className="rounded-2xl bg-[#0A3D2E] text-[#FAF7F0] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#DFB968]">
                <Sparkles className="w-4 h-4" />
                <span>{t.community.aiDraftTitle}</span>
              </div>
              <textarea
                rows={2}
                value={aiDesc}
                onChange={(e) => setAiDesc(e.target.value)}
                placeholder={t.community.aiDraftPlaceholder}
                className="w-full p-3 rounded-xl bg-[#06291F] border border-[#DFB968]/30 text-xs text-[#FAF7F0] placeholder:text-[#FAF7F0]/50"
              />
              <div className="flex flex-wrap items-center gap-2">
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="text-xs text-[#FAF7F0]/80" />
                <button
                  type="button"
                  onClick={handleGenerateDraft}
                  disabled={draftLoading || (!aiDesc.trim() && !photoPreview)}
                  className="min-h-[38px] px-4 rounded-xl bg-[#DFB968] text-[#06291F] text-xs font-bold disabled:opacity-40"
                >
                  {draftLoading ? t.chef.thinking : t.community.generateDraft}
                </button>
              </div>
              {draftError && <p className="text-xs text-[#F5CB5C]">{draftError}</p>}
            </div>

            <form onSubmit={handlePublishSubmit} className="space-y-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.community.recipeTitle}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#E5DECB] text-sm"
              />
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.community.recipeDesc}
                className="w-full p-3.5 rounded-xl bg-white border border-[#E5DECB] text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <input type="number" min={0} value={prepMinutes} onChange={(e) => setPrepMinutes(Number(e.target.value))} placeholder={t.recipes.prepTime} className="min-h-[42px] px-3 rounded-xl bg-white border border-[#E5DECB] text-xs tabular-nums" />
                <input type="number" min={0} value={cookMinutes} onChange={(e) => setCookMinutes(Number(e.target.value))} placeholder={t.recipes.cookTime} className="min-h-[42px] px-3 rounded-xl bg-white border border-[#E5DECB] text-xs tabular-nums" />
                <input type="number" min={1} max={30} value={servings} onChange={(e) => setServings(Number(e.target.value))} placeholder={t.recipes.servings} className="min-h-[42px] px-3 rounded-xl bg-white border border-[#E5DECB] text-xs tabular-nums" />
              </div>
              <textarea
                required
                rows={4}
                value={ingredientsText}
                onChange={(e) => setIngredientsText(e.target.value)}
                placeholder={t.community.ingredientsText}
                className="w-full p-3 rounded-xl bg-white border border-[#E5DECB] text-xs"
              />
              <textarea
                required
                rows={4}
                value={stepsText}
                onChange={(e) => setStepsText(e.target.value)}
                placeholder={t.community.stepsText}
                className="w-full p-3 rounded-xl bg-white border border-[#E5DECB] text-xs"
              />
              <p className="text-xs text-[#52625B]">{t.community.reviewBeforePublish}</p>
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#0A3D2E] text-white text-sm font-semibold"
              >
                {t.community.publishConfirm}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTargetId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3">
            <h3 className="font-bold text-[#0A3D2E]">{t.community.report}</h3>
            <textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder={t.community.reportReason}
              className="w-full p-3 rounded-xl border border-[#E5DECB] text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (reportReason.trim().length < 3) return;
                  await onReport(reportTargetId, reportReason.trim());
                  setReportTargetId(null);
                  setReportReason('');
                  showToast(t.community.reportedMsg);
                }}
                className="flex-1 min-h-[42px] rounded-xl bg-[#9C381F] text-white text-xs font-semibold"
              >
                {t.community.report}
              </button>
              <button
                type="button"
                onClick={() => setReportTargetId(null)}
                className="min-h-[42px] px-4 rounded-xl bg-[#F3EEE3] text-xs"
              >
                {t.pantry.cancel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
