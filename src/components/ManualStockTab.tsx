import { ChangeEvent, FormEvent, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Download,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MedicineItem, PharmacyProfile, UpdateLogEntry } from '../types/pharmacy';
import { formatCurrency } from '../data/defaultData';
import {
  computeStockStatus,
  DEFAULT_LOW_STOCK_THRESHOLD,
  getExpiryStatus,
  matchesMedicineSearch,
} from '../utils/stock';
import { useI18n } from '../i18n/I18nContext';

interface ManualStockTabProps {
  token: string;
  medicines: MedicineItem[];
  defaultThreshold: number;
  initialFilter?: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'near_expiry' | 'expired';
  onDataChanged: (payload: {
    medicines: MedicineItem[];
    profile: PharmacyProfile;
    logs: UpdateLogEntry[];
  }) => void;
  onUnauthorized: () => void;
}

const CATEGORIES = [
  'Antibiotic',
  'Analgesic',
  'Gastrointestinal',
  'Diabetes Care',
  'Cardiac',
  'Respiratory',
  'Hospital Injectable',
  'IV Fluids',
  'Supplements',
  'Endocrine',
  'Cold & Flu',
  'General',
];

function emptyForm(defaultThreshold: number) {
  return {
    brandName: '',
    genericName: '',
    manufacturer: '',
    category: 'General',
    packSize: 'Strip of 10 tablets',
    quantity: '0',
    lowStockThreshold: String(defaultThreshold),
    batchNumber: '',
    expiryDate: '',
    ptr: '',
    ptc: '',
    mrp: '',
    hindiKeywords: '',
  };
}

