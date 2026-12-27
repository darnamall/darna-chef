import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Language, PantryItem, Recipe, Unit } from '../types';
import { getTranslations } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';
import { scaleIngredientQuantity } from '../lib/calculations';
import { apiRequest, ApiError } from '../lib/api';
import { useHayaVoice, VoiceErrorCode } from '../hooks/useHayaVoice';
import { useHayaLive, HayaLiveToolAction, LivePantryReceipt, LiveRecipeCatalogSummary } from '../hooks/useHayaLive';
import { HayaLivePanel } from './HayaLivePanel';
import { detectTextLanguage, parseCookingVoiceCommand } from '../lib/voiceCommands';

interface CookingModeProps {
  recipe: Recipe;
  servings: number;
  language: Language;
  chefName: string;
  userName?: string;
  pantry: PantryItem[];
  recipeCatalog?: LiveRecipeCatalogSummary[];
  getAuthToken?: () => Promise<string | null>;
  onPantrySynced?: (nextPantry: PantryItem[], receipt?: LivePantryReceipt) => void;
  onClose: () => void;
  onConfirmDeductions: (
    deductions: Array<{ normalizedKey: string; name: string; quantity: number; unit: Unit }>
  ) => void;
}

function playGentleTimerChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5 warm chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.22;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
    window.setTimeout(() => void ctx.close().catch(() => {}), 2200);
  } catch {
    // ignore audio restrictions
  }
}

const COOK_VOICE_COPY: Record<
  Language,
  {
    readStep: string;
    voiceCmd: string;
    listening: string;
    transcribing: string;
    speaking: string;
    stopVoice: string;
    repeat: string;
    mute: string;
    unmute: string;
    askPlaceholder: string;
    hint: string;
    timerDoneSpeech: (name: string) => string;
    timerStartedSpeech: (mins: number, secs: number) => string;
    timerPausedSpeech: string;
    timerResumedSpeech: string;
    lastStepSpeech: string;
    firstStepSpeech: string;
    askingLabel: string;
    errorMap: Record<VoiceErrorCode, string>;
    fallbackErr: string;
  }
