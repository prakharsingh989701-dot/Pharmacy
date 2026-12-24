import { useEffect, useRef, useState } from 'react';
import { Lock, MessageCircle, Phone, Printer, QrCode, Search } from 'lucide-react';
import {
  DEFAULT_MEDICINES,
  DEFAULT_PROFILE,
  formatIndianDate,
  isUpdateOverdue,
} from './data/defaultData';
import {
  MedicineItem,
  PharmacyMode,
  PharmacyProfile,
} from './types/pharmacy';
import { normalizePhoneForWhatsApp } from './utils/stock';
import { MedicineTable } from './components/MedicineTable';
import { QrPosterSection } from './components/QrPosterSection';
import { AdminPage } from './components/AdminPage';
import { ComplianceGuidePage } from './components/ComplianceGuidePage';
import { PharmacyHero3D } from './components/PharmacyHero3D';
import { HeroMotionCanvas } from './components/HeroMotionCanvas';
import { SplitFlapText } from './components/SplitFlapText';
import { ScrollRevealText } from './components/ScrollRevealText';
import { PharmacistBadge3D } from './components/PharmacistBadge3D';
import { DisclosureStack3D } from './components/DisclosureStack3D';
import { CategoryRing3D } from './components/CategoryRing3D';
import { ComplianceJourney } from './components/ComplianceJourney';
import { RevealOnScroll } from './components/RevealOnScroll';
import { DepartureBoard } from './components/DepartureBoard';
import { BlueprintTabs } from './components/BlueprintTabs';
import { RuleTimelineDial } from './components/RuleTimelineDial';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { useI18n } from './i18n/I18nContext';

function getCurrentRoute(): string {
  const path = window.location.pathname;
  if (path.startsWith('/admin')) return '/admin';
  if (path.startsWith('/compliance-guide')) return '/compliance-guide';
  return '/';
}

