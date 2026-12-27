import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  MicOff,
  Radio,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ChatMessage, Language, PantryItem, UserProfile } from '../types';
import { getTranslations } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';
import { isExpiringSoon } from '../lib/calculations';
import { ApiError, apiRequest } from '../lib/api';
import { useHayaVoice, VoiceErrorCode, VoiceLangMode } from '../hooks/useHayaVoice';
import { useHayaLive, LivePantryReceipt, LiveRecipeCatalogSummary } from '../hooks/useHayaLive';
import { HayaLivePanel } from './HayaLivePanel';
import { detectTextLanguage } from '../lib/voiceCommands';

interface DrawerMessage extends ChatMessage {
  receipts?: LivePantryReceipt[];
}

export interface ActiveRecipeContext {
  title: string;
  servings?: number;
  currentStepNumber?: number;
  totalSteps?: number;
  currentStepText?: string;
  prepMinutes?: number;
  cookMinutes?: number;
  ingredients?: string[];
  tips?: string[];
}

interface AIChefDrawerProps {
  isOpen: boolean;
  profile: UserProfile;
  pantry: PantryItem[];
  recipeCatalog?: LiveRecipeCatalogSummary[];
  getAuthToken?: () => Promise<string | null>;
  onPantrySynced?: (nextPantry: PantryItem[], receipt?: LivePantryReceipt) => void;
  prefillPrompt?: string | null;
  activeRecipe?: ActiveRecipeContext | null;
  onPrefillConsumed?: () => void;
  onClose: () => void;
}

const VOICE_COPY: Record<
  Language,
  {
    auto: string;
    tn: string;
    fr: string;
    en: string;
    listening: string;
    transcribing: string;
    speaking: string;
    stopSpeaking: string;
    repeat: string;
    mute: string;
    unmute: string;
    playMsg: string;
    contextLabel: string;
    voiceNotice: Record<VoiceErrorCode, string>;
    networkErr: string;
    timeoutErr: string;
  }
