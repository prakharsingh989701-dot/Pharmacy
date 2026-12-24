import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  DEFAULT_LOGS,
  DEFAULT_MEDICINES,
  DEFAULT_PROFILE,
} from '../src/data/defaultData.ts';
import type {
  BillHistoryEntry,
  MedicineItem,
  PharmacyProfile,
  UpdateLogEntry,
} from '../src/types/pharmacy.ts';
import {
  computeStockStatus,
  DEFAULT_LOW_STOCK_THRESHOLD,
  formatQuantityDisplay,
  getExpiryStatus,
  inferUnitLabel,
  makeMedicineMatchKey,
} from '../src/utils/stock.ts';

export interface StoredAdminAuth {
  passwordHash: string;
  salt: string;
  defaultStaffName: string;
  updatedAt: string;
}

export interface PharmacyDatabase {
  profile: PharmacyProfile;
  medicines: MedicineItem[];
  logs: UpdateLogEntry[];
  billHistory: BillHistoryEntry[];
  adminAuth: StoredAdminAuth | null;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'pharmacy-store.json');

interface SessionRecord {
  staffName: string;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const sessions = new Map<string, SessionRecord>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function createInitialDb(): PharmacyDatabase {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const profile: PharmacyProfile = {
    ...DEFAULT_PROFILE,
    publicUrl: envUrl && envUrl.startsWith('http') && !envUrl.includes('MY_APP_URL')
      ? envUrl
      : DEFAULT_PROFILE.publicUrl,
  };
  return {
    profile,
    medicines: DEFAULT_MEDICINES.map((m) => ({ ...m })),
    logs: DEFAULT_LOGS.map((l) => ({ ...l })),
    billHistory: [],
    adminAuth: null,
  };
}

let cachedDb: PharmacyDatabase | null = null;

export function getDb(): PharmacyDatabase {
  if (cachedDb) return cachedDb;
  ensureDataDir();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PharmacyDatabase>;
      const fallback = createInitialDb();
      cachedDb = {
        profile: parsed.profile ? { ...fallback.profile, ...parsed.profile } : fallback.profile,
        medicines: Array.isArray(parsed.medicines) ? parsed.medicines : fallback.medicines,
        logs: Array.isArray(parsed.logs) ? parsed.logs : fallback.logs,
        billHistory: Array.isArray(parsed.billHistory) ? parsed.billHistory : [],
        adminAuth: parsed.adminAuth ?? null,
      };
      // Keep publicUrl aligned with deployed APP_URL if store still has empty or placeholder value
      const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
      if (
        envUrl &&
        envUrl.startsWith('http') &&
        !envUrl.includes('MY_APP_URL') &&
        (!cachedDb.profile.publicUrl || cachedDb.profile.publicUrl.includes('MY_APP_URL'))
      ) {
        cachedDb.profile.publicUrl = envUrl;
      }
      return cachedDb;
    } catch {
      cachedDb = createInitialDb();
      saveDb(cachedDb);
      return cachedDb;
    }
  }
  cachedDb = createInitialDb();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: PharmacyDatabase): void {
  ensureDataDir();
  cachedDb = db;
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

// --- Password & Session Security ---

export function getEnvAdminPassword(): string {
  const val = (process.env.ADMIN_PASSWORD || '').trim();
  return val;
}

export function isEnvPasswordConfigured(): boolean {
  return getEnvAdminPassword().length > 0;
}

export function isAdminSetupRequired(): boolean {
  if (isEnvPasswordConfigured()) return false;
  const db = getDb();
  return !db.adminAuth;
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash, salt: usedSalt };
}

