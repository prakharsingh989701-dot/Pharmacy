import { useEffect, useRef } from 'react';

interface HeroMotionCanvasProps {
  hostRef: React.RefObject<HTMLElement | null>;
}

interface HelixParticle {
  t: number;
  strand: 0 | 1;
  offsetX: number;
  offsetY: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  alpha: number;
}

interface GridCell {
  key: string;
  col: number;
  row: number;
  heat: number;
}

/**
 * Combines two signature motion motifs tailored for a clinical pharmacy portal:
 * 1) Artefakt-inspired architectural lattice where cells softly illuminate under the cursor
 * 2) Dantora-inspired flowing ink-in-water double-helix plume that parts gracefully around the cursor
 */
export function HeroMotionCanvas({ hostRef }: HeroMotionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let isVisible = true;

    const CELL_SIZE = 52;
    const activeCells = new Map<string, GridCell>();
    const pointer = { x: -9999, y: -9999, active: false };

    // Build deterministic double-helix particles flowing diagonally
    const particles: HelixParticle[] = [];
    const COUNT = 110;
    for (let i = 0; i < COUNT; i++) {
      particles.push({
        t: (i / COUNT) * 1.15 - 0.08,
        strand: (i % 2) as 0 | 1,
        offsetX: 0,
        offsetY: 0,
        vx: 0,
        vy: 0,
        size: 1.6 + ((i * 19) % 5) * 0.55,
        phase: (i * 0.37) % (Math.PI * 2),
        alpha: 0.22 + ((i * 13) % 7) * 0.045,
      });
    }

    function resize() {
      if (!host || !canvas || !ctx) return;
      const rect = host.getBoundingClientRect();
      width = Math.max(rect.width, 320);
      height = Math.max(rect.height, 360);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function onPointerMove(e: PointerEvent) {
      if (!host) return;
      const rect = host.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      pointer.x = x;
      pointer.y = y;
      pointer.active = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;

      if (pointer.active) {
        const col = Math.floor(x / CELL_SIZE);
        const row = Math.floor(y / CELL_SIZE);
        for (let dc = -1; dc <= 1; dc++) {
          for (let dr = -1; dr <= 1; dr++) {
            const c = col + dc;
            const r = row + dr;
            const dist = Math.hypot(dc, dr);
            const boost = dist === 0 ? 1.0 : dist === 1 ? 0.48 : 0.2;
            const key = `${c}:${r}`;
            const existing = activeCells.get(key);
            if (existing) {
              existing.heat = Math.max(existing.heat, boost);
            } else {
              activeCells.set(key, { key, col: c, row: r, heat: boost });
            }
          }
        }
      }
    }

    function onPointerLeave() {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    observer.observe(host);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave);

    let lastTime = performance.now();
    let elapsed = 0;

    function drawFrame(now: number) {
      if (!ctx) return;
      rafId = requestAnimationFrame(drawFrame);
      if (!isVisible) return;

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!prefersReducedMotion) elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      // 1) Faint architectural grid lattice
      ctx.strokeStyle = 'rgba(11, 79, 138, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= width; x += CELL_SIZE) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y <= height; y += CELL_SIZE) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      // 2) Artefakt-style glowing grid cells that light up under the cursor
      activeCells.forEach((cell, key) => {
        cell.heat -= dt * 1.35;
        if (cell.heat <= 0.01) {
          activeCells.delete(key);
          return;
        }
        const x = cell.col * CELL_SIZE;
        const y = cell.row * CELL_SIZE;
        const fillAlpha = cell.heat * 0.085;
        const borderAlpha = cell.heat * 0.28;

        ctx.fillStyle = `rgba(11, 79, 138, ${fillAlpha.toFixed(3)})`;
        ctx.fillRect(x + 1, y + 1, CELL_SIZE - 1, CELL_SIZE - 1);

        ctx.strokeStyle = `rgba(15, 118, 110, ${borderAlpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, CELL_SIZE, CELL_SIZE);
      });

      // 3) Dantora-inspired ink-in-water double-helix plume parting around the cursor
      const strandPts: Array<{ x: number; y: number; strand: 0 | 1; alpha: number; size: number; t: number }> = [];

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const baseT = (p.t + (prefersReducedMotion ? 0 : elapsed * 0.014)) % 1.16 - 0.08;

        // Flowing diagonal ribbon along lower-left toward upper-right behind content
        const centerX = width * (0.04 + baseT * 0.94);
        const centerY =
          height * (0.78 - baseT * 0.58) +
          Math.sin(baseT * 6.0 + elapsed * 0.55) * 32;

        const helixAngle = baseT * 11.5 + elapsed * 0.95 + (p.strand === 1 ? Math.PI : 0);
        const amplitude = 30 + Math.sin(baseT * Math.PI) * 36;
        const depthScale = Math.cos(helixAngle);
        const driftX = Math.cos(elapsed * 0.4 + p.phase) * 8;
        const driftY = Math.sin(helixAngle) * amplitude + Math.sin(elapsed * 0.5 + p.phase) * 6;

        let targetX = centerX + driftX;
        let targetY = centerY + driftY;

        // Soft ink parting force from pointer
        if (pointer.active) {
          const dx = targetX + p.offsetX - pointer.x;
          const dy = targetY + p.offsetY - pointer.y;
          const dist = Math.hypot(dx, dy);
          const radius = 145;
          if (dist < radius && dist > 0.001) {
            const push = ((radius - dist) / radius) * 58;
            p.vx += (dx / dist) * push * dt * 12;
            p.vy += (dy / dist) * push * dt * 12;
          }
        }

        // Gentle spring return + water damping
        p.vx += -p.offsetX * 16 * dt;
        p.vy += -p.offsetY * 16 * dt;
        const damping = Math.exp(-5.2 * dt);
        p.vx *= damping;
        p.vy *= damping;
        p.offsetX += p.vx * dt;
        p.offsetY += p.vy * dt;

        targetX += p.offsetX;
        targetY += p.offsetY;

        // Subtle fade near left/right canvas edges
        const edgeFade = Math.sin(Math.min(Math.max((baseT + 0.08) / 1.16, 0), 1) * Math.PI);
        const alpha = p.alpha * (0.5 + 0.5 * (depthScale * 0.5 + 0.5)) * edgeFade;
        const size = p.size * (0.8 + 0.35 * (depthScale * 0.5 + 0.5));

        strandPts.push({ x: targetX, y: targetY, strand: p.strand, alpha, size, t: baseT });
      }

      // Draw soft connecting base-pair rungs between matching opposite strands
      ctx.lineWidth = 0.9;
      for (let i = 0; i < strandPts.length - 1; i += 2) {
        const a = strandPts[i];
        const b = strandPts[i + 1];
        if (!a || !b) continue;
        const rungAlpha = Math.min(a.alpha, b.alpha) * 0.38;
        if (rungAlpha < 0.015) continue;
        ctx.strokeStyle = `rgba(11, 79, 138, ${rungAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // Draw ink-in-water glowing plume nodes (Sapphire + Surgical Emerald)
      for (let i = 0; i < strandPts.length; i++) {
        const pt = strandPts[i];
        if (pt.alpha < 0.02) continue;

        if (i % 3 === 0) {
          const haloR = pt.size * 5.6;
          const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, haloR);
          const color = pt.strand === 0 ? '11, 79, 138' : '15, 118, 110';
          grad.addColorStop(0, `rgba(${color}, ${(pt.alpha * 0.34).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${color}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, haloR, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle =
          pt.strand === 0
            ? `rgba(11, 79, 138, ${Math.min(pt.alpha * 1.45, 0.58).toFixed(3)})`
            : `rgba(15, 118, 110, ${Math.min(pt.alpha * 1.35, 0.52).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      resizeObserver.disconnect();
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [hostRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0"
    />
  );
}