> = {
  fr: {
    readStep: 'Lire l’étape',
    voiceCmd: 'Commande vocale',
    listening: 'À l’écoute…',
    transcribing: 'Transcription…',
    speaking: 'Lecture vocale…',
    stopVoice: 'Stop',
    repeat: 'Répéter',
    mute: 'Son coupé',
    unmute: 'Son activé',
    askPlaceholder: 'Posez une question à voix écrite…',
    hint: 'Dites : « suivant », « précédent », « répète », « minuteur 5 minutes », « pause » ou posez une question.',
    timerDoneSpeech: (name) => `Le minuteur est terminé pour ${name}. Vérifiez votre cuisson !`,
    timerStartedSpeech: (mins, secs) =>
      mins > 0
        ? `Minuteur lancé pour ${mins} minute${mins > 1 ? 's' : ''}${secs > 0 ? ` et ${secs} secondes` : ''}.`
        : `Minuteur lancé pour ${secs} secondes.`,
    timerPausedSpeech: 'Minuteur en pause.',
    timerResumedSpeech: 'Minuteur relancé.',
    lastStepSpeech: 'Vous êtes déjà à la dernière étape.',
    firstStepSpeech: 'Vous êtes à la première étape.',
    askingLabel: 'Réponse de',
    errorMap: {
      mic_denied: 'Micro refusé. Utilisez le champ texte ci-dessous.',
      unsupported: 'Commande vocale indisponible sur ce navigateur.',
      no_speech: 'Aucune parole détectée. Réessayez.',
      network: 'Connexion coupée pendant l’écoute.',
      tts_failed: 'Voix indisponible sur cet appareil.',
      transcribe_failed: 'Transcription impossible pour le moment.',
    },
    fallbackErr: 'Réponse indisponible pour le moment. Vérifiez la connexion.',
  },
  en: {
    readStep: 'Read step',
    voiceCmd: 'Voice command',
    listening: 'Listening…',
    transcribing: 'Transcribing…',
    speaking: 'Speaking…',
    stopVoice: 'Stop',
    repeat: 'Repeat',
    mute: 'Muted',
    unmute: 'Sound on',
    askPlaceholder: 'Or type a quick recipe question…',
    hint: 'Say: “next”, “previous”, “repeat”, “timer 5 minutes”, “pause”, or ask any recipe question.',
    timerDoneSpeech: (name) => `Timer finished for ${name}. Time to check your dish!`,
    timerStartedSpeech: (mins, secs) =>
      mins > 0
        ? `Timer set for ${mins} minute${mins > 1 ? 's' : ''}${secs > 0 ? ` and ${secs} seconds` : ''}.`
        : `Timer set for ${secs} seconds.`,
    timerPausedSpeech: 'Timer paused.',
    timerResumedSpeech: 'Timer resumed.',
    lastStepSpeech: 'You are already on the final step.',
    firstStepSpeech: 'You are on the first step.',
    askingLabel: 'Answer from',
    errorMap: {
      mic_denied: 'Microphone denied. Use the text box below.',
      unsupported: 'Voice commands are unavailable in this browser.',
      no_speech: 'No speech detected. Try again.',
      network: 'Network error during listening.',
      tts_failed: 'Voice playback unavailable on this device.',
      transcribe_failed: 'Could not transcribe audio right now.',
    },
    fallbackErr: 'Could not get an answer right now. Check your connection.',
  },
  tn: {
    readStep: 'اقرا الخطوة',
    voiceCmd: 'أمر بالصوت',
    listening: 'نسمع فيك…',
    transcribing: 'قاعد نفهم الصوت…',
    speaking: 'قاعد نقرالك…',
    stopVoice: 'وقّف',
    repeat: 'عاود',
    mute: 'مكتوم',
    unmute: 'الصوت يخدم',
    askPlaceholder: 'ولا اكتب سؤالك عالوصفة…',
    hint: 'قول: «الخطوة الجاية»، «ارجع»، «عاود»، «مؤقت 5 دقايق»، «وقّف»، ولا اسألني أي سؤال.',
    timerDoneSpeech: (name) => `المؤقت وفى متاع ${name}. طلّ على الطبخة متاعك!`,
    timerStartedSpeech: (mins, secs) =>
      mins > 0 ? `حطيت المؤقت على ${mins} دقايق.` : `حطيت المؤقت على ${secs} ثواني.`,
    timerPausedSpeech: 'حبّست المؤقت.',
    timerResumedSpeech: 'كمّلت المؤقت.',
    lastStepSpeech: 'إنتِ توّة في آخر خطوة.',
    firstStepSpeech: 'إنتِ في أول خطوة.',
    askingLabel: 'جواب',
    errorMap: {
      mic_denied: 'الميكرو مرفوض. استعمل الكتابة لتحت.',
      unsupported: 'الأوامر الصوتية موش متاحة في المتصفّح هذا.',
      no_speech: 'ما سمعتش صوت واضح. عاود جرّب.',
      network: 'الأنترنت تقطّع وإحنا نسمعوا فيك.',
      tts_failed: 'الصوت موش متاح توّة على الجهاز هذا.',
      transcribe_failed: 'ما نجّمتش نحول الصوت توّة.',
    },
    fallbackErr: 'ما نجّمتش نجاوبك توّة. ثبّت من الأنترنت.',
  },
};