export function verifyPasswordHash(password: string, storedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const bufA = Buffer.from(hash, 'hex');
  const bufB = Buffer.from(storedHash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyPlaintextConstantTime(input: string, expected: string): boolean {
  const digestA = crypto.createHash('sha256').update(input).digest();
  const digestB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function verifyAdminPassword(candidate: string): boolean {
  const envPass = getEnvAdminPassword();
  if (envPass) {
    // Configured process.env password always overrides any claimed fallback hash
    return verifyPlaintextConstantTime(candidate, envPass);
  }
  const db = getDb();
  if (!db.adminAuth) return false;
  return verifyPasswordHash(candidate, db.adminAuth.passwordHash, db.adminAuth.salt);
}

export function claimInitialAdminPassword(password: string, staffName: string): StoredAdminAuth {
  if (isEnvPasswordConfigured()) {
    throw new Error('Admin password is already managed by server environment.');
  }
  const db = getDb();
  if (db.adminAuth) {
    throw new Error('Admin password has already been configured.');
  }
  const { hash, salt } = hashPassword(password);
  const record: StoredAdminAuth = {
    passwordHash: hash,
    salt,
    defaultStaffName: staffName.trim() || 'Pharmacy Staff',
    updatedAt: new Date().toISOString(),
  };
  db.adminAuth = record;
  saveDb(db);
  return record;
}

export function createSession(staffName: string): { token: string; staffName: string; expiresAt: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const cleanName = staffName.trim().slice(0, 60) || 'Pharmacy Staff';
  const rec: SessionRecord = {
    staffName: cleanName,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(token, rec);
  return { token, staffName: cleanName, expiresAt: rec.expiresAt };
}

export function getSession(token: string | undefined): SessionRecord | null {
  if (!token) return null;
  const rec = sessions.get(token);
  if (!rec) return null;
  if (Date.now() > rec.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return rec;
}

export function deleteSession(token: string | undefined): void {
  if (token) sessions.delete(token);
}

// --- Domain Helpers ---

export function touchTimestamps(db: PharmacyDatabase, summary: string, source: string, updatedBy: string): void {
  const now = new Date();
  const next = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  db.profile.lastUpdated = now.toISOString();
  db.profile.nextUpdateDue = next.toISOString();
  db.logs = [
    {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      date: now.toISOString(),
      summary,
      itemCount: db.medicines.length,
      source,
      updatedBy,
    },
    ...db.logs.slice(0, 49),
  ];
}

export function computeExpiryAlerts(medicines: MedicineItem[]) {
  let expiredCount = 0;
  let nearExpiryCount = 0;
  const items: Array<{ id: string; brandName: string; batchNumber?: string; expiryDate?: string; status: 'expired' | 'near_expiry'; daysLeft: number | null }> = [];
  for (const m of medicines) {
    const res = getExpiryStatus(m.expiryDate);
    if (res.status === 'expired') {
      expiredCount += 1;
      items.push({ id: m.id, brandName: m.brandName, batchNumber: m.batchNumber, expiryDate: m.expiryDate, status: 'expired', daysLeft: res.daysLeft });
    } else if (res.status === 'near_expiry') {
      nearExpiryCount += 1;
      items.push({ id: m.id, brandName: m.brandName, batchNumber: m.batchNumber, expiryDate: m.expiryDate, status: 'near_expiry', daysLeft: res.daysLeft });
    }
  }
  return { expiredCount, nearExpiryCount, items };
}

export function normalizeMedicineInput(raw: Partial<MedicineItem>, globalThreshold: number, fallbackId?: string): MedicineItem {
  const brandName = String(raw.brandName ?? '').trim().slice(0, 140);
  const genericName = String(raw.genericName ?? brandName).trim().slice(0, 240);
  const manufacturer = String(raw.manufacturer ?? 'Not specified').trim().slice(0, 120) || 'Not specified';
  const packSize = String(raw.packSize ?? 'Standard pack').trim().slice(0, 80) || 'Standard pack';
  const category = String(raw.category ?? 'General').trim().slice(0, 60) || 'General';
  const quantity = Math.max(0, Math.floor(Number(raw.quantity ?? 0) || 0));
  const threshold = Number.isFinite(Number(raw.lowStockThreshold)) && Number(raw.lowStockThreshold) > 0
    ? Math.floor(Number(raw.lowStockThreshold))
    : globalThreshold;
  const ptr = Number.isFinite(Number(raw.ptr)) && Number(raw.ptr) >= 0 ? Number(Number(raw.ptr).toFixed(2)) : 0;
  const ptc = Number.isFinite(Number(raw.ptc)) && Number(raw.ptc) >= 0 ? Number(Number(raw.ptc).toFixed(2)) : 0;
  const mrp = Number.isFinite(Number(raw.mrp)) && Number(raw.mrp) >= 0 ? Number(Number(raw.mrp).toFixed(2)) : 0;
  const unitLabel = raw.unitLabel?.trim() || inferUnitLabel(packSize);

  const item: MedicineItem = {
    id: fallbackId || raw.id || `m-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    manufacturer,
    brandName,
    genericName,
    packSize,
    category,
    ptr,
    ptc,
    mrp,
    quantity,
    lowStockThreshold: threshold,
    unitLabel,
    batchNumber: raw.batchNumber ? String(raw.batchNumber).trim().slice(0, 60) : undefined,
    expiryDate: raw.expiryDate ? String(raw.expiryDate).trim().slice(0, 20) : undefined,
    hindiKeywords: raw.hindiKeywords ? String(raw.hindiKeywords).trim().slice(0, 200) : undefined,
    lastBillDate: raw.lastBillDate ? String(raw.lastBillDate).trim().slice(0, 40) : undefined,
    stockStatus: computeStockStatus(quantity, threshold),
  };
  item.quantityNote = quantity === 0 ? 'Reorder placed' : formatQuantityDisplay(item);
  return item;
}

export interface ApplyBillLineInput {
  brandName: string;
  genericName: string;
  manufacturer: string;
  packSize: string;
  category?: string;
  quantity: number;
  batchNumber?: string;
  expiryDate?: string;
  ptr: number | null;
  mrp: number | null;
  ptc: number | null;
}

export function applyConfirmedBill(params: {
  lines: ApplyBillLineInput[];
  billNumber: string;
  supplierName: string;
  billDate: string;
  thumbnails: string[];
  updatedBy: string;
}) {
  const db = getDb();
  const threshold = db.profile.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;

  // Snapshot before applying for one-click rollback
  const previousMedicinesSnapshot: MedicineItem[] = JSON.parse(JSON.stringify(db.medicines));
  const previousLastUpdated = db.profile.lastUpdated;
  const previousNextUpdateDue = db.profile.nextUpdateDue;

  const keyToIndex = new Map<string, number>();
  db.medicines.forEach((m, idx) => {
    keyToIndex.set(makeMedicineMatchKey(m.brandName, m.packSize, m.manufacturer), idx);
  });

  let updatedCount = 0;
  let addedCount = 0;
  const recordedLines: BillHistoryEntry['lines'] = [];

  for (const line of params.lines) {
    const brandName = String(line.brandName || '').trim();
    if (!brandName) continue;
    const packSize = String(line.packSize || 'Standard pack').trim();
    const manufacturer = String(line.manufacturer || 'Not specified').trim();
    const addedQty = Math.max(0, Math.floor(Number(line.quantity) || 0));
    const matchKey = makeMedicineMatchKey(brandName, packSize, manufacturer);
    const existingIdx = keyToIndex.get(matchKey);

    const parsedPtr = line.ptr !== null && Number.isFinite(Number(line.ptr)) ? Number(Number(line.ptr).toFixed(2)) : null;
    const parsedMrp = line.mrp !== null && Number.isFinite(Number(line.mrp)) ? Number(Number(line.mrp).toFixed(2)) : null;
    const parsedPtc = line.ptc !== null && Number.isFinite(Number(line.ptc)) ? Number(Number(line.ptc).toFixed(2)) : null;

    if (existingIdx !== undefined) {
      const existing = db.medicines[existingIdx];
      const nextQty = (Number(existing.quantity) || 0) + addedQty;
      const itemThreshold = existing.lowStockThreshold ?? threshold;
      const nextPtr = parsedPtr !== null ? parsedPtr : existing.ptr;
      const nextMrp = parsedMrp !== null ? parsedMrp : existing.mrp;
      const nextPtc = parsedPtc !== null ? parsedPtc : existing.ptc;

      const updated: MedicineItem = {
        ...existing,
        genericName: line.genericName?.trim() || existing.genericName,
        quantity: nextQty,
        ptr: nextPtr,
        mrp: nextMrp,
        ptc: nextPtc,
        batchNumber: line.batchNumber?.trim() || existing.batchNumber,
        expiryDate: line.expiryDate?.trim() || existing.expiryDate,
        lastBillDate: params.billDate || new Date().toISOString().slice(0, 10),
        stockStatus: computeStockStatus(nextQty, itemThreshold),
      };
      updated.quantityNote = nextQty === 0 ? 'Reorder placed' : formatQuantityDisplay(updated);
      db.medicines[existingIdx] = updated;
      updatedCount += 1;
      recordedLines.push({
        brandName: updated.brandName,
        packSize: updated.packSize,
        quantity: addedQty,
        ptr: parsedPtr,
        mrp: parsedMrp,
        ptc: parsedPtc,
        action: 'updated',
      });
    } else {
      const created = normalizeMedicineInput(
        {
          brandName,
          genericName: line.genericName?.trim() || brandName,
          manufacturer,
          packSize,
          category: line.category?.trim() || 'General',
          quantity: addedQty,
          ptr: parsedPtr ?? 0,
          mrp: parsedMrp ?? 0,
          ptc: parsedPtc ?? 0,
          batchNumber: line.batchNumber?.trim() || undefined,
          expiryDate: line.expiryDate?.trim() || undefined,
          lastBillDate: params.billDate || new Date().toISOString().slice(0, 10),
        },
        threshold,
        `m-${Date.now()}-${addedCount}-${Math.floor(Math.random() * 1000)}`
      );
      db.medicines.unshift(created);
      // Re-index since we unshifted
      keyToIndex.clear();
      db.medicines.forEach((m, idx) => {
        keyToIndex.set(makeMedicineMatchKey(m.brandName, m.packSize, m.manufacturer), idx);
      });
      addedCount += 1;
      recordedLines.push({
        brandName: created.brandName,
        packSize: created.packSize,
        quantity: addedQty,
        ptr: parsedPtr,
        mrp: parsedMrp,
        ptc: parsedPtc,
        action: 'added',
      });
    }
  }

  // Keep thumbnails compact & capped (max 4 thumbnails stored per bill entry)
  const safeThumbnails = params.thumbnails
    .filter((t) => typeof t === 'string' && (t.startsWith('data:image/jpeg;base64,') || t.startsWith('data:image/png;base64,')) && t.length <= 250_000)
    .slice(0, 4);

  const billEntry: BillHistoryEntry = {
    id: `bill-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    uploadedAt: new Date().toISOString(),
    billNumber: params.billNumber.trim().slice(0, 80) || `INV-${Date.now().toString().slice(-6)}`,
    supplierName: params.supplierName.trim().slice(0, 120) || 'Wholesale Distributor',
    billDate: params.billDate.trim().slice(0, 30) || new Date().toISOString().slice(0, 10),
    lineCount: recordedLines.length,
    updatedCount,
    addedCount,
    updatedBy: params.updatedBy,
    thumbnails: safeThumbnails,
    lines: recordedLines,
    rolledBack: false,
    previousMedicinesSnapshot,
    previousLastUpdated,
    previousNextUpdateDue,
  };

  db.billHistory = [billEntry, ...db.billHistory.slice(0, 29)];

  touchTimestamps(
    db,
    `Bill ${billEntry.billNumber}: ${updatedCount} updated, ${addedCount} new added`,
    `Bill Photo Upload (${billEntry.supplierName})`,
    params.updatedBy
  );
  saveDb(db);

  return {
    updatedCount,
    addedCount,
    billEntry: sanitizeBillEntryForClient(billEntry),
    medicines: db.medicines,
    profile: db.profile,
    logs: db.logs,
    expiryAlerts: computeExpiryAlerts(db.medicines),
  };
}

export function sanitizeBillEntryForClient(entry: BillHistoryEntry): BillHistoryEntry {
  // Never ship massive full previousMedicinesSnapshot payloads over the wire
  const { previousMedicinesSnapshot: _snap, ...rest } = entry;
  return {
    ...rest,
    previousMedicinesSnapshot: undefined,
  };
}

export function rollbackBillById(billId: string, staffName: string) {
  const db = getDb();
  const idx = db.billHistory.findIndex((b) => b.id === billId);
  if (idx < 0) {
    throw new Error('Bill record not found.');
  }
  const target = db.billHistory[idx];
  if (target.rolledBack) {
    throw new Error('This bill update has already been rolled back.');
  }
  if (!Array.isArray(target.previousMedicinesSnapshot)) {
    throw new Error('Rollback snapshot is not available for this bill.');
  }

  db.medicines = JSON.parse(JSON.stringify(target.previousMedicinesSnapshot));
  target.rolledBack = true;
  target.rolledBackAt = new Date().toISOString();
  target.previousMedicinesSnapshot = undefined;

  if (target.previousLastUpdated) db.profile.lastUpdated = target.previousLastUpdated;
  if (target.previousNextUpdateDue) db.profile.nextUpdateDue = target.previousNextUpdateDue;

  db.logs = [
    {
      id: `log-${Date.now()}`,
      date: new Date().toISOString(),
      summary: `Rolled back bill ${target.billNumber} (${target.lineCount} lines reverted)`,
      itemCount: db.medicines.length,
      source: 'Bill Rollback',
      updatedBy: staffName,
    },
    ...db.logs.slice(0, 49),
  ];

  saveDb(db);
  return {
    medicines: db.medicines,
    profile: db.profile,
    logs: db.logs,
    billHistory: db.billHistory.map(sanitizeBillEntryForClient),
    expiryAlerts: computeExpiryAlerts(db.medicines),
  };
}

export function resetDemoData(): PharmacyDatabase {
  const db = getDb();
  const keptAuth = db.adminAuth;
  const fresh = createInitialDb();
  fresh.adminAuth = keptAuth;
  saveDb(fresh);
  return fresh;
}
