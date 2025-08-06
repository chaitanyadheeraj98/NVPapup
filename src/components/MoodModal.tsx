import { useState, useRef, useEffect } from 'react';

const MOOD_OPTIONS = [
  { value: 'happy', label: 'Happy', emoji: '😊' },
  { value: 'sad', label: 'Sad', emoji: '😢' },
  { value: 'neutral', label: 'Neutral', emoji: '😐' },
  { value: 'excited', label: 'Excited', emoji: '🤩' },
  { value: 'anxious', label: 'Anxious', emoji: '😰' },
];

interface MoodModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (mood: string) => void;
  summary: string;
}

const MoodModal: React.FC<MoodModalProps> = ({ open, onClose, onSelect, summary }) => {
  const [selectedMood, setSelectedMood] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const firstButtonRef = useRef<HTMLButtonElement>(null);
  const lastButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open && modalRef.current) {
      setTimeout(() => {
        firstButtonRef.current?.focus();
      }, 0);
    }
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') {
      const focusableEls = modalRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusableEls || focusableEls.length === 0) return;
      const firstEl = focusableEls[0];
      const lastEl = focusableEls[focusableEls.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        }
      } else {
        if (document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl p-8 max-w-md w-full text-center relative"
        ref={modalRef}
      >
        <button
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 text-xl"
          onClick={onClose}
          aria-label="Close modal"
          ref={firstButtonRef}
        >
          ×
        </button>
        <h3 className="text-2xl font-bold mb-4 bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
          Select Your Mood
        </h3>
        <p className="mb-6 text-slate-600">How did this journal entry make you feel?</p>
        <div className="flex justify-center space-x-4 mb-6">
          {MOOD_OPTIONS.map((mood, idx) => (
            <button
              key={mood.value}
              className={`flex flex-col items-center px-4 py-2 rounded-xl border transition-all duration-200
                ${selectedMood === mood.value
                  ? 'bg-blue-100 border-blue-400 scale-105'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              onClick={() => setSelectedMood(mood.value)}
              tabIndex={0}
              ref={idx === MOOD_OPTIONS.length - 1 ? lastButtonRef : undefined}
            >
              <span className="text-3xl mb-1">{mood.emoji}</span>
              <span className="text-sm font-medium">{mood.label}</span>
            </button>
          ))}
        </div>
        <button
          className={`w-full py-3 rounded-xl font-semibold transition-all duration-200
            ${selectedMood
              ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700'
              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          disabled={!selectedMood}
          onClick={() => selectedMood && onSelect(selectedMood)}
        >
          Confirm Mood & Save
        </button>
        <div className="mt-6 text-left text-xs text-slate-400 bg-slate-50 rounded-xl p-3">
          <b>Summary:</b> {summary}
        </div>
      </div>
    </div>
  );
};

export default MoodModal;