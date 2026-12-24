import { useEffect, useRef, useState } from 'react';
import { FileCheck2, QrCode, RefreshCw, ShieldCheck } from 'lucide-react';
import { formatIndianDate } from '../data/defaultData';
import { useI18n } from '../i18n/I18nContext';

interface ComplianceJourneyProps {
  lastUpdatedIso: string;
  licenceCount: number;
  medicineCount: number;
  mode: 'hospital' | 'retail';
}

/**
 * Kimi-inspired scroll-driven circuit lap path + sequential card landing:
 * As the user scrolls through this section, a crisp sapphire-emerald pulse line
 * draws across the 4 transparency steps and activates each stage smoothly.
 */
export function ComplianceJourney({
  lastUpdatedIso,
  licenceCount,
  medicineCount,
  mode,
}: ComplianceJourneyProps) {
  const { dict, tr } = useI18n();
  const sectionRef = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setProgress(1);
      return;
    }

    let rafId = 0;

    function update() {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.85;
      const end = vh * 0.25;
      const raw = (start - rect.top) / (start - end + rect.height * 0.25);
      setProgress(Math.max(0, Math.min(1, raw)));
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

  const steps = [
    {
      num: '01',
      title: dict.journey.s1Title,
      detail: dict.journey.s1Detail,
      meta: dict.journey.s1Meta,
      icon: QrCode,
      threshold: 0.08,
    },
    {
      num: '02',
      title: dict.journey.s2Title,
      detail: tr(dict.journey.s2Detail, { count: licenceCount }),
      meta: dict.journey.s2Meta,
      icon: ShieldCheck,
      threshold: 0.34,
    },
    {
      num: '03',
      title: mode === 'hospital' ? dict.journey.s3TitleHospital : dict.journey.s3TitleRetail,
      detail:
        mode === 'hospital'
          ? tr(dict.journey.s3DetailHospital, { count: medicineCount })
          : tr(dict.journey.s3DetailRetail, { count: medicineCount }),
      meta: mode === 'hospital' ? dict.journey.s3MetaHospital : dict.journey.s3MetaRetail,
      icon: FileCheck2,
      threshold: 0.6,
    },
    {
      num: '04',
      title: dict.journey.s4Title,
      detail: dict.journey.s4Detail,
      meta: tr(dict.journey.s4Meta, { date: formatIndianDate(lastUpdatedIso) }),
      icon: RefreshCw,
      threshold: 0.84,
    },
  ];

  // SVG stroke length along horizontal pulse track
  const dashOffset = 1000 * (1 - progress);

  return (
    <section
      ref={sectionRef}
      className="py-16 lg:py-22 border-b border-[#D7E1EC] bg-[#F6F8FB] relative overflow-hidden"
    >
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
          <div className="max-w-xl">
            <p className="text-xs font-medium tracking-wide text-[#0B4F8A] mb-2">
              {dict.journey.eyebrow}
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0B1B2B]">
              {dict.journey.title}
            </h2>
          </div>
          <p className="text-sm text-[#4B6075] max-w-sm leading-relaxed">
            {dict.journey.subtitle}
          </p>
        </div>

        {/* Animated SVG clinical pulse/circuit track (desktop) */}
        <div className="hidden lg:block relative mb-6 h-8" aria-hidden="true">
          <svg
            viewBox="0 0 1000 32"
            preserveAspectRatio="none"
            className="w-full h-full overflow-visible"
          >
            {/* Base quiet rail */}
            <path
              d="M0 16 L180 16 L192 5 L206 27 L218 16 L470 16 L482 6 L496 26 L508 16 L760 16 L772 6 L786 26 L798 16 L1000 16"
              fill="none"
              stroke="#D7E1EC"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Scroll-drawn sapphire-to-emerald pulse line */}
            <path
              d="M0 16 L180 16 L192 5 L206 27 L218 16 L470 16 L482 6 L496 26 L508 16 L760 16 L772 6 L786 26 L798 16 L1000 16"
              fill="none"
              stroke="url(#clinicalPulseGrad)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="1000"
              strokeDashoffset={dashOffset}
            />
            <defs>
              <linearGradient id="clinicalPulseGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#0B4F8A" />
                <stop offset="65%" stopColor="#0E7490" />
                <stop offset="100%" stopColor="#0F766E" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        {/* 4 Sequential Landing Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            const active = progress >= step.threshold;
            return (
              <div
                key={step.num}
                style={{
                  opacity: active ? 1 : 0.45,
                  transform: active
                    ? 'translateY(0px)'
                    : `translateY(${14 + idx * 4}px)`,
                  transition:
                    'opacity 480ms cubic-bezier(0.16, 1, 0.3, 1), transform 480ms cubic-bezier(0.16, 1, 0.3, 1), border-color 320ms ease, box-shadow 320ms ease',
                }}
                className={`rounded-2xl p-6 border bg-white ${
                  active
                    ? 'border-[#B8CDE0] shadow-[0_14px_34px_-18px_rgba(11,79,138,0.2)]'
                    : 'border-[#D7E1EC]'
                }`}
              >
                <div className="flex items-center justify-between mb-5">
                  <span
                    className={`font-mono text-xs font-medium transition-colors duration-300 ${
                      active ? 'text-[#0B4F8A]' : 'text-[#4B6075]'
                    }`}
                  >
                    {step.num}
                  </span>
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors duration-300 ${
                      active
                        ? 'bg-[#0B4F8A]/10 text-[#0B4F8A]'
                        : 'bg-[#EDF2F7] text-[#4B6075]'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <h3 className="text-[15px] font-semibold text-[#0B1B2B]">{step.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#4B6075]">{step.detail}</p>
                <p className="mt-4 pt-3 border-t border-[#EDF2F7] text-[11px] font-medium text-[#0F766E]">
                  {step.meta}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