export default function App() {
  const { dict, tr } = useI18n();
  const [route, setRoute] = useState<string>(() => getCurrentRoute());
  const [profile, setProfile] = useState<PharmacyProfile>(DEFAULT_PROFILE);
  const [medicines, setMedicines] = useState<MedicineItem[]>(DEFAULT_MEDICINES);
  const [pharmacistImgFailed, setPharmacistImgFailed] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [scrollProgress, setScrollProgress] = useState(0);
  const heroSectionRef = useRef<HTMLElement>(null);

  // Navigate client-side without full page reload
  function navigate(nextPath: string) {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(nextPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  useEffect(() => {
    const onPopState = () => setRoute(getCurrentRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load live persisted data from server API on boot
  useEffect(() => {
    let active = true;
    fetch('/api/public/data')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.profile) setProfile(data.profile);
        if (Array.isArray(data.medicines)) setMedicines(data.medicines);
      })
      .catch(() => {
        // Keep seeded initial data if network is transiently unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync canonical tag & page title per route
  useEffect(() => {
    const origin = window.location.origin;
    const canonicalHref = `${origin}${route === '/' ? '/' : route}`;
    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonicalHref;

    if (route === '/compliance-guide') {
      document.title = dict.hero.guideMetaTitle;
    } else if (route === '/admin') {
      document.title = tr(dict.hero.adminMetaTitle, { name: profile.name });
    } else if (route === '/') {
      document.title = tr(dict.hero.metaTitle, { name: profile.name });
    }
  }, [route, profile.name, dict.hero.guideMetaTitle, dict.hero.adminMetaTitle, dict.hero.metaTitle, tr]);

  useEffect(() => {
    if (route !== '/') return;
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      const pct = total > 0 ? Math.min(Math.max(window.scrollY / total, 0), 1) : 0;
      setScrollProgress(pct);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [route]);

  if (route === '/admin') {
    return (
      <AdminPage
        onNavigateHome={() => navigate('/')}
        onPublicDataSync={(nextProfile, nextMedicines) => {
          setProfile(nextProfile);
          setMedicines(nextMedicines);
        }}
      />
    );
  }

  if (route === '/compliance-guide') {
    return (
      <ComplianceGuidePage
        profile={profile}
        onNavigate={navigate}
      />
    );
  }

  const lastUpdatedFormatted = formatIndianDate(profile.lastUpdated);
  const nextUpdateFormatted = formatIndianDate(profile.nextUpdateDue);
  const { daysAgo, overdue } = isUpdateOverdue(profile.lastUpdated);
  const inStockCount = medicines.filter((m) => m.stockStatus === 'in_stock').length;
  const lowStockCount = medicines.filter((m) => m.stockStatus === 'low_stock').length;
  const outOfStockCount = medicines.filter((m) => m.stockStatus === 'out_of_stock').length;
  const availableCount = inStockCount + lowStockCount;

  const telHref = `tel:${profile.contactPhone.replace(/[^+0-9]/g, '')}`;
  const waNumber = normalizePhoneForWhatsApp(profile.whatsappNumber || profile.contactPhone);
  const waHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(
    tr(dict.hero.waMessage, { name: profile.name })
  )}`;

  function handleModeChange(mode: PharmacyMode) {
    setProfile((prev) => ({ ...prev, mode }));
  }

  function handleSelectRingCategory(cat: string) {
    setCategoryFilter(cat);
    const el = document.getElementById('price-list');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const marqueeItems = [
    tr(dict.hero.marqueeLicence, { num: profile.licences[0]?.number ?? 'VERIFIED' }),
    dict.hero.marqueeNoLogin,
    tr(dict.hero.marqueeWeeklyUpdate, { date: lastUpdatedFormatted.toUpperCase() }),
    profile.mode === 'hospital' ? dict.hero.marqueeHospitalPtr : dict.hero.marqueeRetailStock,
    tr(dict.hero.marqueePharmacist, { reg: profile.pharmacist.registrationNumber }),
    dict.hero.marqueeQrReady,
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F6F8FB] text-[#0B1B2B] flex flex-col pb-16 md:pb-0">
      {/* Top Bar Contract: strictly 3 zones, single line, NO edit controls exposed to public */}
      <header className="sticky top-0 z-40 bg-[#FFFFFF]/95 backdrop-blur-xs border-b border-[#D7E1EC]">
        <div
          aria-hidden="true"
          className="h-[2.5px] bg-gradient-to-r from-[#0B4F8A] via-[#0E7490] to-[#0F766E] origin-left transition-transform duration-75"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />
        <div className="max-w-[1200px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-6 min-w-0">
          <a
            href="#licence"
            className="font-serif text-base sm:text-xl font-semibold tracking-tight text-[#0B1B2B] whitespace-nowrap truncate min-w-0 max-w-[155px] sm:max-w-none"
          >
            {profile.name}
          </a>

          <nav
            aria-label={dict.nav.primaryAria}
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#4B6075]"
          >
            <a
              href="#licence"
              className="hover:text-[#0B4F8A] transition-colors whitespace-nowrap shrink-0"
            >
              {dict.nav.licence}
            </a>
            <a
              href="#pharmacist"
              className="hover:text-[#0B4F8A] transition-colors whitespace-nowrap shrink-0"
            >
              {dict.nav.pharmacist}
            </a>
            <a
              href="#price-list"
              className="hover:text-[#0B4F8A] transition-colors whitespace-nowrap shrink-0"
            >
              {dict.nav.priceList}
            </a>
            <a
              href="#counter-qr"
              className="hover:text-[#0B4F8A] transition-colors whitespace-nowrap shrink-0"
            >
              {dict.nav.counterQr}
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <LanguageSwitcher />
            <a
              href={telHref}
              className="btn-clinical-sheen inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] transition-colors whitespace-nowrap shrink-0"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{dict.common.callPharmacy}</span>
              <span className="sm:hidden">{dict.common.call}</span>
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-x-clip">
        {/* Institutional Hero & Drug Licence Disclosure */}
        <section
          ref={heroSectionRef}
          id="licence"
          className="relative overflow-hidden scroll-mt-20 border-b border-[#D7E1EC] bg-gradient-to-b from-[#FFFFFF] via-[#F7FAFE] to-[#EAF1F8]"
        >
          {/* Dantora double-helix ink flow + Artefakt cursor-lit grid lattice */}
          <HeroMotionCanvas hostRef={heroSectionRef} />

          <div className="relative z-10 max-w-[1200px] mx-auto px-5 sm:px-8 pt-10 pb-12 lg:pt-14 lg:pb-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              {/* Left Licence Identity */}
              <div className="lg:col-span-7 min-w-0 flex flex-col justify-between">
                <div>
                  <p className="mist-rise-1 text-xs font-medium tracking-wide text-[#0B4F8A]">
                    {tr(dict.hero.eyebrow, { district: profile.district })}
                  </p>
                  <h1 className="mist-rise-2 font-serif text-[clamp(2.1rem,3.8vw,3.35rem)] leading-[1.08] font-normal tracking-tight text-[#0B1B2B] mt-3">
                    {profile.name}
                  </h1>
                  <p className="mist-rise-3 mt-4 text-[15px] sm:text-base leading-relaxed text-[#4B6075] max-w-xl">
                    {dict.hero.subtitle}
                  </p>

                  {/* Hairline Licence & Premises Grid */}
                  <dl className="mist-rise-4 mt-7 border-t border-[#D7E1EC] divide-y divide-[#EDF2F7] text-sm max-w-2xl">
                    <div className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
                      <dt className="sm:col-span-4 text-xs font-medium text-[#4B6075]">
                        {dict.hero.licenceHolder}
                      </dt>
                      <dd className="sm:col-span-8 font-medium text-[#0B1B2B]">
                        {profile.licenceHolderName}
                      </dd>
                    </div>
                    <div className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
                      <dt className="sm:col-span-4 text-xs font-medium text-[#4B6075]">
                        {dict.hero.drugLicenceNumbers}
                      </dt>
                      <dd className="sm:col-span-8 space-y-1">
                        {profile.licences.map((lic) => (
                          <div
                            key={lic.id}
                            className="flex flex-wrap items-baseline justify-between gap-2"
                          >
                            <span className="font-mono text-xs sm:text-[13px] font-medium text-[#0B1B2B] break-all sm:break-normal">
                              {lic.number}
                            </span>
                            <span className="text-xs text-[#4B6075]">{lic.formType}</span>
                          </div>
                        ))}
                      </dd>
                    </div>
                    <div className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
                      <dt className="sm:col-span-4 text-xs font-medium text-[#4B6075]">
                        {dict.hero.licensedPremises}
                      </dt>
                      <dd className="sm:col-span-8 text-[#0B1B2B] leading-snug">
                        {profile.address}, {profile.district} – {profile.pincode}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mist-rise-4 mt-7 flex flex-wrap items-center gap-3">
                  <a
                    href="#price-list"
                    className="btn-clinical-sheen inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] transition-colors whitespace-nowrap shrink-0"
                  >
                    {dict.hero.browseStockBtn}
                  </a>
                  <a
                    href="#counter-qr"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0B1B2B] bg-white border border-[#C6D6E5] rounded-lg hover:bg-[#EDF2F7] transition-colors whitespace-nowrap shrink-0"
                  >
                    <QrCode className="w-4 h-4 text-[#0B4F8A]" aria-hidden="true" />
                    {dict.hero.counterQrBtn}
                  </a>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F766E] bg-[#0F766E]/8 border border-[#0F766E]/25 rounded-lg hover:bg-[#0F766E]/15 transition-colors whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    {dict.common.whatsapp}
                  </a>
                </div>
              </div>

              {/* Right Interactive 3D Pharmacy Centerpiece (with Counter Photo toggle) */}
              <PharmacyHero3D
                pharmacyName={profile.name}
                operatingHours={profile.operatingHours}
                contactPhone={profile.contactPhone}
              />
            </div>

            {/* Full-Width 4-Column Elevated Disclosure Strip with Vitre Split-Flap Reveals */}
            <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mist-rise-4">
              <div className="min-w-0 bg-white/95 border border-[#D7E1EC] rounded-xl p-3.5 sm:p-5 elevated-card elevated-card-hover">
                <p className="text-xs text-[#4B6075]">{dict.hero.lastStockUpdate}</p>
                <p className="mt-1.5 text-sm sm:text-lg font-medium text-[#0B1B2B] break-words">
                  <SplitFlapText text={lastUpdatedFormatted.toUpperCase()} delayMs={60} className="break-words" />
                </p>
                <p className={`text-xs mt-1 ${overdue ? 'text-[#B45309] font-medium' : 'text-[#0F766E]'}`}>
                  {overdue
                    ? tr(dict.hero.weeklyRefreshDue, { days: daysAgo })
                    : tr(dict.hero.nextUpdate, { date: nextUpdateFormatted })}
                </p>
              </div>

              <div className="min-w-0 bg-white/95 border border-[#D7E1EC] rounded-xl p-3.5 sm:p-5 elevated-card elevated-card-hover">
                <p className="text-xs text-[#4B6075]">{dict.hero.medicinesListed}</p>
                <p className="mt-1.5 text-sm sm:text-lg font-medium text-[#0B1B2B] break-words">
                  <SplitFlapText
                    text={`${medicines.length} ${dict.common.items.toUpperCase()}`}
                    delayMs={150}
                    className="break-words"
                  />
                </p>
                <p className="text-xs text-[#4B6075] mt-1">
                  {tr(dict.hero.availableAtCounter, { count: availableCount })}
                </p>
              </div>

              <div className="min-w-0 bg-white/95 border border-[#D7E1EC] rounded-xl p-3.5 sm:p-5 elevated-card elevated-card-hover">
                <p className="text-xs text-[#4B6075]">{dict.hero.disclosureFormat}</p>
                <p className="mt-1.5 text-sm sm:text-lg font-medium text-[#0B1B2B] break-words">
                  <SplitFlapText
                    text={profile.mode === 'hospital' ? dict.hero.hospitalLabel : dict.hero.retailLabel}
                    delayMs={240}
                    className="break-words"
                  />
                </p>
                <p className="text-xs text-[#4B6075] mt-1">
                  {profile.mode === 'hospital' ? dict.hero.includesPtrPtc : dict.hero.stockListPublished}
                </p>
              </div>

              <div className="min-w-0 bg-white/95 border border-[#D7E1EC] rounded-xl p-3.5 sm:p-5 elevated-card elevated-card-hover">
                <p className="text-xs text-[#4B6075]">{dict.hero.patientAccess}</p>
                <p className="mt-1.5 text-sm sm:text-lg font-medium text-[#0B1B2B] break-words">
                  <SplitFlapText text={dict.hero.openPublic} delayMs={320} className="break-words" />
                </p>
                <p className="text-xs text-[#4B6075] mt-1">
                  {dict.hero.noLoginRequired}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Departure Board-inspired Live Mechanical Split-Flap Disclosure Board */}
        <DepartureBoard
          profile={profile}
          totalMedicines={medicines.length}
          inStockCount={inStockCount}
          lowStockCount={lowStockCount}
          outOfStockCount={outOfStockCount}
        />

        {/* Riso Room-inspired Continuous Editorial Disclosure Belt */}
        <div
          aria-label="Key disclosure highlights"
          className="marquee-wrap w-full max-w-full overflow-hidden border-b border-[#D7E1EC] bg-[#EDF2F7] py-4"
        >
          <div className="marquee-track items-center gap-10">
            {[...marqueeItems, ...marqueeItems].map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="font-mono text-xs sm:text-[13px] font-medium tracking-[0.14em] text-[#0B4F8A] whitespace-nowrap shrink-0 flex items-center gap-10"
              >
                <span>{item}</span>
                <span className="text-[#0F766E] font-serif text-base" aria-hidden="true">
                  +
                </span>
              </span>
            ))}
          </div>
        </div>

        {/* Registered Pharmacist Disclosure Section with Crew Badges swinging 3D Lanyard ID */}
        <section id="pharmacist" className="scroll-mt-20 py-14 lg:py-20 border-b border-[#D7E1EC] bg-white overflow-x-clip">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
            <RevealOnScroll className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
              <div className="lg:col-span-5 min-w-0 flex justify-center">
                <PharmacistBadge3D
                  pharmacist={profile.pharmacist}
                  pharmacyName={profile.name}
                  licenceNumber={profile.licences[0]?.number ?? 'N/A'}
                  failed={pharmacistImgFailed}
                  onError={() => setPharmacistImgFailed(true)}
                />
              </div>

              <div className="lg:col-span-7 min-w-0">
                <p className="text-xs font-medium tracking-wide text-[#0B4F8A] mb-2">
                  {dict.pharmacist.eyebrow}
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0B1B2B]">
                  {profile.pharmacist.name}
                </h2>
                <p className="mt-2 text-[15px] text-[#4B6075]">
                  {profile.pharmacist.qualification}
                </p>

                <dl className="mt-7 border-t border-[#D7E1EC] divide-y divide-[#D7E1EC] text-sm max-w-2xl">
                  <div className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
                    <dt className="sm:col-span-5 text-xs font-medium text-[#4B6075]">
                      {dict.pharmacist.regNo}
                    </dt>
                    <dd className="sm:col-span-7 font-mono font-medium text-[#0B1B2B]">
                      {profile.pharmacist.registrationNumber}
                    </dd>
                  </div>
                  <div className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
                    <dt className="sm:col-span-5 text-xs font-medium text-[#4B6075]">
                      {dict.pharmacist.authority}
                    </dt>
                    <dd className="sm:col-span-7 text-[#0B1B2B]">
                      {profile.pharmacist.councilName}
                    </dd>
                  </div>
                  <div className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
                    <dt className="sm:col-span-5 text-xs font-medium text-[#4B6075]">
                      {dict.pharmacist.dutyHours}
                    </dt>
                    <dd className="sm:col-span-7 text-[#0B1B2B]">
                      {profile.pharmacist.dutyHours}
                    </dd>
                  </div>
                  <div className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
                    <dt className="sm:col-span-5 text-xs font-medium text-[#4B6075]">
                      {dict.pharmacist.guidance}
                    </dt>
                    <dd className="sm:col-span-7 text-[#4B6075] leading-relaxed">
                      {dict.pharmacist.guidanceText}
                    </dd>
                  </div>
                </dl>
              </div>
            </RevealOnScroll>
          </div>
        </section>

        {/* Process Layers-inspired Exploded 3D Compliance Architecture */}
        <DisclosureStack3D profile={profile} medicineCount={medicines.length} />

        {/* Flavor Ring-inspired Spinnable 3D Medicine Category Carousel */}
        <CategoryRing3D
          medicines={medicines}
          mode={profile.mode}
          onSelectCategory={handleSelectRingCategory}
        />

        {/* Searchable Medicine Stock & PTR/PTC Price Table */}
        <MedicineTable
          medicines={medicines}
          mode={profile.mode}
          onModeChange={handleModeChange}
          lastUpdatedFormatted={lastUpdatedFormatted}
          nextUpdateFormatted={nextUpdateFormatted}
          categoryFilter={categoryFilter}
          onCategoryFilterChange={setCategoryFilter}
        />

        {/* Kimi-inspired Scroll-Drawn Circuit Journey */}
        <ComplianceJourney
          lastUpdatedIso={profile.lastUpdated}
          licenceCount={profile.licences.length}
          medicineCount={medicines.length}
          mode={profile.mode}
        />

        {/* Blueprint Tabs-inspired Interactive SVG Compliance Schematic */}
        <BlueprintTabs />

        {/* Era Dial-inspired Circular Rollout Timeline Dial */}
        <RuleTimelineDial />

        {/* Halden-inspired Scroll-Driven Transparency Manifesto */}
        <ScrollRevealText
          eyebrow={dict.pledge.eyebrow}
          text={dict.pledge.text}
          footnote={dict.pledge.footnote}
        />

        {/* Print-Ready Counter QR Poster */}
        <QrPosterSection profile={profile} />
      </main>

      {/* Honest Institutional Footer */}
      <footer className="bg-white py-12 overflow-x-clip">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#D7E1EC]">
            <div className="md:col-span-7 min-w-0">
              <p className="font-serif text-lg font-semibold text-[#0B1B2B]">{profile.name}</p>
              <p className="mt-2 text-xs leading-relaxed text-[#4B6075] max-w-2xl">
                {dict.footer.disclaimer}
              </p>
              <button
                type="button"
                onClick={() => navigate('/compliance-guide')}
                className="mt-3 text-xs font-medium text-[#0B4F8A] hover:underline cursor-pointer"
              >
                {dict.footer.guideLink}
              </button>
            </div>
            <div className="md:col-span-5 md:text-right flex flex-col md:items-end justify-between gap-4">
              <div className="text-xs text-[#4B6075] space-y-1">
                <p className="font-medium text-[#0B1B2B]">{profile.contactPhone}</p>
                <p>
                  {profile.district} – {profile.pincode}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={telHref}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1B2B] bg-[#EDF2F7] rounded-lg hover:bg-[#D7E1EC] transition-colors whitespace-nowrap shrink-0"
                >
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  {dict.common.call}
                </a>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F766E] bg-[#0F766E]/10 rounded-lg hover:bg-[#0F766E]/18 transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  {dict.common.whatsapp}
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  {dict.common.printQrPoster}
                </button>
              </div>
            </div>
          </div>
          <div className="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#4B6075]">
            <span>© {new Date().getFullYear()} {profile.name}</span>
            <div className="flex flex-wrap items-center gap-4">
              <span>
                {tr(dict.footer.lastUpdatedLine, {
                  updated: lastUpdatedFormatted,
                  next: nextUpdateFormatted,
                })}
              </span>
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/admin');
                }}
                className="inline-flex items-center gap-1 text-[#4B6075]/75 hover:text-[#0B4F8A] transition-colors"
              >
                <Lock className="w-3 h-3" aria-hidden="true" />
                {dict.common.staffLogin}
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Action Bar (Call / WhatsApp / Search Prices) */}
      <nav
        aria-label={dict.nav.mobileAria}
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-xs border-t border-[#D7E1EC] grid grid-cols-3 divide-x divide-[#EDF2F7]"
      >
        <a
          href={telHref}
          className="h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#0B4F8A]"
        >
          <Phone className="w-4 h-4" aria-hidden="true" />
          {dict.common.call}
        </a>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#0F766E]"
        >
          <MessageCircle className="w-4 h-4" aria-hidden="true" />
          {dict.common.whatsapp}
        </a>
        <a
          href="#price-list"
          className="h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#0B1B2B]"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          {dict.common.prices}
        </a>
      </nav>
    </div>
  );
}