function parsePrice(raw: unknown): number {
  const cleaned = String(raw ?? '')
    .replace(/[₹$,\s]/g, '')
    .replace(/[^0-9.]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(2)) : 0;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function ManualStockTab({
  token,
  medicines,
  defaultThreshold,
  initialFilter = 'all',
  onDataChanged,
  onUnauthorized,
}: ManualStockTabProps) {
  const { dict, formatCategory, formatStockStatus, tr } = useI18n();
  const [form, setForm] = useState(() => emptyForm(defaultThreshold));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // List search & filter state
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'near_expiry' | 'expired'>(initialFilter);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Bulk Excel/CSV state
  const csvRef = useRef<HTMLInputElement>(null);
  const [csvRows, setCsvRows] = useState<Partial<MedicineItem>[]>([]);
  const [csvName, setCsvName] = useState('');
  const [csvMode, setCsvMode] = useState<'merge' | 'replace'>('merge');
  const [csvMsg, setCsvMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const liveStatus = useMemo(
    () =>
      computeStockStatus(
        Math.max(0, Math.floor(Number(form.quantity) || 0)),
        Math.max(1, Math.floor(Number(form.lowStockThreshold) || defaultThreshold))
      ),
    [form.quantity, form.lowStockThreshold, defaultThreshold]
  );

  const filtered = useMemo(() => {
    return medicines.filter((m) => {
      if (filter === 'in_stock' || filter === 'low_stock' || filter === 'out_of_stock') {
        if (m.stockStatus !== filter) return false;
      } else if (filter === 'near_expiry') {
        if (getExpiryStatus(m.expiryDate).status !== 'near_expiry') return false;
      } else if (filter === 'expired') {
        if (getExpiryStatus(m.expiryDate).status !== 'expired') return false;
      }
      return matchesMedicineSearch(m, query);
    });
  }, [medicines, query, filter]);

  function startEdit(item: MedicineItem) {
    setEditingId(item.id);
    setNotice(null);
    setForm({
      brandName: item.brandName,
      genericName: item.genericName,
      manufacturer: item.manufacturer,
      category: item.category,
      packSize: item.packSize,
      quantity: String(item.quantity ?? 0),
      lowStockThreshold: String(item.lowStockThreshold ?? defaultThreshold),
      batchNumber: item.batchNumber || '',
      expiryDate: item.expiryDate || '',
      ptr: item.ptr ? String(item.ptr) : '',
      ptc: item.ptc ? String(item.ptc) : '',
      mrp: item.mrp ? String(item.mrp) : '',
      hindiKeywords: item.hindiKeywords || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm(defaultThreshold));
    setNotice(null);
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.brandName.trim() || !form.genericName.trim()) {
      setNotice({ type: 'err', text: dict.manual.errRequired });
      return;
    }

    setSubmitting(true);
    setNotice(null);

    const payload = {
      brandName: form.brandName.trim(),
      genericName: form.genericName.trim(),
      manufacturer: form.manufacturer.trim() || 'Not specified',
      category: form.category.trim() || 'General',
      packSize: form.packSize.trim() || 'Standard pack',
      quantity: Math.max(0, Math.floor(Number(form.quantity) || 0)),
      lowStockThreshold: Math.max(1, Math.floor(Number(form.lowStockThreshold) || defaultThreshold)),
      batchNumber: form.batchNumber.trim(),
      expiryDate: form.expiryDate.trim(),
      ptr: parsePrice(form.ptr),
      ptc: parsePrice(form.ptc),
      mrp: parsePrice(form.mrp),
      hindiKeywords: form.hindiKeywords.trim(),
    };

    try {
      const url = editingId ? `/api/admin/medicines/${editingId}` : '/api/admin/medicines';
      const res = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || dict.manual.errSaveFailed);

      onDataChanged(data);
      setNotice({
        type: 'ok',
        text: editingId
          ? tr(dict.manual.updatedOk, { name: payload.brandName })
          : tr(dict.manual.addedOk, { name: payload.brandName }),
      });
      setEditingId(null);
      setForm(emptyForm(defaultThreshold));
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || dict.manual.errSaveFailed });
    } finally {
      setSubmitting(false);
    }
  }

  async function adjustQuantity(item: MedicineItem, delta: number) {
    const nextQty = Math.max(0, (Number(item.quantity) || 0) + delta);
    try {
      const res = await fetch(`/api/admin/medicines/${item.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ...item, quantity: nextQty }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (res.ok) onDataChanged(data);
    } catch {
      // Quietly ignore transient clicks
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/admin/medicines/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (res.ok) {
        onDataChanged(data);
        setConfirmDeleteId(null);
      }
    } catch {
      // Ignore
    }
  }

  function handleDownloadSampleCsv() {
    const sample = [
      ['Manufacturer', 'Brand Name', 'Generic Name', 'Pack Size', 'Category', 'Quantity', 'Low Stock Limit', 'Batch Number', 'Expiry Date', 'PTR', 'PTC', 'MRP', 'Hindi Keywords'],
      ['Cipla Ltd', 'Azee 500', 'Azithromycin 500mg', 'Strip of 5 tablets', 'Antibiotic', '50', '15', 'AZ2601', '2028-06', '88.20', '119.00', '132.40', 'एंटीबायोटिक गला खांसी'],
      ['Sun Pharmaceutical', 'Pantocid 40', 'Pantoprazole 40mg', 'Strip of 15 tablets', 'Gastrointestinal', '100', '15', 'PT2609', '2028-09', '112.60', '148.00', '171.20', 'गैस एसिडिटी'],
      ['Micro Labs', 'Dolo 650', 'Paracetamol 650mg', 'Strip of 15 tablets', 'Analgesic', '120', '20', 'DL2612', '2028-11', '22.80', '30.50', '34.40', 'बुखार दर्द'],
    ];
    const ws = XLSX.utils.aoa_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stock');
    XLSX.writeFile(wb, 'arogya-kendra-sample-stock.csv', { bookType: 'csv' });
  }

  async function handleCsvFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvMsg(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
      const parsed: Partial<MedicineItem>[] = rows
        .map((row) => {
          const map = new Map<string, unknown>();
          Object.entries(row).forEach(([k, v]) => map.set(normalizeHeader(k), v));
          const pick = (...keys: string[]) => {
            for (const k of keys) {
              if (map.has(k) && String(map.get(k)).trim() !== '') return map.get(k);
            }
            return '';
          };
          const brandName = String(pick('brandname', 'brand', 'itemname', 'medicine', 'name')).trim();
          const genericName = String(pick('genericname', 'generic', 'salt', 'composition')).trim();
          if (!brandName && !genericName) return null;
          return {
            manufacturer: String(pick('manufacturer', 'company', 'mfg')).trim() || 'Not specified',
            brandName: brandName || genericName,
            genericName: genericName || brandName,
            packSize: String(pick('packsize', 'pack', 'unit')).trim() || 'Standard pack',
            category: String(pick('category', 'group')).trim() || 'General',
            quantity: Math.max(0, Math.floor(Number(pick('quantity', 'qty', 'stock')) || 0)),
            lowStockThreshold: Math.max(1, Math.floor(Number(pick('lowstocklimit', 'threshold', 'minqty')) || defaultThreshold)),
            batchNumber: String(pick('batchnumber', 'batch', 'batchno')).trim(),
            expiryDate: String(pick('expirydate', 'expiry', 'exp')).trim(),
            ptr: parsePrice(pick('ptr', 'purchaserate', 'cost')),
            ptc: parsePrice(pick('ptc', 'salerate', 'sellingprice')),
            mrp: parsePrice(pick('mrp', 'maxretailprice')),
            hindiKeywords: String(pick('hindikeywords', 'hindi', 'tags')).trim(),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (parsed.length === 0) {
        setCsvMsg({ type: 'err', text: dict.manual.csvNoRows });
        setCsvRows([]);
        return;
      }
      setCsvName(file.name);
      setCsvRows(parsed);
      setCsvMsg({ type: 'ok', text: tr(dict.manual.csvLoaded, { count: parsed.length, file: file.name }) });
    } catch {
      setCsvMsg({ type: 'err', text: dict.manual.csvReadErr });
      setCsvRows([]);
    }
  }

  async function handlePublishCsv() {
    if (csvRows.length === 0) return;
    try {
      const res = await fetch('/api/admin/medicines/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: csvMode,
          source: csvName || 'Excel/CSV Bulk Upload',
          items: csvRows,
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || dict.manual.csvUploadErr);

      onDataChanged(data);
      setCsvMsg({
        type: 'ok',
        text:
          csvMode === 'replace'
            ? tr(dict.manual.csvReplacedOk, { count: data.medicines.length })
            : tr(dict.manual.csvMergedOk, { updated: data.updatedCount, added: data.addedCount }),
      });
      setCsvRows([]);
      setCsvName('');
      if (csvRef.current) csvRef.current.value = '';
    } catch (err: any) {
      setCsvMsg({ type: 'err', text: err?.message || dict.manual.csvUploadErr });
    }
  }

  return (
    <div className="space-y-8">
      {/* Add / Edit Single Medicine Form */}
      <form
        onSubmit={handleFormSubmit}
        className="bg-white border border-[#D7E1EC] rounded-2xl p-5 sm:p-7 elevated-card space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EDF2F7]">
          <div>
            <h2 className="font-serif text-xl sm:text-2xl text-[#0B1B2B]">
              {editingId ? dict.manual.editTitle : dict.manual.addTitle}
            </h2>
            <p className="text-xs text-[#4B6075] mt-1">
              {dict.manual.formHint}
            </p>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
              liveStatus === 'in_stock'
                ? 'bg-[#0F766E]/12 text-[#0F766E]'
                : liveStatus === 'low_stock'
                ? 'bg-amber-100 text-amber-900'
                : 'bg-red-100 text-red-900'
            }`}
          >
            {tr(dict.manual.autoStatus, { status: formatStockStatus(liveStatus) })}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-[11px] font-medium text-[#4B6075] mb-1">{dict.manual.brandLabel}</label>
            <input
              required
              value={form.brandName}
              onChange={(e) => setForm({ ...form, brandName: e.target.value })}
              placeholder="e.g. Dolo 650"
              className="w-full h-10 px-3 text-xs bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4B6075] mb-1">{dict.manual.genericLabel}</label>
            <input
              required
              value={form.genericName}
              onChange={(e) => setForm({ ...form, genericName: e.target.value })}
              placeholder="e.g. Paracetamol 650mg"
              className="w-full h-10 px-3 text-xs bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4B6075] mb-1">{dict.manual.manufacturerLabel}</label>
            <input
              required
              value={form.manufacturer}
              onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
              placeholder="e.g. Micro Labs"
              className="w-full h-10 px-3 text-xs bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4B6075] mb-1">{dict.manual.categoryLabel}</label>
            <select
              value={CATEGORIES.includes(form.category) ? form.category : 'General'}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full h-10 px-3 text-xs bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {formatCategory(c)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4B6075] mb-1">{dict.manual.packSizeLabel}</label>
            <input
              value={form.packSize}
              onChange={(e) => setForm({ ...form, packSize: e.target.value })}
              placeholder="Strip of 10 tablets"
              className="w-full h-10 px-3 text-xs bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-[#4B6075] mb-1">{dict.manual.qtyLabel}</label>
              <input
                type="number"
                min="0"
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="w-full h-10 px-3 text-xs font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#4B6075] mb-1">{dict.manual.lowLimitLabel}</label>
              <input
                type="number"
                min="1"
                value={form.lowStockThreshold}
                onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                placeholder={String(DEFAULT_LOW_STOCK_THRESHOLD)}
                className="w-full h-10 px-3 text-xs font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4B6075] mb-1">{dict.manual.batchLabel}</label>
            <input
              value={form.batchNumber}
              onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
              placeholder="e.g. DL6509A"
              className="w-full h-10 px-3 text-xs font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4B6075] mb-1">{dict.manual.expiryLabel}</label>
            <input
              type="month"
              value={form.expiryDate.slice(0, 7)}
              onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
              className="w-full h-10 px-3 text-xs font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-[#4B6075] mb-1">PTR (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.ptr}
                onChange={(e) => setForm({ ...form, ptr: e.target.value })}
                placeholder="0.00"
                className="w-full h-10 px-2.5 text-xs font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#4B6075] mb-1">PTC (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.ptc}
                onChange={(e) => setForm({ ...form, ptc: e.target.value })}
                placeholder="0.00"
                className="w-full h-10 px-2.5 text-xs font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#4B6075] mb-1">MRP (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.mrp}
                onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                placeholder="0.00"
                className="w-full h-10 px-2.5 text-xs font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
              />
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-[11px] font-medium text-[#4B6075] mb-1">
              {dict.manual.hindiKeywordsLabel}
            </label>
            <input
              value={form.hindiKeywords}
              onChange={(e) => setForm({ ...form, hindiKeywords: e.target.value })}
              placeholder={dict.manual.hindiKeywordsPlaceholder}
              className="w-full h-10 px-3 text-xs bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          {notice ? (
            <p className={`text-xs font-medium ${notice.type === 'ok' ? 'text-[#0F766E]' : 'text-[#991B1B]'}`}>
              {notice.text}
            </p>
          ) : (
            <span className="text-xs text-[#4B6075]">{dict.manual.updatesImmediately}</span>
          )}
          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-[#4B6075] bg-[#EDF2F7] rounded-lg hover:bg-[#D7E1EC] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                {dict.common.cancel}
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {submitting
                ? dict.manual.saving
                : editingId
                ? dict.manual.saveChangesBtn
                : dict.manual.addMedicineBtn}
            </button>
          </div>
        </div>
      </form>

      {/* Searchable Existing Inventory List */}
      <section className="bg-white border border-[#D7E1EC] rounded-2xl p-5 sm:p-7 elevated-card space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#4B6075] absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={dict.manual.searchPlaceholder}
              className="w-full h-10 pl-9 pr-3 rtl:pl-3 rtl:pr-9 text-xs bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EDF2F7] rounded-lg overflow-x-auto max-w-full">
            {(
              [
                { id: 'all', label: `${dict.common.all} (${medicines.length})` },
                { id: 'in_stock', label: dict.common.inStock },
                { id: 'low_stock', label: dict.common.low },
                { id: 'out_of_stock', label: dict.common.out },
                { id: 'near_expiry', label: dict.manual.filterExpiring },
                { id: 'expired', label: dict.manual.filterExpired },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === opt.id ? 'bg-white text-[#0B1B2B] shadow-xs' : 'text-[#4B6075]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#EDF2F7] border border-[#EDF2F7] rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#4B6075]">{dict.manual.noMatches}</p>
          ) : (
            filtered.map((item) => {
              const exp = getExpiryStatus(item.expiryDate);
              return (
                <div
                  key={item.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-[#F6F8FB]/70"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#0B1B2B]">{item.brandName}</span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                          item.stockStatus === 'in_stock'
                            ? 'bg-[#0F766E]/10 text-[#0F766E]'
                            : item.stockStatus === 'low_stock'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-red-100 text-red-900'
                        }`}
                      >
                        {formatStockStatus(item.stockStatus)}
                      </span>
                      {exp.status === 'expired' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-red-600 text-white">
                          <AlertTriangle className="w-3 h-3" />{' '}
                          {tr(dict.manual.expiredBadge, { date: item.expiryDate || '' })}
                        </span>
                      )}
                      {exp.status === 'near_expiry' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300">
                          <AlertTriangle className="w-3 h-3 text-amber-600" />
                          {tr(dict.manual.expShort, { date: item.expiryDate || '', days: exp.daysLeft ?? '' })}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#4B6075] mt-0.5 truncate">
                      {item.genericName} · {item.manufacturer} · {item.packSize}
                      {item.batchNumber ? ` · ${dict.manual.batchWord} ${item.batchNumber}` : ''}
                    </p>
                    <p className="text-[11px] font-mono text-[#0B4F8A] mt-1">
                      PTR {formatCurrency(item.ptr)} · PTC {formatCurrency(item.ptc)} · MRP {formatCurrency(item.mrp)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <div className="inline-flex items-center border border-[#D7E1EC] rounded-lg bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => adjustQuantity(item, -1)}
                        aria-label={`- ${item.brandName}`}
                        className="w-8 h-8 flex items-center justify-center text-[#4B6075] hover:bg-[#EDF2F7] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-mono font-semibold text-[#0B1B2B] tabular-nums min-w-[44px] text-center">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustQuantity(item, 1)}
                        aria-label={`+ ${item.brandName}`}
                        className="w-8 h-8 flex items-center justify-center text-[#4B6075] hover:bg-[#EDF2F7] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0B4F8A] bg-[#0B4F8A]/8 rounded-lg hover:bg-[#0B4F8A]/14 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      {dict.common.edit}
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#991B1B] rounded-lg cursor-pointer"
                        >
                          {dict.common.confirm}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-[#4B6075] bg-[#EDF2F7] rounded-lg cursor-pointer"
                        >
                          {dict.common.no}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`${dict.common.delete} ${item.brandName}`}
                        className="p-2 text-[#4B6075] hover:text-[#991B1B] hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Bulk Excel / CSV Import */}
      <section className="bg-white border border-[#D7E1EC] rounded-2xl p-5 sm:p-7 elevated-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EDF2F7]">
          <div>
            <h2 className="font-serif text-xl text-[#0B1B2B]">{dict.manual.bulkTitle}</h2>
            <p className="text-xs text-[#4B6075] mt-1">
              {dict.manual.bulkSub}
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1B2B] bg-[#EDF2F7] rounded-lg hover:bg-[#D7E1EC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {dict.manual.sampleCsvBtn}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="csvMode"
              checked={csvMode === 'merge'}
              onChange={() => setCsvMode('merge')}
              className="accent-[#0B4F8A]"
            />
            {dict.manual.modeMerge}
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="csvMode"
              checked={csvMode === 'replace'}
              onChange={() => setCsvMode('replace')}
              className="accent-[#0B4F8A]"
            />
            {dict.manual.modeReplace}
          </label>
        </div>

        <label className="flex flex-col items-center justify-center border border-dashed border-[#0B4F8A]/40 bg-[#F6F8FB] hover:bg-[#EDF2F7]/60 rounded-xl py-8 px-4 text-center cursor-pointer">
          <Upload className="w-5 h-5 text-[#0B4F8A] mb-2" aria-hidden="true" />
          <span className="text-xs font-semibold text-[#0B1B2B]">{dict.manual.chooseExcelLabel}</span>
          <span className="text-[11px] text-[#4B6075] mt-0.5">.xlsx, .xls, .csv</span>
          <input
            ref={csvRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleCsvFile}
            className="sr-only"
          />
        </label>

        {csvMsg && (
          <p className={`text-xs font-medium ${csvMsg.type === 'ok' ? 'text-[#0F766E]' : 'text-[#991B1B]'}`}>
            {csvMsg.text}
          </p>
        )}

        {csvRows.length > 0 && (
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-[#4B6075]">
              {tr(dict.manual.readyToUpload, { count: csvRows.length })}
            </span>
            <button
              type="button"
              onClick={handlePublishCsv}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] cursor-pointer"
            >
              {dict.manual.confirmBulkBtn}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
