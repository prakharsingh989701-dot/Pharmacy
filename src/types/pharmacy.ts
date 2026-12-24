export type PharmacyMode = 'hospital' | 'retail';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export type ExpiryStatus = 'expired' | 'near_expiry' | 'ok' | 'unknown';

export interface LicenceEntry {
  id: string;
  formType: string;
  number: string;
  validUpto: string;
}

export interface PharmacistDetails {
  name: string;
  qualification: string;
  registrationNumber: string;
  councilName: string;
  photoUrl: string;
  consentRecorded: boolean;
  dutyHours: string;
}

export interface PharmacyProfile {
  name: string;
  institutionName: string;
  licenceHolderName: string;
  address: string;
  district: string;
  pincode: string;
  contactPhone: string;
  whatsappNumber?: string;
  operatingHours: string;
  publicUrl: string;
  lowStockThreshold?: number;
  licences: LicenceEntry[];
  pharmacist: PharmacistDetails;
  mode: PharmacyMode;
  lastUpdated: string; // ISO date string
  nextUpdateDue: string; // ISO date string
}

export interface MedicineItem {
  id: string;
  manufacturer: string;
  brandName: string;
  genericName: string;
  packSize: string;
  category: string;
  ptr: number; // Price to Retailer (INR)
  ptc: number; // Price to Consumer (INR)
  mrp: number; // Maximum Retail Price (INR, optional reference)
  quantity: number; // Numeric stock count
  lowStockThreshold?: number;
  unitLabel?: string; // e.g. strips, vials, bottles
  batchNumber?: string;
  expiryDate?: string; // YYYY-MM-DD or YYYY-MM
  hindiKeywords?: string;
  stockStatus: StockStatus;
  quantityNote?: string;
  lastBillDate?: string;
}

export interface UpdateLogEntry {
  id: string;
  date: string;
  summary: string;
  itemCount: number;
  source: string;
  updatedBy?: string;
}

export interface ExtractedBillLine {
  id: string;
  brandName: string;
  genericName: string;
  manufacturer: string;
  packSize: string;
  category: string;
  quantity: number | null;
  batchNumber: string;
  expiryDate: string; // YYYY-MM or YYYY-MM-DD
  ptr: number | null;
  mrp: number | null;
  ptc: number | null;
  lowConfidenceFields: string[];
  confidenceNote?: string;
}

export interface ExtractedBillResult {
  supplierName: string;
  billNumber: string;
  billDate: string;
  lines: ExtractedBillLine[];
  warnings?: string[];
}

export interface BillHistoryEntry {
  id: string;
  uploadedAt: string;
  billNumber: string;
  supplierName: string;
  billDate: string;
  lineCount: number;
  updatedCount: number;
  addedCount: number;
  updatedBy: string;
  thumbnails: string[]; // Compact compressed data URLs
  lines: Array<{
    brandName: string;
    packSize: string;
    quantity: number;
    ptr: number | null;
    mrp: number | null;
    ptc: number | null;
    action: 'updated' | 'added';
  }>;
  rolledBack?: boolean;
  rolledBackAt?: string;
  previousMedicinesSnapshot?: MedicineItem[];
  previousLastUpdated?: string;
  previousNextUpdateDue?: string;
}
