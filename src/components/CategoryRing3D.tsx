import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Filter } from 'lucide-react';
import { MedicineItem, PharmacyMode } from '../types/pharmacy';
import { formatCurrency } from '../data/defaultData';
import { useI18n } from '../i18n/I18nContext';

interface CategoryRing3DProps {
  medicines: MedicineItem[];
  mode: PharmacyMode;
  onSelectCategory: (category: string) => void;
}

/**
 * Flavor Ring-inspired spinnable 3D carousel ring showcasing live therapeutic
 * medicine categories from the current stock register. Click any card to inspect
 * or filter the public price table straight to that category.
 */
export function CategoryRing3D({
  medicines,
  mode,
  onSelectCategory,
}: CategoryRing3DProps) {
  const { dict, tr, formatCategory } = useI18n();
  const [viewportW, setViewportW] = useState<number>(() =>
    typeof window === 'undefined' ? 1200 : window.innerWidth
  );

  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const categories = useMemo(() => {
    const map = new Map<
      string,
      { name: string; count: number; inStock: number; avgPtc: number; sample: string }
    >();
    medicines.forEach((m) => {
      const existing = map.get(m.category);
      if (existing) {
        existing.avgPtc = (existing.avgPtc * existing.count + m.ptc) / (existing.count + 1);
        existing.count += 1;
        if (m.stockStatus !== 'out_of_stock') existing.inStock += 1;
      } else {
        map.set(m.category, {
          name: m.category,
          count: 1,
          inStock: m.stockStatus !== 'out_of_stock' ? 1 : 0,
          avgPtc: m.ptc,
          sample: m.brandName,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 8);
  }, [medicines]);

  const [activeIndex, setActiveIndex] = useState(0);

  if (categories.length < 3) return null;

  const angleStep = 360 / categories.length;
  const isCompact = viewportW < 640;
  const radius = isCompact
    ? Math.min(200, Math.max(170, categories.length * 24))
    : Math.min(340, Math.max(245, categories.length * 42));
  const currentCat = categories[((activeIndex % categories.length) + categories.length) % categories.length];

  function rotate(dir: number) {
    setActiveIndex((prev) => prev + dir);
  }

  return (
    <section className="py-16 lg:py-22 border-b border-[#D7E1EC] bg-gradient-to-b from-[#F6F8FB] to-[#EDF2F7] overflow-x-clip">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#0B4F8A] mb-2">
              {dict.ring.eyebrow}
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0B1B2B]">
              {dict.ring.title}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => rotate(-1)}
              aria-label={dict.ring.prevAria}
              className="w-10 h-10 rounded-lg bg-white border border-[#D7E1EC] text-[#0B1B2B] hover:border-[#0B4F8A] hover:text-[#0B4F8A] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => rotate(1)}
              aria-label={dict.ring.nextAria}
              className="w-10 h-10 rounded-lg bg-white border border-[#D7E1EC] text-[#0B1B2B] hover:border-[#0B4F8A] hover:text-[#0B4F8A] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 3D Ring Carousel Viewport */}
        <div
          className="relative h-[230px] sm:h-[270px] flex items-center justify-center overflow-x-clip"
          style={{ perspective: '1300px' }}
        >
          <div
            className="relative w-[190px] sm:w-[240px] h-[165px] sm:h-[170px]"
            style={{
              transformStyle: 'preserve-3d',
              transform: `translateZ(-${radius}px) rotateY(${-activeIndex * angleStep}deg)`,
              transition: 'transform 680ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {categories.map((cat, idx) => {
              const cardAngle = idx * angleStep;
              const isFront =
                ((activeIndex % categories.length) + categories.length) % categories.length === idx;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => {
                    if (isFront) {
                      onSelectCategory(cat.name);
                    } else {
                      // Shortest spin to target index
                      const len = categories.length;
                      const currentMod = ((activeIndex % len) + len) % len;
                      let delta = idx - currentMod;
                      if (delta > len / 2) delta -= len;
                      if (delta < -len / 2) delta += len;
                      setActiveIndex((prev) => prev + delta);
                    }
                  }}
                  style={{
                    transform: `rotateY(${cardAngle}deg) translateZ(${radius}px)`,
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                  }}
                  className={`absolute inset-0 rounded-2xl border p-5 flex flex-col justify-between text-left transition-all duration-300 cursor-pointer ${
                    isFront
                      ? 'bg-[#0B4F8A] text-white border-[#083A66] shadow-[0_24px_48px_-18px_rgba(11,79,138,0.48)]'
                      : 'bg-white text-[#0B1B2B] border-[#C6D6E5] shadow-[0_14px_30px_-18px_rgba(11,27,43,0.18)] opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={isFront ? 'text-[#CFE3F6] font-mono' : 'text-[#0B4F8A] font-mono'}>
                      {cat.count} {(cat.count === 1 ? dict.common.item : dict.common.items).toUpperCase()}
                    </span>
                    <span className={isFront ? 'text-[#7DD3C8]' : 'text-[#0F766E]'}>
                      {tr(dict.ring.inStockShort, { count: cat.inStock })}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-serif text-xl leading-tight">{formatCategory(cat.name)}</h3>
                    <p className={`text-xs mt-1 truncate ${isFront ? 'text-white/80' : 'text-[#4B6075]'}`}>
                      {cat.sample}
                    </p>
                  </div>

                  <div
                    className={`pt-2.5 border-t text-xs flex items-center justify-between ${
                      isFront ? 'border-white/20 text-[#DCEBFB]' : 'border-[#EDF2F7] text-[#4B6075]'
                    }`}
                  >
                    <span>{mode === 'hospital' ? dict.ring.avgPtc : dict.ring.clickToView}</span>
                    {mode === 'hospital' && (
                      <span className="font-mono tabular-nums font-medium">
                        {formatCurrency(cat.avgPtc)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom quick action for active category */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs">
          <span className="text-[#4B6075]">
            {dict.ring.focused} <strong className="text-[#0B1B2B]">{formatCategory(currentCat.name)}</strong> ({currentCat.count} {dict.ring.medicinesWord})
          </span>
          <button
            type="button"
            onClick={() => onSelectCategory(currentCat.name)}
            className="btn-clinical-sheen inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] transition-colors cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5" aria-hidden="true" />
            {tr(dict.ring.filterByBtn, { category: formatCategory(currentCat.name) })}
          </button>
        </div>
      </div>
    </section>
  );
}
