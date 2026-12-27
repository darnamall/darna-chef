import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { Language } from '../types';

export type VoiceLangMode = 'auto' | 'tn' | 'fr' | 'en';
export type VoiceState = 'idle' | 'listening' | 'transcribing' | 'speaking';
export type VoiceErrorCode =
  | 'mic_denied'
  | 'unsupported'
  | 'no_speech'
  | 'network'
  | 'tts_failed'
  | 'transcribe_failed';

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: {
    resultIndex: number;
    results: ArrayLike<{
      isFinal: boolean;
      0: { transcript: string };
    }>;
  }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function pickBestFemaleVoice(targetLang: Language): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const langPrefixes =
    targetLang === 'tn'
      ? ['ar-tn', 'ar-dz', 'ar-ma', 'ar-eg', 'ar-sa', 'ar']
      : targetLang === 'fr'
      ? ['fr-fr', 'fr-ca', 'fr-be', 'fr']
      : ['en-us', 'en-gb', 'en'];

  const femaleHints = /female|femme|amélie|amelie|audrey|aurelie|celine|claire|denise|elise|hortense|julie|lea|léa|marie|salma|hoda|laila|zaynab|fatima|samira|samantha|karen|moira|tessa|victoria|zira|aria|jenny|sonia|libby|google français|google uk english female/i;

  for (const prefix of langPrefixes) {
    const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
    const femaleMatch = langVoices.find((v) => femaleHints.test(v.name));
    if (femaleMatch) return femaleMatch;
    if (langVoices.length > 0) return langVoices[0];
  }
  return voices[0] || null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio.'));
    reader.readAsDataURL(blob);
  });
}

function mapLangToBcp47(lang: Language): string {
  if (lang === 'fr') return 'fr-FR';
  if (lang === 'en') return 'en-US';
  return 'ar-TN';
}

const MUTE_STORAGE_KEY = 'darna_chef_v1_voice_muted';

export interface UseHayaVoiceOptions {
  language: Language;
  onFinalTranscript?: (transcript: string) => void;
}

