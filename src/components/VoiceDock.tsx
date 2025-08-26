// src/components/VoiceDock.tsx
import React, { useCallback } from 'react';
import { useSpeech, speak } from '../hooks/useSpeech';

interface VoiceDockProps {
  onSend: (text: string) => Promise<string>;
  lang?: string;          // e.g., 'en-US'
  autoSpeak?: boolean;    // speak AI replies aloud
}

const VoiceDock: React.FC<VoiceDockProps> = ({ onSend, lang = 'en-US', autoSpeak = true }) => {
  const {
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
  } = useSpeech(lang);

  const transcript = (finalText || interim).trim();

  const handleStart = useCallback(() => {
    try { window.speechSynthesis?.cancel(); } catch { /* ignore errors */ }
    setFinalText('');
    setInterim('');
    start();
  }, [start, setFinalText, setInterim]);

  const handleStop = useCallback(() => {
    stop();
  }, [stop]);

  const handleSend = useCallback(async () => {
    const text = transcript;
    if (!text) return;
    try {
      const reply = await onSend(text);
      if (autoSpeak) await speak(reply, lang);
    } finally {
      setFinalText('');
      setInterim('');
    }
  }, [transcript, onSend, autoSpeak, lang, setFinalText, setInterim]);

  const handleClear = useCallback(() => {
    setFinalText('');
    setInterim('');
  }, [setFinalText, setInterim]);

  if (!supported) {
    return (
      <div className="p-4 text-sm text-slate-600 bg-white/90 border border-slate-200 rounded-2xl">
        Voice not supported in this browser. Try Chrome/Edge on desktop or Android.
      </div>
    );
  }

  return (
    <div className="w-full bg-white/90 border border-slate-200 rounded-2xl shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 text-white flex items-center justify-center">
            {/* mic icon */}
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 1a3 3 0 00-3 3v6a3 3 0 106 0V4a3 3 0 00-3-3z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 10a7 7 0 01-14 0M12 17v6" />
            </svg>
          </div>
          <div className="text-sm font-medium text-slate-700">Voice</div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleStart}
            disabled={listening}
            className={`px-3 py-1.5 rounded-xl text-sm font-medium transition ${
              listening
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
            aria-label="Start recording"
          >
            Start
          </button>
          <button
            type="button"
            onClick={handleStop}
            disabled={!listening}
            className={`px-3 py-1.5 rounded-xl text-sm font-medium transition ${
              listening
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
            aria-label="Stop recording"
          >
            Stop
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={!transcript}
            className={`px-3 py-1.5 rounded-xl text-sm font-semibold transition ${
              transcript
                ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
            aria-label="Send transcript"
          >
            Send
          </button>
        </div>
      </div>

      {/* Status line */}
      <div className="px-4 pb-2 -mt-1 text-xs text-slate-500">
        {listening ? (
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Listening… click <b>Stop</b> when finished.
          </span>
        ) : (
          <>Click <b>Start</b>, then <b>Stop</b>, then <b>Send</b>.</>
        )}
        <span className="mx-2">|</span>
        <span>Perm: <b>{permission}</b></span>
        {lastError && (
          <>
            <span className="mx-2">|</span>
            <span className="text-red-600">Error: {lastError}</span>
          </>
        )}
      </div>

      {/* Transcript box */}
      <div className="px-4 pb-4">
        <div className="relative">
          <div
            className="w-full min-h-[48px] px-3 py-2 bg-white/70 border border-slate-200 rounded-xl text-sm text-slate-800"
            role="textbox"
            aria-readonly="true"
          >
            {transcript || <span className="text-slate-400">Your words will appear here…</span>}
          </div>
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            <button
              type="button"
              onClick={() => { try { window.speechSynthesis?.cancel(); } catch { /* ignore errors */ } }}
              title="Stop audio playback"
              className="px-2 py-1 text-xs rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
            >
              Mute
            </button>
            <button
              type="button"
              onClick={handleClear}
              title="Clear transcript"
              className="px-2 py-1 text-xs rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
            >
              Clear
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VoiceDock;
