import { useState } from 'react';
import { Check, Minus } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

type BlueprintTabId = 'hospital' | 'retail' | 'not_required';

interface BlueprintSpec {
  id: BlueprintTabId;
  tabLabel: string;
  heading: string;
  subtitle: string;
  items: Array<{ title: string; note: string; required: boolean }>;
  diagramTitle: string;
  columns: string[];
  tag: string;
}

/**
 * Blueprint Tabs-inspired technical schematic viewer:
 * Switching tabs dynamically re-plots a clean architectural SVG blueprint of the page
 * layout alongside the exact requirement checklist from the UP Pharmacy Rule PDF.
 */
export function BlueprintTabs() {
  const { dict } = useI18n();
  const [activeId, setActiveId] = useState<BlueprintTabId>('hospital');

  const specs: Record<BlueprintTabId, BlueprintSpec> = {
    hospital: {
      id: 'hospital',
      tabLabel: dict.blueprint.tabHospital,
      heading: dict.blueprint.hospitalHeading,
      subtitle: dict.blueprint.hospitalSub,
      diagramTitle: dict.blueprint.hospitalDiagram,
      columns: dict.blueprint.hospitalCols,
      tag: dict.blueprint.hospitalTag,
      items: dict.blueprint.hospitalItems.map((it) => ({ ...it, required: true })),
    },
    retail: {
      id: 'retail',
      tabLabel: dict.blueprint.tabRetail,
      heading: dict.blueprint.retailHeading,
      subtitle: dict.blueprint.retailSub,
      diagramTitle: dict.blueprint.retailDiagram,
      columns: dict.blueprint.retailCols,
      tag: dict.blueprint.retailTag,
      items: dict.blueprint.retailItems.map((it, i) => ({ ...it, required: i < 5 })),
    },
    not_required: {
      id: 'not_required',
      tabLabel: dict.blueprint.tabNotRequired,
      heading: dict.blueprint.nrHeading,
      subtitle: dict.blueprint.nrSub,
      diagramTitle: dict.blueprint.nrDiagram,
      columns: dict.blueprint.nrCols,
      tag: dict.blueprint.nrTag,
      items: dict.blueprint.nrItems.map((it) => ({ ...it, required: false })),
    },
  };

  const spec = specs[activeId];

  return (
    <section className="py-16 lg:py-22 border-b border-[#D7E1EC] bg-[#F6F8FB] overflow-x-clip">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-xl min-w-0">
            <p className="text-xs font-medium tracking-wide text-[#0B4F8A] mb-2">
              {dict.blueprint.eyebrow}
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0B1B2B]">
              {dict.blueprint.title}
            </h2>
            <p className="mt-2.5 text-[15px] text-[#4B6075] leading-relaxed">
              {dict.blueprint.subtitle}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={dict.blueprint.title}
            className="inline-flex items-center p-1 bg-white border border-[#D7E1EC] rounded-lg self-start lg:self-auto max-w-full overflow-x-auto"
          >
            {(Object.values(specs) as BlueprintSpec[]).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={activeId === item.id}
                onClick={() => setActiveId(item.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeId === item.id
                    ? 'bg-[#0B4F8A] text-white'
                    : 'text-[#4B6075] hover:text-[#0B1B2B]'
                }`}
              >
                {item.tabLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Re-Plotting SVG Architectural Blueprint */}
          <div className="lg:col-span-6 min-w-0 bg-[#0B2D4E] rounded-2xl border border-[#174673] p-5 sm:p-7 text-[#DCEBFB] flex flex-col justify-between overflow-hidden relative">
            {/* Fine blueprint drafting grid */}
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-25 pointer-events-none"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(147,197,253,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(147,197,253,0.35) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            />

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#3B73A5]/50 text-[10px] font-mono tracking-[0.16em]">
              <span className="text-[#93C5FD]">{spec.diagramTitle}</span>
              <span className="text-[#7DD3C8]">{spec.tag}</span>
            </div>

            <div key={spec.id} className="relative z-10 my-6 panel-enter">
              <svg
                viewBox="0 0 460 230"
                className="w-full h-auto"
                role="img"
                aria-label={`${spec.heading} wireframe diagram`}
              >
                {/* Outer page frame */}
                <rect
                  x="10"
                  y="10"
                  width="440"
                  height="210"
                  rx="8"
                  fill="rgba(8,23,38,0.45)"
                  stroke="#60A5FA"
                  strokeWidth="1.2"
                  strokeDasharray="4 3"
                />

                {/* Header Zone */}
                <rect x="26" y="26" width="275" height="44" rx="4" fill="rgba(147,197,253,0.12)" stroke="#93C5FD" strokeWidth="1" />
                <text x="38" y="45" fill="#FFFFFF" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
                  {dict.blueprint.svgHeader}
                </text>
                <text x="38" y="59" fill="#93C5FD" fontSize="8" fontFamily="IBM Plex Mono, monospace">
                  {activeId === 'not_required' ? dict.blueprint.svgHeaderSubNr : dict.blueprint.svgHeaderSubNormal}
                </text>

                {/* QR Zone */}
                <rect x="315" y="26" width="119" height="44" rx="4" fill="rgba(94,234,212,0.14)" stroke="#5EEAD4" strokeWidth="1" />
                <text x="374" y="45" textAnchor="middle" fill="#7DD3C8" fontSize="9" fontFamily="IBM Plex Mono, monospace">
                  {activeId === 'not_required' ? dict.blueprint.svgNoLogin : dict.blueprint.svgQr}
                </text>
                <text x="374" y="59" textAnchor="middle" fill="#DCEBFB" fontSize="7.5" fontFamily="IBM Plex Mono, monospace">
                  {activeId === 'not_required' ? dict.blueprint.svgNoCart : dict.blueprint.svgQrSub}
                </text>

                {/* Pharmacist / Secondary Row */}
                <rect x="26" y="84" width="408" height="36" rx="4" fill="rgba(147,197,253,0.08)" stroke="#60A5FA" strokeWidth="1" />
                <circle cx="48" cy="102" r="9" fill="none" stroke="#5EEAD4" strokeWidth="1.2" />
                <text x="68" y="100" fill="#FFFFFF" fontSize="9" fontFamily="IBM Plex Mono, monospace">
                  {activeId === 'not_required'
                    ? dict.blueprint.svgPharmNr
                    : dict.blueprint.svgPharmNormal}
                </text>
                <text x="68" y="112" fill="#93C5FD" fontSize="7.5" fontFamily="IBM Plex Mono, monospace">
                  {activeId === 'not_required'
                    ? dict.blueprint.svgPharmSubNr
                    : dict.blueprint.svgPharmSubNormal}
                </text>

                {/* Data Columns Block */}
                <rect x="26" y="134" width="408" height="70" rx="4" fill="rgba(8,23,38,0.6)" stroke="#93C5FD" strokeWidth="1" />
                <line x1="26" y1="156" x2="434" y2="156" stroke="#3B73A5" strokeWidth="1" />
                {spec.columns.map((col, idx) => {
                  const colW = 408 / spec.columns.length;
                  const cx = 26 + idx * colW + colW / 2;
                  return (
                    <g key={col}>
                      {idx > 0 && (
                        <line
                          x1={26 + idx * colW}
                          y1="134"
                          x2={26 + idx * colW}
                          y2="204"
                          stroke="#3B73A5"
                          strokeWidth="0.75"
                          strokeDasharray="2 3"
                        />
                      )}
                      <text
                        x={cx}
                        y="148"
                        textAnchor="middle"
                        fill="#7DD3C8"
                        fontSize="7"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {col}
                      </text>
                      <rect
                        x={26 + idx * colW + 10}
                        y="166"
                        width={colW - 20}
                        height="6"
                        rx="2"
                        fill="rgba(220,235,251,0.3)"
                      />
                      <rect
                        x={26 + idx * colW + 10}
                        y="180"
                        width={Math.max(18, colW - 28)}
                        height="6"
                        rx="2"
                        fill="rgba(220,235,251,0.18)"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="relative z-10 pt-4 border-t border-[#3B73A5]/50 flex items-center justify-between text-[11px] font-mono text-[#93C5FD]">
              <span>{dict.blueprint.svgRef}</span>
              <span>{dict.blueprint.svgScale}</span>
            </div>
          </div>

          {/* Right Requirement Breakdown */}
          <div
            key={`list-${spec.id}`}
            className="lg:col-span-6 min-w-0 bg-white border border-[#D7E1EC] rounded-2xl p-5 sm:p-8 flex flex-col justify-between panel-enter"
          >
            <div>
              <h3 className="font-serif text-2xl text-[#0B1B2B]">{spec.heading}</h3>
              <p className="mt-2 text-sm text-[#4B6075] leading-relaxed">{spec.subtitle}</p>

              <ul className="mt-6 divide-y divide-[#EDF2F7]">
                {spec.items.map((item) => (
                  <li key={item.title} className="py-3 flex items-start gap-3">
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                        item.required
                          ? 'bg-[#0F766E]/12 text-[#0F766E]'
                          : 'bg-[#EDF2F7] text-[#4B6075]'
                      }`}
                    >
                      {item.required ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-[#0B1B2B]">{item.title}</p>
                      <p className="text-xs text-[#4B6075] mt-0.5">{item.note}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <p className="mt-5 pt-4 border-t border-[#EDF2F7] text-xs text-[#4B6075]">
              {dict.blueprint.footerNote}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
