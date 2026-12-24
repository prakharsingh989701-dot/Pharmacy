import { useEffect, useState } from 'react';

interface SplitFlapTextProps {
  text: string;
  className?: string;
  delayMs?: number;
}

const CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/**
 * Vitre-inspired kinetic split-flap mechanical character flip animation.
 * Rapidly cycles through glyphs before locking onto the exact live data string.
 */
export function SplitFlapText({ text, className = '', delayMs = 0 }: SplitFlapTextProps) {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(text);
      return;
    }

    let step = 0;
    const totalSteps = 10;
    let intervalId: number | undefined;

    const timeoutId = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        step += 1;
        if (step >= totalSteps) {
          setDisplay(text);
          if (intervalId) window.clearInterval(intervalId);
          return;
        }

        const lockedCount = Math.floor((step / totalSteps) * text.length);
        const scrambled = text
          .split('')
          .map((ch, idx) => {
            if (ch === ' ' || ch === '·' || ch === '-' || ch === '/') return ch;
            if (idx < lockedCount) return ch;
            const charIdx = (idx * 7 + step * 5) % CHARSET.length;
            return CHARSET[charIdx];
          })
          .join('');

        setDisplay(scrambled);
      }, 38);
    }, delayMs);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [text, delayMs]);

  return (
    <span className={`inline-block max-w-full font-mono tabular-nums ${className}`} aria-label={text}>
      {display}
    </span>
  );
}
