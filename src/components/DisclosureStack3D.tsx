import { useEffect, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { PharmacyProfile } from '../types/pharmacy';
import { formatIndianDate } from '../data/defaultData';
import { useI18n } from '../i18n/I18nContext';

interface DisclosureStack3DProps {
  profile: PharmacyProfile;
  medicineCount: number;
}

/**
 * Process Layers-inspired interactive exploded 3D compliance architecture:
 * Four isometric glass/paper layers float apart and reconstruct smoothly as you scroll
 * or click "Explode / Assemble". Click any layer to inspect its live pharmacy record.
 */
export function DisclosureStack3D({ profile, medicineCount }: DisclosureStack3DProps) {
  const { dict, tr } = useI18n();
  const sectionRef = useRef<HTMLElement>(null);
  const [explodeRatio, setExplodeRatio] = useState(0.85);
  const [manualMode, setManualMode] = useState<'auto' | 'exploded' | 'assembled'>('auto');
  const [selectedIdx, setSelectedIdx] = useState(2);

  const layers = [
    {
      index: '01',
      title: dict.stack.l1Title,
      subtitle: dict.stack.l1Sub,
      value: profile.licences.map((l) => l.number).join(' · '),
      detail: tr(dict.stack.l1Detail, {
        name: profile.name,
        holder: profile.licenceHolderName,
        district: profile.district,
      }),
      accent: '#0B4F8A',
      surface: '#FFFFFF',
    },
    {
      index: '02',
      title: dict.stack.l2Title,
      subtitle: dict.stack.l2Sub,
      value: `${profile.pharmacist.name} · ${profile.pharmacist.registrationNumber}`,
      detail: tr(dict.stack.l2Detail, {
        council: profile.pharmacist.councilName,
      }),
      accent: '#0E7490',
      surface: '#F7FAFE',
    },
    {
      index: '03',
      title:
        profile.mode === 'hospital'
          ? dict.stack.l3TitleHospital
          : dict.stack.l3TitleRetail,
      subtitle: dict.stack.l3Sub,
      value: `${medicineCount} ${dict.common.items} · ${dict.stack.updatedWord} ${formatIndianDate(profile.lastUpdated)}`,
      detail:
        profile.mode === 'hospital'
          ? dict.stack.l3DetailHospital
          : dict.stack.l3DetailRetail,
      accent: '#0F766E',
      surface: '#F2F9F8',
    },
    {
      index: '04',
      title: dict.stack.l4Title,
      subtitle: dict.stack.l4Sub,
      value: dict.stack.l4Value,
      detail: dict.stack.l4Detail,
      accent: '#0B1B2B',
      surface: '#EDF2F7',
    },
  ];

  useEffect(() => {
    if (manualMode !== 'auto') {
      setExplodeRatio(manualMode === 'exploded' ? 1 : 0.14);
      return;
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setExplodeRatio(0.8);
      return;
    }

    let rafId = 0;
    function update() {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const centerDist = Math.abs(rect.top + rect.height / 2 - vh / 2);
      const norm = Math.max(0, Math.min(1, 1 - centerDist / (vh * 0.72)));
      // Smoothly expands toward center of viewport and compacts softly at edges
      setExplodeRatio(0.18 + norm * 0.82);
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
  }, [manualMode]);

  const active = layers[selectedIdx];
  const spreadPx = 22 + explodeRatio * 52;

  return (
    <section
      ref={sectionRef}
      className="py-16 lg:py-24 border-b border-[#D7E1EC] bg-white overflow-hidden"
    >
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="max-w-xl">
            <p className="text-xs font-medium tracking-wide text-[#0B4F8A] mb-2">
              {dict.stack.eyebrow}
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0B1B2B]">
              {dict.stack.title}
            </h2>
            <p className="mt-2.5 text-[15px] text-[#4B6075] leading-relaxed">
              {dict.stack.subtitle}
            </p>
          </div>

          {/* Functional Segmented Explode / Assemble Controls */}
          <div className="inline-flex items-center p-1 bg-[#EDF2F7] rounded-lg self-start lg:self-auto">
            {(
              [
                { id: 'auto', label: dict.stack.modeAuto },
                { id: 'exploded', label: dict.stack.modeExploded },
                { id: 'assembled', label: dict.stack.modeAssembled },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setManualMode(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  manualMode === opt.id
                    ? 'bg-white text-[#0B1B2B] shadow-xs'
                    : 'text-[#4B6075] hover:text-[#0B1B2B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Isometric Exploded 3D Stack */}
          <div className="lg:col-span-7 min-w-0 flex items-center justify-center min-h-[300px] sm:min-h-[420px] overflow-x-clip">
            <div
              className="relative w-[195px] sm:w-[320px] h-[158px] sm:h-[240px]"
              style={{ perspective: '1200px' }}
            >
              <div
                className="relative w-full h-full"
                style={{
                  transformStyle: 'preserve-3d',
                  transform: 'rotateX(56deg) rotateZ(-36deg)',
                }}
              >
                {layers.map((layer, idx) => {
                  const isSelected = idx === selectedIdx;
                  const reverseIdx = layers.length - 1 - idx;
                  const translateZ = reverseIdx * spreadPx - ((layers.length - 1) * spreadPx) / 2;
                  return (
                    <button
                      key={layer.index}
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
                      style={{
                        backgroundColor: layer.surface,
                        transform: `translateZ(${translateZ.toFixed(1)}px) ${
                          isSelected ? 'translateX(14px) translateY(-10px)' : ''
                        }`,
                        borderColor: isSelected ? layer.accent : '#C6D6E5',
                        boxShadow: isSelected
                          ? '0 22px 36px -14px rgba(11,79,138,0.34)'
                          : '0 14px 26px -16px rgba(11,27,43,0.22)',
                        transition:
                          'transform 420ms cubic-bezier(0.16, 1, 0.3, 1), border-color 220ms ease, box-shadow 260ms ease',
                      }}
                      className="absolute inset-0 rounded-2xl border p-3.5 sm:p-5 flex flex-col justify-between text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-mono text-[10px] sm:text-xs font-semibold"
                          style={{ color: layer.accent }}
                        >
                          {dict.stack.layerPrefix} {layer.index}
                        </span>
                        <Layers
                          className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-70"
                          style={{ color: layer.accent }}
                          aria-hidden="true"
                        />
                      </div>
                      <div>
                        <p className="font-serif text-sm sm:text-lg text-[#0B1B2B] leading-tight">
                          {layer.title}
                        </p>
                        <p className="text-[10px] sm:text-[11px] text-[#4B6075] mt-1">{layer.subtitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Live Layer Inspector */}
          <div className="lg:col-span-5 min-w-0 space-y-3">
            {layers.map((layer, idx) => {
              const isSelected = idx === selectedIdx;
              return (
                <button
                  key={layer.index}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full text-left p-4 rounded-xl border transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-[#F6F8FB] border-[#0B4F8A]/45 shadow-[0_10px_28px_-16px_rgba(11,79,138,0.25)]'
                      : 'bg-white border-[#D7E1EC] hover:border-[#B4C8DE]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold text-[#0B1B2B]">
                      {layer.index}. {layer.title}
                    </span>
                    <span className="text-[11px] text-[#4B6075] whitespace-nowrap shrink-0">
                      {layer.subtitle}
                    </span>
                  </div>
                  {isSelected && (
                    <div className="mt-2.5 pt-2.5 border-t border-[#D7E1EC] panel-enter">
                      <p className="font-mono text-xs text-[#0B4F8A] break-words">
                        {active.value}
                      </p>
                      <p className="text-xs text-[#4B6075] mt-1.5 leading-relaxed">
                        {active.detail}
                      </p>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
