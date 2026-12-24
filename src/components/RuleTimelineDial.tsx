import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

/**
 * Era Dial-inspired interactive rotating circular timeline dial displaying
 * the key rollout dates from the UP Pharmacy Website Rule summary PDF.
 */
export function RuleTimelineDial() {
  const { dict } = useI18n();
  const milestones = dict.timeline.milestones;
  const [activeIdx, setActiveIdx] = useState(4); // Default on upcoming deadline
  const total = milestones.length;
  const stepDeg = 360 / total;
  const dialRotation = -activeIdx * stepDeg;
  const active = milestones[activeIdx];

  function move(dir: number) {
    setActiveIdx((prev) => (prev + dir + total) % total);
  }

  return (
    <section className="py-16 lg:py-22 border-b border-[#D7E1EC] bg-white overflow-x-clip">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Interactive Circular Era Dial */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="relative w-[250px] h-[250px] sm:w-[330px] sm:h-[330px] max-w-full">
              {/* Outer static reticle */}
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full border border-[#D7E1EC] bg-[#F6F8FB]"
              />
              {/* Active top pointer triangle */}
              <div
                aria-hidden="true"
                className="w-0 h-0 border-l-[7px] border-l-transparent border-r-[7px] border-r-transparent border-t-[10px] border-t-[#0B4F8A] absolute top-1 left-1/2 -translate-x-1/2 z-20"
              />

              {/* Rotating dial ring with clickable milestone dates */}
              <div
                style={{
                  transform: `rotate(${dialRotation}deg)`,
                  transition: 'transform 640ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
                className="relative w-full h-full rounded-full"
              >
                {/* Decorative calibrated tick marks */}
                {Array.from({ length: 20 }).map((_, i) => (
                  <span
                    key={`tick-${i}`}
                    aria-hidden="true"
                    style={{
                      transform: `rotate(${i * 18}deg)`,
                    }}
                    className="absolute inset-3 pointer-events-none"
                  >
                    <span className="block w-[1.5px] h-2 bg-[#B8CDE0] mx-auto" />
                  </span>
                ))}

                {milestones.map((m, idx) => {
                  const angle = idx * stepDeg;
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={m.dateShort}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      style={{
                        transform: `rotate(${angle}deg)`,
                      }}
                      className="absolute inset-0 flex justify-center pt-7 cursor-pointer focus-visible:outline-none"
                      aria-label={`Select ${m.dateShort} ${m.year}: ${m.title}`}
                    >
                      <span
                        style={{
                          transform: `rotate(${-(angle + dialRotation)}deg)`,
                          transition: 'transform 640ms cubic-bezier(0.16, 1, 0.3, 1)',
                        }}
                        className={`font-mono text-[11px] font-semibold px-2.5 py-1 rounded-md whitespace-nowrap transition-colors ${
                          isActive
                            ? 'bg-[#0B4F8A] text-white shadow-sm'
                            : 'bg-white border border-[#C6D6E5] text-[#4B6075] hover:text-[#0B1B2B]'
                        }`}
                      >
                        {m.dateShort}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Center static readout hub */}
              <div className="absolute inset-[64px] sm:inset-[88px] rounded-full bg-white border border-[#C6D6E5] shadow-[0_14px_34px_-18px_rgba(11,79,138,0.28)] flex flex-col items-center justify-center text-center p-3 sm:p-4 z-10">
                <span className="text-[10px] font-mono tracking-[0.14em] text-[#0F766E] uppercase">
                  {active.note}
                </span>
                <span className="font-serif text-3xl sm:text-4xl text-[#0B1B2B] mt-1 leading-none">
                  {active.dateShort}
                </span>
                <span className="font-mono text-xs text-[#4B6075] mt-1">{active.year}</span>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => move(-1)}
                aria-label={dict.timeline.prevAria}
                className="w-10 h-10 rounded-lg bg-[#F6F8FB] border border-[#D7E1EC] text-[#0B1B2B] hover:border-[#0B4F8A] hover:text-[#0B4F8A] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="font-mono text-xs text-[#4B6075]">
                0{activeIdx + 1} / 0{total}
              </span>
              <button
                type="button"
                onClick={() => move(1)}
                aria-label={dict.timeline.nextAria}
                className="w-10 h-10 rounded-lg bg-[#F6F8FB] border border-[#D7E1EC] text-[#0B1B2B] hover:border-[#0B4F8A] hover:text-[#0B4F8A] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Right Active Milestone Story */}
          <div className="lg:col-span-7">
            <p className="text-xs font-medium tracking-wide text-[#0B4F8A] mb-2">
              {dict.timeline.eyebrow}
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0B1B2B]">
              {dict.timeline.title}
            </h2>

            <div
              key={`${active.dateShort}-${active.year}`}
              className="mt-7 p-6 sm:p-8 rounded-2xl bg-[#F6F8FB] border border-[#D7E1EC] panel-enter"
            >
              <p className="font-mono text-xs text-[#0F766E] tracking-wide">
                {active.dateShort} {active.year} · {active.note}
              </p>
              <h3 className="font-serif text-2xl sm:text-3xl text-[#0B1B2B] mt-2">
                {active.title}
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-[#4B6075]">{active.summary}</p>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {milestones.map((m, idx) => (
                <button
                  key={m.dateShort}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
                    idx === activeIdx
                      ? 'bg-[#0B4F8A] text-white border-[#0B4F8A]'
                      : 'bg-white text-[#4B6075] border-[#D7E1EC] hover:border-[#0B4F8A]'
                  }`}
                >
                  {m.dateShort}
                </button>
              ))}
            </div>

            <p className="mt-5 text-xs text-[#4B6075] leading-relaxed">
              {dict.timeline.disclaimer}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
