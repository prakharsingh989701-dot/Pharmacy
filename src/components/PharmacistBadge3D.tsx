import { MouseEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { PharmacistDetails } from '../types/pharmacy';
import { useI18n } from '../i18n/I18nContext';

interface PharmacistBadge3DProps {
  pharmacist: PharmacistDetails;
  pharmacyName: string;
  licenceNumber: string;
  failed: boolean;
  onError: () => void;
}

/**
 * Crew Badges-inspired interactive 3D hanging lanyard ID badge:
 * - Drag/tug horizontally to swing the badge with realistic spring pendulum physics
 * - Click (without dragging) or press the flip control to rotate 180° in 3D and inspect council credentials
 * - Subtle Kimi-style feathered cursor spotlight reveal across the front portrait
 */
export function PharmacistBadge3D({
  pharmacist,
  pharmacyName,
  licenceNumber,
  failed,
  onError,
}: PharmacistBadge3DProps) {
  const { dict } = useI18n();
  const [flipped, setFlipped] = useState(false);
  const [swing, setSwing] = useState({ angle: 0, tiltY: 0, tiltX: 0 });
  const [spot, setSpot] = useState({ x: 50, y: 38, active: false });

  const physicsRef = useRef({
    angle: 0,
    vel: 0,
    dragging: false,
    moved: false,
    startX: 0,
    lastX: 0,
    rafId: 0,
    lastTs: 0,
  });

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const p = physicsRef.current;

    function step(ts: number) {
      if (!p.lastTs) p.lastTs = ts;
      const dt = Math.min((ts - p.lastTs) / 1000, 0.05);
      p.lastTs = ts;

      if (!p.dragging) {
        // Spring pendulum restoring force toward 0 deg
        const k = 32;
        const damping = 4.2;
        const accel = -k * p.angle - damping * p.vel;
        p.vel += accel * dt;
        p.angle += p.vel * dt;
        if (Math.abs(p.angle) < 0.04 && Math.abs(p.vel) < 0.04) {
          p.angle = 0;
          p.vel = 0;
          setSwing((prev) => ({ ...prev, angle: 0 }));
          p.rafId = 0;
          p.lastTs = 0;
          return;
        }
        setSwing((prev) => ({ ...prev, angle: p.angle }));
      }
      p.rafId = requestAnimationFrame(step);
    }

    // Gentle welcoming pendulum nudge on first mount
    p.angle = 4.5;
    p.vel = -2;
    p.rafId = requestAnimationFrame(step);

    return () => {
      if (p.rafId) cancelAnimationFrame(p.rafId);
    };
  }, []);

  function startPhysicsLoop() {
    const p = physicsRef.current;
    if (p.rafId) return;
    p.lastTs = 0;
    const loop = (ts: number) => {
      if (!p.lastTs) p.lastTs = ts;
      const dt = Math.min((ts - p.lastTs) / 1000, 0.05);
      p.lastTs = ts;
      if (!p.dragging) {
        const accel = -32 * p.angle - 4.2 * p.vel;
        p.vel += accel * dt;
        p.angle += p.vel * dt;
        if (Math.abs(p.angle) < 0.04 && Math.abs(p.vel) < 0.04) {
          p.angle = 0;
          p.vel = 0;
          setSwing((prev) => ({ ...prev, angle: 0 }));
          p.rafId = 0;
          p.lastTs = 0;
          return;
        }
        setSwing((prev) => ({ ...prev, angle: p.angle }));
      }
      p.rafId = requestAnimationFrame(loop);
    };
    p.rafId = requestAnimationFrame(loop);
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    const p = physicsRef.current;
    p.dragging = true;
    p.moved = false;
    p.startX = e.clientX;
    p.lastX = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    const p = physicsRef.current;
    if (!p.dragging) return;
    const dx = e.clientX - p.lastX;
    if (Math.abs(e.clientX - p.startX) > 6) p.moved = true;
    p.lastX = e.clientX;
    p.angle = Math.max(-24, Math.min(24, p.angle - dx * 0.22));
    p.vel = -dx * 1.4;
    setSwing((prev) => ({ ...prev, angle: p.angle }));
  }

  function handlePointerUp(e: PointerEvent<HTMLDivElement>) {
    const p = physicsRef.current;
    if (!p.dragging) return;
    p.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (!p.moved) {
      setFlipped((f) => !f);
      p.vel += 28; // crisp tactile kick on flip
    }
    startPhysicsLoop();
  }

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setSpot({ x: px * 100, y: py * 100, active: true });
    setSwing((prev) => ({
      ...prev,
      tiltY: (px - 0.5) * 14,
      tiltX: (0.5 - py) * 10,
    }));
  }

  function handleMouseLeave() {
    setSpot((prev) => ({ ...prev, active: false }));
    setSwing((prev) => ({ ...prev, tiltX: 0, tiltY: 0 }));
  }

  return (
    <div className="w-full max-w-full flex flex-col items-center">
      {/* Hanging clinical lanyard strap & brushed clasp */}
      <div className="flex flex-col items-center select-none pointer-events-none" aria-hidden="true">
        <div className="w-7 h-10 bg-gradient-to-b from-[#083A66] to-[#0B4F8A] rounded-t-xs shadow-xs relative overflow-hidden">
          <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] bg-white/25" />
        </div>
        <div className="w-10 h-3.5 rounded-xs bg-gradient-to-r from-[#BCC8D4] via-[#F2F6FA] to-[#B0BECD] border border-[#96A8B8] shadow-xs -mt-0.5" />
      </div>

      {/* Swinging pendulum pivot */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setFlipped((f) => !f);
          }
        }}
        aria-label={`Interactive ID badge for ${pharmacist.name}. Tug to swing or click to flip.`}
        style={{
          transformOrigin: 'top center',
          transform: `rotate(${swing.angle.toFixed(2)}deg)`,
          perspective: '1200px',
          touchAction: 'none',
        }}
        className="w-full max-w-[268px] sm:max-w-[330px] -mt-1 cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B4F8A] rounded-2xl"
      >
        {/* 3D Flipper */}
        <div
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateX(${swing.tiltX.toFixed(2)}deg) rotateY(${(
              (flipped ? 180 : 0) + swing.tiltY
            ).toFixed(2)}deg)`,
            transition: physicsRef.current.dragging
              ? 'none'
              : 'transform 560ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="relative w-full aspect-[3/4.15]"
        >
          {/* FRONT FACE */}
          <div
            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
            className="absolute inset-0 bg-white border border-[#C6D6E5] rounded-2xl overflow-hidden shadow-[0_26px_54px_-22px_rgba(11,79,138,0.34)] flex flex-col"
          >
            {/* Punch slot + Sapphire clinical band */}
            <div className="bg-[#0B4F8A] px-4 pt-2.5 pb-3 text-white flex flex-col items-center shrink-0">
              <div className="w-12 h-2 rounded-full bg-[#062E52] mb-2.5" aria-hidden="true" />
              <p className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#CFE3F6] truncate max-w-full">
                {pharmacyName}
              </p>
              <p className="text-[11px] font-medium text-white/95 mt-0.5">
                {dict.pharmacist.badgeHeader}
              </p>
            </div>

            {/* Portrait area with subtle spotlight veil */}
            <div className="relative flex-1 bg-[#EDF2F7] overflow-hidden">
              {failed ? (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                  <p className="font-serif text-xl text-[#0B1B2B]">{pharmacist.name}</p>
                  <p className="font-mono text-xs text-[#4B6075] mt-1">
                    {pharmacist.registrationNumber}
                  </p>
                </div>
              ) : (
                <>
                  <img
                    src={pharmacist.photoUrl}
                    alt={`Registered Pharmacist ${pharmacist.name}`}
                    referrerPolicy="no-referrer"
                    onError={onError}
                    draggable={false}
                    className="w-full h-full object-cover object-top select-none"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(11,79,138,0.04) 0%, rgba(11,27,43,0.16) 100%)',
                      mixBlendMode: 'multiply',
                      opacity: spot.active ? 0.95 : 0.35,
                      maskImage: spot.active
                        ? `radial-gradient(circle 135px at ${spot.x}% ${spot.y}%, transparent 0%, rgba(0,0,0,0.3) 55%, black 100%)`
                        : 'none',
                      WebkitMaskImage: spot.active
                        ? `radial-gradient(circle 135px at ${spot.x}% ${spot.y}%, transparent 0%, rgba(0,0,0,0.3) 55%, black 100%)`
                        : 'none',
                    }}
                  />
                </>
              )}
            </div>

            {/* Bottom identity strip */}
            <div className="bg-white px-4 py-3.5 border-t border-[#D7E1EC] shrink-0">
              <p className="font-serif text-lg leading-tight text-[#0B1B2B] truncate">
                {pharmacist.name}
              </p>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono font-medium text-[#0B4F8A]">
                  {pharmacist.registrationNumber}
                </span>
                <span className="text-[#0F766E] font-medium">{dict.pharmacist.badgeOnRecord}</span>
              </div>
            </div>
          </div>

          {/* BACK FACE */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
            className="absolute inset-0 bg-[#081726] text-[#F2F7FC] border border-[#1B3A57] rounded-2xl overflow-hidden shadow-[0_26px_54px_-22px_rgba(8,23,38,0.48)] flex flex-col justify-between p-5"
          >
            <div>
              <div className="flex flex-col items-center pb-4 border-b border-white/15">
                <div className="w-12 h-2 rounded-full bg-white/15 mb-3" aria-hidden="true" />
                <p className="text-[10px] tracking-[0.18em] uppercase text-[#7DD3C8] font-medium">
                  {dict.pharmacist.badgeBackTitle}
                </p>
                <p className="font-serif text-xl mt-1 text-white">{pharmacist.name}</p>
                <p className="text-xs text-[#B8CDE0] mt-0.5">{pharmacist.qualification}</p>
              </div>

              <dl className="mt-4 space-y-3 text-xs">
                <div>
                  <dt className="text-[#7E9AB5]">{dict.pharmacist.badgeRegNo}</dt>
                  <dd className="font-mono text-sm text-white mt-0.5">
                    {pharmacist.registrationNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#7E9AB5]">{dict.pharmacist.badgeBody}</dt>
                  <dd className="text-white/95 mt-0.5 leading-snug">{pharmacist.councilName}</dd>
                </div>
                <div>
                  <dt className="text-[#7E9AB5]">{dict.pharmacist.badgeLicence}</dt>
                  <dd className="font-mono text-white/95 mt-0.5">{licenceNumber}</dd>
                </div>
                <div>
                  <dt className="text-[#7E9AB5]">{dict.pharmacist.badgeDuty}</dt>
                  <dd className="text-white/95 mt-0.5">{pharmacist.dutyHours}</dd>
                </div>
                <div>
                  <dt className="text-[#7E9AB5]">{dict.pharmacist.badgeConsent}</dt>
                  <dd className="text-[#7DD3C8] mt-0.5">
                    {pharmacist.consentRecorded
                      ? dict.pharmacist.consentYes
                      : dict.pharmacist.consentNo}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Clean barcode-like verification visual */}
            <div className="pt-4 border-t border-white/15">
              <div className="h-8 flex items-stretch gap-[2px] justify-center opacity-85" aria-hidden="true">
                {[3, 1, 2, 1, 4, 2, 1, 2, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 2, 1, 3, 2, 1, 4, 1, 2].map(
                  (w, i) => (
                    <span
                      key={i}
                      style={{ width: `${w * 1.6}px` }}
                      className="bg-[#DCEBFB] rounded-[0.5px]"
                    />
                  )
                )}
              </div>
              <p className="mt-2 text-[10px] font-mono text-center text-[#B8CDE0] tracking-wider">
                {pharmacist.registrationNumber}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle interactive hint + explicit Flip button */}
      <div className="mt-4 flex items-center gap-3 text-xs text-[#4B6075]">
        <span>{dict.pharmacist.tugToSwing}</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="inline-flex items-center gap-1.5 font-semibold text-[#0B4F8A] hover:text-[#083A66] cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
          {flipped ? dict.pharmacist.viewFront : dict.pharmacist.flipDetails}
        </button>
      </div>
    </div>
  );
}
