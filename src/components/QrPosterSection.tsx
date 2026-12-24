import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Printer } from 'lucide-react';
import { PharmacyProfile } from '../types/pharmacy';
import { formatIndianDate } from '../data/defaultData';
import { Tilt3DCard } from './Tilt3DCard';
import { useI18n } from '../i18n/I18nContext';

interface QrPosterSectionProps {
  profile: PharmacyProfile;
}

export function QrPosterSection({ profile }: QrPosterSectionProps) {
  const { dict } = useI18n();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const liveOrigin =
    typeof window !== 'undefined' &&
    window.location.origin.startsWith('http') &&
    !window.location.hostname.includes('localhost')
      ? window.location.origin
      : '';
  const effectiveUrl = (liveOrigin || profile.publicUrl.trim() || window.location.origin).replace(/\/+$/, '');
  const matchesLive =
    typeof window !== 'undefined'
      ? effectiveUrl === window.location.origin.replace(/\/+$/, '') ||
        effectiveUrl.startsWith('https://')
      : true;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(effectiveUrl, {
      width: 512,
      margin: 2,
      color: {
        dark: '#0B1B2B',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [effectiveUrl]);

  function handlePrint() {
    window.print();
  }

  function handleDownloadPng() {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-counter-qr.png`;
    link.click();
  }

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(effectiveUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked inside restricted iframe contexts
    }
  }

  return (
    <section id="counter-qr" className="scroll-mt-20 py-14 lg:py-20 border-b border-[#D7E1EC] overflow-x-clip">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Controls */}
          <div className="lg:col-span-5 min-w-0">
            <p className="text-xs font-medium tracking-wide text-[#4B6075] mb-2">
              {dict.qr.eyebrow}
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0B1B2B]">
              {dict.qr.title}
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#4B6075]">
              {dict.qr.subtitle}
            </p>

            <div className="mt-8 space-y-4">
              <div>
                <p className="block text-xs font-semibold text-[#0B1B2B] mb-1.5">
                  {dict.qr.urlLabel}
                </p>
                <div className="flex gap-2">
                  <div className="flex-1 min-w-0 min-h-11 px-3.5 py-2.5 text-xs font-mono bg-white border border-[#D7E1EC] rounded-lg text-[#0B1B2B] break-all flex items-center">
                    {effectiveUrl}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    aria-label={dict.qr.copyAria}
                    className="h-11 px-3.5 bg-white border border-[#D7E1EC] rounded-lg text-[#0B1B2B] hover:bg-[#EDF2F7] transition-colors inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                        {dict.common.copied}
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        {dict.common.copy}
                      </>
                    )}
                  </button>
                </div>
                {matchesLive && (
                  <p className="mt-1.5 text-[11px] font-medium text-[#0F766E] inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    {dict.qr.verifiedLive}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  {dict.qr.printBtn}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={!qrDataUrl}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0B1B2B] bg-white border border-[#D7E1EC] rounded-lg hover:bg-[#EDF2F7] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  {dict.qr.downloadBtn}
                </button>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-[#D7E1EC] space-y-2.5 text-xs text-[#4B6075] leading-relaxed">
              <p>
                <span className="font-semibold text-[#0B1B2B]">{dict.qr.placementTitle}</span>{' '}
                {dict.qr.placementText}
              </p>
              <p>
                <span className="font-semibold text-[#0B1B2B]">{dict.qr.noAppTitle}</span>{' '}
                {dict.qr.noAppText}
              </p>
            </div>
          </div>

          {/* Right Printable A4 Poster Preview */}
          <div className="lg:col-span-7 min-w-0 flex justify-center lg:justify-end">
            <Tilt3DCard maxTilt={6} className="w-full max-w-[460px] rounded-2xl">
              <div
                id="printable-qr-poster"
                className="w-full bg-white border border-[#C6D6E5] rounded-2xl p-6 sm:p-9 text-center elevated-card"
              >
                <div className="pb-5 border-b border-[#D7E1EC]">
                  <p className="text-[11px] font-medium tracking-wider uppercase text-[#4B6075]">
                    {dict.qr.posterEyebrow}
                  </p>
                  <h3 className="font-serif text-2xl sm:text-[28px] leading-tight text-[#0B1B2B] mt-2 break-words">
                    {profile.name}
                  </h3>
                  <p className="text-xs text-[#4B6075] mt-2 leading-relaxed break-words">
                    {profile.address}, {profile.district} – {profile.pincode}
                  </p>
                </div>

                <div className="py-7 flex flex-col items-center">
                  <div className="p-3 bg-white border border-[#D7E1EC] rounded-xl shadow-[0_10px_28px_-14px_rgba(15,76,92,0.28)]">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR code linking to ${profile.name} public disclosure page`}
                        className="w-48 h-48 sm:w-52 sm:h-52 object-contain"
                      />
                    ) : (
                      <div className="w-48 h-48 sm:w-52 sm:h-52 bg-[#EDF2F7] flex items-center justify-center text-xs text-[#4B6075]">
                        {dict.qr.generating}
                      </div>
                    )}
                  </div>
                  <p className="mt-4 text-sm font-semibold text-[#0B1B2B]">
                    {profile.mode === 'hospital'
                      ? dict.qr.scanHospital
                      : dict.qr.scanRetail}
                  </p>
                  <p className="mt-2 text-[11px] font-mono text-[#0B4F8A] break-all max-w-[340px]">
                    {effectiveUrl}
                  </p>
                </div>

                <div className="pt-5 border-t border-[#D7E1EC] text-left grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="min-w-0">
                    <span className="text-[#4B6075] block">{dict.qr.drugLicenceLabel}</span>
                    <div className="mt-1 space-y-0.5 font-mono text-[#0B1B2B] break-words">
                      {profile.licences.slice(0, 2).map((lic) => (
                        <div key={lic.id}>{lic.number}</div>
                      ))}
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-[#4B6075] block">{dict.qr.registeredPharmLabel}</span>
                    <div className="mt-1 font-medium text-[#0B1B2B]">{profile.pharmacist.name}</div>
                    <div className="font-mono text-[#4B6075] mt-0.5">
                      {profile.pharmacist.registrationNumber}
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-[#EDF2F7] text-[11px] text-[#4B6075]">
                  {dict.qr.lastUpdatePrefix}{' '}
                  <span className="font-mono text-[#0B1B2B]">
                    {formatIndianDate(profile.lastUpdated)}
                  </span>
                  {' · '}{dict.qr.directAccessSuffix}
                </div>
              </div>
            </Tilt3DCard>
          </div>
        </div>
      </div>
    </section>
  );
}
