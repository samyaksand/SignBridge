'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePreferences } from '@/lib/context/PreferencesContext';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:8000';

type Counts = { understood: number; not_this: number };
type Status = 'idle' | 'sending' | 'error';
type Choice = 'understood' | 'not_this';

function votedKey(itemId: string) {
  return `sb-feedback-voted:${itemId}`;
}

function readVoted(itemId: string): Choice | null {
  try {
    const value = window.localStorage.getItem(votedKey(itemId));
    return value === 'understood' || value === 'not_this' ? value : null;
  } catch {
    return null;
  }
}

function writeVoted(itemId: string, choice: Choice) {
  try {
    window.localStorage.setItem(votedKey(itemId), choice);
  } catch {
    // ignore storage failures, this is a best-effort convenience only
  }
}

const CONFETTI_COLORS = ['#16843e', '#3fb868', '#eead0e', '#8a6400'];

function ConfettiBurst({ onDone }: { onDone: () => void }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.15,
        duration: 0.9 + Math.random() * 0.5,
        rotate: Math.random() * 360,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      })),
    []
  );

  useEffect(() => {
    const timer = window.setTimeout(onDone, 1500);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="sb-confetti-piece"
          style={{
            left: `${p.left}%`,
            backgroundColor: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            transform: `rotate(${p.rotate}deg)`,
          }}
        />
      ))}
    </div>
  );
}

export function FeedbackButtons({ itemId }: { itemId: string }) {
  const { reducedMotion } = usePreferences();
  const [counts, setCounts] = useState<Counts | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [lastChoice, setLastChoice] = useState<Choice | null>(null);
  const [voted, setVoted] = useState<Choice | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const busyRef = useRef(false);
  const postedRef = useRef(false);

  useEffect(() => {
    setVoted(readVoted(itemId));
  }, [itemId]);

  useEffect(() => {
    let cancelled = false;
    postedRef.current = false;
    fetch(`${BACKEND_URL}/feedback/${encodeURIComponent(itemId)}`, { method: 'GET' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && !postedRef.current && data) setCounts(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [itemId]);

  const send = useCallback(
    async (result: Choice) => {
      if (busyRef.current || voted) return;
      busyRef.current = true;
      setStatus('sending');
      setLastChoice(result);
      try {
        const res = await fetch(`${BACKEND_URL}/feedback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ item_id: itemId, result }),
        });
        if (!res.ok) throw new Error('bad response');
        const data = (await res.json()) as Counts;
        postedRef.current = true;
        setCounts(data);
        setStatus('idle');
        writeVoted(itemId, result);
        setVoted(result);
        if (result === 'understood' && !reducedMotion) setShowConfetti(true);
      } catch {
        setStatus('error');
      } finally {
        busyRef.current = false;
      }
    },
    [itemId, voted, reducedMotion]
  );

  return (
    <div className="relative mt-4 flex flex-col items-center gap-3">
      {showConfetti && <ConfettiBurst onDone={() => setShowConfetti(false)} />}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => send('understood')}
          disabled={status === 'sending' || !!voted}
          aria-pressed={voted === 'understood'}
          className={`flex min-h-[64px] min-w-[150px] items-center justify-center gap-2 rounded-[var(--radius-lg)] px-6 text-lg font-semibold text-white shadow-[var(--shadow-sm)] transition-transform active:scale-95 disabled:opacity-60 ${
            voted === 'understood' ? 'bg-[var(--color-green-600)] ring-2 ring-[var(--color-green-400)]' : 'bg-[var(--color-green-500)]'
          }`}
        >
          <span aria-hidden="true" className="text-2xl">
            😊
          </span>
          Understood
        </button>
        <button
          type="button"
          onClick={() => send('not_this')}
          disabled={status === 'sending' || !!voted}
          aria-pressed={voted === 'not_this'}
          className={`flex min-h-[64px] min-w-[150px] items-center justify-center gap-2 rounded-[var(--radius-lg)] px-6 text-lg font-semibold text-white shadow-[var(--shadow-sm)] transition-transform active:scale-95 disabled:opacity-60 ${
            voted === 'not_this' ? 'bg-[var(--color-gold-600)] ring-2 ring-[var(--color-gold-400)]' : 'bg-[var(--color-gold-500)]'
          }`}
        >
          <span aria-hidden="true" className="text-2xl">
            🤔
          </span>
          Not this one
        </button>
      </div>

      {voted && (
        <p className="text-xs text-[var(--color-text-muted)]">Thanks, you already told us what you think.</p>
      )}

      {status === 'error' && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-sm text-[var(--color-danger)]">Could not send feedback. Please try again.</p>
          <button
            type="button"
            onClick={() => lastChoice && send(lastChoice)}
            className="min-h-[44px] rounded-[var(--radius-md)] border border-[var(--color-border)] px-4 text-sm font-medium text-[var(--color-text)]"
          >
            Try again
          </button>
        </div>
      )}

      {counts && status !== 'error' && (
        <p className="text-sm text-[var(--color-text-muted)]">
          {counts.understood} understood this, {counts.not_this} did not
        </p>
      )}
    </div>
  );
}
