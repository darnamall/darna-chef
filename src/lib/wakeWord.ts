/**
 * Wake-word detection, quiet/standby commands, pace commands, and subtle
 * kitchen audio cues for HAYA Real-Time Voice Companion.
 */

export type WakeDetectionEvent =
  | { type: 'quiet' }
  | { type: 'pace'; pace: 'slow' | 'fast' }
  | { type: 'wake'; trailingText: string }
  | { type: 'none' };

function normalize(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[.,!?;:؟،«»"'()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DEFAULT_WAKE_VARIANTS = [
  'haya',
  'hayya',
  'hayat',
  'hiyya',
  'aya',
  'ok haya',
  'okay haya',
  'hey haya',
  'bonjour haya',
  'salut haya',
  'هيا',
  'حيا',
  'حياه',
  'حياة',
  'هياه',
  'يا هيا',
  'يا حياه',
  'اوكي هيا',
  'اوكي حياه',
];

const QUIET_PATTERNS = [
  /(ok|okay|hey|اوكي|يا)?\s*(haya|hayat|aya|هيا|حياه|حياة)?\s*(be quiet|quiet|shut up|stop talking|hush|go to sleep|standby|stay silent|silence please|silent mode)/,
  /(tais toi|taisez vous|silence|chut|arrete de parler|arrete|ferme la|mode silencieux|stop parler)/,
  /(اسكت|اسكتي|سكتي|وقفي كلام|وقفي|حبس كلام|حبسي|هدوء|سكوت|خليك ساكته|خلي روحك ساكته|بلا كلام|خلاص اسكت)/,
];

const SLOW_PATTERNS = [
  /(slow down|speak slower|slower please|talk slower|too fast)/,
  /(parle moins vite|moins vite|plus lentement|doucement|ralentis|trop vite)/,
  /(بالشويه|بشويه|احكي بالشويه|احكي بشويه|زربتي|على مهلك|خفف السرعه)/,
];

const FAST_PATTERNS = [
  /(speak faster|talk faster|faster please|speed up|too slow)/,
  /(parle plus vite|plus vite|accelere|trop lent)/,
  /(بسرعه|فيسع|احكي بسرعه|زربي|زيد شويه في السرعه)/,
];

export function matchWakeOrControl(rawTranscript: string, customChefName?: string): WakeDetectionEvent {
  const clean = normalize(rawTranscript);
  if (!clean) return { type: 'none' };

  // Quiet / standby has highest priority so Haya stops talking IMMEDIATELY
  if (QUIET_PATTERNS.some((re) => re.test(clean))) {
    return { type: 'quiet' };
  }

  // Speaking pace controls
  if (SLOW_PATTERNS.some((re) => re.test(clean))) {
    return { type: 'pace', pace: 'slow' };
  }
  if (FAST_PATTERNS.some((re) => re.test(clean))) {
    return { type: 'pace', pace: 'fast' };
  }

  // Build wake phrase list including the user's personalized assistant name
  const variants = [...DEFAULT_WAKE_VARIANTS];
  if (customChefName) {
    const normCustom = normalize(customChefName);
    if (normCustom.length >= 2 && !variants.includes(normCustom)) {
      variants.unshift(normCustom);
    }
  }

  // Sort longest first so "ok haya" matches before "haya"
  variants.sort((a, b) => b.length - a.length);

  for (const variant of variants) {
    const idx = clean.indexOf(variant);
    if (idx === -1) continue;

    // Require word-like boundary around Latin/Arabic wake words to cut false positives
    const before = idx === 0 ? ' ' : clean[idx - 1];
    const afterIdx = idx + variant.length;
    const after = afterIdx >= clean.length ? ' ' : clean[afterIdx];
    const boundaryOk = before === ' ' && after === ' ';
    if (!boundaryOk) continue;

    const trailingText = clean.slice(afterIdx).trim();
    return { type: 'wake', trailingText };
  }

  return { type: 'none' };
}

/**
 * Play a warm, soft acoustic chime when Haya detects her wake word or enters quiet standby.
 */
export function playCueTone(kind: 'wake' | 'quiet') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const freqs = kind === 'wake' ? [523.25, 783.99] : [587.33, 392.0];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.085;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
    window.setTimeout(() => void ctx.close().catch(() => {}), 700);
  } catch {
    // ignore autoplay restriction
  }
}
