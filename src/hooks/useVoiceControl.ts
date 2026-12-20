import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  onresult:
    | ((this: SpeechRecognitionInstanceLike, ev: SpeechRecognitionEventLike) => void)
    | null;
  onerror:
    | ((this: SpeechRecognitionInstanceLike, ev: SpeechRecognitionErrorEventLike) => void)
    | null;
  onend: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstanceLike;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function hasSpeechSynthesis(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function formatSpeechText(raw: string): string {
  return raw
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function describeRecognitionError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was blocked. Allow mic access in your browser or type your request below.';
    case 'audio-capture':
      return 'No microphone was detected. Connect a microphone or type your request below.';
    case 'no-speech':
      return 'No speech was detected. Try speaking again or type your request manually.';
    case 'network':
      return 'Browser speech recognition needs a connection on this device. Please type your request below.';
    case 'aborted':
      return '';
    default:
      return 'Voice input could not complete. Please try again or type your request manually.';
  }
}

export interface UseVoiceControlOptions {
  lang?: string;
  onFinalTranscript: (transcript: string) => void;
}

export interface UseVoiceControlReturn {
  recognitionSupported: boolean;
  synthesisSupported: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  speakingId: string | null;
  interimTranscript: string;
  voiceError: string | null;
  startListening: () => void;
  stopListening: () => void;
  toggleListening: () => void;
  speak: (text: string, id?: string) => void;
  stopSpeaking: () => void;
  clearError: () => void;
}

export function useVoiceControl({
  lang = 'en-US',
  onFinalTranscript,
}: UseVoiceControlOptions): UseVoiceControlReturn {
  const [recognitionSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [synthesisSupported] = useState<boolean>(() => hasSpeechSynthesis());
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  const finalDeliveredRef = useRef(false);
  const latestInterimRef = useRef('');

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const stopSpeaking = useCallback(() => {
    if (!hasSpeechSynthesis()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore synthesis cancel issues
    }
    setIsSpeaking(false);
    setSpeakingId(null);
  }, []);

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore stop errors when already inactive
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(
        'Voice input is not supported in this browser. Use the text box below as a manual fallback.'
      );
      return;
    }

    stopSpeaking();
    setVoiceError(null);
    setInterimTranscript('');
    latestInterimRef.current = '';
    finalDeliveredRef.current = false;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore abort errors
      }
      recognitionRef.current = null;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = lang;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceError(null);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let finalText = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const phrase = result?.[0]?.transcript ?? '';
          if (result.isFinal) {
            finalText += phrase;
          } else {
            interim += phrase;
          }
        }

        const cleanInterim = interim.trim();
        latestInterimRef.current = cleanInterim;
        setInterimTranscript(cleanInterim);

        const cleanFinal = finalText.trim();
        if (cleanFinal && !finalDeliveredRef.current) {
          finalDeliveredRef.current = true;
          setInterimTranscript('');
          latestInterimRef.current = '';
          onFinalRef.current(cleanFinal);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const message = describeRecognitionError(event.error);
        if (message) {
          setVoiceError(message);
        }
        setIsListening(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
        const fallback = latestInterimRef.current.trim();
        if (!finalDeliveredRef.current && fallback) {
          finalDeliveredRef.current = true;
          setInterimTranscript('');
          latestInterimRef.current = '';
          onFinalRef.current(fallback);
        } else {
          setInterimTranscript('');
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError(
        'Could not start the microphone. Please check browser permissions or type your request below.'
      );
    }
  }, [lang, stopSpeaking]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  const speak = useCallback(
    (text: string, id?: string) => {
      if (!hasSpeechSynthesis()) {
        setVoiceError('Read-aloud speech is not supported in this browser.');
        return;
      }

      const clean = formatSpeechText(text);
      if (!clean) return;

      // Clicking the currently speaking control acts as a stop toggle.
      if (isSpeaking && id && speakingId === id) {
        stopSpeaking();
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new window.SpeechSynthesisUtterance(clean);
        utterance.lang = lang;
        utterance.rate = 1.02;
        utterance.pitch = 1;

        utterance.onstart = () => {
          setIsSpeaking(true);
          setSpeakingId(id ?? null);
        };
        utterance.onend = () => {
          setIsSpeaking(false);
          setSpeakingId(null);
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
          setSpeakingId(null);
        };

        setIsSpeaking(true);
        setSpeakingId(id ?? null);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
        setSpeakingId(null);
      }
    },
    [isSpeaking, lang, speakingId, stopSpeaking]
  );

  const clearError = useCallback(() => setVoiceError(null), []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      if (hasSpeechSynthesis()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  return {
    recognitionSupported,
    synthesisSupported,
    isListening,
    isSpeaking,
    speakingId,
    interimTranscript,
    voiceError,
    startListening,
    stopListening,
    toggleListening,
    speak,
    stopSpeaking,
    clearError,
  };
}