> = {
  fr: {
    auto: 'Auto',
    tn: 'Derja',
    fr: 'FR',
    en: 'EN',
    listening: 'Écoute en cours…',
    transcribing: 'Transcription…',
    speaking: 'Réponse vocale…',
    stopSpeaking: 'Arrêter la voix',
    repeat: 'Répéter',
    mute: 'Couper le son',
    unmute: 'Activer le son',
    playMsg: 'Écouter',
    contextLabel: 'Contexte recette',
    voiceNotice: {
      mic_denied: 'Accès au micro refusé. Autorisez le micro dans votre navigateur ou écrivez votre question.',
      unsupported: 'La dictée vocale n’est pas disponible sur ce navigateur. Vous pouvez écrire directement.',
      no_speech: 'Aucune parole détectée. Réessayez plus près du micro.',
      network: 'Connexion interrompue pendant la reconnaissance vocale.',
      tts_failed: 'Lecture vocale indisponible sur cet appareil. La réponse reste affichée à l’écran.',
      transcribe_failed: 'Impossible de transcrire l’audio pour le moment. Réessayez ou tapez votre question.',
    },
    networkErr: 'Connexion au serveur impossible. Vérifiez votre réseau et réessayez.',
    timeoutErr: 'La réponse prend trop de temps. Réessayez dans un instant.',
  },
  en: {
    auto: 'Auto',
    tn: 'Derja',
    fr: 'FR',
    en: 'EN',
    listening: 'Listening…',
    transcribing: 'Transcribing…',
    speaking: 'Speaking…',
    stopSpeaking: 'Stop voice',
    repeat: 'Repeat',
    mute: 'Mute voice',
    unmute: 'Unmute voice',
    playMsg: 'Listen',
    contextLabel: 'Recipe context',
    voiceNotice: {
      mic_denied: 'Microphone permission denied. Allow access in your browser or type your question.',
      unsupported: 'Voice input is unavailable in this browser. You can type your message directly.',
      no_speech: 'No speech detected. Try speaking closer to the microphone.',
      network: 'Network issue during speech recognition.',
      tts_failed: 'Voice playback is unavailable on this device. The answer is shown above.',
      transcribe_failed: 'Could not transcribe audio right now. Try again or type your message.',
    },
    networkErr: 'Unable to reach the server. Check your connection and try again.',
    timeoutErr: 'The response took too long. Please try again shortly.',
  },
  tn: {
    auto: 'تلقائي',
    tn: 'دارجة',
    fr: 'FR',
    en: 'EN',
    listening: 'نسمع فيك…',
    transcribing: 'قاعد نحلّل الصوت…',
    speaking: 'قاعد نحكي معاك…',
    stopSpeaking: 'وقّف الصوت',
    repeat: 'عاود',
    mute: 'كتم الصوت',
    unmute: 'فعّل الصوت',
    playMsg: 'اسمع',
    contextLabel: 'في سياق الوصفة',
    voiceNotice: {
      mic_denied: 'ما عطيتش إذن للميكرو. فعّلو في المتصفّح ولا اكتب سؤالك عادي.',
      unsupported: 'الميكرو موش مدعوم في المتصفّح هذا. تنجم تكتب سؤالك مباشرة.',
      no_speech: 'ما سمعتش كلام واضح. عاود قرّب للميكرو وجرّب مرة أخرى.',
      network: 'الأنترنت تقطّع وإحنا نسمعوا فيك. عاود جرّب.',
      tts_failed: 'الصوت موش متاح على الجهاز هذا توّة، أما الجواب موجود قدامك.',
      transcribe_failed: 'ما نجّمتش نحول الصوت لكلام توّة. عاود جرّب ولا اكتب سؤالك.',
    },
    networkErr: 'تعذّر الاتصال بالسيرفر. ثبّت من الأنترنت وعاود جرّب.',
    timeoutErr: 'الردّ طول شوية. عاود جرّب بعد لحظة.',
  },
};

