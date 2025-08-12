import React, { useEffect } from 'react';

type Props = {
  open: boolean;
  onClose: () => void;
  credits: number;
  qualityScore?: number | null;
  /** If true, clicking the dim backdrop also closes. Default: false */
  closeOnBackdrop?: boolean;
};

const CreditsOverlay: React.FC<Props> = ({
  open,
  onClose,
  credits,
  qualityScore,
  closeOnBackdrop = false,
}) => {
  // Allow closing with Esc key
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const earned = credits > 0;
  const handleBackdrop = () => {
    if (closeOnBackdrop) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Journal saved and credits earned"
      onClick={handleBackdrop}
    >
      <div
        className="bg-white/95 rounded-3xl shadow-2xl border border-white/30 max-w-sm w-[90%] px-8 py-10 text-center relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close (X) button */}
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute top-3 right-3 p-2 rounded-full hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </button>

        {/* Icon */}
        <div className="mx-auto mb-4 w-16 h-16 rounded-full bg-gradient-to-br from-blue-600 to-purple-600 text-white flex items-center justify-center text-3xl shadow-lg">
          {earned ? '⭐' : 'ℹ️'}
        </div>

        <h3 className="text-xl font-bold mb-2">Your journal is saved successfully!</h3>

        {earned ? (
          <>
            <p className="text-slate-600 mb-1">You earned</p>
            <div className="text-5xl font-extrabold mb-2">{credits}</div>
            <p className="text-slate-600">credit{credits !== 1 ? 's' : ''} for this entry</p>
          </>
        ) : (
          <p className="text-slate-600 mb-3">
            No credits earned this time — try adding reflection, specifics, and clear next steps.
          </p>
        )}

        {typeof qualityScore === 'number' && (
          <p className="text-xs text-slate-500 mt-3">Quality score: {qualityScore}/10</p>
        )}

        <button
          onClick={onClose}
          className="mt-6 inline-flex items-center justify-center px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold hover:from-blue-700 hover:to-purple-700 transition"
        >
          Great!
        </button>
      </div>
    </div>
  );
};

export default CreditsOverlay;