export function useHayaVoice({ language, onFinalTranscript }: UseHayaVoiceOptions) {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [voiceLangMode, setVoiceLangMode] = useState<VoiceLangMode>('auto');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lastSpokenText, setLastSpokenText] = useState('');
  const [lastSpokenLang, setLastSpokenLang] = useState<Language>(language);
  const [activeTtsProvider, setActiveTtsProvider] = useState<'gemini' | 'browser' | 'none'>('none');
  const [voiceError, setVoiceError] = useState<VoiceErrorCode | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  const transcriptAccumulatorRef = useRef('');

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  // Persist mute preference
  useEffect(() => {
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(isMuted));
    } catch {
      // ignore storage errors
    }
  }, [isMuted]);

  const supportsWebSpeech = typeof window !== 'undefined' && Boolean(getSpeechRecognitionCtor());
  const supportsRecorder =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';
  const supportsBrowserTts = typeof window !== 'undefined' && 'speechSynthesis' in window;

  // Clean up any active media stream tracks
  const releaseMediaStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  // Stop any playing speech immediately (barge-in / interrupt support)
  const stopSpeaking = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setActiveTtsProvider('none');
    setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, []);

  // Stop listening cleanly
  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        releaseMediaStream();
      }
    } else {
      releaseMediaStream();
      setVoiceState((prev) => (prev === 'listening' ? 'idle' : prev));
    }
  }, [releaseMediaStream]);

  // Browser speechSynthesis fallback (female voice selection)
  const speakWithBrowserFallback = useCallback(
    (text: string, targetLang: Language): Promise<boolean> => {
      return new Promise((resolve) => {
        if (!supportsBrowserTts) {
          resolve(false);
          return;
        }
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = mapLangToBcp47(targetLang);
          utterance.rate = 0.96;
          utterance.pitch = 1.06;
          const voice = pickBestFemaleVoice(targetLang);
          if (voice) utterance.voice = voice;

          utterance.onstart = () => {
            setActiveTtsProvider('browser');
            setVoiceState('speaking');
          };
          utterance.onend = () => {
            setActiveTtsProvider('none');
            setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev));
            resolve(true);
          };
          utterance.onerror = () => {
            setActiveTtsProvider('none');
            setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev));
            resolve(false);
          };

          window.speechSynthesis.speak(utterance);
        } catch {
          resolve(false);
        }
      });
    },
    [supportsBrowserTts]
  );

  // Speak text aloud using Gemini female voice ('Kore') with graceful browser fallback
  const speak = useCallback(
    async (rawText: string, overrideLang?: Language, forceSpeak = false) => {
      const clean = rawText
        .replace(/[*_`#>~]+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!clean) return;

      const targetLang = overrideLang || language;
      setLastSpokenText(clean);
      setLastSpokenLang(targetLang);

      if (isMuted && !forceSpeak) return;

      setVoiceError(null);
      stopSpeaking();

      const controller = new AbortController();
      ttsAbortRef.current = controller;

      try {
        const res = await apiRequest<{
          audioBase64?: string;
          mimeType?: string;
        }>('/api/chef/tts', {
          method: 'POST',
          body: { text: clean.slice(0, 900), language: targetLang },
          timeoutMs: 18000,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (res.audioBase64) {
          const mime = res.mimeType || 'audio/wav';
          const audio = new Audio(`data:${mime};base64,${res.audioBase64}`);
          audioRef.current = audio;

          audio.onplay = () => {
            setActiveTtsProvider('gemini');
            setVoiceState('speaking');
          };
          audio.onended = () => {
            if (audioRef.current === audio) audioRef.current = null;
            setActiveTtsProvider('none');
            setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev));
          };
          audio.onerror = async () => {
            if (audioRef.current === audio) audioRef.current = null;
            const ok = await speakWithBrowserFallback(clean, targetLang);
            if (!ok) setVoiceError('tts_failed');
          };

          await audio.play();
          return;
        }
      } catch {
        if (controller.signal.aborted) return;
        // Fall through cleanly to browser female speechSynthesis
      } finally {
        if (ttsAbortRef.current === controller) {
          ttsAbortRef.current = null;
        }
      }

      const fallbackOk = await speakWithBrowserFallback(clean, targetLang);
      if (!fallbackOk) {
        setVoiceError('tts_failed');
      }
    },
    [isMuted, language, speakWithBrowserFallback, stopSpeaking]
  );

  const repeatLast = useCallback(() => {
    if (!lastSpokenText) return;
    speak(lastSpokenText, lastSpokenLang, true);
  }, [lastSpokenLang, lastSpokenText, speak]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) stopSpeaking();
      return next;
    });
  }, [stopSpeaking]);

  // Fallback audio recording -> backend Gemini 3.5 Transcribe
  const startMediaRecorderListening = useCallback(async () => {
    if (!supportsRecorder) {
      setVoiceError('unsupported');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = chosenType ? new MediaRecorder(stream, { mimeType: chosenType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        releaseMediaStream();
        mediaRecorderRef.current = null;
        const mimeType = recorder.mimeType || chosenType || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        recordedChunksRef.current = [];

        if (blob.size < 400) {
          setVoiceState('idle');
          setVoiceError('no_speech');
          return;
        }

        setVoiceState('transcribing');
        try {
          const base64 = await blobToBase64(blob);
          const result = await apiRequest<{ transcript?: string }>('/api/chef/transcribe', {
            method: 'POST',
            body: {
              audioBase64: base64,
              mimeType,
              language: voiceLangMode,
            },
            timeoutMs: 25000,
          });
          const transcript = (result.transcript || '').trim();
          setVoiceState('idle');
          if (transcript) {
            setInterimTranscript('');
            onFinalRef.current?.(transcript);
          } else {
            setVoiceError('no_speech');
          }
        } catch {
          setVoiceState('idle');
          setVoiceError('transcribe_failed');
        }
      };

      recorder.start();
      setVoiceState('listening');
      setInterimTranscript('');
    } catch (err) {
      releaseMediaStream();
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setVoiceError('mic_denied');
      } else {
        setVoiceError('unsupported');
      }
      setVoiceState('idle');
    }
  }, [releaseMediaStream, supportsRecorder, voiceLangMode]);

  // Start listening (interrupts Haya if speaking — natural barge-in!)
  const startListening = useCallback(async () => {
    setVoiceError(null);
    stopSpeaking();
    setInterimTranscript('');
    transcriptAccumulatorRef.current = '';

    // Pick BCP-47 hint matching user's voice mode or UI language
    const sttLang =
      voiceLangMode === 'auto'
        ? mapLangToBcp47(language)
        : mapLangToBcp47(voiceLangMode);

    // Prefer Gemini server transcription when user explicitly picks Derja AND MediaRecorder is available,
    // OR when Web Speech API is unsupported in the browser.
    const SRCtor = getSpeechRecognitionCtor();
    if (!SRCtor) {
      await startMediaRecorderListening();
      return;
    }

    try {
      const recognition = new SRCtor();
      recognition.lang = sttLang;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;
      recognitionRef.current = recognition;

      recognition.onresult = (event) => {
        let finalText = '';
        let interimText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          const text = item?.[0]?.transcript || '';
          if (item?.isFinal) {
            finalText += text;
          } else {
            interimText += text;
          }
        }
        if (finalText) {
          transcriptAccumulatorRef.current = `${transcriptAccumulatorRef.current} ${finalText}`.trim();
        }
        const liveDisplay = `${transcriptAccumulatorRef.current} ${interimText}`.trim();
        setInterimTranscript(liveDisplay);
      };

      recognition.onerror = (event) => {
        const code = event?.error || '';
        recognitionRef.current = null;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceError('mic_denied');
        } else if (code === 'no-speech') {
          setVoiceError('no_speech');
        } else if (code === 'network') {
          setVoiceError('network');
        } else if (code !== 'aborted') {
          setVoiceError('unsupported');
        }
        setVoiceState('idle');
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        const completed = transcriptAccumulatorRef.current.trim();
        transcriptAccumulatorRef.current = '';
        setVoiceState('idle');
        if (completed) {
          setInterimTranscript('');
          onFinalRef.current?.(completed);
        }
      };

      recognition.start();
      setVoiceState('listening');
    } catch {
      recognitionRef.current = null;
      await startMediaRecorderListening();
    }
  }, [language, startMediaRecorderListening, stopSpeaking, voiceLangMode]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      releaseMediaStream();
      if (ttsAbortRef.current) ttsAbortRef.current.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [releaseMediaStream]);

  // Toggle mic shortcut
  const toggleListening = useCallback(() => {
    if (voiceState === 'listening') {
      stopListening();
    } else if (voiceState !== 'transcribing') {
      startListening();
    }
  }, [startListening, stopListening, voiceState]);

  return {
    voiceState,
    voiceLangMode,
    setVoiceLangMode,
    interimTranscript,
    lastSpokenText,
    activeTtsProvider,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    isMuted,
    toggleMute,
    supportsVoiceInput: supportsWebSpeech || supportsRecorder,
    supportsWebSpeech,
    supportsRecorder,
    supportsVoiceOutput: supportsBrowserTts || true,
    startListening,
    stopListening,
    toggleListening,
    speak,
    stopSpeaking,
    repeatLast,
  };
}