export const CookingMode: React.FC<CookingModeProps> = ({
  recipe,
  servings,
  language,
  chefName,
  userName,
  pantry,
  recipeCatalog,
  getAuthToken,
  onPantrySynced,
  onClose,
  onConfirmDeductions,
}) => {
  const t = getTranslations(language);
  const cv = COOK_VOICE_COPY[language] || COOK_VOICE_COPY.fr;
  const steps = recipe.steps[language];

  const [stepIdx, setStepIdx] = useState(0);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);
  const [showConfirm, setShowConfirm] = useState(false);

  // Built-in countdown timer (defaults to 5 minutes)
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);

  // Inline Q&A with Haya (stays right on the active step)
  const [inlineQuestion, setInlineQuestion] = useState('');
  const [hayaAnswer, setHayaAnswer] = useState<{ q: string; a: string } | null>(null);
  const [askingHaya, setAskingHaya] = useState(false);

  const stepIdxRef = useRef(stepIdx);
  stepIdxRef.current = stepIdx;
  const handleCommandRef = useRef<(transcript: string) => Promise<void>>(async () => {});

  const voice = useHayaVoice({
    language,
    onFinalTranscript: (transcript) => {
      void handleCommandRef.current(transcript);
    },
  });

  // Build full real-time recipe snapshot (previous steps, current step, remaining steps)
  const scaledIngredientLines = recipe.ingredients.map(
    (ing) =>
      `${ing.name[language]}: ${scaleIngredientQuantity(ing.quantity, recipe.servings, servings)} ${t.units[ing.unit]}`
  );

  const handleLiveToolAction = useCallback(
    (action: HayaLiveToolAction) => {
      if (action.name === 'advanceStep') {
        setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      } else if (action.name === 'previousStep') {
        setStepIdx((i) => Math.max(0, i - 1));
      } else if (action.name === 'repeatStep') {
        const curText = steps[stepIdxRef.current];
        if (curText && !liveRef.current?.isActive) {
          void voice.speak(curText, language, true);
        }
      } else if (action.name === 'setTimer') {
        const secs = Number(action.args?.seconds);
        if (Number.isFinite(secs) && secs >= 5) {
          setSecondsLeft(Math.min(10800, Math.round(secs)));
          setTimerRunning(true);
        }
      } else if (action.name === 'pauseTimer') {
        setTimerRunning(false);
      } else if (action.name === 'resumeTimer') {
        setTimerRunning(true);
      }
    },
    [language, steps, voice]
  );

  const liveRef = useRef<{ isActive: boolean } | null>(null);
  const live = useHayaLive({
    language,
    chefName,
    profileContext: {
      userName: userName || '',
      householdSize: servings,
      pantrySummary: pantry.map((p) => `${p.name} (${p.quantity} ${p.unit})`),
    },
    activeRecipe: {
      title: recipe.title[language],
      servings,
      currentStepNumber: stepIdx + 1,
      totalSteps: steps.length,
      currentStepText: steps[stepIdx],
      previousSteps: steps.slice(0, stepIdx),
      remainingSteps: steps.slice(stepIdx + 1),
      prepMinutes: recipe.prepMinutes,
      cookMinutes: recipe.cookMinutes,
      ingredients: scaledIngredientLines,
      tips: recipe.tips[language],
    },
    onToolAction: handleLiveToolAction,
    recipeCatalog,
    getAuthToken,
    onPantryUpdated: (nextPantry, receipt) => {
      onPantrySynced?.(nextPantry, receipt);
    },
  });
  liveRef.current = { isActive: live.isActive };

  // Request Screen Wake Lock so the screen stays on while cooking hands-free
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const reqWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock?.request) {
          lock = await nav.wakeLock.request('screen');
        }
      } catch {
        // unsupported or blocked — fail silently
      }
    };
    void reqWakeLock();
    return () => {
      if (lock) void lock.release().catch(() => {});
    };
  }, []);

  // Countdown timer with chime + optional Notification + Haya voice alert
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playGentleTimerChime();
          const doneMsg = cv.timerDoneSpeech(recipe.title[language]);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification('DARNA CHEF', { body: doneMsg });
            } catch {
              // ignore notification errors
            }
          }
          if (!voice.isMuted) {
            void voice.speak(doneMsg, language);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, cv, language, recipe.title, voice]);

  const readCurrentStep = useCallback(
    (idx = stepIdxRef.current, force = true) => {
      const text = steps[idx];
      if (!text) return;
      void voice.speak(text, language, force);
    },
    [language, steps, voice]
  );

  const askRecipeQuestion = useCallback(
    async (question: string, speakReply = true) => {
      const clean = question.trim();
      if (!clean || askingHaya) return;
      setAskingHaya(true);
      setInlineQuestion('');
      voice.stopSpeaking();

      const targetLang: Language = detectTextLanguage(clean) || language;
      const curIdx = stepIdxRef.current;

      try {
        let authToken: string | null = null;
        try {
          authToken = getAuthToken ? await getAuthToken() : null;
        } catch {
          authToken = null;
        }
        const res = await apiRequest<{
          reply: string;
          pantryMutated?: boolean;
          pantry?: PantryItem[];
          receipts?: LivePantryReceipt[];
        }>('/api/chef/chat', {
          method: 'POST',
          timeoutMs: 32000,
          authToken,
          body: {
            message: clean,
            history: [],
            language: targetLang,
            chefName,
            profileContext: {
              userName: userName || '',
              householdSize: servings,
              pantrySummary: pantry.map((p) => `${p.name} (${p.quantity} ${p.unit})`),
            },
            activeRecipe: {
              title: recipe.title[language],
              servings,
              currentStepNumber: curIdx + 1,
              totalSteps: steps.length,
              currentStepText: steps[curIdx],
              prepMinutes: recipe.prepMinutes,
              cookMinutes: recipe.cookMinutes,
              ingredients: recipe.ingredients.map(
                (ing) =>
                  `${ing.name[language]}: ${scaleIngredientQuantity(ing.quantity, recipe.servings, servings)} ${t.units[ing.unit]}`
              ),
              tips: recipe.tips[language],
            },
            recipeCatalog,
          },
        });

        if (Array.isArray(res.pantry)) {
          const mut = (res.receipts || []).find((r) => r && r.ok && ['add', 'update', 'consume', 'return', 'remove'].includes(r.action));
          onPantrySynced?.(res.pantry, res.pantryMutated ? mut : undefined);
        }

        const answer = (res.reply || '').trim() || cv.fallbackErr;
        setHayaAnswer({ q: clean, a: answer });
        if (speakReply && !voice.isMuted) {
          void voice.speak(answer, targetLang);
        }
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : cv.fallbackErr;
        setHayaAnswer({ q: clean, a: msg || cv.fallbackErr });
      } finally {
        setAskingHaya(false);
      }
    },
    [askingHaya, chefName, cv.fallbackErr, getAuthToken, language, onPantrySynced, pantry, recipe, recipeCatalog, servings, steps, t.units, userName, voice]
  );

  // Voice command router for hands-free Derja / FR / EN control
  const handleVoiceCommand = useCallback(
    async (transcript: string) => {
      const cmd = parseCookingVoiceCommand(transcript);
      const cur = stepIdxRef.current;

      if (cmd.type === 'next_step') {
        if (cur < steps.length - 1) {
          const next = cur + 1;
          setStepIdx(next);
          if (!voice.isMuted) readCurrentStep(next, false);
        } else if (!voice.isMuted) {
          void voice.speak(cv.lastStepSpeech, language);
        }
        return;
      }

      if (cmd.type === 'prev_step') {
        if (cur > 0) {
          const prev = cur - 1;
          setStepIdx(prev);
          if (!voice.isMuted) readCurrentStep(prev, false);
        } else if (!voice.isMuted) {
          void voice.speak(cv.firstStepSpeech, language);
        }
        return;
      }

      if (cmd.type === 'repeat_step') {
        readCurrentStep(cur, true);
        return;
      }

      if (cmd.type === 'pause') {
        voice.stopSpeaking();
        setTimerRunning(false);
        if (!voice.isMuted) void voice.speak(cv.timerPausedSpeech, language);
        return;
      }

      if (cmd.type === 'resume') {
        setTimerRunning(true);
        if (!voice.isMuted) void voice.speak(cv.timerResumedSpeech, language);
        return;
      }

      if (cmd.type === 'start_timer') {
        setSecondsLeft(cmd.seconds);
        setTimerRunning(true);
        const mins = Math.floor(cmd.seconds / 60);
        const secs = cmd.seconds % 60;
        if (!voice.isMuted) void voice.speak(cv.timerStartedSpeech(mins, secs), language);
        return;
      }

      if (cmd.type === 'stop_speaking') {
        voice.stopSpeaking();
        return;
      }

      if (cmd.type === 'ask_haya' && cmd.question) {
        await askRecipeQuestion(cmd.question, true);
      }
    },
    [askRecipeQuestion, cv, language, readCurrentStep, steps.length, voice]
  );

  useEffect(() => {
    handleCommandRef.current = handleVoiceCommand;
  }, [handleVoiceCommand]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  const proposedDeductions = recipe.ingredients
    .map((ing) => ({
      normalizedKey: ing.normalizedKey,
      name: ing.name[language],
      quantity: scaleIngredientQuantity(ing.quantity, recipe.servings, servings),
      unit: ing.unit,
      inPantry: pantry.some((p) => p.normalizedKey === ing.normalizedKey && p.quantity > 0),
    }))
    .filter((d) => d.inPantry);

  const toggleCheck = (key: string) => {
    setCheckedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const isListening = voice.voiceState === 'listening';
  const isTranscribing = voice.voiceState === 'transcribing';
  const isSpeaking = voice.voiceState === 'speaking';

  return (
    <div className="fixed inset-0 z-[60] bg-[#06291F] text-[#FAF7F0] flex flex-col">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#FAF7F0]/15">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold truncate text-[#DFB968]">{recipe.title[language]}</h2>
            <p className="text-xs text-[#FAF7F0]/75 tabular-nums">
              {t.cooking.stepOf(stepIdx + 1, steps.length)} · {servings} {t.recipes.servings}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={voice.toggleMute}
            aria-label={voice.isMuted ? cv.unmute : cv.mute}
            title={voice.isMuted ? cv.unmute : cv.mute}
            className="w-10 h-10 rounded-full bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 flex items-center justify-center"
          >
            {voice.isMuted ? (
              <VolumeX className="w-4 h-4 text-[#F5CB5C]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#DFB968]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              live.stopLive();
              voice.stopListening();
              voice.stopSpeaking();
              onClose();
            }}
            aria-label={t.profile.close}
            className="w-11 h-11 rounded-full bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Progress Bar */}
      <div className="h-1.5 bg-[#FAF7F0]/10 w-full">
        <div
          className="h-full bg-[#DFB968] transition-all duration-200"
          style={{ width: `${((stepIdx + 1) / steps.length) * 100}%` }}
        />
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-5 py-6 max-w-4xl w-full mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-5">
          {/* Active Step Card */}
          <div className="rounded-3xl bg-[#0A3D2E] border border-[#DFB968]/30 p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#DFB968] tabular-nums">
                {t.cooking.stepOf(stepIdx + 1, steps.length)}
              </div>
              <button
                type="button"
                onClick={() => readCurrentStep(stepIdx, true)}
                className="min-h-[36px] px-3 rounded-xl bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 text-xs font-semibold text-[#DFB968] inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{cv.readStep}</span>
              </button>
            </div>
            <p className="font-display text-2xl sm:text-3xl leading-relaxed text-[#FAF7F0]">
              {steps[stepIdx]}
            </p>
            {recipe.tips[language][0] && (
              <div className="pt-4 border-t border-[#FAF7F0]/15 text-sm text-[#FAF7F0]/80">
                <strong className="text-[#DFB968]">{t.cooking.chefNote} {chefName}: </strong>
                {recipe.tips[language][stepIdx % recipe.tips[language].length]}
              </div>
            )}
          </div>

          {/* Real-Time Hands-Free Haya Live Companion */}
          <HayaLivePanel
            language={language}
            chefName={chefName}
            liveState={live.liveState}
            isMuted={live.isMuted}
            micLevel={live.micLevel}
            pace={live.pace}
            userTranscript={live.userTranscript}
            hayaTranscript={live.hayaTranscript}
            errorMessage={live.errorMessage}
            supportsWakeWord={live.supportsWakeWord}
            onStart={() => {
              voice.stopListening();
              voice.stopSpeaking();
              void live.startLive();
            }}
            onStop={live.stopLive}
            onToggleMute={live.toggleMute}
            onInterrupt={live.interrupt}
            onQuiet={() => live.enterQuietMode(true)}
            onWake={() => live.wakeUp()}
            onRepeat={live.repeatLast}
            onChangePace={live.changePace}
          />

          {/* Manual Voice Command & Text Question Fallback Bar */}
          <div className="rounded-2xl bg-[#0A3D2E] border border-[#DFB968]/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={voice.toggleListening}
                  disabled={isTranscribing || askingHaya}
                  aria-label={cv.voiceCmd}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all disabled:opacity-40 ${
                    isListening
                      ? 'bg-[#9C381F] text-white ring-4 ring-[#9C381F]/30 animate-pulse'
                      : 'bg-[#DFB968] text-[#06291F] hover:bg-[#e8ca85]'
                  }`}
                >
                  {isTranscribing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isListening ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                  <span>
                    {isListening ? cv.listening : isTranscribing ? cv.transcribing : cv.voiceCmd}
                  </span>
                </button>

                {isSpeaking && (
                  <button
                    type="button"
                    onClick={voice.stopSpeaking}
                    className="min-h-[40px] px-3 rounded-xl bg-[#9C381F] text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>{cv.stopVoice}</span>
                  </button>
                )}

                {!isSpeaking && voice.lastSpokenText && (
                  <button
                    type="button"
                    onClick={voice.repeatLast}
                    className="min-h-[40px] px-3 rounded-xl bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 text-xs inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{cv.repeat}</span>
                  </button>
                )}
              </div>

              <span className="text-[11px] text-[#FAF7F0]/65">
                {isSpeaking ? cv.speaking : `${chefName} · Voice`}
              </span>
            </div>

            {voice.interimTranscript && (
              <div className="rounded-xl bg-[#06291F]/80 px-3 py-2 text-xs text-[#DFB968] italic">
                “{voice.interimTranscript}”
              </div>
            )}

            {voice.voiceError && (
              <div className="rounded-xl bg-[#9C381F]/25 border border-[#E7B5A5]/40 px-3 py-2 text-xs text-[#F5CB5C]">
                {cv.errorMap[voice.voiceError]}
              </div>
            )}

            {/* Text question fallback */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void askRecipeQuestion(inlineQuestion, true);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={inlineQuestion}
                onChange={(e) => setInlineQuestion(e.target.value)}
                placeholder={cv.askPlaceholder}
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#06291F] border border-[#FAF7F0]/20 text-xs text-[#FAF7F0] placeholder:text-[#FAF7F0]/45 focus:outline-none focus:border-[#DFB968]"
              />
              <button
                type="submit"
                disabled={!inlineQuestion.trim() || askingHaya}
                aria-label={t.chef.send}
                className="w-10 h-10 rounded-xl bg-[#FAF7F0]/15 hover:bg-[#FAF7F0]/25 flex items-center justify-center shrink-0 disabled:opacity-40"
              >
                {askingHaya ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#DFB968]" />
                ) : (
                  <Send className="w-4 h-4 text-[#DFB968] rtl:rotate-180" />
                )}
              </button>
            </form>

            {hayaAnswer && (
              <div className="rounded-xl bg-[#06291F] border border-[#DFB968]/30 p-3 space-y-1 text-xs">
                <div className="text-[#FAF7F0]/60 italic">“{hayaAnswer.q}”</div>
                <div className="text-[#FAF7F0] leading-relaxed">
                  <strong className="text-[#DFB968]">{cv.askingLabel} {chefName}: </strong>
                  {hayaAnswer.a}
                </div>
              </div>
            )}

            <p className="text-[11px] text-[#FAF7F0]/60 leading-snug">{cv.hint}</p>
          </div>

          {/* Built-in Timer */}
          <div className="rounded-2xl bg-[#0A3D2E] border border-[#FAF7F0]/15 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Timer className="w-5 h-5 text-[#DFB968]" />
              <span className="text-sm font-medium">{t.cooking.timer}</span>
              <span className="text-2xl font-bold tabular-nums text-[#DFB968]">
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {[2, 5, 10].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(m * 60);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F0]/10 text-xs hover:bg-[#FAF7F0]/20 tabular-nums"
                >
                  {m}{t.recipes.minutes}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="min-w-[44px] min-h-[40px] px-3 rounded-lg bg-[#DFB968] text-[#06291F] font-semibold text-xs inline-flex items-center gap-1"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{timerRunning ? t.cooking.pauseTimer : t.cooking.startTimer}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setSecondsLeft(300);
                }}
                aria-label={t.cooking.resetTimer}
                className="w-10 h-10 rounded-lg bg-[#FAF7F0]/10 flex items-center justify-center hover:bg-[#FAF7F0]/20"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Ingredients Checklist */}
        <aside className="rounded-2xl bg-[#0A3D2E] border border-[#FAF7F0]/15 p-4 h-fit">
          <h3 className="text-sm font-semibold text-[#DFB968] mb-3">{t.cooking.ingredientsCheck}</h3>
          <ul className="space-y-2">
            {recipe.ingredients.map((ing) => {
              const checked = checkedKeys.includes(ing.normalizedKey);
              return (
                <li key={ing.normalizedKey}>
                  <button
                    type="button"
                    onClick={() => toggleCheck(ing.normalizedKey)}
                    className={`w-full text-start flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs transition-colors ${
                      checked ? 'bg-[#115E46]/60 line-through opacity-70' : 'bg-[#FAF7F0]/5 hover:bg-[#FAF7F0]/10'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center ${
                          checked ? 'bg-[#DFB968] border-[#DFB968] text-[#06291F]' : 'border-[#FAF7F0]/40'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      {ing.name[language]}
                    </span>
                    <span className="tabular-nums font-semibold shrink-0">
                      {scaleIngredientQuantity(ing.quantity, recipe.servings, servings)} {t.units[ing.unit]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      </main>

      {/* Bottom Navigation */}
      <footer className="px-5 py-4 pb-safe border-t border-[#FAF7F0]/15 flex items-center justify-between gap-3 max-w-4xl w-full mx-auto">
        <button
          type="button"
          onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          disabled={stepIdx === 0}
          className="min-h-[48px] px-5 rounded-xl bg-[#FAF7F0]/10 text-sm font-medium inline-flex items-center gap-1 disabled:opacity-40"
        >
          <ChevronRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
          <span>{t.cooking.prev}</span>
        </button>

        {stepIdx < steps.length - 1 ? (
          <button
            type="button"
            onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
            className="min-h-[48px] px-6 rounded-xl bg-[#DFB968] text-[#06291F] text-sm font-bold inline-flex items-center gap-1"
          >
            <span>{t.cooking.next}</span>
            <ChevronLeft className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowConfirm(true)}
            className="min-h-[48px] px-6 rounded-xl bg-[#DFB968] text-[#06291F] text-sm font-bold inline-flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>{t.cooking.finish}</span>
          </button>
        )}
      </footer>

      {/* Confirm-Before-Deduct Pantry Modal */}
      {showConfirm && (
        <div className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FAF7F0] text-[#13221C] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <BrandLogo size="sm" />
              <h3 className="font-display text-xl font-bold text-[#0A3D2E]">{t.cooking.confirmTitle}</h3>
            </div>
            <p className="text-sm text-[#52625B]">{t.cooking.confirmDesc}</p>

            {proposedDeductions.length > 0 ? (
              <ul className="divide-y divide-[#E5DECB] max-h-52 overflow-y-auto rounded-xl bg-white border border-[#E5DECB] px-3">
                {proposedDeductions.map((d) => (
                  <li key={d.normalizedKey} className="py-2.5 flex items-center justify-between text-sm">
                    <span>{d.name}</span>
                    <span className="font-semibold text-[#9C381F] tabular-nums">
                      −{d.quantity} {t.units[d.unit]}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#52625B] bg-white rounded-xl p-3 border border-[#E5DECB]">
                {t.pantry.empty}
              </p>
            )}

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  onConfirmDeductions(proposedDeductions);
                  setShowConfirm(false);
                  onClose();
                }}
                className="w-full min-h-[48px] rounded-xl bg-[#0A3D2E] text-white text-sm font-semibold"
              >
                {proposedDeductions.length > 0 ? t.cooking.confirmBtn : t.cooking.finish}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowConfirm(false);
                  onClose();
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#F3EEE3] text-[#0A3D2E] text-sm font-medium"
              >
                {t.cooking.skipDeduct}
              </button>
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="w-full min-h-[40px] text-xs text-[#52625B]"
              >
                {t.cooking.cancelBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
