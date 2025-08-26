// src/hooks/useSpeech.ts
import { useEffect, useRef, useState, useCallback } from 'react';

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{ isFinal?: boolean } & { 0: { transcript: string } }> & { length: number };
};

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: unknown) => void) | null;
  onaudiostart?: (() => void) | null;
  onaudioend?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onsoundend?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

declare global {
  interface Window {
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    SpeechRecognition?: new () => SpeechRecognitionLike;
    readonly speechSynthesis: SpeechSynthesis;
    SpeechSynthesisUtterance: { new (text?: string): SpeechSynthesisUtterance };
  }
}

type PermissionState = 'unknown' | 'granted' | 'denied';

export function useSpeech(lang = 'en-US') {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<PermissionState>('unknown');
  const [lastError, setLastError] = useState<string | null>(null);

  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [finalText, setFinalText] = useState('');

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const manualStopRef = useRef(false);
  const instanceIdRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);

  const releaseStream = () => {
    try { streamRef.current?.getTracks().forEach(t => t.stop()); } catch { /* ignore errors */ }
    streamRef.current = null;
  };

  useEffect(() => {
    const SR = window.webkitSpeechRecognition || window.SpeechRecognition;
    if (!SR) { setSupported(false); return; }
    setSupported(true);

    instanceIdRef.current += 1;
    const myId = instanceIdRef.current;

    const rec = new SR();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (e: SpeechRecognitionEventLike) => {
      let interimBuf = '';
      let finalBuf = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i] as { isFinal?: boolean } & { 0: { transcript: string } };
        const chunk = res?.[0]?.transcript ?? '';
        if (res?.isFinal) finalBuf += chunk;
        else interimBuf += chunk;
      }
      setInterim(interimBuf);
      if (finalBuf) setFinalText(prev => (prev ? prev + ' ' : '') + finalBuf.trim());
    };

    rec.onerror = (err: unknown) => {
      const code = (err as { error?: string })?.error || String(err);
      console.debug('[speech] onerror:', code, err);
      setLastError(code);
    };

    rec.onend = () => {
      if (instanceIdRef.current !== myId) return;
      if (manualStopRef.current) {
        setListening(false);
        manualStopRef.current = false;
        releaseStream();
        return;
      }
      try {
        rec.start();
        setListening(true);
      } catch {
        setListening(false);
      }
    };

    recRef.current = rec;
    return () => {
      if (instanceIdRef.current === myId) {
        try { rec.abort?.(); } catch {
          // intentionally ignore errors during abort
        }
      }
      recRef.current = null;
      releaseStream();
    };
  }, [lang]);

  const start = useCallback(async () => {
    if (!supported || listening) return;
    setLastError(null);
    setFinalText('');
    setInterim('');
    manualStopRef.current = false;

    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      setPermission('granted');
    } catch {
      setPermission('denied');
      setLastError('permission-denied');
      return;
    }

    try {
      recRef.current?.start();
      setListening(true);
    } catch {
      setListening(false);
      setLastError('start-failed');
      releaseStream();
    }
  }, [supported, listening]);

  const stop = useCallback(() => {
    manualStopRef.current = true;
    try { recRef.current?.stop(); } catch {
      // intentionally ignore errors during stop
    }
    releaseStream();
  }, []);

  return {
    supported,
    permission,
    lastError,
    listening,
    interim,
    finalText,
    start,
    stop,
    setFinalText,
    setInterim,
  };
}

/**
 * Speak with preference for a female voice if available
 */
export function speak(text: string, lang = 'en-US', rate = 1, pitch = 1): Promise<void> {
  return new Promise<void>((resolve) => {
    try {
      if (!text?.trim()) return resolve();
      window.speechSynthesis.cancel();

      const u = new window.SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.rate = rate;
      u.pitch = pitch;

      // Choose a female voice if available
      const voices = window.speechSynthesis.getVoices();
      const femaleVoice = voices.find(v =>
        v.lang.startsWith(lang) &&
        /(female|woman|zira|samantha|karen|google us english female)/i.test(v.name)
      );
      if (femaleVoice) {
        u.voice = femaleVoice;
      }

      u.onend = () => resolve();
      u.onerror = () => resolve();

      window.speechSynthesis.speak(u);
    } catch {
      resolve();
    }
  });
}
