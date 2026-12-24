import { MouseEvent, useRef, useState } from 'react';
import { Tilt3DCard } from './Tilt3DCard';

interface SpotlightPortraitProps {
  src: string;
  alt: string;
  fallbackName: string;
  fallbackReg: string;
  failed: boolean;
  onError: () => void;
}

/**
 * Kimi & Herbier Blanc-inspired portrait frame:
 * Renders a refined sapphire-platinum mist veil that parts cleanly around the cursor
 * in a soft feathered spotlight, paired with gentle 3D tilt depth.
 */
export function SpotlightPortrait({
  src,
  alt,
  fallbackName,
  fallbackReg,
  failed,
  onError,
}: SpotlightPortraitProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState({ x: 50, y: 38, active: false });

  function handleMove(e: MouseEvent<HTMLDivElement>) {
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setSpot({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      active: true,
    });
  }

  function handleLeave() {
    setSpot((prev) => ({ ...prev, active: false }));
  }

  return (
    <Tilt3DCard maxTilt={8} className="rounded-2xl">
      <div
        ref={frameRef}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        className="relative rounded-2xl overflow-hidden bg-[#EDF2F7] border border-[#C6D6E5] aspect-[3/4] shadow-[0_26px_54px_-22px_rgba(11,79,138,0.3)] group"
      >
        {failed ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
            <p className="font-serif text-xl text-[#0B1B2B]">{fallbackName}</p>
            <p className="font-mono text-xs text-[#4B6075] mt-1">{fallbackReg}</p>
          </div>
        ) : (
          <>
            <img
              src={src}
              alt={alt}
              referrerPolicy="no-referrer"
              onError={onError}
              className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />

            {/* Subtle sapphire-platinum archival mist veil parting around cursor */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              style={{
                background: 'linear-gradient(180deg, rgba(11,79,138,0.05) 0%, rgba(11,27,43,0.2) 100%)',
                mixBlendMode: 'multiply',
                opacity: spot.active ? 1 : 0.42,
                maskImage: spot.active
                  ? `radial-gradient(circle 150px at ${spot.x}% ${spot.y}%, transparent 0%, rgba(0,0,0,0.3) 55%, black 100%)`
                  : 'none',
                WebkitMaskImage: spot.active
                  ? `radial-gradient(circle 150px at ${spot.x}% ${spot.y}%, transparent 0%, rgba(0,0,0,0.3) 55%, black 100%)`
                  : 'none',
              }}
            />

            {/* Soft luminous emerald-ice rim following cursor */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              style={{
                opacity: spot.active ? 0.65 : 0,
                background: `radial-gradient(circle 165px at ${spot.x}% ${spot.y}%, rgba(94, 234, 212, 0.22) 0%, transparent 70%)`,
              }}
            />
          </>
        )}
      </div>
    </Tilt3DCard>
  );
}
