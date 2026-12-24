import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { PharmacyProfile } from '../types/pharmacy';
import { formatIndianDate, isUpdateOverdue } from '../data/defaultData';
import { SplitFlapText } from './SplitFlapText';
import { useI18n } from '../i18n/I18nContext';

interface DepartureBoardProps {
  profile: PharmacyProfile;
  totalMedicines: number;
  inStockCount: number;
  lowStockCount: number;
  outOfStockCount: number;
}

/**
 * Departure Board-inspired mechanical split-flap clinical disclosure board.
 * Displays live drug licences, pharmacist record, stock summary, and weekly update schedule
 * in crisp Swiss-station tabular tiles. Clicking "Replay flaps" triggers a fresh mechanical flip.
 */
export function DepartureBoard({
  profile,
  totalMedicines,
  inStockCount,
  lowStockCount,
  outOfStockCount,
}: DepartureBoardProps) {
  const { dict, tr } = useI18n();
  const [replayKey, setReplayKey] = useState(0);
  const { overdue } = isUpdateOverdue(profile.lastUpdated);

  const rows = [
    ...profile.licences.map((lic) => ({
      code: lic.formType.toUpperCase().includes('20B')
        ? 'FORM 20B'
        : lic.formType.toUpperCase().includes('21')
        ? 'FORM 21'
        : 'FORM 20',
      label: lic.number,
      detail: lic.validUpto
        ? tr(dict.board.validPrefix, { date: lic.validUpto.toUpperCase() })
        : dict.board.active,
      status: dict.board.statusDisclosed,
      statusColor: 'text-[#7DD3C8]',
    })),
    {
      code: dict.board.codePharmacist,
      label: profile.pharmacist.name.toUpperCase(),
      detail: profile.pharmacist.registrationNumber,
      status: profile.pharmacist.consentRecorded
        ? dict.board.statusOnRecord
        : dict.board.statusPending,
      statusColor: profile.pharmacist.consentRecorded ? 'text-[#7DD3C8]' : 'text-[#FCD34D]',
    },
    {
      code: dict.board.codeStockList,
      label: tr(dict.board.stockSummary, {
        total: totalMedicines,
        inStock: inStockCount,
        low: lowStockCount,
        out: outOfStockCount,
      }),
      detail: profile.mode === 'hospital' ? dict.board.ptrPtcOn : dict.board.retailMode,
      status: overdue ? dict.board.statusDueNow : dict.board.statusCurrent,
      statusColor: overdue ? 'text-[#FCD34D]' : 'text-[#7DD3C8]',
    },
    {
      code: dict.board.codeLastUpdate,
      label: formatIndianDate(profile.lastUpdated).toUpperCase(),
      detail: tr(dict.board.nextPrefix, {
        date: formatIndianDate(profile.nextUpdateDue).toUpperCase(),
      }),
      status: dict.board.statusWeekly,
      statusColor: 'text-[#93C5FD]',
    },
  ];

  return (
    <section className="py-14 lg:py-18 bg-[#081726] text-[#F2F7FC] border-b border-[#142D45] overflow-x-clip">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-[#7DD3C8] mb-1.5">
              {dict.board.eyebrow}
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-white">
              {dict.board.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setReplayKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#CFE3F6] bg-[#10263B] border border-[#21415E] rounded-lg hover:bg-[#17334E] hover:text-white transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            {dict.board.refreshBtn}
          </button>
        </div>

        {/* Split-flap board container */}
        <div className="rounded-xl border border-[#1E3B56] bg-[#0B1E30] overflow-hidden shadow-[0_24px_56px_-24px_rgba(0,0,0,0.55)]">
          {/* Board column headers */}
          <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3 bg-[#0E263C] border-b border-[#1E3B56] text-[10px] font-mono tracking-[0.16em] text-[#7E9AB5]">
            <span className="col-span-2">{dict.board.colField}</span>
            <span className="col-span-5">{dict.board.colRecord}</span>
            <span className="col-span-3">{dict.board.colReference}</span>
            <span className="col-span-2 text-right">{dict.board.colStatus}</span>
          </div>

          <div className="divide-y divide-[#173149]">
            {rows.map((row, idx) => (
              <div
                key={`${row.code}-${idx}-${replayKey}`}
                className="grid grid-cols-1 md:grid-cols-12 gap-1.5 md:gap-4 px-4 sm:px-5 py-3.5 items-center hover:bg-[#0F2840] transition-colors min-w-0"
              >
                <span className="md:col-span-2 font-mono text-[11px] tracking-[0.12em] text-[#93C5FD] min-w-0">
                  {row.code}
                </span>

                <div className="md:col-span-5 min-w-0">
                  <span className="inline-block bg-[#06121D] border border-[#1B3A57] rounded px-2.5 py-1 text-[11px] sm:text-[13px] font-mono tracking-wider text-white max-w-full break-words sm:truncate">
                    <SplitFlapText text={row.label} delayMs={idx * 70} className="max-w-full break-words sm:truncate" />
                  </span>
                </div>

                <span className="md:col-span-3 font-mono text-[11px] sm:text-xs text-[#B8CDE0] tracking-wide min-w-0 break-words">
                  <SplitFlapText text={row.detail} delayMs={idx * 70 + 110} />
                </span>

                <span
                  className={`md:col-span-2 md:text-right font-mono text-[11px] font-medium tracking-[0.12em] min-w-0 ${row.statusColor}`}
                >
                  <SplitFlapText text={row.status} delayMs={idx * 70 + 180} />
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
