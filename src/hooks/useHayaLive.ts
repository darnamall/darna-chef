import { useCallback, useEffect, useRef, useState } from 'react';
import { buildWsUrl } from '../lib/api';
import { Language, PantryItem, Unit } from '../types';
import { matchWakeOrControl, playCueTone } from '../lib/wakeWord';

export interface LiveRecipeCatalogSummary {
  id: string;
  title: string;
  cuisine: string;
  servings: number;
  ingredients: Array<{
    normalizedKey: string;
    name: string;
    quantity: number;
    unit: Unit;
  }>;
}

export interface LivePantryReceipt {
  action: string;
  ok: boolean;
  summary: string;
  itemName?: string;
  delta?: number;
  unit?: Unit;
}

export type HayaLiveState =
  | 'off'
  | 'connecting'
  | 'wake_standby'
  | 'wake_detected'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'reconnecting'
  | 'connection_lost';

export type HayaSpeakingPace = 'slow' | 'normal' | 'fast';

export interface HayaLiveRecipeContext {
  title: string;
  servings?: number;
  currentStepNumber?: number;
  totalSteps?: number;
  currentStepText?: string;
  previousSteps?: string[];
  remainingSteps?: string[];
  prepMinutes?: number;
  cookMinutes?: number;
  ingredients?: string[];
  tips?: string[];
}

export interface HayaLiveProfileContext {
  userName?: string;
  householdSize?: number;
  goal?: string;
  dietaryPreferences?: string[];
  allergies?: string[];
  city?: string;
  pantrySummary?: string[];
}

export interface HayaLiveToolAction {
  name: string;
  args: Record<string, unknown>;
}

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

// Convert Float32 PCM (-1..1) to Int16 little-endian base64 (for 16kHz input stream)
function float32ToPcm16Base64(samples: Float32Array): string {
  const buf = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// Decode Int16 little-endian base64 PCM chunk (24kHz model output) into Float32Array
function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return out;
}

// Downsample arbitrary mic sampleRate (e.g., 44.1kHz or 48kHz on iOS/macOS) cleanly to 16kHz
function downsampleTo16k(input: Float32Array, inputRate: number): Float32Array {
  if (inputRate === 16000) return input;
  const ratio = inputRate / 16000;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      sum += input[i];
      count++;
    }
    result[offsetResult] = count > 0 ? sum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function mapLangToBcp47(lang: Language): string {
  if (lang === 'fr') return 'fr-FR';
  if (lang === 'en') return 'en-US';
  return 'ar-TN';
}

export interface UseHayaLiveOptions {
  language: Language;
  chefName: string;
  profileContext?: HayaLiveProfileContext;
  activeRecipe?: HayaLiveRecipeContext | null;
  recipeCatalog?: LiveRecipeCatalogSummary[];
  getAuthToken?: () => Promise<string | null>;
  onToolAction?: (action: HayaLiveToolAction) => void;
  onPantryUpdated?: (pantry: PantryItem[], receipt?: LivePantryReceipt) => void;
}

