import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { encodeMonoWav } from '../utils/wavEncoder';
import { computeTurnSpeechMetrics, type SpeechTurnMetrics } from '../utils/voiceMetrics';

export type VoiceEngineState = 'idle' | 'speaking' | 'listening' | 'processing';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface UseVoiceEngineOptions {
  pauseThresholdMs?: number;
  saveRawAudio?: boolean;
  onAutoSubmit?: (transcript: string, metrics: SpeechTurnMetrics, hasAudio: boolean) => void;
  onNoSpeech?: () => void;
}

const DEFAULT_WAVEFORM = Array.from({ length: 18 }, () => 0.12);

const MALE_VOICE_PATTERN =
  /\b(david|mark|richard|george|guy|ryan|christopher|eric|roger|steffan|andrew|brian|tony|jason|davis|brandon|daniel|alex|fred|bruce|ralph|albert|aaron|arthur|oliver|thomas|paul|james|john|william|ravi|prabhat|liam|connor|mitchell|wayne|sean|sam|rishi|reed|eddy|grandpa|junior|rocko|adam|ben|charlie|harry|jack|jacob|leo|lucas|max|noah|oscar|owen|peter|robert|simon|stephen|tim|victor|male)\b/i;

const SPECIFIC_FEMALE_VOICE_PATTERNS = [
  /microsoft aria/i,
  /microsoft jenny/i,
  /google uk english female/i,
  /google us english/i,
  /microsoft zira/i,
  /microsoft sonia/i,
  /microsoft libby/i,
  /microsoft natasha/i,
  /\bsamantha\b/i,
  /\bkaren\b/i,
  /\bvictoria\b/i,
  /\bserena\b/i,
  /\bmoira\b/i,
  /\btessa\b/i,
  /\bfiona\b/i,
  /\bhazel\b/i,
  /\bsusan\b/i,
  /\bava\b/i,
  /\bemma\b/i,
  /\bfemale\b/i,
];

function pickFemaleVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const nonMale = voices.filter((v) => !MALE_VOICE_PATTERN.test(v.name));
  const enNonMale = nonMale.filter((v) => v.lang.toLowerCase().startsWith('en'));

  for (const pattern of SPECIFIC_FEMALE_VOICE_PATTERNS) {
    const match = enNonMale.find((v) => pattern.test(v.name));
    if (match) return match;
  }

  for (const pattern of SPECIFIC_FEMALE_VOICE_PATTERNS) {
    const match = nonMale.find((v) => pattern.test(v.name));
    if (match) return match;
  }

  return null;
}

