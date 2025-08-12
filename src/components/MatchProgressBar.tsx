import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../config';

interface MatchProgressData {
  journalCredits: number;
  creditsToMatch: number;
  matchProgress: number; // percentage
}

const MatchProgressBar: React.FC = () => {
  const [progress, setProgress] = useState<MatchProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showConfetti, setShowConfetti] = useState(false);

  useEffect(() => {
    const fetchProgress = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem('papup_token') || '';
        const res = await fetch(`${API_BASE_URL}/api/user/match-progress`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            // Do NOT send 'Cache-Control' here!
          },
          credentials: 'include',
          cache: 'no-store',
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setProgress(prevProgress => {
          if (data.matchProgress === 100 && prevProgress?.matchProgress !== 100) {
            setShowConfetti(true);
            setTimeout(() => setShowConfetti(false), 3000);
          }
          return data;
        });
      } catch (e) {
        console.error('progress fetch failed:', e);
        setProgress(null);
      } finally {
        setLoading(false);
      }
    };

    const handler = () => fetchProgress();
    window.addEventListener('progress:refresh', handler);
    fetchProgress(); // initial
    return () => window.removeEventListener('progress:refresh', handler);
  }, []);

  if (loading) return <div>Loading progress...</div>;
  if (!progress) return <div>Unable to load progress.</div>;

  const creditsLeft = Math.max(progress.creditsToMatch - progress.journalCredits, 0);

  return (
    <div style={{ maxWidth: 400, margin: '1rem auto', position: 'relative' }}>
      <div style={{ marginBottom: 8 }}>
        <strong>Match Progress:</strong> {progress.matchProgress}%
      </div>
      <div
        style={{
          background: '#eee',
          borderRadius: 8,
          overflow: 'hidden',
          height: 24,
          boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
        }}
      >
        <div
          style={{
            width: `${progress.matchProgress}%`,
            background: progress.matchProgress === 100 ? '#4caf50' : '#2196f3',
            height: '100%',
            transition: 'width 0.5s',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontWeight: 'bold',
          }}
        >
          {progress.matchProgress === 100
            ? 'Match Unlocked!'
            : `${progress.matchProgress}%`}
        </div>
      </div>
      <div style={{ marginTop: 8, fontSize: 14 }}>
        <span>Journal Credits: {progress.journalCredits}</span>
        <br />
        <span>Credits to Match: {progress.creditsToMatch}</span>
        <br />
        {progress.matchProgress < 100 && (
          <span>
            <strong>{creditsLeft}</strong> more credit{creditsLeft !== 1 ? 's' : ''} to unlock your match!
          </span>
        )}
      </div>
      {/* Simple confetti animation */}
      {showConfetti && (
        <div style={{
          position: 'absolute',
          top: -20,
          left: 0,
          width: '100%',
          height: 80,
          pointerEvents: 'none',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          fontSize: 40,
          animation: 'fadeOut 3s forwards'
        }}>
          🎉🎊✨
          <style>
            {`
              @keyframes fadeOut {
                0% { opacity: 1; }
                80% { opacity: 1; }
                100% { opacity: 0; }
              }
            `}
          </style>
        </div>
      )}
    </div>
  );
};

export default MatchProgressBar;