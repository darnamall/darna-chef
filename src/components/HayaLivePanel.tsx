import React from 'react';
import {
  Loader2,
  Mic,
  MicOff,
  PauseCircle,
  Power,
  Radio,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { Language } from '../types';
import { HayaLiveState, HayaSpeakingPace } from '../hooks/useHayaLive';

interface HayaLivePanelProps {
  language: Language;
  chefName: string;
  liveState: HayaLiveState;
  isMuted: boolean;
  micLevel: number;
  pace: HayaSpeakingPace;
  userTranscript: string;
  hayaTranscript: string;
  errorMessage: string | null;
  supportsWakeWord: boolean;
  onStart: () => void;
  onStop: () => void;
  onToggleMute: () => void;
  onInterrupt: () => void;
  onQuiet: () => void;
  onWake: () => void;
  onRepeat: () => void;
  onChangePace: (pace: HayaSpeakingPace) => void;
  compact?: boolean;
}

const COPY: Record<
  Language,
  {
    startBtn: (name: string) => string;
    stopBtn: string;
    quietBtn: string;
    wakeBtn: (name: string) => string;
    stopSpeakingBtn: string;
    repeatBtn: string;
    muteBtn: string;
    unmuteBtn: string;
    paceSlow: string;
    paceNormal: string;
    paceFast: string;
    youLabel: string;
    privacyNote: string;
    noWakeSupport: string;
    states: Record<HayaLiveState, string>;
    errors: Record<string, string>;
  }
> = {
  fr: {
    startBtn: (name) => `Activer ${name} en direct`,
    stopBtn: 'Désactiver le mode mains libres',
    quietBtn: 'Silence',
    wakeBtn: (name) => `Réveiller ${name}`,
    stopSpeakingBtn: 'Couper la voix',
    repeatBtn: 'Répéter',
    muteBtn: 'Couper le micro',
    unmuteBtn: 'Réactiver',
    paceSlow: 'Lent',
    paceNormal: 'Normal',
    paceFast: 'Rapide',
    youLabel: 'Vous',
    privacyNote:
      'Le micro reste actif uniquement quand le mode mains libres est allumé. Aucun audio n’est enregistré. Certains navigateurs mobiles mettent l’écoute en pause si l’écran se verrouille.',
    noWakeSupport:
      'Mot d’éveil continu non pris en charge par ce navigateur : utilisez le bouton « Réveiller » après le mode silence.',
    states: {
      off: 'Mode vocal en direct prêt',
      connecting: 'Connexion à la voix en direct…',
      wake_standby: 'En veille — dites « Haya »',
      wake_detected: 'Mot d’éveil détecté !',
      listening: 'À l’écoute… parlez naturellement',
      thinking: 'Réflexion…',
      speaking: 'En train de parler…',
      muted: 'Micro en sourdine',
      reconnecting: 'Reconnexion en cours…',
      connection_lost: 'Connexion perdue',
    },
    errors: {
      mic_denied: 'Accès au micro refusé. Autorisez le micro ou utilisez le mode texte/manuel.',
      mic_unsupported: 'Microphone indisponible sur ce navigateur.',
      mic_failed: 'Impossible de démarrer le microphone.',
      GEMINI_NOT_CONFIGURED: 'La voix en direct nécessite GEMINI_API_KEY côté serveur.',
      LIVE_CONNECT_FAILED: 'Impossible d’ouvrir la session vocale en direct pour le moment.',
      LIVE_UPSTREAM_ERROR: 'Interruption temporaire du service vocal en direct.',
      connection_lost: 'Connexion vocale perdue. Vous pouvez relancer ou utiliser le mode texte.',
    },
  },
  en: {
    startBtn: (name) => `Start Live ${name}`,
    stopBtn: 'Disable hands-free',
    quietBtn: 'Be quiet',
    wakeBtn: (name) => `Wake ${name}`,
    stopSpeakingBtn: 'Stop speaking',
    repeatBtn: 'Repeat',
    muteBtn: 'Mute',
    unmuteBtn: 'Unmute',
    paceSlow: 'Slow',
    paceNormal: 'Normal',
    paceFast: 'Fast',
    youLabel: 'You',
    privacyNote:
      'The microphone is active only while hands-free mode is enabled. No raw audio is stored. Mobile browsers may pause listening when the screen locks.',
    noWakeSupport:
      'Continuous wake-word listening is limited in this browser — tap “Wake” to resume after quiet mode.',
    states: {
      off: 'Real-time voice ready',
      connecting: 'Connecting live voice…',
      wake_standby: 'Standby — say “Haya”',
      wake_detected: 'Wake word detected!',
      listening: 'Listening… speak naturally',
      thinking: 'Thinking…',
      speaking: 'Speaking…',
      muted: 'Muted',
      reconnecting: 'Reconnecting…',
      connection_lost: 'Connection lost',
    },
    errors: {
      mic_denied: 'Microphone permission denied. Allow access or use text/manual mode.',
      mic_unsupported: 'Microphone unavailable in this browser.',
      mic_failed: 'Could not access the microphone.',
      GEMINI_NOT_CONFIGURED: 'Real-time voice requires GEMINI_API_KEY on the server.',
      LIVE_CONNECT_FAILED: 'Could not start the real-time voice session right now.',
      LIVE_UPSTREAM_ERROR: 'Temporary issue with live voice service.',
      connection_lost: 'Voice connection lost. Tap to reconnect or continue by text.',
    },
  },
  tn: {
    startBtn: (name) => `فعّل ${name} لايف`,
    stopBtn: 'حبّس الوضع الصوتي الحر',
    quietBtn: 'اسكتي',
    wakeBtn: (name) => `فيّق ${name}`,
    stopSpeakingBtn: 'قصّ الصوت',
    repeatBtn: 'عاودي',
    muteBtn: 'اكتم',
    unmuteBtn: 'رجّع الصوت',
    paceSlow: 'بالشوية',
    paceNormal: 'عادي',
    paceFast: 'فيسع',
    youLabel: 'إنتِ',
    privacyNote:
      'الميكرو يخدم كان وقت الوضع الحر يكون مشغّل. ما يتسجّل حتى صوت. بعض متصفّحات التليفون تحبّس الاستماع كي تتسكّر الشاشة.',
    noWakeSupport:
      'كلمة النداء المتواصلة موش مدعومة في المتصفّح هذا: استعمل زر « فيّق » بعد وضع السكات.',
    states: {
      off: 'الوضع الصوتي المباشر حاضر',
      connecting: 'قاعد نتّصل بالصوت المباشر…',
      wake_standby: 'ساكتة — قول « هيا » ولا « حياة »',
      wake_detected: 'سمعتك! تفضّل…',
      listening: 'نسمع فيك… احكي على راحتك',
      thinking: 'قاعدة نخمّم…',
      speaking: 'قاعدة نحكي معاك…',
      muted: 'مكتومة',
      reconnecting: 'قاعد نعاود الاتصال…',
      connection_lost: 'انقطع الاتصال',
    },
    errors: {
      mic_denied: 'ما عطيتش إذن للميكرو. فعّلو ولا استعمل الكتابة.',
      mic_unsupported: 'الميكرو موش متاح في المتصفّح هذا.',
      mic_failed: 'ما نجّمتش نشغّل الميكرو.',
      GEMINI_NOT_CONFIGURED: 'الصوت المباشر يحتاج GEMINI_API_KEY على السيرفر.',
      LIVE_CONNECT_FAILED: 'ما نجّمتش نفتح الصوت المباشر توّة.',
      LIVE_UPSTREAM_ERROR: 'صار خلل مؤقت في خدمة الصوت المباشر.',
      connection_lost: 'انقطع الاتصال الصوتي. عاود شغّل ولا كمّل بالكتابة.',
    },
  },
};

export const HayaLivePanel: React.FC<HayaLivePanelProps> = ({
  language,
  chefName,
  liveState,
  isMuted,
  micLevel,
  pace,
  userTranscript,
  hayaTranscript,
  errorMessage,
  supportsWakeWord,
  onStart,
  onStop,
  onToggleMute,
  onInterrupt,
  onQuiet,
  onWake,
  onRepeat,
  onChangePace,
  compact = false,
}) => {
  const c = COPY[language] || COPY.fr;
  const isActive = liveState !== 'off';
  const isListening = liveState === 'listening';
  const isSpeaking = liveState === 'speaking';
  const isThinking = liveState === 'thinking' || liveState === 'connecting' || liveState === 'reconnecting';
  const isStandby = liveState === 'wake_standby';
  const isWake = liveState === 'wake_detected';
  const isLost = liveState === 'connection_lost';

  const orbScale = isListening ? 1 + micLevel * 0.28 : isSpeaking || isWake ? 1.12 : 1;

  const orbColor = isLost
    ? 'bg-[#9C381F]/30 border-[#E7B5A5]'
    : isWake
    ? 'bg-[#DFB968] border-[#FAF7F0] text-[#06291F]'
    : isSpeaking
    ? 'bg-[#DFB968]/25 border-[#DFB968]'
    : isStandby
    ? 'bg-[#06291F] border-[#FAF7F0]/30'
    : isMuted
    ? 'bg-[#06291F] border-[#F5CB5C]/50'
    : 'bg-[#115E46] border-[#DFB968]';

  const stateBadgeColor = isLost
    ? 'text-[#F5CB5C]'
    : isWake || isSpeaking
    ? 'text-[#DFB968]'
    : isStandby
    ? 'text-[#FAF7F0]/75'
    : isMuted
    ? 'text-[#F5CB5C]'
    : 'text-[#9EE6C7]';

  const errText = errorMessage ? c.errors[errorMessage] || errorMessage : null;

  return (
    <div
      className={`rounded-2xl border transition-colors ${
        isActive
          ? 'bg-gradient-to-br from-[#0A3D2E] to-[#06291F] border-[#DFB968]/45 text-[#FAF7F0]'
          : 'bg-[#0A3D2E] border-[#FAF7F0]/15 text-[#FAF7F0]'
      } ${compact ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-3.5'}`}
    >
      {/* Top Status Row */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative flex items-center justify-center shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!isActive || isLost) onStart();
                else if (isStandby) onWake();
                else if (isSpeaking) onInterrupt();
                else onToggleMute();
              }}
              aria-label={c.states[liveState]}
              style={{ transform: `scale(${orbScale})` }}
              className={`w-12 h-12 rounded-full border-2 flex items-center justify-center transition-transform duration-150 ${orbColor} ${
                isListening ? 'ring-4 ring-[#DFB968]/25' : ''
              }`}
            >
              {isThinking ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#DFB968]" />
              ) : isLost ? (
                <WifiOff className="w-5 h-5 text-[#F5CB5C]" />
              ) : isSpeaking ? (
                <Volume2 className="w-5 h-5 text-[#DFB968] animate-pulse" />
              ) : isMuted ? (
                <VolumeX className="w-5 h-5 text-[#F5CB5C]" />
              ) : isStandby ? (
                <MicOff className="w-5 h-5 text-[#FAF7F0]/70" />
              ) : (
                <Radio className="w-5 h-5 text-[#DFB968]" />
              )}
            </button>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display font-bold text-sm text-[#DFB968] truncate">
                {chefName} Live
              </span>
              <span className={`text-xs font-semibold ${stateBadgeColor}`}>
                {c.states[liveState]}
              </span>
            </div>
            {isListening && (
              <div className="mt-1 flex items-center gap-1 h-2" aria-hidden="true">
                {[0.3, 0.7, 1, 0.6, 0.35].map((w, i) => (
                  <span
                    key={i}
                    className="w-1 rounded-full bg-[#DFB968] transition-all duration-75"
                    style={{ height: `${Math.max(3, Math.round(micLevel * w * 10) + 2)}px` }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Primary On/Off Control */}
        {!isActive || isLost ? (
          <button
            type="button"
            onClick={onStart}
            className="min-h-[40px] px-4 rounded-xl bg-[#DFB968] text-[#06291F] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#e8ca85] shrink-0"
          >
            <Mic className="w-4 h-4" />
            <span>{c.startBtn(chefName)}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStop}
            aria-label={c.stopBtn}
            title={c.stopBtn}
            className="min-h-[38px] px-3 rounded-xl bg-[#9C381F]/85 hover:bg-[#9C381F] text-[#FAF7F0] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Power className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{c.stopBtn}</span>
          </button>
        )}
      </div>

      {/* Live Controls while session active */}
      {isActive && !isLost && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#FAF7F0]/10">
          <div className="flex flex-wrap items-center gap-1.5">
            {isStandby ? (
              <button
                type="button"
                onClick={onWake}
                className="min-h-[34px] px-3 rounded-lg bg-[#DFB968] text-[#06291F] text-xs font-bold inline-flex items-center gap-1"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{c.wakeBtn(chefName)}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onQuiet}
                className="min-h-[34px] px-3 rounded-lg bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 text-xs font-semibold inline-flex items-center gap-1"
              >
                <PauseCircle className="w-3.5 h-3.5 text-[#DFB968]" />
                <span>{c.quietBtn}</span>
              </button>
            )}

            {isSpeaking && (
              <button
                type="button"
                onClick={onInterrupt}
                className="min-h-[34px] px-3 rounded-lg bg-[#9C381F] text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>{c.stopSpeakingBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 text-xs inline-flex items-center gap-1"
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5 text-[#F5CB5C]" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{isMuted ? c.unmuteBtn : c.muteBtn}</span>
            </button>

            <button
              type="button"
              onClick={onRepeat}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 text-xs inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{c.repeatBtn}</span>
            </button>
          </div>

          {/* Speaking Pace Selector */}
          <div className="flex items-center gap-1 bg-[#06291F]/70 rounded-lg p-0.5">
            {(['slow', 'normal', 'fast'] as HayaSpeakingPace[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onChangePace(p)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  pace === p ? 'bg-[#DFB968] text-[#06291F]' : 'text-[#FAF7F0]/75 hover:text-white'
                }`}
              >
                {p === 'slow' ? c.paceSlow : p === 'fast' ? c.paceFast : c.paceNormal}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Live Transcripts */}
      {(userTranscript || hayaTranscript) && isActive && (
        <div className="space-y-1.5 text-xs bg-[#06291F]/75 rounded-xl p-3 border border-[#FAF7F0]/10">
          {userTranscript && (
            <p className="text-[#FAF7F0]/80">
              <strong className="text-[#9EE6C7]">{c.youLabel}: </strong>
              {userTranscript}
            </p>
          )}
          {hayaTranscript && (
            <p className="text-[#FAF7F0] leading-relaxed">
              <strong className="text-[#DFB968]">{chefName}: </strong>
              {hayaTranscript}
            </p>
          )}
        </div>
      )}

      {errText && (
        <div role="alert" className="rounded-xl bg-[#9C381F]/25 border border-[#E7B5A5]/40 px-3 py-2 text-xs text-[#F5CB5C]">
          {errText}
        </div>
      )}

      {isActive && !supportsWakeWord && (
        <p className="text-[11px] text-[#F5CB5C]/90 leading-snug">{c.noWakeSupport}</p>
      )}

      <p className="text-[10px] text-[#FAF7F0]/55 leading-snug">{c.privacyNote}</p>
    </div>
  );
};
