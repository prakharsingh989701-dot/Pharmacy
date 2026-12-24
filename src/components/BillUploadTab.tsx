import { ChangeEvent, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  FileText,
  History,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BillHistoryEntry,
  ExtractedBillLine,
  ExtractedBillResult,
  MedicineItem,
  PharmacyProfile,
  UpdateLogEntry,
} from '../types/pharmacy';
import { formatIndianDateTime } from '../data/defaultData';
import { makeMedicineMatchKey } from '../utils/stock';
import { useI18n } from '../i18n/I18nContext';

interface BillUploadTabProps {
  token: string;
  staffName: string;
  medicines: MedicineItem[];
  billHistory: BillHistoryEntry[];
  onApplied: (payload: {
    updatedCount: number;
    addedCount: number;
    medicines: MedicineItem[];
    profile: PharmacyProfile;
    logs: UpdateLogEntry[];
    billEntry: BillHistoryEntry;
  }) => void;
  onRolledBack: (payload: {
    medicines: MedicineItem[];
    profile: PharmacyProfile;
    logs: UpdateLogEntry[];
    billHistory: BillHistoryEntry[];
  }) => void;
  onUnauthorized: () => void;
}

interface PendingBillFile {
  id: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  base64Data: string;
  thumbnailDataUrl?: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const stripped = result.replace(/^data:[^;]+;base64,/, '');
      resolve(stripped);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function createCompressedThumbnail(file: File): Promise<string | undefined> {
  if (!file.type.startsWith('image/')) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxW = 420;
      const scale = Math.min(1, maxW / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.62));
      } else {
        resolve(undefined);
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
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

export function BillUploadTab({
  token,
  staffName,
  medicines,
  billHistory,
  onApplied,
  onRolledBack,
  onUnauthorized,
}: BillUploadTabProps) {
  const { dict, formatCategory, tr } = useI18n();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [pendingFiles, setPendingFiles] = useState<PendingBillFile[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summaryMsg, setSummaryMsg] = useState<{ updatedCount: number; addedCount: number; billNumber: string } | null>(null);

  // Editable bill header + review rows
  const [supplierName, setSupplierName] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState('');
  const [ocrWarnings, setOcrWarnings] = useState<string[]>([]);
  const [reviewRows, setReviewRows] = useState<ExtractedBillLine[]>([]);

  // History UI state
  const [previewThumb, setPreviewThumb] = useState<{ url: string; title: string } | null>(null);
  const [confirmRollbackId, setConfirmRollbackId] = useState<string | null>(null);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);

  const existingKeys = useMemo(() => {
    const map = new Map<string, MedicineItem>();
    medicines.forEach((m) => {
      map.set(makeMedicineMatchKey(m.brandName, m.packSize, m.manufacturer), m);
    });
    return map;
  }, [medicines]);

  const totalFlaggedCells = useMemo(
    () => reviewRows.reduce((acc, row) => acc + row.lowConfidenceFields.length, 0),
    [reviewRows]
  );

  async function handleFilesChosen(e: ChangeEvent<HTMLInputElement>) {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    setErrorMsg(null);
    setSummaryMsg(null);

    const remaining = Math.max(0, 6 - pendingFiles.length);
    const chosen = Array.from(list).slice(0, remaining);
    if (chosen.length === 0) {
      setErrorMsg(dict.bill.errMaxPages);
      return;
    }

    const added: PendingBillFile[] = [];
    for (const file of chosen) {
      const mime = file.type === 'application/pdf'
        ? 'application/pdf'
        : file.type === 'image/png'
        ? 'image/png'
        : 'image/jpeg';
      if (file.size > 8 * 1024 * 1024) {
        setErrorMsg(tr(dict.bill.errFileSize, { name: file.name }));
        continue;
      }
      const [base64Data, thumbnailDataUrl] = await Promise.all([
        fileToBase64(file),
        createCompressedThumbnail(file),
      ]);
      added.push({
        id: `pf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        fileName: file.name,
        mimeType: mime,
        base64Data,
        thumbnailDataUrl,
      });
    }

    setPendingFiles((prev) => [...prev, ...added]);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  }

  function removePendingFile(id: string) {
    setPendingFiles((prev) => prev.filter((f) => f.id !== id));
  }

  async function handleExtractBill() {
    if (pendingFiles.length === 0) {
      setErrorMsg(dict.bill.errUploadFirst);
      return;
    }
    setExtracting(true);
    setErrorMsg(null);
    setSummaryMsg(null);

    try {
      const res = await fetch('/api/admin/extract-bill', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          files: pendingFiles.map((f) => ({
            mimeType: f.mimeType,
            base64Data: f.base64Data,
            fileName: f.fileName,
          })),
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || dict.bill.errExtractFailed);
      }

      const result = data as ExtractedBillResult;
      setSupplierName(result.supplierName || '');
      setBillNumber(result.billNumber || '');
      setBillDate(result.billDate || new Date().toISOString().slice(0, 10));
      setOcrWarnings(result.warnings || []);
      setReviewRows(result.lines || []);

      if (!result.lines || result.lines.length === 0) {
        setErrorMsg(dict.bill.errNoLines);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || dict.bill.errExtractFailed);
    } finally {
      setExtracting(false);
    }
  }

  function updateRowField<K extends keyof ExtractedBillLine>(
    rowId: string,
    field: K,
    value: ExtractedBillLine[K]
  ) {
    setReviewRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const hasValue =
          value !== null &&
          value !== undefined &&
          String(value).trim() !== '';
        const nextFlags = hasValue
          ? row.lowConfidenceFields.filter((f) => f !== field)
          : row.lowConfidenceFields;
        return {
          ...row,
          [field]: value,
          lowConfidenceFields: nextFlags,
        };
      })
    );
  }

  function deleteReviewRow(rowId: string) {
    setReviewRows((prev) => prev.filter((r) => r.id !== rowId));
  }

  function addManualMissingRow() {
    setReviewRows((prev) => [
      ...prev,
      {
        id: `manual-line-${Date.now()}`,
        brandName: '',
        genericName: '',
        manufacturer: '',
        packSize: 'Strip of 10 tablets',
        category: 'General',
        quantity: null,
        batchNumber: '',
        expiryDate: '',
        ptr: null,
        mrp: null,
        ptc: null,
        lowConfidenceFields: ['brandName', 'quantity', 'ptr', 'mrp', 'ptc'],
      },
    ]);
  }

  async function handleConfirmAndUpdate() {
    const validRows = reviewRows.filter((r) => r.brandName.trim().length > 0);
    if (validRows.length === 0) {
      setErrorMsg(dict.bill.errKeepOneBrand);
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    try {
      const thumbnails = pendingFiles
        .map((f) => f.thumbnailDataUrl)
        .filter((u): u is string => Boolean(u))
        .slice(0, 4);

      const res = await fetch('/api/admin/apply-bill', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          billNumber: billNumber.trim(),
          supplierName: supplierName.trim(),
          billDate: billDate.trim(),
          staffName,
          thumbnails,
          lines: validRows.map((r) => ({
            brandName: r.brandName.trim(),
            genericName: r.genericName.trim() || r.brandName.trim(),
            manufacturer: r.manufacturer.trim() || 'Not specified',
            packSize: r.packSize.trim() || 'Standard pack',
            category: r.category.trim() || 'General',
            quantity: r.quantity ?? 0,
            batchNumber: r.batchNumber.trim(),
            expiryDate: r.expiryDate.trim(),
            ptr: r.ptr,
            mrp: r.mrp,
            ptc: r.ptc,
          })),
        }),
      });

      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || dict.bill.errSaveFailed);
      }

      onApplied(data);
      setSummaryMsg({
        updatedCount: data.updatedCount,
        addedCount: data.addedCount,
        billNumber: data.billEntry.billNumber,
      });
      setReviewRows([]);
      setPendingFiles([]);
      setOcrWarnings([]);
      setSupplierName('');
      setBillNumber('');
      setBillDate('');
    } catch (err: any) {
      setErrorMsg(err?.message || dict.bill.errSaveFailed);
    } finally {
      setSaving(false);
    }
  }

  async function handleRollback(billId: string) {
    setRollingBackId(billId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/bill-history/${billId}/rollback`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || dict.bill.errRollbackFailed);
      }
      onRolledBack(data);
      setConfirmRollbackId(null);
    } catch (err: any) {
      setErrorMsg(err?.message || dict.bill.errRollbackFailed);
    } finally {
      setRollingBackId(null);
    }
  }

  function isFlagged(row: ExtractedBillLine, field: string): boolean {
    return row.lowConfidenceFields.includes(field);
  }

  function cellInputClass(row: ExtractedBillLine, field: string, extra = ''): string {
    const flagged = isFlagged(row, field);
    return `h-9 px-2 text-xs rounded-md border focus:outline-none focus:ring-2 transition-colors ${
      flagged
        ? 'bg-amber-50 border-amber-400 text-amber-950 placeholder:text-amber-700/70 focus:ring-amber-300'
        : 'bg-white border-[#D7E1EC] text-[#0B1B2B] focus:ring-[#0B4F8A]/25 focus:border-[#0B4F8A]'
    } ${extra}`;
  }

  return (
    <div className="space-y-8">
      {/* Step 1: Upload Bill Photos / PDF */}
      <section className="bg-white border border-[#D7E1EC] rounded-2xl p-5 sm:p-7 elevated-card">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#EDF2F7]">
          <div>
            <h2 className="font-serif text-xl sm:text-2xl text-[#0B1B2B]">
              {dict.bill.step1Title}
            </h2>
            <p className="text-xs sm:text-sm text-[#4B6075] mt-1">
              {dict.bill.step1Sub}
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#0B4F8A] bg-[#0B4F8A]/8 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0">
            JPG · PNG · PDF
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={pendingFiles.length >= 6}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
            {dict.bill.takePhotoBtn}
          </button>
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            disabled={pendingFiles.length >= 6}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B1B2B] bg-white border border-[#C6D6E5] rounded-lg hover:bg-[#EDF2F7] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#0B4F8A]" aria-hidden="true" />
            {tr(dict.bill.chooseFilesBtn, { count: pendingFiles.length })}
          </button>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            onChange={handleFilesChosen}
            className="sr-only"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            multiple
            onChange={handleFilesChosen}
            className="sr-only"
          />

          {pendingFiles.length > 0 && (
            <button
              type="button"
              onClick={handleExtractBill}
              disabled={extracting}
              className="ml-auto rtl:ml-0 rtl:mr-auto inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#0D625B] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {extracting ? dict.bill.readingBill : dict.bill.readBillBtn}
            </button>
          )}
        </div>

        {/* Pending Bill Page Previews */}
        {pendingFiles.length > 0 && (
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {pendingFiles.map((f, idx) => (
              <div
                key={f.id}
                className="relative group border border-[#D7E1EC] rounded-xl overflow-hidden bg-[#F6F8FB] aspect-[3/4] flex flex-col items-center justify-center"
              >
                {f.thumbnailDataUrl ? (
                  <img
                    src={f.thumbnailDataUrl}
                    alt={`${tr(dict.bill.pageWord, { n: idx + 1 })}: ${f.fileName}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="p-3 text-center">
                    <FileText className="w-7 h-7 text-[#0B4F8A] mx-auto" aria-hidden="true" />
                    <p className="text-[10px] text-[#4B6075] mt-1.5 line-clamp-2 break-all">
                      {f.fileName}
                    </p>
                  </div>
                )}
                <span className="absolute bottom-1 left-1 text-[10px] font-mono bg-[#081726]/80 text-white px-1.5 py-0.5 rounded">
                  {tr(dict.bill.pageWord, { n: idx + 1 })}
                </span>
                <button
                  type="button"
                  onClick={() => removePendingFile(f.id)}
                  aria-label={`${dict.common.delete} ${f.fileName}`}
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#081726]/80 text-white flex items-center justify-center hover:bg-[#991B1B] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Messages */}
        {errorMsg && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {summaryMsg && (
          <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-950 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {tr(dict.bill.summarySaved, {
                  bill: summaryMsg.billNumber,
                  updated: summaryMsg.updatedCount,
                  added: summaryMsg.addedCount,
                })}
              </p>
              <p className="text-xs text-emerald-900/80 mt-0.5">
                {dict.bill.summarySub}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Step 2: Editable Review Table (Always before saving!) */}
      {(reviewRows.length > 0 || supplierName || billNumber) && (
        <section className="bg-white border border-[#C6D6E5] rounded-2xl p-5 sm:p-7 elevated-card space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#EDF2F7]">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl text-[#0B1B2B]">
                {dict.bill.step2Title}
              </h2>
              <p className="text-xs text-[#4B6075] mt-1">
                {dict.bill.step2Sub}
              </p>
            </div>
            {totalFlaggedCells > 0 && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-xs font-medium text-amber-900 whitespace-nowrap shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                {tr(dict.bill.fieldsHighlighted, { count: totalFlaggedCells })}
              </div>
            )}
          </div>

          {ocrWarnings.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
              {ocrWarnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}

          {/* Invoice header fields */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#4B6075] mb-1">
                {dict.bill.supplierLabel}
              </label>
              <input
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder={dict.bill.supplierPlaceholder}
                className="w-full h-9 px-3 text-xs bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#4B6075] mb-1">
                {dict.bill.billNoLabel}
              </label>
              <input
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder={dict.bill.billNoPlaceholder}
                className="w-full h-9 px-3 text-xs font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#4B6075] mb-1">
                {dict.bill.billDateLabel}
              </label>
              <input
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
              />
            </div>
          </div>

          {/* Scrollable Editable Grid */}
          <div className="overflow-x-auto border border-[#D7E1EC] rounded-xl">
            <table className="w-full text-left rtl:text-right border-collapse min-w-[1160px]">
              <thead className="bg-[#F6F8FB] border-b border-[#D7E1EC] text-[11px] font-semibold text-[#4B6075]">
                <tr>
                  <th className="py-2.5 px-2.5">{dict.bill.colMatch}</th>
                  <th className="py-2.5 px-2">{dict.bill.colBrand}</th>
                  <th className="py-2.5 px-2">{dict.bill.colGeneric}</th>
                  <th className="py-2.5 px-2">{dict.bill.colManufacturer}</th>
                  <th className="py-2.5 px-2">{dict.bill.colPack}</th>
                  <th className="py-2.5 px-2">{dict.bill.colCategory}</th>
                  <th className="py-2.5 px-2 w-20">{dict.bill.colQty}</th>
                  <th className="py-2.5 px-2 w-28">{dict.bill.colBatch}</th>
                  <th className="py-2.5 px-2 w-28">{dict.bill.colExpiry}</th>
                  <th className="py-2.5 px-2 w-24">PTR (₹)</th>
                  <th className="py-2.5 px-2 w-24">MRP (₹)</th>
                  <th className="py-2.5 px-2 w-24">PTC (₹)</th>
                  <th className="py-2.5 px-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F7] text-xs">
                {reviewRows.map((row) => {
                  const key = makeMedicineMatchKey(row.brandName, row.packSize, row.manufacturer);
                  const existing = row.brandName.trim() ? existingKeys.get(key) : undefined;
                  return (
                    <tr key={row.id} className="hover:bg-[#F6F8FB]/70">
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        {existing ? (
                          <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-[#0F766E]/12 text-[#0F766E]">
                            {tr(dict.bill.updateBadge, {
                              from: existing.quantity,
                              to: existing.quantity + (row.quantity || 0),
                            })}
                          </span>
                        ) : (
                          <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-[#0B4F8A]/10 text-[#0B4F8A]">
                            {dict.bill.newBadge}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2">
                        <input
                          value={row.brandName}
                          onChange={(e) => updateRowField(row.id, 'brandName', e.target.value)}
                          placeholder={dict.bill.colBrand}
                          className={cellInputClass(row, 'brandName', 'w-36 font-medium')}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          value={row.genericName}
                          onChange={(e) => updateRowField(row.id, 'genericName', e.target.value)}
                          placeholder={dict.bill.colGeneric}
                          className={cellInputClass(row, 'genericName', 'w-44')}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          value={row.manufacturer}
                          onChange={(e) => updateRowField(row.id, 'manufacturer', e.target.value)}
                          placeholder={dict.bill.colManufacturer}
                          className={cellInputClass(row, 'manufacturer', 'w-32')}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          value={row.packSize}
                          onChange={(e) => updateRowField(row.id, 'packSize', e.target.value)}
                          placeholder={dict.bill.colPack}
                          className={cellInputClass(row, 'packSize', 'w-32')}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <select
                          value={CATEGORIES.includes(row.category) ? row.category : 'General'}
                          onChange={(e) => updateRowField(row.id, 'category', e.target.value)}
                          className="h-9 px-2 text-xs bg-white border border-[#D7E1EC] rounded-md w-28"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {formatCategory(c)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min="0"
                          value={row.quantity ?? ''}
                          onChange={(e) =>
                            updateRowField(
                              row.id,
                              'quantity',
                              e.target.value === '' ? null : Math.max(0, Math.floor(Number(e.target.value)))
                            )
                          }
                          placeholder={dict.bill.colQty}
                          className={cellInputClass(row, 'quantity', 'w-16 font-mono text-right')}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          value={row.batchNumber}
                          onChange={(e) => updateRowField(row.id, 'batchNumber', e.target.value)}
                          placeholder={dict.bill.colBatch}
                          className={cellInputClass(row, 'batchNumber', 'w-24 font-mono')}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          value={row.expiryDate}
                          onChange={(e) => updateRowField(row.id, 'expiryDate', e.target.value)}
                          placeholder="YYYY-MM"
                          className={cellInputClass(row, 'expiryDate', 'w-24 font-mono')}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={row.ptr ?? ''}
                          onChange={(e) =>
                            updateRowField(
                              row.id,
                              'ptr',
                              e.target.value === '' ? null : Number(e.target.value)
                            )
                          }
                          placeholder={dict.bill.blankPlaceholder}
                          className={cellInputClass(row, 'ptr', 'w-20 font-mono text-right')}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={row.mrp ?? ''}
                          onChange={(e) =>
                            updateRowField(
                              row.id,
                              'mrp',
                              e.target.value === '' ? null : Number(e.target.value)
                            )
                          }
                          placeholder={dict.bill.blankPlaceholder}
                          className={cellInputClass(row, 'mrp', 'w-20 font-mono text-right')}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={row.ptc ?? ''}
                          onChange={(e) =>
                            updateRowField(
                              row.id,
                              'ptc',
                              e.target.value === '' ? null : Number(e.target.value)
                            )
                          }
                          placeholder={dict.bill.blankPlaceholder}
                          className={cellInputClass(row, 'ptc', 'w-20 font-mono text-right')}
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => deleteReviewRow(row.id)}
                          aria-label={`${dict.common.delete} ${row.brandName}`}
                          className="p-1.5 text-[#4B6075] hover:text-[#991B1B] rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <button
              type="button"
              onClick={addManualMissingRow}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B4F8A] bg-[#0B4F8A]/8 border border-[#0B4F8A]/20 rounded-lg hover:bg-[#0B4F8A]/14 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {dict.bill.addMissingBtn}
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setReviewRows([]);
                  setOcrWarnings([]);
                }}
                className="px-4 py-2.5 text-xs font-semibold text-[#4B6075] bg-[#EDF2F7] rounded-lg hover:bg-[#D7E1EC] cursor-pointer"
              >
                {dict.bill.discardBtn}
              </button>
              <button
                type="button"
                onClick={handleConfirmAndUpdate}
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                {saving ? dict.bill.updatingStock : dict.bill.confirmUpdateBtn}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Bill Upload History & One-Click Rollback */}
      <section className="bg-white border border-[#D7E1EC] rounded-2xl p-5 sm:p-7 elevated-card">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#EDF2F7]">
          <h2 className="font-serif text-xl text-[#0B1B2B] flex items-center gap-2">
            <History className="w-4 h-4 text-[#0B4F8A]" aria-hidden="true" />
            {dict.bill.historyTitle}
          </h2>
          <span className="text-xs text-[#4B6075] font-mono">
            {tr(dict.bill.billsCount, { count: billHistory.length })}
          </span>
        </div>

        {billHistory.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#4B6075]">
            {dict.bill.historyEmpty}
          </p>
        ) : (
          <div className="divide-y divide-[#EDF2F7]">
            {billHistory.map((bill) => (
              <div
                key={bill.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  {bill.thumbnails.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewThumb({
                          url: bill.thumbnails[0],
                          title: `${bill.supplierName} — ${bill.billNumber}`,
                        })
                      }
                      className="w-12 h-14 rounded-lg overflow-hidden border border-[#D7E1EC] shrink-0 relative group cursor-pointer"
                      aria-label={bill.billNumber}
                    >
                      <img
                        src={bill.thumbnails[0]}
                        alt={bill.billNumber}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute inset-0 bg-[#081726]/0 group-hover:bg-[#081726]/35 flex items-center justify-center transition-colors">
                        <Eye className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100" />
                      </span>
                    </button>
                  ) : (
                    <div className="w-12 h-14 rounded-lg border border-[#D7E1EC] bg-[#F6F8FB] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 text-[#4B6075]" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#0B1B2B]">
                        {bill.billNumber} · {bill.supplierName}
                      </p>
                      {bill.rolledBack && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-red-50 text-red-800 border border-red-200">
                          {dict.bill.rolledBackBadge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#4B6075] mt-1">
                      {tr(dict.bill.linesMeta, {
                        lines: bill.lineCount,
                        updated: bill.updatedCount,
                        added: bill.addedCount,
                      })}{' '}
                      <span className="text-[#0B1B2B] font-medium">{bill.updatedBy}</span>
                    </p>
                    <p className="text-[11px] font-mono text-[#4B6075] mt-0.5">
                      {dict.bill.uploadedPrefix} {formatIndianDateTime(bill.uploadedAt)}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {!bill.rolledBack &&
                    (confirmRollbackId === bill.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRollback(bill.id)}
                          disabled={rollingBackId === bill.id}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#991B1B] rounded-lg hover:bg-red-800 cursor-pointer"
                        >
                          {rollingBackId === bill.id ? dict.bill.reverting : dict.bill.confirmRollbackBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRollbackId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-[#4B6075] bg-[#EDF2F7] rounded-lg cursor-pointer"
                        >
                          {dict.common.cancel}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRollbackId(bill.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#991B1B] bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        {dict.bill.rollbackBtn}
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Thumbnail Lightbox Modal */}
      {previewThumb && (
        <div
          className="fixed inset-0 z-50 bg-[#081726]/70 flex items-center justify-center p-4"
          onClick={() => setPreviewThumb(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full overflow-hidden border border-[#D7E1EC]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#D7E1EC] flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0B1B2B] truncate">{previewThumb.title}</p>
              <button
                type="button"
                onClick={() => setPreviewThumb(null)}
                className="p-1 text-[#4B6075] hover:text-[#0B1B2B] cursor-pointer"
                aria-label={dict.common.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-[#F6F8FB] flex justify-center">
              <img
                src={previewThumb.url}
                alt={previewThumb.title}
                className="max-h-[70vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