export const AIChefDrawer: React.FC<AIChefDrawerProps> = ({
  isOpen,
  profile,
  pantry,
  recipeCatalog,
  getAuthToken,
  onPantrySynced,
  prefillPrompt,
  activeRecipe = null,
  onPrefillConsumed,
  onClose,
}) => {
  const t = getTranslations(profile.language);
  const vc = VOICE_COPY[profile.language] || VOICE_COPY.fr;
  const chefName = profile.chefName || t.defaultChefName;

  const [messages, setMessages] = useState<DrawerMessage[]>(() => [
    {
      id: 'welcome',
      role: 'model',
      text: t.welcome.intro(chefName),
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesRef = useRef<DrawerMessage[]>(messages);
  const sendMessageRef = useRef<(text: string, fromVoice?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const [livePanelOpen, setLivePanelOpen] = useState(false);

  const live = useHayaLive({
    language: profile.language,
    chefName,
    profileContext: {
      userName: profile.displayName,
      householdSize: profile.householdSize,
      goal: profile.goal,
      dietaryPreferences: profile.dietaryPreferences,
      allergies: profile.allergies,
      city: profile.city,
      pantrySummary: pantry.map((p) => `${p.name} (${p.quantity} ${p.unit})`),
    },
    activeRecipe: activeRecipe || null,
    recipeCatalog,
    getAuthToken,
    onPantryUpdated: (nextPantry, receipt) => {
      onPantrySynced?.(nextPantry, receipt);
    },
  });

  const voice = useHayaVoice({
    language: profile.language,
    onFinalTranscript: (transcript) => {
      if (transcript.trim()) {
        void sendMessageRef.current(transcript.trim(), true);
      }
    },
  });

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [{ ...prev[0], text: t.welcome.intro(chefName) }];
      }
      return prev;
    });
  }, [profile.language, chefName, t.welcome]);

  useEffect(() => {
    if (isOpen && prefillPrompt && prefillPrompt.trim()) {
      setInput(prefillPrompt.trim());
      onPrefillConsumed?.();
      window.setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [isOpen, prefillPrompt, onPrefillConsumed]);

  // Stop voice cleanly whenever drawer closes
  useEffect(() => {
    if (!isOpen) {
      live.stopLive();
      voice.stopListening();
      voice.stopSpeaking();
      setLivePanelOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, voice.interimTranscript]);

  const sendMessage = useCallback(
    async (textToSend: string, fromVoice = false) => {
      const clean = textToSend.trim();
      if (!clean || loading) return;

      // Interrupt any active speech immediately when user submits a new message
      voice.stopSpeaking();
      voice.clearVoiceError();

      const detectedLang: Language =
        voice.voiceLangMode === 'auto'
          ? detectTextLanguage(clean) || profile.language
          : voice.voiceLangMode;

      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        text: clean,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setLoading(true);

      try {
        let authToken: string | null = null;
        try {
          authToken = getAuthToken ? await getAuthToken() : null;
        } catch {
          authToken = null;
        }

        const data = await apiRequest<{
          reply: string;
          pantryMutated?: boolean;
          pantry?: PantryItem[];
          receipts?: LivePantryReceipt[];
        }>('/api/chef/chat', {
          method: 'POST',
          timeoutMs: 35000,
          authToken,
          body: {
            message: clean,
            history: messagesRef.current.slice(-8).map((m) => ({ role: m.role, text: m.text })),
            language: detectedLang,
            chefName,
            profileContext: {
              userName: profile.displayName,
              householdSize: profile.householdSize,
              goal: profile.goal,
              dietaryPreferences: profile.dietaryPreferences,
              allergies: profile.allergies,
              city: profile.city,
              pantrySummary: pantry.map((p) => `${p.name} (${p.quantity} ${p.unit})`),
              expiringSoon: pantry.filter((p) => isExpiringSoon(p.expirationDate, 4)).map((p) => p.name),
            },
            activeRecipe: activeRecipe || null,
            recipeCatalog,
          },
        });

        const replyReceipts = Array.isArray(data.receipts) ? data.receipts.filter((r) => r && r.ok) : [];
        if (Array.isArray(data.pantry)) {
          const lastMutation = [...replyReceipts]
            .reverse()
            .find((r) => ['add', 'update', 'consume', 'return', 'remove'].includes(r.action));
          onPantrySynced?.(data.pantry, data.pantryMutated ? lastMutation : undefined);
        }

        const replyText = (data.reply || '').trim() || t.chef.aiUnavailable;
        setMessages((prev) => [
          ...prev,
          {
            id: `m_${Date.now()}`,
            role: 'model',
            text: replyText,
            timestamp: new Date().toISOString(),
            receipts: replyReceipts.length > 0 ? replyReceipts : undefined,
          },
        ]);

        // Auto-speak Haya's answer when voice input was used (unless muted)
        if (fromVoice && !voice.isMuted) {
          void voice.speak(replyText, detectedLang);
        }
      } catch (err) {
        let friendly: string = t.chef.aiUnavailable;
        if (err instanceof ApiError) {
          if (err.code === 'TIMEOUT') friendly = vc.timeoutErr;
          else if (err.code === 'NETWORK') friendly = vc.networkErr;
          else if (err.code === 'GEMINI_NOT_CONFIGURED') friendly = t.chef.aiUnavailable;
          else friendly = err.message || t.chef.aiUnavailable;
        }
        setMessages((prev) => [
          ...prev,
          { id: `e_${Date.now()}`, role: 'model', text: friendly, timestamp: new Date().toISOString() },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [
      activeRecipe,
      chefName,
      getAuthToken,
      loading,
      onPantrySynced,
      pantry,
      profile.allergies,
      profile.city,
      profile.dietaryPreferences,
      profile.displayName,
      profile.goal,
      profile.householdSize,
      profile.language,
      recipeCatalog,
      t.chef.aiUnavailable,
      vc.networkErr,
      vc.timeoutErr,
      voice,
    ]
  );

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  if (!isOpen) return null;

  const isListening = voice.voiceState === 'listening';
  const isTranscribing = voice.voiceState === 'transcribing';
  const isSpeaking = voice.voiceState === 'speaking';

  const langModes: Array<{ id: VoiceLangMode; label: string }> = [
    { id: 'auto', label: vc.auto },
    { id: 'tn', label: vc.tn },
    { id: 'fr', label: vc.fr },
    { id: 'en', label: vc.en },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-[#06291F]/55 backdrop-blur-sm">
      <div className="dc-sheet-up w-full sm:max-w-md h-[90vh] sm:h-full bg-[#FAF7F0] rounded-t-3xl sm:rounded-none sm:rounded-s-3xl flex flex-col shadow-2xl border border-[#E5DECB]">
        {/* Header */}
        <div className="p-4 bg-[#0A3D2E] text-[#FAF7F0] rounded-t-3xl sm:rounded-t-none sm:rounded-ss-3xl space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <BrandLogo size="sm" className="border border-[#DFB968]/60" />
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#DFB968] truncate">
                  {t.chef.title(chefName)}
                </h2>
                <p className="text-xs text-[#FAF7F0]/80 truncate">
                  {isListening
                    ? vc.listening
                    : isTranscribing
                    ? vc.transcribing
                    : isSpeaking
                    ? vc.speaking
                    : t.chef.subtitle}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !livePanelOpen;
                  setLivePanelOpen(next);
                  if (next) {
                    voice.stopListening();
                    voice.stopSpeaking();
                  } else {
                    live.stopLive();
                  }
                }}
                aria-label="Live Voice"
                className={`h-9 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                  livePanelOpen || live.isActive
                    ? 'bg-[#DFB968] text-[#06291F]'
                    : 'bg-[#FAF7F0]/10 text-[#DFB968] hover:bg-[#FAF7F0]/20'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${live.isActive ? 'animate-pulse' : ''}`} />
                <span>Live</span>
              </button>
              <button
                type="button"
                onClick={voice.toggleMute}
                aria-label={voice.isMuted ? vc.unmute : vc.mute}
                title={voice.isMuted ? vc.unmute : vc.mute}
                className="w-9 h-9 rounded-full bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 flex items-center justify-center"
              >
                {voice.isMuted ? <VolumeX className="w-4 h-4 text-[#F5CB5C]" /> : <Volume2 className="w-4 h-4 text-[#DFB968]" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  live.stopLive();
                  voice.stopListening();
                  voice.stopSpeaking();
                  setLivePanelOpen(false);
                  onClose();
                }}
                aria-label={t.profile.close}
                className="w-9 h-9 rounded-full bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Voice Language Mode + Active Voice Playback Controls */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#FAF7F0]/10">
            <div className="flex items-center gap-1">
              {langModes.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => voice.setVoiceLangMode(mode.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    voice.voiceLangMode === mode.id
                      ? 'bg-[#DFB968] text-[#06291F]'
                      : 'bg-[#FAF7F0]/10 text-[#FAF7F0]/80 hover:bg-[#FAF7F0]/20'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              {voice.lastSpokenText && !isSpeaking && (
                <button
                  type="button"
                  onClick={voice.repeatLast}
                  aria-label={vc.repeat}
                  title={vc.repeat}
                  className="px-2 py-1 rounded-lg bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 text-[11px] inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{vc.repeat}</span>
                </button>
              )}
              {isSpeaking && (
                <button
                  type="button"
                  onClick={voice.stopSpeaking}
                  aria-label={vc.stopSpeaking}
                  className="px-2.5 py-1 rounded-lg bg-[#9C381F] text-[#FAF7F0] text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>{vc.stopSpeaking}</span>
                </button>
              )}
            </div>
          </div>

          {activeRecipe && (
            <div className="text-[11px] text-[#DFB968] bg-[#06291F]/60 rounded-lg px-2.5 py-1 truncate">
              {vc.contextLabel}: {activeRecipe.title}
              {activeRecipe.currentStepNumber && activeRecipe.totalSteps
                ? ` · ${activeRecipe.currentStepNumber}/${activeRecipe.totalSteps}`
                : ''}
            </div>
          )}
        </div>

        {/* Real-Time Hands-Free Live Panel (when toggled on) */}
        {(livePanelOpen || live.isActive) && (
          <div className="px-3 pt-3 bg-[#FAF7F0]">
            <HayaLivePanel
              language={profile.language}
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
              compact
            />
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'model' && <BrandLogo size="xs" className="mt-1 shrink-0" />}
              <div className="max-w-[82%] space-y-1">
                <div
                  className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-[#0A3D2E] text-[#FAF7F0]'
                      : 'bg-white text-[#13221C] border border-[#E5DECB]'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.receipts && msg.receipts.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {msg.receipts.map((rc, idx) => (
                      <span
                        key={`${msg.id}_rc_${idx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E8F4EE] border border-[#0A3D2E]/20 text-[11px] font-semibold text-[#0A3D2E]"
                      >
                        ✓ {rc.summary}
                      </span>
                    ))}
                  </div>
                )}
                {msg.role === 'model' && (
                  <button
                    type="button"
                    onClick={() => void voice.speak(msg.text, detectTextLanguage(msg.text) || profile.language, true)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] text-[#52625B] hover:text-[#0A3D2E]"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>{vc.playMsg}</span>
                  </button>
                )}
              </div>
            </div>
          ))}

          {(isListening || isTranscribing || voice.interimTranscript) && (
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl px-4 py-2 text-xs bg-[#C6973B]/15 border border-[#C6973B]/50 text-[#0A3D2E] italic flex items-center gap-2">
                {isTranscribing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-[#9C381F] animate-pulse shrink-0" />
                )}
                <span>
                  {voice.interimTranscript || (isTranscribing ? vc.transcribing : vc.listening)}
                </span>
              </div>
            </div>
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#52625B] ps-10">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{t.chef.thinking}</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick Prompts */}
        <div className="px-4 pb-2 flex gap-2 overflow-x-auto no-scrollbar">
          {t.chef.quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendMessage(prompt, false)}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#E5DECB] text-xs text-[#0A3D2E] hover:border-[#C6973B] whitespace-nowrap shrink-0"
            >
              {prompt}
            </button>
          ))}
        </div>

        {voice.voiceError && (
          <div
            role="alert"
            className="mx-4 mb-1.5 px-3 py-2 rounded-xl bg-[#FDF2EE] border border-[#E7B5A5] text-xs text-[#9C381F] flex items-start justify-between gap-2"
          >
            <span>{vc.voiceNotice[voice.voiceError]}</span>
            <button
              type="button"
              onClick={voice.clearVoiceError}
              aria-label={t.profile.close}
              className="shrink-0 opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input, false);
          }}
          className="p-3 pb-safe border-t border-[#E5DECB] bg-white flex items-center gap-2"
        >
          <button
            type="button"
            onClick={voice.toggleListening}
            disabled={isTranscribing || loading}
            aria-label={t.chef.voiceBtn}
            title={t.chef.voiceBtn}
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-all disabled:opacity-40 ${
              isListening
                ? 'bg-[#9C381F] text-white ring-4 ring-[#9C381F]/25 animate-pulse'
                : 'bg-[#F3EEE3] text-[#0A3D2E] hover:bg-[#E5DECB]'
            }`}
          >
            {isTranscribing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isListening ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.chef.placeholder}
            className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            aria-label={t.chef.send}
            className="w-11 h-11 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] flex items-center justify-center shrink-0 disabled:opacity-40"
          >
            <Send className="w-4 h-4 rtl:rotate-180" />
          </button>
        </form>
      </div>
    </div>
  );
};
