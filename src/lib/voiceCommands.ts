/**
 * Multilingual hands-free cooking voice command parser for HAYA.
 * Supports Tunisian Arabic dialect (Derja), Arabic, French, and English.
 */

export type CookingVoiceCommand =
  | { type: 'next_step' }
  | { type: 'prev_step' }
  | { type: 'repeat_step' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'start_timer'; seconds: number }
  | { type: 'stop_speaking' }
  | { type: 'ask_haya'; question: string };

function normalizeVoiceText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[.,!?;:؟،«»"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTimerDurationSeconds(text: string): number | null {
  // Check Arabic & Latin numbers paired with minute/second units
  const arabicDigits = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

  const minMatch = arabicDigits.match(
    /(\d+)\s*(min|mins|minute|minutes|دقيقه|دقايق|دقائق|دق|د)\b/i
  );
  if (minMatch) {
    const mins = Math.min(180, Math.max(1, Number(minMatch[1])));
    return mins * 60;
  }

  const secMatch = arabicDigits.match(
    /(\d+)\s*(sec|secs|second|seconds|seconde|secondes|ثانيه|ثواني)\b/i
  );
  if (secMatch) {
    const secs = Math.min(3600, Math.max(5, Number(secMatch[1])));
    return secs;
  }

  // Spoken words for common small numbers
  if (/(نص ساعه|نصف ساعه|demi heure|half hour)/.test(text)) return 30 * 60;
  if (/(ربع ساعه|quart d heure|quarter hour)/.test(text)) return 15 * 60;
  if (/(ساعه|une heure|one hour)/.test(text)) return 60 * 60;
  if (/(دقيقتين|deux minutes|two minutes)/.test(text)) return 2 * 60;
  if (/(دقيقه|une minute|one minute)/.test(text)) return 60;

  return null;
}

export function parseCookingVoiceCommand(rawTranscript: string): CookingVoiceCommand {
  const clean = normalizeVoiceText(rawTranscript);
  if (!clean) {
    return { type: 'ask_haya', question: '' };
  }

  // Explicit timer trigger
  const hasTimerWord = /(timer|minuteur|chrono|مؤقت|وقّت|وقت لي|حط وقت|احسب|كم دقيقه)/.test(clean);
  const durationSeconds = parseTimerDurationSeconds(clean);
  if (durationSeconds !== null && (hasTimerWord || clean.split(' ').length <= 4)) {
    return { type: 'start_timer', seconds: durationSeconds };
  }

  // Pause / Stop speaking
  if (
    /^(وقف شويه|وقف|حبس|استني|استنى|سكوت|اسكت|pause|stop|arrete|attends|silence|tais toi|hold on|wait)$/.test(clean) ||
    /(وقف شويه|حبس شويه|mets en pause|pause timer|stop timer|arrete le minuteur)/.test(clean)
  ) {
    return { type: 'pause' };
  }

  // Resume / continue timer or cooking
  if (
    /^(كمل المؤقت|شغل المؤقت|ابدا المؤقت|كمل|reprends|relance|demarre le minuteur|resume|start timer|unpause)$/.test(clean)
  ) {
    return { type: 'resume' };
  }

  // Repeat current step
  if (
    /(عاودلي الخطوه|عاود الخطوه|عاودلي|عاود|اقرا لي|اقراها|repete|relis|redis|etape actuelle|encore|repeat|say again|read again)/.test(clean)
  ) {
    return { type: 'repeat_step' };
  }

  // Next step (note: distinguish "شنوة المرحلة الجاية؟" question from pure navigation,
  // still advance when the user explicitly asks to go next)
  if (
    /(الخطوه الجايه|المرحله الجايه|بعدها|كمل معايا|اللي بعدها|suivant|etape suivante|passe a la suite|prochaine etape|continue|next step|^next$|go next)/.test(clean)
  ) {
    return { type: 'next_step' };
  }

  // Previous step
  if (
    /(الخطوه اللي قبلها|اللي قبلها|ارجع|رجعني|precedent|etape precedente|reviens|retour|previous step|^previous$|^back$|go back)/.test(clean)
  ) {
    return { type: 'prev_step' };
  }

  // Default: free-form cooking question for HAYA with current recipe context
  return { type: 'ask_haya', question: rawTranscript.trim() };
}

/**
 * Simple lightweight script detector to pick the right response/STT hint
 * when the user speaks in auto-detect mode.
 */
export function detectTextLanguage(text: string): 'tn' | 'fr' | 'en' | null {
  const sample = text.trim();
  if (!sample) return null;

  // Arabic script → Tunisian Derja conversation mode
  if (/[\u0600-\u06FF]/.test(sample)) {
    return 'tn';
  }

  const lower = sample.toLowerCase();
  const frHints = /\b(bonjour|salut|comment|combien|etape|recette|suivant|repete|remplacer|sel|cuisson|minutes|merci|peux|est|que|pour|avec|dans)\b/;
  if (frHints.test(lower) || /[éèêëàâîïôùûç]/.test(lower)) {
    return 'fr';
  }

  const enHints = /\b(hello|hi|how|much|step|recipe|next|repeat|substitute|salt|cook|minutes|thanks|can|what|with|for|the)\b/;
  if (enHints.test(lower)) {
    return 'en';
  }

  return null;
}
