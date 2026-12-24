import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Search,
  X,
} from 'lucide-react';
import { MedicineItem, PharmacyMode, StockStatus } from '../types/pharmacy';
import { formatCurrency } from '../data/defaultData';
import { formatQuantityDisplay, matchesMedicineSearch } from '../utils/stock';
import { useI18n } from '../i18n/I18nContext';

interface MedicineTableProps {
  medicines: MedicineItem[];
  mode: PharmacyMode;
  onModeChange: (mode: PharmacyMode) => void;
  lastUpdatedFormatted: string;
  nextUpdateFormatted: string;
  categoryFilter?: string;
  onCategoryFilterChange?: (cat: string) => void;
}

type SortKey = 'brandName' | 'manufacturer' | 'genericName' | 'ptr' | 'ptc' | 'mrp';
type SortDir = 'asc' | 'desc';

const STOCK_CLASSES: Record<StockStatus, string> = {
  in_stock: 'text-[#0F766E]',
  low_stock: 'text-[#92400E]',
  out_of_stock: 'text-[#991B1B]',
};

export function MedicineTable({
  medicines,
  mode,
  onModeChange,
  lastUpdatedFormatted,
  nextUpdateFormatted,
  categoryFilter: controlledCategory,
  onCategoryFilterChange,
}: MedicineTableProps) {
  const { dict, tr, formatCategory } = useI18n();
  const stockLabelMap: Record<StockStatus, string> = {
    in_stock: dict.common.inStock,
    low_stock: dict.common.lowStock,
    out_of_stock: dict.common.outOfStock,
  };
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StockStatus>('all');
  const [internalCategory, setInternalCategory] = useState<string>('all');
  const categoryFilter = controlledCategory ?? internalCategory;
  const setCategoryFilter = (cat: string) => {
    setInternalCategory(cat);
    onCategoryFilterChange?.(cat);
  };
  const [sortKey, setSortKey] = useState<SortKey>('brandName');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [selectedMedicine, setSelectedMedicine] = useState<MedicineItem | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(medicines.map((m) => m.category))).sort();
    return unique;
  }, [medicines]);

  const counts = useMemo(() => {
    return medicines.reduce(
      (acc, m) => {
        acc[m.stockStatus] += 1;
        return acc;
      },
      { in_stock: 0, low_stock: 0, out_of_stock: 0 }
    );
  }, [medicines]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return medicines
      .filter((item) => {
        if (statusFilter !== 'all' && item.stockStatus !== statusFilter) return false;
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (!q) return true;
        return matchesMedicineSearch(item, q);
      })
      .sort((a, b) => {
        const valA = a[sortKey];
        const valB = b[sortKey];
        let cmp = 0;
        if (typeof valA === 'number' && typeof valB === 'number') {
          cmp = valA - valB;
        } else {
          cmp = String(valA).localeCompare(String(valB));
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [medicines, query, statusFilter, categoryFilter, sortKey, sortDir]);

  const alternatives = useMemo(() => {
    if (!selectedMedicine) return [];
    const salt = selectedMedicine.genericName.toLowerCase().trim();
    return medicines.filter(
      (m) => m.id !== selectedMedicine.id && m.genericName.toLowerCase().trim() === salt
    );
  }, [selectedMedicine, medicines]);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'ptr' || key === 'ptc' || key === 'mrp' ? 'asc' : 'asc');
    }
  }

  function renderSortIcon(key: SortKey) {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-[#4B6075]/60 shrink-0" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-[#0B4F8A] shrink-0" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-[#0B4F8A] shrink-0" aria-hidden="true" />
    );
  }

  function exportCsv() {
    const headers =
      mode === 'hospital'
        ? ['Manufacturer', 'Brand Name', 'Generic Name', 'Pack Size', 'PTR (INR)', 'PTC (INR)', 'MRP (INR)', 'Quantity', 'Stock Status']
        : ['Manufacturer', 'Brand Name', 'Generic Name', 'Pack Size', 'Quantity', 'Stock Status'];

    const escapeCsv = (val: string | number) => {
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filtered.map((item) => {
      const statusText = stockLabelMap[item.stockStatus];
      if (mode === 'hospital') {
        return [
          item.manufacturer,
          item.brandName,
          item.genericName,
          item.packSize,
          item.ptr.toFixed(2),
          item.ptc.toFixed(2),
          item.mrp.toFixed(2),
          item.quantity ?? 0,
          statusText,
        ]
          .map(escapeCsv)
          .join(',');
      }
      return [item.manufacturer, item.brandName, item.genericName, item.packSize, item.quantity ?? 0, statusText]
        .map(escapeCsv)
        .join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pharmacy-stock-${mode}-list.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section id="price-list" className="scroll-mt-20 py-14 lg:py-20 border-b border-[#D7E1EC] overflow-x-clip">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        {/* Section Heading & Mode Toggle */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#D7E1EC]">
          <div className="max-w-2xl min-w-0">
            <p className="text-xs font-medium tracking-wide text-[#4B6075] mb-2">
              {tr(dict.table.eyebrow, { updated: lastUpdatedFormatted, next: nextUpdateFormatted })}
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0B1B2B]">
              {dict.table.title}
            </h2>
            <p className="mt-2.5 text-[15px] leading-relaxed text-[#4B6075]">
              {mode === 'hospital' ? dict.table.subtitleHospital : dict.table.subtitleRetail}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 min-w-0 max-w-full">
            {/* Functional Segmented Mode Switch */}
            <div
              role="tablist"
              aria-label={dict.table.title}
              className="inline-flex items-center p-1 bg-[#EDF2F7] rounded-lg max-w-full overflow-x-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'hospital'}
                onClick={() => onModeChange('hospital')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'hospital'
                    ? 'bg-white text-[#0B1B2B] shadow-xs'
                    : 'text-[#4B6075] hover:text-[#0B1B2B]'
                }`}
              >
                {dict.table.modeHospital}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'retail'}
                onClick={() => onModeChange('retail')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'retail'
                    ? 'bg-white text-[#0B1B2B] shadow-xs'
                    : 'text-[#4B6075] hover:text-[#0B1B2B]'
                }`}
              >
                {dict.table.modeRetail}
              </button>
            </div>

            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B1B2B] bg-white border border-[#D7E1EC] rounded-lg hover:bg-[#EDF2F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {dict.table.downloadCsv}
            </button>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="py-5 flex flex-col lg:flex-row lg:items-center gap-4 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-[#4B6075] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={dict.table.searchPlaceholder}
              aria-label={dict.table.searchAria}
              className="w-full h-11 pl-10 pr-4 text-sm bg-white border border-[#D7E1EC] rounded-lg text-[#0B1B2B] placeholder:text-[#4B6075]/75 focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/25 focus:border-[#0B4F8A] transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 min-w-0 max-w-full">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label={dict.table.categoryAria}
              className="h-11 w-full sm:w-auto max-w-full px-3.5 text-xs font-medium bg-white border border-[#D7E1EC] rounded-lg text-[#0B1B2B] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/25 focus:border-[#0B4F8A] cursor-pointer"
            >
              <option value="all">{tr(dict.table.allCategories, { count: medicines.length })}</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {formatCategory(cat)}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center p-1 bg-[#EDF2F7] rounded-lg overflow-x-auto max-w-full min-w-0">
              {(
                [
                  { id: 'all', label: `${dict.common.all} (${medicines.length})` },
                  { id: 'in_stock', label: `${dict.common.inStock} (${counts.in_stock})` },
                  { id: 'low_stock', label: `${dict.common.low} (${counts.low_stock})` },
                  { id: 'out_of_stock', label: `${dict.common.out} (${counts.out_of_stock})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#0B1B2B] shadow-xs'
                      : 'text-[#4B6075] hover:text-[#0B1B2B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Desktop Data Table */}
        <div className="bg-white border border-[#C6D6E5] rounded-2xl overflow-hidden elevated-card">
          {filtered.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <p className="font-serif text-xl text-[#0B1B2B]">{dict.table.emptyTitle}</p>
              <p className="mt-1.5 text-sm text-[#4B6075]">
                {dict.table.emptySubtitle}
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setStatusFilter('all');
                    setCategoryFilter('all');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-[#0B1B2B] bg-[#EDF2F7] rounded-lg hover:bg-[#D7E1EC] transition-colors cursor-pointer"
                >
                  {dict.table.clearFilters}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#D7E1EC] bg-[#F6F8FB] text-xs font-semibold text-[#4B6075]">
                      <th className="py-3.5 pl-5 pr-3">
                        <button
                          type="button"
                          onClick={() => handleSort('brandName')}
                          className="inline-flex items-center gap-1.5 hover:text-[#0B1B2B] cursor-pointer whitespace-nowrap"
                        >
                          {dict.table.colBrand} {renderSortIcon('brandName')}
                        </button>
                      </th>
                      <th className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort('genericName')}
                          className="inline-flex items-center gap-1.5 hover:text-[#0B1B2B] cursor-pointer whitespace-nowrap"
                        >
                          {dict.table.colGeneric} {renderSortIcon('genericName')}
                        </button>
                      </th>
                      <th className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort('manufacturer')}
                          className="inline-flex items-center gap-1.5 hover:text-[#0B1B2B] cursor-pointer whitespace-nowrap"
                        >
                          {dict.table.colManufacturer} {renderSortIcon('manufacturer')}
                        </button>
                      </th>
                      {mode === 'hospital' ? (
                        <>
                          <th className="py-3.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleSort('ptr')}
                              className="inline-flex items-center justify-end gap-1.5 hover:text-[#0B1B2B] cursor-pointer whitespace-nowrap"
                            >
                              PTR {renderSortIcon('ptr')}
                            </button>
                          </th>
                          <th className="py-3.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleSort('ptc')}
                              className="inline-flex items-center justify-end gap-1.5 hover:text-[#0B1B2B] cursor-pointer whitespace-nowrap"
                            >
                              PTC {renderSortIcon('ptc')}
                            </button>
                          </th>
                          <th className="py-3.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleSort('mrp')}
                              className="inline-flex items-center justify-end gap-1.5 hover:text-[#0B1B2B] cursor-pointer whitespace-nowrap"
                            >
                              MRP {renderSortIcon('mrp')}
                            </button>
                          </th>
                        </>
                      ) : (
                        <th className="py-3.5 px-3">{dict.table.colPackSize}</th>
                      )}
                      <th className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">{dict.table.colAvailability}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2F7] text-sm">
                    {filtered.map((item) => {
                      const statusClass = STOCK_CLASSES[item.stockStatus];
                      const statusLabel = stockLabelMap[item.stockStatus];
                      return (
                        <tr
                          key={item.id}
                          onClick={() => setSelectedMedicine(item)}
                          className="group hover:bg-[#F0F6FC] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 pl-5 pr-3 align-top">
                            <div className="font-semibold text-[#0B1B2B] group-hover:text-[#0B4F8A] group-hover:translate-x-0.5 transition-all duration-150">
                              {item.brandName}
                            </div>
                            <div className="text-xs text-[#4B6075] mt-0.5">
                              {formatCategory(item.category)}
                              {mode === 'hospital' && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span>{item.packSize}</span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 align-top text-[#0B1B2B]/90 max-w-[270px]">
                            <span className="leading-snug block">{item.genericName}</span>
                          </td>
                          <td className="py-3.5 px-3 align-top text-[#4B6075] whitespace-nowrap">
                            {item.manufacturer}
                          </td>
                          {mode === 'hospital' ? (
                            <>
                              <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums text-[#4B6075] whitespace-nowrap">
                                {formatCurrency(item.ptr)}
                              </td>
                              <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums font-medium text-[#0B1B2B] whitespace-nowrap">
                                {formatCurrency(item.ptc)}
                              </td>
                              <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums text-[#4B6075]/85 whitespace-nowrap">
                                {formatCurrency(item.mrp)}
                              </td>
                            </>
                          ) : (
                            <td className="py-3.5 px-3 align-top text-[#4B6075] whitespace-nowrap">
                              {item.packSize}
                            </td>
                          )}
                          <td className="py-3.5 pl-3 pr-5 align-top text-right whitespace-nowrap">
                            <div className={`text-xs font-semibold ${statusClass}`}>
                              {statusLabel}
                            </div>
                            <div className="text-xs text-[#4B6075] mt-0.5 font-mono tabular-nums">
                              {formatQuantityDisplay(item)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card-Free Hairline List */}
              <ul className="md:hidden divide-y divide-[#D7E1EC]">
                {filtered.map((item) => {
                  const statusClass = STOCK_CLASSES[item.stockStatus];
                  const statusLabel = stockLabelMap[item.stockStatus];
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedMedicine(item)}
                        className="w-full text-left p-4 hover:bg-[#F6F8FB] transition-colors cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0B1B2B] text-[15px]">
                              {item.brandName}
                            </div>
                            <div className="text-xs text-[#4B6075] mt-0.5">
                              {item.manufacturer} · {item.packSize}
                            </div>
                          </div>
                          <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${statusClass}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-[#0B1B2B]/85 leading-relaxed">
                          {item.genericName}
                        </p>
                        {mode === 'hospital' && (
                          <div className="mt-3 pt-2.5 border-t border-[#EDF2F7] grid grid-cols-3 gap-2 text-xs">
                            <div>
                              <span className="text-[#4B6075] block">PTR</span>
                              <span className="font-mono tabular-nums text-[#0B1B2B]">
                                {formatCurrency(item.ptr)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#4B6075] block">PTC</span>
                              <span className="font-mono tabular-nums font-semibold text-[#0B4F8A]">
                                {formatCurrency(item.ptc)}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-[#4B6075] block">MRP</span>
                              <span className="font-mono tabular-nums text-[#4B6075]">
                                {formatCurrency(item.mrp)}
                              </span>
                            </div>
                          </div>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        {/* Concise Table Footnote */}
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#4B6075]">
          <p>
            {tr(dict.table.showingCount, { shown: filtered.length, total: medicines.length })}
            {mode === 'hospital' ? dict.table.ptrPtcLegend : ''}.
          </p>
          <p>{dict.table.mrpNote}</p>
        </div>
      </div>

      {/* Medicine Detail Slide-Over Sheet */}
      {selectedMedicine && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0B1B2B]/35"
          role="dialog"
          aria-modal="true"
          aria-labelledby="medicine-detail-title"
          onClick={() => setSelectedMedicine(null)}
        >
          <div
            className="w-full max-w-md bg-white h-full overflow-y-auto border-l border-[#D7E1EC] p-6 sm:p-8 flex flex-col justify-between panel-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#D7E1EC]">
                <div>
                  <p className="text-xs text-[#4B6075]">
                    {formatCategory(selectedMedicine.category)} · {selectedMedicine.manufacturer}
                  </p>
                  <h3
                    id="medicine-detail-title"
                    className="font-serif text-2xl text-[#0B1B2B] mt-1"
                  >
                    {selectedMedicine.brandName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMedicine(null)}
                  aria-label={dict.table.closeDetailAria}
                  className="p-2 text-[#4B6075] hover:text-[#0B1B2B] hover:bg-[#EDF2F7] rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <dl className="divide-y divide-[#EDF2F7] text-sm mt-2">
                <div className="py-3.5">
                  <dt className="text-xs text-[#4B6075]">{dict.table.genericLabel}</dt>
                  <dd className="text-[#0B1B2B] font-medium mt-1 leading-relaxed">
                    {selectedMedicine.genericName}
                  </dd>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-xs text-[#4B6075]">{dict.table.packSizeLabel}</dt>
                  <dd className="text-[#0B1B2B]">{selectedMedicine.packSize}</dd>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-xs text-[#4B6075]">{dict.table.availabilityLabel}</dt>
                  <dd className={`font-semibold ${STOCK_CLASSES[selectedMedicine.stockStatus]}`}>
                    {stockLabelMap[selectedMedicine.stockStatus]}
                    {' · '}
                    <span className="font-mono text-[#0B1B2B] font-normal">
                      {formatQuantityDisplay(selectedMedicine)}
                    </span>
                  </dd>
                </div>
              </dl>

              {mode === 'hospital' && (
                <div className="mt-6 pt-5 border-t border-[#D7E1EC]">
                  <p className="text-xs font-semibold text-[#0B1B2B] mb-3">
                    {dict.table.priceBreakdown}
                  </p>
                  <div className="grid grid-cols-3 gap-4 py-4 border-y border-[#EDF2F7]">
                    <div>
                      <span className="text-xs text-[#4B6075] block">{dict.table.ptrPurchase}</span>
                      <span className="font-mono tabular-nums text-base text-[#0B1B2B] mt-0.5 block">
                        {formatCurrency(selectedMedicine.ptr)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-[#4B6075] block">{dict.table.ptcConsumer}</span>
                      <span className="font-mono tabular-nums text-base font-semibold text-[#0B4F8A] mt-0.5 block">
                        {formatCurrency(selectedMedicine.ptc)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-[#4B6075] block">{dict.table.mrpRef}</span>
                      <span className="font-mono tabular-nums text-base text-[#4B6075] mt-0.5 block">
                        {formatCurrency(selectedMedicine.mrp)}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-[#4B6075] mt-3 leading-relaxed">
                    {dict.table.marginDiff}{' '}
                    <span className="font-mono tabular-nums text-[#0B1B2B]">
                      {formatCurrency(selectedMedicine.ptc - selectedMedicine.ptr)}
                    </span>
                    {selectedMedicine.mrp > selectedMedicine.ptc && (
                      <>
                        {' '}
                        · {dict.table.patientPays}{' '}
                        <span className="font-mono tabular-nums text-[#0F766E]">
                          {formatCurrency(selectedMedicine.mrp - selectedMedicine.ptc)}
                        </span>{' '}
                        {dict.table.belowMrp}
                      </>
                    )}
                  </p>
                </div>
              )}

              {alternatives.length > 0 && (
                <div className="mt-6 pt-5 border-t border-[#D7E1EC]">
                  <p className="text-xs font-semibold text-[#0B1B2B] mb-3">
                    {dict.table.sameSaltTitle}
                  </p>
                  <div className="divide-y divide-[#EDF2F7]">
                    {alternatives.map((alt) => (
                      <button
                        key={alt.id}
                        type="button"
                        onClick={() => setSelectedMedicine(alt)}
                        className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F6F8FB] transition-colors cursor-pointer"
                      >
                        <div>
                          <div className="text-sm font-medium text-[#0B1B2B]">{alt.brandName}</div>
                          <div className="text-xs text-[#4B6075]">{alt.manufacturer}</div>
                        </div>
                        {mode === 'hospital' ? (
                          <div className="text-right font-mono tabular-nums text-xs">
                            <span className="text-[#0B4F8A] font-semibold block">
                              PTC {formatCurrency(alt.ptc)}
                            </span>
                            <span className="text-[#4B6075]">PTR {formatCurrency(alt.ptr)}</span>
                          </div>
                        ) : (
                          <span className={`text-xs font-semibold ${STOCK_CLASSES[alt.stockStatus]}`}>
                            {stockLabelMap[alt.stockStatus]}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-6 mt-6 border-t border-[#D7E1EC] text-xs text-[#4B6075] leading-relaxed">
              {dict.table.disclaimer}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