export function useHayaLive({
  language,
  chefName,
  profileContext,
  activeRecipe,
  recipeCatalog,
  getAuthToken,
  onToolAction,
  onPantryUpdated,
}: UseHayaLiveOptions) {
  const [liveState, setLiveState] = useState<HayaLiveState>('off');
  const [pace, setPace] = useState<HayaSpeakingPace>('normal');
  const [isMuted, setIsMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [userTranscript, setUserTranscript] = useState('');
  const [hayaTranscript, setHayaTranscript] = useState('');
  const [lastHayaTurn, setLastHayaTurn] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [wakeStandbyEnabled, setWakeStandbyEnabled] = useState(false);

  // Refs prevent stale closures inside AudioWorklet / ScriptProcessor / WebSocket / SpeechRecognition callbacks
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const nextStartTimeRef = useRef(0);
  const wakeRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const userStoppedRef = useRef(false);
  const liveStateRef = useRef<HayaLiveState>('off');
  const isMutedRef = useRef(false);
  const wakeStandbyRef = useRef(false);
  const paceRef = useRef<HayaSpeakingPace>('normal');
  const langRef = useRef(language);
  const chefNameRef = useRef(chefName);
  const profileRef = useRef(profileContext);
  const recipeRef = useRef(activeRecipe);
  const onToolActionRef = useRef(onToolAction);
  const onPantryUpdatedRef = useRef(onPantryUpdated);
  const getAuthTokenRef = useRef(getAuthToken);
  const recipeCatalogRef = useRef(recipeCatalog);
  const hayaAccumRef = useRef('');
  const lastLevelEmitRef = useRef(0);
  const contextSignatureRef = useRef('');
  const hasPlayedAudioRef = useRef(false);

  liveStateRef.current = liveState;
  isMutedRef.current = isMuted;
  wakeStandbyRef.current = wakeStandbyEnabled;
  paceRef.current = pace;
  langRef.current = language;
  chefNameRef.current = chefName;
  profileRef.current = profileContext;
  recipeRef.current = activeRecipe;
  onToolActionRef.current = onToolAction;
  onPantryUpdatedRef.current = onPantryUpdated;
  getAuthTokenRef.current = getAuthToken;
  recipeCatalogRef.current = recipeCatalog;

  const supportsWakeWord = typeof window !== 'undefined' && Boolean(getSpeechRecognitionCtor());
  const supportsMic =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  // Stop all scheduled/playing 24kHz PCM buffers immediately (instant barge-in / quiet mode)
  const stopPlayback = useCallback(() => {
    for (const node of activeSourcesRef.current) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // ignore already stopped
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    hasPlayedAudioRef.current = false;
  }, []);

  // Schedule a 24kHz PCM16 chunk gaplessly onto the dedicated 24kHz AudioContext
  const enqueuePcmChunk = useCallback((base64: string) => {
    if (isMutedRef.current || wakeStandbyRef.current) return;
    try {
      if (!outputCtxRef.current || outputCtxRef.current.state === 'closed') {
        outputCtxRef.current = new AudioContext({ sampleRate: 24000 });
      }
      const ctx = outputCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const samples = pcm16Base64ToFloat32(base64);
      if (!samples.length) return;

      const audioBuffer = ctx.createBuffer(1, samples.length, 24000);
      audioBuffer.getChannelData(0).set(samples);

      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(ctx.destination);

      const now = ctx.currentTime;
      const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
      nextStartTimeRef.current = startAt + audioBuffer.duration;
      activeSourcesRef.current.push(src);
      hasPlayedAudioRef.current = true;
      setLiveState('speaking');

      src.onended = () => {
        activeSourcesRef.current = activeSourcesRef.current.filter((n) => n !== src);
        if (
          activeSourcesRef.current.length === 0 &&
          !userStoppedRef.current &&
          liveStateRef.current === 'speaking'
        ) {
          setLiveState(wakeStandbyRef.current ? 'wake_standby' : isMutedRef.current ? 'muted' : 'listening');
        }
      };
      src.start(startAt);
    } catch {
      // ignore decoding edge cases
    }
  }, []);

  const stopWakeListener = useCallback(() => {
    if (wakeRecRef.current) {
      try {
        wakeRecRef.current.onend = null;
        wakeRecRef.current.abort();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
    }
  }, []);

  // Push mid-session recipe/step/pace/language updates without reconnecting WebSocket
  const pushContextUpdate = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(
        JSON.stringify({
          type: 'context_update',
          language: langRef.current,
          chefName: chefNameRef.current,
          pace: paceRef.current,
          profileContext: profileRef.current,
          activeRecipe: recipeRef.current,
        })
      );
    } catch {
      // ignore
    }
  }, []);

  // Enter quiet wake-word standby (Haya stops speaking immediately and pauses upstream PCM streaming)
  const enterQuietMode = useCallback(
    (playTone = true) => {
      stopPlayback();
      setWakeStandbyEnabled(true);
      wakeStandbyRef.current = true;
      if (playTone) playCueTone('quiet');
      if (liveStateRef.current !== 'off') {
        setLiveState('wake_standby');
      }
    },
    [stopPlayback]
  );

  // Wake Haya back up into active real-time streaming
  const wakeUp = useCallback(
    (trailingPrompt?: string) => {
      playCueTone('wake');
      setWakeStandbyEnabled(false);
      wakeStandbyRef.current = false;
      setIsMuted(false);
      isMutedRef.current = false;
      setLiveState('wake_detected');
      window.setTimeout(() => {
        if (!userStoppedRef.current && !wakeStandbyRef.current && liveStateRef.current === 'wake_detected') {
          setLiveState('listening');
        }
      }, 650);

      if (trailingPrompt && trailingPrompt.trim() && wsRef.current?.readyState === WebSocket.OPEN) {
        setUserTranscript(trailingPrompt.trim());
        wsRef.current.send(JSON.stringify({ type: 'text', text: trailingPrompt.trim() }));
        setLiveState('thinking');
      }
    },
    []
  );

  const changePace = useCallback(
    (nextPace: HayaSpeakingPace) => {
      setPace(nextPace);
      paceRef.current = nextPace;
      pushContextUpdate();
    },
    [pushContextUpdate]
  );

  // Continuous lightweight local wake-word / control-phrase watcher (Web Speech API)
  const startWakeListener = useCallback(() => {
    const SRCtor = getSpeechRecognitionCtor();
    if (!SRCtor || userStoppedRef.current) return;
    stopWakeListener();

    try {
      const rec = new SRCtor();
      rec.lang = mapLangToBcp47(langRef.current);
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      wakeRecRef.current = rec;

      rec.onresult = (event) => {
        let latest = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          latest += ` ${event.results[i]?.[0]?.transcript || ''}`;
        }
        const match = matchWakeOrControl(latest, chefNameRef.current);
        if (match.type === 'quiet' && !wakeStandbyRef.current) {
          enterQuietMode(true);
        } else if (match.type === 'pace') {
          changePace(match.pace);
        } else if (match.type === 'wake' && wakeStandbyRef.current) {
          wakeUp(match.trailingText);
        }
      };

      rec.onerror = (e) => {
        const code = e?.error || '';
        // Ignore harmless no-speech / aborted restarts; do not crash live session
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          stopWakeListener();
        }
      };

      rec.onend = () => {
        if (!userStoppedRef.current && liveStateRef.current !== 'off' && liveStateRef.current !== 'connection_lost') {
          window.setTimeout(() => {
            if (!userStoppedRef.current && liveStateRef.current !== 'off') {
              startWakeListener();
            }
          }, 350);
        }
      };

      rec.start();
    } catch {
      // graceful no-op if browser blocks overlapping SpeechRecognition + getUserMedia
    }
  }, [changePace, enterQuietMode, stopWakeListener, wakeUp]);

  // Tear down audio + WebSocket cleanly
  const stopAudioCapture = useCallback(() => {
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
        processorRef.current.onaudioprocess = null;
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    if (inputCtxRef.current && inputCtxRef.current.state !== 'closed') {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopLive = useCallback(() => {
    userStoppedRef.current = true;
    reconnectAttemptsRef.current = 0;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    stopWakeListener();
    stopPlayback();
    stopAudioCapture();
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setWakeStandbyEnabled(false);
    wakeStandbyRef.current = false;
    setLiveState('off');
  }, [stopAudioCapture, stopPlayback, stopWakeListener]);

  // Start mic capture at 16kHz PCM16 mono with echo cancellation + noise suppression
  const startMicCapture = useCallback(async () => {
    if (!supportsMic) {
      setErrorMessage('mic_unsupported');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      mediaStreamRef.current = stream;

      const ctx = new AudioContext();
      inputCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      sourceNodeRef.current = source;

      // ScriptProcessorNode remains the most compatible PCM16 capture path across Safari/Android/Desktop
      const processor = ctx.createScriptProcessor(2048, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);

        // Compute RMS energy for smooth visual pulsing & local barge-in responsiveness
        let sumSq = 0;
        for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
        const rms = Math.sqrt(sumSq / input.length);
        const now = performance.now();
        if (now - lastLevelEmitRef.current > 75) {
          lastLevelEmitRef.current = now;
          setMicLevel(Math.min(1, rms * 6));
        }

        // Only stream raw PCM to Gemini Live when NOT muted and NOT in wake-word standby
        // (protects privacy, saves quota, avoids background chatter triggering Haya!)
        if (
          isMutedRef.current ||
          wakeStandbyRef.current ||
          !wsRef.current ||
          wsRef.current.readyState !== WebSocket.OPEN
        ) {
          return;
        }

        const pcm16k = downsampleTo16k(input, ctx.sampleRate);
        const base64 = float32ToPcm16Base64(pcm16k);
        try {
          wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
        } catch {
          // ignore closing socket
        }
      };

      // Route through a muted gain node so mic audio never echoes into the kitchen speaker
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);
      return true;
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      setErrorMessage(
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'mic_denied'
          : 'mic_failed'
      );
      return false;
    }
  }, [supportsMic]);

  // Connect WebSocket to /api/chef/live and kick off Gemini Live session
  const connectWebSocket = useCallback(
    (isReconnect = false) => {
      if (userStoppedRef.current) return;
      setLiveState(isReconnect ? 'reconnecting' : 'connecting');
      setErrorMessage(null);

      const url = buildWsUrl('/api/chef/live');
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        void (async () => {
          let authToken: string | null = null;
          try {
            authToken = getAuthTokenRef.current ? await getAuthTokenRef.current() : null;
          } catch {
            authToken = null;
          }
          if (ws.readyState !== WebSocket.OPEN) return;
          ws.send(
            JSON.stringify({
              type: 'start',
              language: langRef.current,
              chefName: chefNameRef.current,
              pace: paceRef.current,
              authToken: authToken || undefined,
              profileContext: profileRef.current,
              activeRecipe: recipeRef.current,
              recipeCatalog: recipeCatalogRef.current,
            })
          );
        })();
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(msg.type || '');

        if (type === 'ready') {
          reconnectAttemptsRef.current = 0;
          setErrorMessage(null);
          setLiveState(wakeStandbyRef.current ? 'wake_standby' : isMutedRef.current ? 'muted' : 'listening');
          if (supportsWakeWord) {
            startWakeListener();
          }
          return;
        }

        if (type === 'input_transcript' && typeof msg.text === 'string') {
          const text = msg.text;
          setUserTranscript(text);
          // Fast client-side check for quiet/pace phrases caught by Gemini Live transcription
          const ctrl = matchWakeOrControl(text, chefNameRef.current);
          if (ctrl.type === 'quiet') {
            enterQuietMode(true);
            return;
          }
          if (ctrl.type === 'pace') {
            changePace(ctrl.pace);
          }
          if (!wakeStandbyRef.current && !hasPlayedAudioRef.current) {
            setLiveState('thinking');
          }
          return;
        }

        if (type === 'output_transcript' && typeof msg.text === 'string') {
          hayaAccumRef.current = `${hayaAccumRef.current}${msg.text}`;
          setHayaTranscript(hayaAccumRef.current.trim());
          return;
        }

        if (type === 'audio' && typeof msg.data === 'string') {
          enqueuePcmChunk(msg.data);
          return;
        }

        if (type === 'interrupted') {
          stopPlayback();
          hayaAccumRef.current = '';
          setLiveState(wakeStandbyRef.current ? 'wake_standby' : isMutedRef.current ? 'muted' : 'listening');
          return;
        }

        if (type === 'turn_complete') {
          if (hayaAccumRef.current.trim()) {
            setLastHayaTurn(hayaAccumRef.current.trim());
          }
          hayaAccumRef.current = '';
          if (activeSourcesRef.current.length === 0 && !userStoppedRef.current) {
            setLiveState(wakeStandbyRef.current ? 'wake_standby' : isMutedRef.current ? 'muted' : 'listening');
          }
          return;
        }

        if (type === 'tool_action' && typeof msg.name === 'string') {
          const name = msg.name;
          const args = (msg.args && typeof msg.args === 'object' ? msg.args : {}) as Record<string, unknown>;
          if (name === 'enterQuietMode') {
            enterQuietMode(true);
            return;
          }
          onToolActionRef.current?.({ name, args });
          return;
        }

        if (type === 'pantry_updated' && Array.isArray(msg.pantry)) {
          const receipt =
            msg.receipt && typeof msg.receipt === 'object'
              ? (msg.receipt as LivePantryReceipt)
              : undefined;
          onPantryUpdatedRef.current?.(msg.pantry as PantryItem[], receipt);
          return;
        }

        if (type === 'closed') {
          const reason = typeof msg.reason === 'string' ? msg.reason : '';
          if (reason === 'idle_timeout' || reason === 'client_stopped') {
            userStoppedRef.current = true;
            stopPlayback();
            stopWakeListener();
            stopAudioCapture();
            setLiveState('off');
          }
          return;
        }

        if (type === 'error') {
          const code = typeof msg.code === 'string' ? msg.code : 'live_error';
          setErrorMessage(code);
          if (code === 'GEMINI_NOT_CONFIGURED' || code === 'LIVE_CONNECT_FAILED') {
            userStoppedRef.current = true;
            stopPlayback();
            stopWakeListener();
            stopAudioCapture();
            setLiveState('connection_lost');
          }
        }
      };

      ws.onerror = () => {
        // handled cleanly by onclose
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (userStoppedRef.current) return;

        stopPlayback();
        stopWakeListener();

        if (reconnectAttemptsRef.current < 3) {
          reconnectAttemptsRef.current += 1;
          const delayMs = 900 * Math.pow(2, reconnectAttemptsRef.current - 1);
          setLiveState('reconnecting');
          reconnectTimerRef.current = window.setTimeout(() => {
            connectWebSocket(true);
          }, delayMs);
        } else {
          stopAudioCapture();
          setLiveState('connection_lost');
          setErrorMessage((prev) => prev || 'connection_lost');
        }
      };
    },
    [changePace, enqueuePcmChunk, enterQuietMode, startWakeListener, stopAudioCapture, stopPlayback, stopWakeListener, supportsWakeWord]
  );

  // Public entry point: requires explicit user click so browser grants mic cleanly
  const startLive = useCallback(async () => {
    userStoppedRef.current = false;
    reconnectAttemptsRef.current = 0;
    setErrorMessage(null);
    setUserTranscript('');
    setHayaTranscript('');
    hayaAccumRef.current = '';
    setWakeStandbyEnabled(false);
    wakeStandbyRef.current = false;

    // Pre-warm output 24kHz AudioContext directly inside user gesture for mobile autoplay compliance
    try {
      if (!outputCtxRef.current || outputCtxRef.current.state === 'closed') {
        outputCtxRef.current = new AudioContext({ sampleRate: 24000 });
      }
      if (outputCtxRef.current.state === 'suspended') {
        void outputCtxRef.current.resume().catch(() => {});
      }
    } catch {
      // ignore
    }

    const micOk = await startMicCapture();
    if (!micOk) {
      setLiveState('off');
      return;
    }

    playCueTone('wake');
    connectWebSocket(false);
  }, [connectWebSocket, startMicCapture]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (next) {
        stopPlayback();
        if (liveStateRef.current !== 'off') setLiveState('muted');
      } else if (liveStateRef.current !== 'off') {
        setLiveState(wakeStandbyRef.current ? 'wake_standby' : 'listening');
      }
      return next;
    });
  }, [stopPlayback]);

  // Send a typed message directly into the live session so Haya keeps seamless shared context
  const sendTextToLive = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return false;
    stopPlayback();
    if (wakeStandbyRef.current) {
      setWakeStandbyEnabled(false);
      wakeStandbyRef.current = false;
    }
    setUserTranscript(clean);
    hayaAccumRef.current = '';
    setLiveState('thinking');
    wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
    return true;
  }, [stopPlayback]);

  const repeatLast = useCallback(() => {
    if (!lastHayaTurn) return;
    sendTextToLive(`Please repeat briefly what you just said: "${lastHayaTurn.slice(0, 260)}"`);
  }, [lastHayaTurn, sendTextToLive]);

  // Automatically sync active recipe step / language / pace mid-session with ZERO reconnect
  useEffect(() => {
    const sig = JSON.stringify({
      l: language,
      c: chefName,
      p: pace,
      r: activeRecipe?.title,
      s: activeRecipe?.currentStepNumber,
    });
    if (sig === contextSignatureRef.current) return;
    contextSignatureRef.current = sig;
    if (liveState !== 'off' && liveState !== 'connection_lost') {
      pushContextUpdate();
    }
  }, [activeRecipe?.currentStepNumber, activeRecipe?.title, chefName, language, liveState, pace, pushContextUpdate]);

  // Guaranteed cleanup on unmount
  useEffect(() => {
    return () => {
      userStoppedRef.current = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      stopWakeListener();
      stopPlayback();
      stopAudioCapture();
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
      if (outputCtxRef.current && outputCtxRef.current.state !== 'closed') {
        void outputCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopAudioCapture, stopPlayback, stopWakeListener]);

  return {
    liveState,
    isActive: liveState !== 'off',
    isMuted,
    micLevel,
    pace,
    changePace,
    wakeStandbyEnabled,
    userTranscript,
    hayaTranscript,
    lastHayaTurn,
    errorMessage,
    supportsMic,
    supportsWakeWord,
    startLive,
    stopLive,
    toggleMute,
    interrupt: stopPlayback,
    enterQuietMode,
    wakeUp,
    sendTextToLive,
    repeatLast,
  };
}