export function useVoiceEngine(options: UseVoiceEngineOptions = {}) {
  const pauseThresholdMs = options.pauseThresholdMs ?? 1800;

  const [engineState, setEngineState] = useState<VoiceEngineState>('idle');
  const [isPaused, setIsPaused] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [waveform, setWaveform] = useState<number[]>(DEFAULT_WAVEFORM);
  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [voiceError, setVoiceError] = useState('');
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);

  const onAutoSubmitRef = useRef(options.onAutoSubmit);
  const onNoSpeechRef = useRef(options.onNoSpeech);
  const saveRawAudioRef = useRef(Boolean(options.saveRawAudio));
  useEffect(() => {
    onAutoSubmitRef.current = options.onAutoSubmit;
    onNoSpeechRef.current = options.onNoSpeech;
    saveRawAudioRef.current = Boolean(options.saveRawAudio);
  }, [options.onAutoSubmit, options.onNoSpeech, options.saveRawAudio]);

  // Live capture refs
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const recognitionRestartTimerRef = useRef<number | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Timing & speech metrics refs
  const turnStartMsRef = useRef<number>(0);
  const lastVoiceMsRef = useRef<number>(0);
  const silenceStartMsRef = useRef<number | null>(null);
  const pauseDurationsRef = useRef<number[]>([]);
  const rmsSamplesRef = useRef<number[]>([]);
  const finalTranscriptRef = useRef('');
  const interimTranscriptRef = useRef('');
  const listeningActiveRef = useRef(false);
  const pausedRef = useRef(false);
  const autoSubmittedRef = useRef(false);
  const noSpeechWarnedRef = useRef(false);
  const speechRecognitionGotTextRef = useRef(false);
  const lastSpeechResultMsRef = useRef<number>(0);
  const speechDisabledRef = useRef(false);
  const hadVoiceActivityRef = useRef(false);
  const activeSpeechIdRef = useRef(0);
  const inFlightTranscribeRef = useRef<Promise<string> | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const pcmSampleRateRef = useRef<number>(48000);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const whisperTimerRef = useRef<number | null>(null);

  const getSpeechRecognitionCtor = (): SpeechRecognitionCtor | null => {
    if (typeof window === 'undefined') return null;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
  };

  useEffect(() => {
    setSpeechSupported(Boolean(getSpeechRecognitionCtor()));

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const syncVoices = () => {
        const list = window.speechSynthesis.getVoices();
        if (list.length > 0) {
          voicesRef.current = list;
        }
      };
      syncVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
      };
    }
    return undefined;
  }, []);

  const stopAudioPipeline = useCallback(() => {
    listeningActiveRef.current = false;
    if (whisperTimerRef.current !== null) {
      window.clearInterval(whisperTimerRef.current);
      whisperTimerRef.current = null;
    }
    if (recognitionRestartTimerRef.current !== null) {
      window.clearTimeout(recognitionRestartTimerRef.current);
      recognitionRestartTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore stop errors on unmounted recognition
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore recorder stop errors
      }
    }
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      sourceNodeRef.current = null;
    }
    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      silentGainRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    analyserRef.current = null;
    setWaveform(DEFAULT_WAVEFORM);
  }, []);

  const unlockAudio = useCallback(() => {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    activeSpeechIdRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }
  }, []);

  const buildCurrentMetrics = useCallback(
    (overrideTranscript?: string): SpeechTurnMetrics => {
      const combined = (
        overrideTranscript ?? `${finalTranscriptRef.current} ${interimTranscriptRef.current}`
      ).trim();
      const durationSec = Math.max(1, (Date.now() - turnStartMsRef.current) / 1000);
      return computeTurnSpeechMetrics({
        transcript: combined,
        durationSeconds: durationSec,
        pauseDurationsMs: pauseDurationsRef.current,
        rmsSamples: rmsSamplesRef.current,
      });
    },
    []
  );

  const transcribeRecordedChunks = useCallback(async (forceFinal = false): Promise<string> => {
    if (inFlightTranscribeRef.current) {
      const prev = await inFlightTranscribeRef.current;
      if (!forceFinal) return prev;
    }

    if (pcmChunksRef.current.length === 0) {
      return finalTranscriptRef.current.trim();
    }

    const totalSamples = pcmChunksRef.current.reduce((acc, c) => acc + c.length, 0);
    if (totalSamples < pcmSampleRateRef.current * 0.35) {
      return finalTranscriptRef.current.trim();
    }

    const snapshotChunks = pcmChunksRef.current.slice();
    const sampleRate = pcmSampleRateRef.current || 48000;

    if (!forceFinal && !hadVoiceActivityRef.current) {
      let peak = 0;
      for (let c = 0; c < snapshotChunks.length; c += 1) {
        const chunk = snapshotChunks[c];
        for (let i = 0; i < chunk.length; i += 16) {
          const abs = Math.abs(chunk[i]);
          if (abs > peak) peak = abs;
        }
      }
      if (peak < 0.008) {
        return finalTranscriptRef.current.trim();
      }
    }

    const run = (async () => {
      try {
        const blob = encodeMonoWav(snapshotChunks, sampleRate, 16000);
        if (blob.size < 512) return finalTranscriptRef.current.trim();

        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === 'string' ? resolve(reader.result) : reject();
          reader.onerror = () => reject();
          reader.readAsDataURL(blob);
        });

        const res = await apiRequest<{ success: boolean; transcript: string }>(
          '/voice-interview/transcribe',
          {
            method: 'POST',
            body: JSON.stringify({
              audio_base64: base64,
              mime_type: 'audio/wav',
            }),
          }
        );

        const clean = (res.transcript ?? '').trim();
        const isSilenceHallucination =
          audioCtxRef.current?.state === 'running' &&
          !hadVoiceActivityRef.current &&
          /^(thank you\.?|thanks\.?|thanks for watching\.?|you)$/i.test(clean);

        if (
          clean &&
          !isSilenceHallucination &&
          (!speechRecognitionGotTextRef.current ||
            clean.length > finalTranscriptRef.current.length)
        ) {
          if (clean !== finalTranscriptRef.current) {
            finalTranscriptRef.current = clean;
            setFinalTranscript(clean);
            lastVoiceMsRef.current = Date.now();
            lastSpeechResultMsRef.current = Date.now();
            silenceStartMsRef.current = null;
          }
          setVoiceError('');
        }
        return (!isSilenceHallucination ? clean : '') || finalTranscriptRef.current.trim();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Voice transcription failed.';
        if (forceFinal || speechDisabledRef.current) {
          setVoiceError(`${msg} You can retry or type your answer below.`);
        }
        return finalTranscriptRef.current.trim();
      } finally {
        inFlightTranscribeRef.current = null;
      }
    })();

    inFlightTranscribeRef.current = run;
    return run;
  }, []);

  const resetTranscript = useCallback(() => {
    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    pauseDurationsRef.current = [];
    rmsSamplesRef.current = [];
    silenceStartMsRef.current = null;
    autoSubmittedRef.current = false;
    noSpeechWarnedRef.current = false;
    speechRecognitionGotTextRef.current = false;
    lastSpeechResultMsRef.current = 0;
    speechDisabledRef.current = false;
    hadVoiceActivityRef.current = false;
    pcmChunksRef.current = [];
    audioChunksRef.current = [];
    setFinalTranscript('');
    setInterimTranscript('');
  }, []);

  const startListening = useCallback(async () => {
    stopSpeaking();
    stopAudioPipeline();
    setVoiceError('');
    setIsPaused(false);
    pausedRef.current = false;
    autoSubmittedRef.current = false;
    noSpeechWarnedRef.current = false;
    speechRecognitionGotTextRef.current = false;
    lastSpeechResultMsRef.current = Date.now();
    speechDisabledRef.current = false;
    hadVoiceActivityRef.current = false;
    pcmChunksRef.current = [];
    audioChunksRef.current = [];
    turnStartMsRef.current = Date.now();
    lastVoiceMsRef.current = Date.now();
    silenceStartMsRef.current = null;
    pauseDurationsRef.current = [];
    rmsSamplesRef.current = [];

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicPermission('denied');
      setVoiceError(
        'Microphone API is unavailable in this browser context. You can type your response below.'
      );
      setEngineState('idle');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      setMicPermission('granted');

      // Optional local audio playback recording (only when user explicitly opted in)
      if (saveRawAudioRef.current && typeof MediaRecorder !== 'undefined') {
        try {
          audioChunksRef.current = [];
          const recorder = new MediaRecorder(stream);
          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
          };
          recorder.onstop = () => {
            if (audioChunksRef.current.length > 0) {
              const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
              const url = URL.createObjectURL(blob);
              setRecordedAudioUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return url;
              });
            }
          };
          recorder.start();
          mediaRecorderRef.current = recorder;
        } catch {
          // Optional local recording failed silently
        }
      }

      // Web Audio Analyser + 16kHz PCM WAV capture for reliable Whisper transcription
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      pcmSampleRateRef.current = ctx.sampleRate || 48000;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;

      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (ev) => {
        if (!listeningActiveRef.current || pausedRef.current) return;
        const input = ev.inputBuffer.getChannelData(0);
        if (input && input.length > 0) {
          pcmChunksRef.current.push(new Float32Array(input));
        }
      };

      source.connect(analyser);
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      sourceNodeRef.current = source;
      analyserRef.current = analyser;
      processorRef.current = processor;
      silentGainRef.current = silentGain;

      listeningActiveRef.current = true;
      setEngineState('listening');

      // Web Speech Recognition with clean restart handling
      const Ctor = getSpeechRecognitionCtor();
      if (Ctor) {
        setSpeechSupported(true);

        const launchRecognition = () => {
          if (!listeningActiveRef.current || pausedRef.current || autoSubmittedRef.current) {
            return;
          }
          if (recognitionRef.current) {
            try {
              recognitionRef.current.onresult = null;
              recognitionRef.current.onerror = null;
              recognitionRef.current.onend = null;
              recognitionRef.current.abort();
            } catch {
              // Ignore cleanup errors
            }
            recognitionRef.current = null;
          }

          const rec = new Ctor();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = 'en-US';

          rec.onresult = (event: SpeechRecognitionEventLike) => {
            let addedFinal = '';
            let nextInterim = '';
            for (let i = event.resultIndex; i < event.results.length; i += 1) {
              const res = event.results[i];
              const piece = res[0]?.transcript ?? '';
              if (res.isFinal) {
                addedFinal += `${piece} `;
              } else {
                nextInterim += piece;
              }
            }
            if (addedFinal.trim()) {
              speechRecognitionGotTextRef.current = true;
              hadVoiceActivityRef.current = true;
              const updatedFinal = `${finalTranscriptRef.current} ${addedFinal}`.trim();
              finalTranscriptRef.current = updatedFinal;
              setFinalTranscript(updatedFinal);
              lastVoiceMsRef.current = Date.now();
              lastSpeechResultMsRef.current = Date.now();
              silenceStartMsRef.current = null;
            }
            interimTranscriptRef.current = nextInterim.trim();
            setInterimTranscript(interimTranscriptRef.current);
            if (nextInterim.trim()) {
              speechRecognitionGotTextRef.current = true;
              hadVoiceActivityRef.current = true;
              lastVoiceMsRef.current = Date.now();
              lastSpeechResultMsRef.current = Date.now();
              silenceStartMsRef.current = null;
            }
          };

          rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
            if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
              speechDisabledRef.current = true;
              if (ev.error === 'not-allowed') {
                setMicPermission('denied');
                setVoiceError(
                  'Microphone permission was blocked. Please allow microphone access or type your answer below.'
                );
                stopAudioPipeline();
                setEngineState('idle');
              }
            } else if (
              ev.error === 'network' ||
              ev.error === 'audio-capture' ||
              ev.error === 'language-not-supported'
            ) {
              // Browser SpeechRecognition service is unavailable; switch seamlessly to Groq Whisper mic transcription
              speechDisabledRef.current = true;
              try {
                rec.abort();
              } catch {
                // Ignore abort errors
              }
            } else if (ev.error === 'no-speech') {
              if (
                !finalTranscriptRef.current &&
                !hadVoiceActivityRef.current &&
                !noSpeechWarnedRef.current &&
                audioChunksRef.current.length === 0
              ) {
                noSpeechWarnedRef.current = true;
                setVoiceError("I didn't catch that, please repeat.");
                onNoSpeechRef.current?.();
              }
            }
          };

          rec.onend = () => {
            if (interimTranscriptRef.current.trim()) {
              const merged = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
              finalTranscriptRef.current = merged;
              setFinalTranscript(merged);
              interimTranscriptRef.current = '';
              setInterimTranscript('');
            }
            if (
              listeningActiveRef.current &&
              !pausedRef.current &&
              !autoSubmittedRef.current &&
              !speechDisabledRef.current
            ) {
              if (recognitionRestartTimerRef.current !== null) {
                window.clearTimeout(recognitionRestartTimerRef.current);
              }
              recognitionRestartTimerRef.current = window.setTimeout(() => {
                recognitionRestartTimerRef.current = null;
                launchRecognition();
              }, 120);
            }
          };

          recognitionRef.current = rec;
          try {
            rec.start();
          } catch {
            // Retry shortly if browser is still releasing previous session
            recognitionRestartTimerRef.current = window.setTimeout(() => {
              recognitionRestartTimerRef.current = null;
              if (listeningActiveRef.current && !pausedRef.current && !autoSubmittedRef.current) {
                try {
                  rec.start();
                } catch {
                  // Ignore if still unable to start
                }
              }
            }, 180);
          }
        };

        launchRecognition();
      } else {
        setSpeechSupported(false);
      }

      // Live Groq Whisper polling fallback when browser SpeechRecognition produces no text or stalls
      if (whisperTimerRef.current !== null) {
        window.clearInterval(whisperTimerRef.current);
      }
      whisperTimerRef.current = window.setInterval(() => {
        const speechStalled =
          hadVoiceActivityRef.current &&
          Date.now() - lastSpeechResultMsRef.current > 3500;
        if (
          listeningActiveRef.current &&
          !pausedRef.current &&
          !autoSubmittedRef.current &&
          pcmChunksRef.current.length > 0 &&
          (!speechRecognitionGotTextRef.current || speechDisabledRef.current || speechStalled)
        ) {
          void transcribeRecordedChunks();
        }
      }, 1500);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const timeArray = new Uint8Array(analyser.fftSize);
      const tick = () => {
        if (!listeningActiveRef.current || !analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        analyserRef.current.getByteTimeDomainData(timeArray);

        // Compute true time-domain RMS for reliable quiet-mic speech detection
        let sqSum = 0;
        for (let i = 0; i < timeArray.length; i += 1) {
          const centered = (timeArray[i] - 128) / 128;
          sqSum += centered * centered;
        }
        const timeRms = Math.sqrt(sqSum / timeArray.length);

        // Compute 18 smooth waveform bars + freq proxy
        const bars: number[] = [];
        let sum = 0;
        const stride = Math.max(1, Math.floor(dataArray.length / 18));
        for (let i = 0; i < 18; i += 1) {
          const val = (dataArray[Math.min(dataArray.length - 1, i * stride)] ?? 0) / 255;
          bars.push(Math.max(0.1, Number(val.toFixed(2))));
          sum += val;
        }
        setWaveform(bars);

        const avgAmp = Math.max(sum / 18, timeRms * 1.4);
        rmsSamplesRef.current.push(avgAmp);
        if (rmsSamplesRef.current.length > 250) {
          rmsSamplesRef.current.shift();
        }

        const now = Date.now();
        if (!pausedRef.current) {
          if (avgAmp > 0.007 || timeRms > 0.005) {
            hadVoiceActivityRef.current = true;
            if (silenceStartMsRef.current !== null) {
              const gap = now - silenceStartMsRef.current;
              if (gap >= 500) {
                pauseDurationsRef.current.push(gap);
              }
              silenceStartMsRef.current = null;
            }
            lastVoiceMsRef.current = now;
          } else {
            if (silenceStartMsRef.current === null) {
              silenceStartMsRef.current = now;
            }
            const combinedText =
              `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
            const silentMs = now - lastVoiceMsRef.current;

            if (combinedText.length > 4 && silentMs >= pauseThresholdMs && !autoSubmittedRef.current) {
              autoSubmittedRef.current = true;
              const metrics = buildCurrentMetrics(combinedText);
              const hasAudio = saveRawAudioRef.current;
              stopAudioPipeline();
              setEngineState('processing');
              onAutoSubmitRef.current?.(combinedText, metrics, hasAudio);
              return;
            }

            if (
              !combinedText &&
              hadVoiceActivityRef.current &&
              silentMs >= pauseThresholdMs &&
              !autoSubmittedRef.current
            ) {
              autoSubmittedRef.current = true;
              const hasAudio = saveRawAudioRef.current;
              setEngineState('processing');
              void transcribeRecordedChunks(true).then((whisperText) => {
                if (whisperText.trim()) {
                  stopAudioPipeline();
                  const metrics = buildCurrentMetrics(whisperText);
                  onAutoSubmitRef.current?.(whisperText, metrics, hasAudio);
                } else {
                  autoSubmittedRef.current = false;
                  hadVoiceActivityRef.current = false;
                  lastVoiceMsRef.current = Date.now();
                  silenceStartMsRef.current = null;
                  setVoiceError("I didn't catch that, please repeat or type your answer below.");
                  if (listeningActiveRef.current) {
                    setEngineState('listening');
                    rafRef.current = requestAnimationFrame(tick);
                  } else {
                    setEngineState('idle');
                  }
                }
              });
              return;
            }

            if (!combinedText && now - turnStartMsRef.current > 9000 && !noSpeechWarnedRef.current) {
              noSpeechWarnedRef.current = true;
              setVoiceError("I didn't catch that, please repeat.");
              onNoSpeechRef.current?.();
            }
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/denied|notallowed|permission/i.test(msg)) {
        setMicPermission('denied');
        setVoiceError(
          'Microphone access was blocked. Allow microphone permission in your browser settings or type your answer below.'
        );
      } else {
        setVoiceError(
          'Could not initialize microphone input. You can still type your response below.'
        );
      }
      setEngineState('idle');
      return false;
    }
  }, [buildCurrentMetrics, pauseThresholdMs, stopAudioPipeline, stopSpeaking]);

  const speakText = useCallback(
    (text: string, onDone?: () => void) => {
      stopSpeaking();
      stopAudioPipeline();
      setVoiceError('');
      setEngineState('speaking');

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setEngineState('idle');
        onDone?.();
        return;
      }

      const speechId = activeSpeechIdRef.current;
      let finished = false;
      const finish = () => {
        if (finished || speechId !== activeSpeechIdRef.current) return;
        finished = true;
        setEngineState('idle');
        onDone?.();
      };

      try {
        const speakNow = (availableVoices: SpeechSynthesisVoice[]) => {
          if (finished || speechId !== activeSpeechIdRef.current) return;
          const femaleVoice = pickFemaleVoice(availableVoices);
          if (!femaleVoice) {
            // Keep only specific female voice version; never fall back to a male or unknown default voice
            finish();
            return;
          }
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.rate = 1.0;
          utterance.voice = femaleVoice;
          utterance.lang = femaleVoice.lang || 'en-US';
          utterance.pitch = 1.0;
          utterance.onend = finish;
          utterance.onerror = finish;
          window.speechSynthesis.speak(utterance);

          // Fallback safety timer in case browser speechSynthesis stalls or has 0 audio devices
          const estDurationMs = Math.max(2500, Math.min(12000, text.split(/\s+/).length * 420));
          window.setTimeout(() => {
            if (
              !finished &&
              speechId === activeSpeechIdRef.current &&
              !window.speechSynthesis.speaking
            ) {
              finish();
            }
          }, estDurationMs);
        };

        const currentVoices = window.speechSynthesis.getVoices();
        const available = currentVoices.length > 0 ? currentVoices : voicesRef.current;
        if (available.length > 0) {
          speakNow(available);
        } else {
          // Wait briefly for browser voiceschanged so OS default male voice is avoided
          let started = false;
          const onVoicesLoaded = () => {
            if (started || speechId !== activeSpeechIdRef.current) return;
            started = true;
            window.speechSynthesis.removeEventListener?.('voiceschanged', onVoicesLoaded);
            const loaded = window.speechSynthesis.getVoices();
            if (loaded.length > 0) voicesRef.current = loaded;
            speakNow(loaded);
          };
          window.speechSynthesis.addEventListener?.('voiceschanged', onVoicesLoaded);
          window.setTimeout(onVoicesLoaded, 600);
        }
      } catch {
        finish();
      }
    },
    [stopAudioPipeline, stopSpeaking]
  );

  const togglePause = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      if (next) {
        try {
          recognitionRef.current?.stop();
        } catch {
          // Ignore
        }
      } else {
        lastVoiceMsRef.current = Date.now();
        silenceStartMsRef.current = null;
        try {
          recognitionRef.current?.start();
        } catch {
          // Ignore
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      stopSpeaking();
      stopAudioPipeline();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      if (recordedAudioUrl) {
        URL.revokeObjectURL(recordedAudioUrl);
      }
    };
  }, [recordedAudioUrl, stopAudioPipeline, stopSpeaking]);

  return {
    engineState,
    setEngineState,
    isPaused,
    togglePause,
    finalTranscript,
    interimTranscript,
    setFinalTranscript: (val: string) => {
      finalTranscriptRef.current = val;
      setFinalTranscript(val);
    },
    resetTranscript,
    waveform,
    micPermission,
    speechSupported,
    voiceError,
    setVoiceError,
    recordedAudioUrl,
    unlockAudio,
    speakText,
    stopSpeaking,
    startListening,
    stopAudioPipeline,
    transcribeRecordedChunks,
    buildCurrentMetrics,
  };
}
