import { ArrowLeft, Check, FileText, Phone, QrCode, ShieldCheck } from 'lucide-react';
import { PharmacyProfile } from '../types/pharmacy';
import { normalizePhoneForWhatsApp } from '../utils/stock';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useI18n } from '../i18n/I18nContext';

interface ComplianceGuidePageProps {
  profile: PharmacyProfile;
  onNavigate: (path: string) => void;
}

export function ComplianceGuidePage({ profile, onNavigate }: ComplianceGuidePageProps) {
  const { dict } = useI18n();
  const waHref = `https://wa.me/${normalizePhoneForWhatsApp(profile.whatsappNumber || profile.contactPhone)}`;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F6F8FB] text-[#0B1B2B] flex flex-col">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#D7E1EC]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-[#0B4F8A] hover:text-[#083A66] cursor-pointer min-w-0 truncate"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{dict.guide.backBtn}</span>
          </button>
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <LanguageSwitcher />
            <a
              href={`tel:${profile.contactPhone.replace(/[^+0-9]/g, '')}`}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] transition-colors whitespace-nowrap shrink-0"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{dict.common.callPharmacy}</span>
              <span className="sm:hidden">{dict.common.call}</span>
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[960px] mx-auto px-5 sm:px-8 py-12 lg:py-16 space-y-12">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#0B4F8A] mb-2">
            {dict.guide.eyebrow}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-normal tracking-tight text-[#0B1B2B]">
            {dict.guide.title}
          </h1>
          <p className="mt-4 text-base text-[#4B6075] leading-relaxed">
            {dict.guide.subtitle}
          </p>
        </div>

        <section className="bg-white border border-[#D7E1EC] rounded-2xl p-6 sm:p-8 elevated-card">
          <h2 className="font-serif text-2xl text-[#0B1B2B] flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0B4F8A] shrink-0" aria-hidden="true" />
            {dict.guide.checklistTitle}
          </h2>
          <ul className="mt-5 divide-y divide-[#EDF2F7] text-sm">
            {dict.guide.checklist.map((item) => (
              <li key={item} className="py-3 flex items-start gap-3">
                <Check className="w-4 h-4 text-[#0F766E] mt-0.5 shrink-0" aria-hidden="true" />
                <span className="text-[#0B1B2B]">{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#D7E1EC] rounded-2xl p-6">
            <h3 className="font-serif text-xl text-[#0B1B2B] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0B4F8A] shrink-0" aria-hidden="true" />
              {dict.guide.ptrTitle}
            </h3>
            <p className="mt-3 text-sm text-[#4B6075] leading-relaxed">
              {dict.guide.ptrBody}
            </p>
          </div>
          <div className="bg-white border border-[#D7E1EC] rounded-2xl p-6">
            <h3 className="font-serif text-xl text-[#0B1B2B] flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
              {dict.guide.qrTitle}
            </h3>
            <p className="mt-3 text-sm text-[#4B6075] leading-relaxed">
              {dict.guide.qrBody}
            </p>
          </div>
        </section>

        <section className="bg-white border border-[#D7E1EC] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-xl text-[#0B1B2B]">{profile.name}</h2>
            <p className="text-xs text-[#4B6075] mt-1">
              {profile.address}, {profile.district} – {profile.pincode}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] cursor-pointer"
            >
              {dict.guide.viewPricesBtn}
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 text-xs font-semibold text-[#0F766E] bg-[#0F766E]/10 border border-[#0F766E]/25 rounded-lg hover:bg-[#0F766E]/15"
            >
              {dict.guide.whatsappBtn}
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
