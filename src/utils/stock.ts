import type { ExpiryStatus, MedicineItem, StockStatus } from '../types/pharmacy.ts';

export const DEFAULT_LOW_STOCK_THRESHOLD = 15;

export function computeStockStatus(quantity: number, threshold = DEFAULT_LOW_STOCK_THRESHOLD): StockStatus {
  const safeQty = Number.isFinite(quantity) ? Math.max(0, Math.floor(quantity)) : 0;
  const safeLimit = Number.isFinite(threshold) && threshold > 0 ? Math.floor(threshold) : DEFAULT_LOW_STOCK_THRESHOLD;
  if (safeQty <= 0) return 'out_of_stock';
  if (safeQty < safeLimit) return 'low_stock';
  return 'in_stock';
}

export function normalizeTextToken(input: string): string {
  return String(input ?? '')
    .toLowerCase()
    .replace(/\b(ltd|pvt|private|limited|labs|laboratories|pharma|pharmaceuticals|pharmaceutical|india|healthcare|inc)\b/g, ' ')
    .replace(/\b(strip|strips|pack|box|bottle|vial|ampoule|of)\b/g, ' ')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Deterministic match key used on both server and client to avoid duplicate medicine rows
 * when merging purchase bills or Excel uploads: Brand + Pack Size + Manufacturer.
 */
export function makeMedicineMatchKey(brandName: string, packSize: string, manufacturer: string): string {
  const brand = String(brandName ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const pack = normalizeTextToken(packSize);
  const mfg = normalizeTextToken(manufacturer);
  return `${brand}__${pack || 'std'}__${mfg || 'any'}`;
}

export function parseExpiryDate(raw?: string): Date | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // YYYY-MM
  m = s.match(/^(\d{4})-(\d{1,2})$/);
  if (m) {
    // Last day of expiry month
    const d = new Date(Number(m[1]), Number(m[2]), 0, 23, 59, 59);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // MM/YYYY or MM/YY or MM-YYYY or MM-YY
  m = s.match(/^(\d{1,2})[/-](\d{2,4})$/);
  if (m) {
    const month = Number(m[1]);
    let year = Number(m[2]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12) {
      const d = new Date(year, month, 0, 23, 59, 59);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getExpiryStatus(
  expiryDate?: string,
  nowMs: number = Date.now()
): { status: ExpiryStatus; daysLeft: number | null } {
  const dt = parseExpiryDate(expiryDate);
  if (!dt) return { status: 'unknown', daysLeft: null };
  const diffDays = Math.ceil((dt.getTime() - nowMs) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { status: 'expired', daysLeft: diffDays };
  if (diffDays <= 90) return { status: 'near_expiry', daysLeft: diffDays };
  return { status: 'ok', daysLeft: diffDays };
}

export function inferUnitLabel(packSize: string): string {
  const s = (packSize || '').toLowerCase();
  if (s.includes('vial')) return 'vials';
  if (s.includes('bottle')) return 'bottles';
  if (s.includes('ampoule')) return 'ampoules';
  if (s.includes('pen')) return 'pens';
  if (s.includes('respule')) return 'packs';
  if (s.includes('syrup')) return 'bottles';
  if (s.includes('tube') || s.includes('cream') || s.includes('gel')) return 'tubes';
  return 'strips';
}

export function formatQuantityDisplay(item: Pick<MedicineItem, 'quantity' | 'unitLabel' | 'packSize' | 'quantityNote'>): string {
  if (typeof item.quantity === 'number' && Number.isFinite(item.quantity)) {
    if (item.quantity <= 0) return '0 left';
    const unit = item.unitLabel || inferUnitLabel(item.packSize);
    return `${item.quantity} ${unit}`;
  }
  return item.quantityNote || '—';
}

/**
 * Bilingual Hindi / Hinglish -> English pharmacy synonym expansion
 * so patients can type Hindi words like "बुखार", "दर्द", "गैस", "शुगर", "बीपी"
 * and instantly find matching medicines.
 */
const HINDI_SYNONYM_MAP: Array<{ triggers: string[]; matches: string[] }> = [
  { triggers: ['बुखार', 'bukhar', 'bukhaar', 'fever', 'ताप', 'jwar'], matches: ['paracetamol', 'dolo', 'analgesic', 'wikoryl'] },
  { triggers: ['दर्द', 'dard', 'pain', 'सूजन', 'sujan', 'body pain', 'जोड़ों'], matches: ['aceclofenac', 'paracetamol', 'zerodol', 'analgesic', 'dolo'] },
  { triggers: ['गैस', 'gas', 'acidity', 'एसिडिटी', 'जलन', 'pet', 'पेट', 'उल्टी', 'ulti', 'vomit'], matches: ['pantoprazole', 'omeprazole', 'pan-d', 'omez', 'pantocid', 'ondansetron', 'gastrointestinal'] },
  { triggers: ['एंटीबायोटिक', 'antibiotic', 'इन्फेक्शन', 'infection', 'संक्रमण', 'sankraman'], matches: ['antibiotic', 'amoxycillin', 'azithromycin', 'cefixime', 'ceftriaxone', 'cefoperazone', 'augmentin', 'azee', 'taxim', 'monocef', 'moxikind'] },
  { triggers: ['शुगर', 'sugar', 'मधुमेह', 'diabetes', 'इंसुलिन', 'insulin'], matches: ['diabetes', 'insulin', 'metformin', 'glimepiride', 'glycomet', 'lantus', 'mixtard'] },
  { triggers: ['बीपी', 'bp', 'blood pressure', 'दिल', 'हृदय', 'heart', 'कोलेस्ट्रॉल', 'cholesterol'], matches: ['cardiac', 'telmisartan', 'atorvastatin', 'rosuvastatin', 'telma', 'atorva', 'rosuvas'] },
  { triggers: ['सर्दी', 'sardi', 'खांसी', 'khansi', 'जुकाम', 'zukam', 'cold', 'cough', 'एलर्जी', 'allergy', 'सांस', 'asthma', 'दमा'], matches: ['respiratory', 'cold', 'montelukast', 'levocetirizine', 'budecort', 'telekast', 'wikoryl'] },
  { triggers: ['थायराइड', 'thyroid', 'गला'], matches: ['endocrine', 'levothyroxine', 'thyronorm'] },
  { triggers: ['कैल्शियम', 'calcium', 'हड्डी', 'haddi', 'विटामिन', 'vitamin', 'ताकत', 'kamzori'], matches: ['supplements', 'calcium', 'shelcal', 'vitamin'] },
  { triggers: ['इंजेक्शन', 'injection', 'suii', 'सुई', 'सलाइन', 'saline', 'ड्रिप', 'drip', 'ग्लूकोज', 'iv'], matches: ['injectable', 'iv fluids', 'saline', 'vial', 'ampoule', 'monocef', 'ondem', 'magnex'] },
];

export function matchesMedicineSearch(item: MedicineItem, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const haystack = [
    item.brandName,
    item.genericName,
    item.manufacturer,
    item.category,
    item.packSize,
    item.batchNumber || '',
    item.hindiKeywords || '',
  ]
    .join(' ')
    .toLowerCase();

  if (haystack.includes(q)) return true;

  // Check Hindi/Hinglish synonym map
  const tokens = q.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    for (const group of HINDI_SYNONYM_MAP) {
      const triggered = group.triggers.some((t) => token.includes(t) || t.includes(token));
      if (triggered) {
        if (group.matches.some((m) => haystack.includes(m))) {
          return true;
        }
      }
    }
  }

  return false;
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  return digits || '915224089120';
}
