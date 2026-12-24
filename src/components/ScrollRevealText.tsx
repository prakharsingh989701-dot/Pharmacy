import { useEffect, useRef, useState } from 'react';

interface ScrollRevealTextProps {
  text: string;
  eyebrow?: string;
  footnote?: string;
}

/**
 * Halden-inspired editorial manifesto band on deep clinical midnight sapphire:
 * Words smoothly illuminate on scroll while a subtle emerald-ice progress rule
 * sweeps horizontally beneath the statement.
 */
export function ScrollRevealText({ text, eyebrow, footnote }: ScrollRevealTextProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);

  const words = text.split(' ');

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setProgress(1);
      return;
    }

    let rafId = 0;

    function update() {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.88;
      const end = vh * 0.28;
      const raw = (start - rect.top) / (start - end);
      const clamped = Math.max(0, Math.min(1, raw));
      setProgress(clamped);
    }

    function onScroll() {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    }

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <section
      ref={containerRef}
      className="py-18 lg:py-26 border-b border-[#D7E1EC] bg-[#081726] text-[#F2F7FC] relative overflow-hidden"
    >
      {/* Delicate ambient clinical sapphire & surgical emerald pools */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-0 w-[560px] h-[560px] rounded-full opacity-25"
        style={{
          background:
            'radial-gradient(circle, rgba(94, 234, 212, 0.35) 0%, rgba(11, 79, 138, 0) 70%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-20 w-[480px] h-[480px] rounded-full opacity-30"
        style={{
          background:
            'radial-gradient(circle, rgba(56, 189, 248, 0.32) 0%, rgba(8, 23, 38, 0) 70%)',
        }}
      />
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 relative z-10">
        {eyebrow && (
          <p className="text-xs font-medium tracking-wide text-[#7DD3C8] mb-6">{eyebrow}</p>
        )}
        <p className="font-serif text-[clamp(1.65rem,3.4vw,2.85rem)] leading-[1.24] tracking-tight max-w-4xl">
          {words.map((word, idx) => {
            const wordStart = idx / words.length;
            const wordEnd = (idx + 1.8) / words.length;
            const local = Math.max(0, Math.min(1, (progress - wordStart) / (wordEnd - wordStart)));
            const opacity = 0.18 + local * 0.82;
            return (
              <span
                key={`${word}-${idx}`}
                style={{ opacity }}
                className="inline-block mr-[0.26em] transition-opacity duration-150"
              >
                {word}
              </span>
            );
          })}
        </p>

        {/* Scroll-driven horizontal luminous rule */}
        <div className="mt-9 h-px w-full bg-white/15 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#38BDF8] to-[#5EEAD4]"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>

        {footnote && (
          <p className="mt-6 text-xs sm:text-sm text-[#B8CDE0] max-w-2xl leading-relaxed">
            {footnote}
          </p>
        )}
      </div>
    </section>
  );
}
