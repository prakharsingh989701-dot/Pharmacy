import { GoogleGenAI } from '@google/genai';
import type { ExtractedBillLine, ExtractedBillResult } from '../src/types/pharmacy.ts';

export interface BillFileInput {
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  base64Data: string;
  fileName?: string;
}

const VALID_FIELDS = new Set([
  'brandName',
  'genericName',
  'manufacturer',
  'packSize',
  'quantity',
  'batchNumber',
  'expiryDate',
  'ptr',
  'mrp',
  'ptc',
]);

function cleanNumeric(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) && val >= 0 ? Number(val.toFixed(2)) : null;
  }
  const s = String(val).replace(/[₹,\s]/g, '');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(2)) : null;
}

export async function extractBillWithGemini(files: BillFileInput[]): Promise<ExtractedBillResult> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please attach your Gemini API key in Settings > Secrets to enable AI bill OCR.'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const inputBlocks: Array<Record<string, unknown>> = files.map((file) => {
    if (file.mimeType === 'application/pdf') {
      return {
        type: 'document',
        mime_type: 'application/pdf',
        data: file.base64Data,
      };
    }
    return {
      type: 'image',
      mime_type: file.mimeType,
      data: file.base64Data,
    };
  });

  inputBlocks.push({
    type: 'text',
    text:
      'Extract every single medicine line item from this Indian pharmacy purchase bill / distributor invoice (all pages). ' +
      'For each line return: brandName, genericName (salt composition if printed or clearly known for standard Indian brand, else blank string and flag genericName in lowConfidenceFields), ' +
      'manufacturer, packSize (e.g. "Strip of 10 tablets", "Vial 10ml"), category (Antibiotic, Analgesic, Gastrointestinal, Diabetes Care, Cardiac, Respiratory, Hospital Injectable, IV Fluids, Supplements, Endocrine, Cold & Flu, or General), ' +
      'quantity (numeric quantity received; if billed as Qty + Free like 10+2, put total 12), batchNumber, expiryDate (YYYY-MM if month/year only, or YYYY-MM-DD), ' +
      'ptr (Purchase Rate / Price to Retailer per pack, null if unreadable or not printed), ' +
      'mrp (Maximum Retail Price per pack, null if unreadable or not printed), ' +
      'ptc (Price to Consumer / patient rate ONLY if explicitly printed on the bill, otherwise null — NEVER invent or estimate prices!). ' +
      'CRITICAL: Never invent or guess PTR, MRP, or PTC. If a price cell is missing, cut off, smudged, or blurry, set it to null and add the field name to lowConfidenceFields. ' +
      'Also flag any ambiguous, handwritten, smudged, or uncertain text fields in lowConfidenceFields.',
  });

  const schema = {
    type: 'object',
    properties: {
      supplierName: { type: 'string', description: 'Distributor / wholesaler name printed on invoice header' },
      billNumber: { type: 'string', description: 'Invoice / bill number' },
      billDate: { type: 'string', description: 'Invoice date in YYYY-MM-DD if readable' },
      warnings: {
        type: 'array',
        items: { type: 'string' },
        description: 'Any overall legibility or missing-column notes',
      },
      lines: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            brandName: { type: 'string' },
            genericName: { type: 'string' },
            manufacturer: { type: 'string' },
            packSize: { type: 'string' },
            category: { type: 'string' },
            quantity: { type: 'number', nullable: true },
            batchNumber: { type: 'string' },
            expiryDate: { type: 'string' },
            ptr: { type: 'number', nullable: true },
            mrp: { type: 'number', nullable: true },
            ptc: { type: 'number', nullable: true },
            lowConfidenceFields: {
              type: 'array',
              items: { type: 'string' },
            },
            confidenceNote: { type: 'string' },
          },
          required: ['brandName', 'lowConfidenceFields'],
        },
      },
    },
    required: ['supplierName', 'billNumber', 'billDate', 'lines'],
  };

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: inputBlocks as any,
    system_instruction:
      'You are an accurate Indian pharmaceutical purchase invoice OCR extractor. ' +
      'Strictly transcribe only what is readable on the uploaded invoice images/PDFs. ' +
      'Never fabricate, calculate, or guess missing PTR, PTC, or MRP values—return null whenever a price is absent or illegible, and include that field in lowConfidenceFields.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('AI vision returned an empty response. Please try uploading a clearer photo of the bill.');
  }

  let parsed: Record<string, any>;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Could not parse structured invoice data from the uploaded bill. Please retake the photo with better lighting.');
  }

  const rawLines = Array.isArray(parsed.lines) ? parsed.lines : [];
  const lines: ExtractedBillLine[] = rawLines.map((row: any, idx: number) => {
    const ptr = cleanNumeric(row.ptr);
    const mrp = cleanNumeric(row.mrp);
    const ptc = cleanNumeric(row.ptc);
    const qtyRaw = cleanNumeric(row.quantity);
    const quantity = qtyRaw !== null ? Math.max(0, Math.floor(qtyRaw)) : null;

    const flags = new Set<string>();
    if (Array.isArray(row.lowConfidenceFields)) {
      for (const f of row.lowConfidenceFields) {
        if (typeof f === 'string' && VALID_FIELDS.has(f)) {
          flags.add(f);
        }
      }
    }

    // Always highlight missing critical values in amber for manual review
    if (ptr === null) flags.add('ptr');
    if (mrp === null) flags.add('mrp');
    if (ptc === null) flags.add('ptc');
    if (quantity === null || quantity === 0) flags.add('quantity');
    if (!String(row.batchNumber || '').trim()) flags.add('batchNumber');
    if (!String(row.expiryDate || '').trim()) flags.add('expiryDate');
    if (!String(row.genericName || '').trim()) flags.add('genericName');

    return {
      id: `ocr-${Date.now()}-${idx}`,
      brandName: String(row.brandName || '').trim(),
      genericName: String(row.genericName || '').trim(),
      manufacturer: String(row.manufacturer || '').trim(),
      packSize: String(row.packSize || '').trim() || 'Strip of 10 tablets',
      category: String(row.category || 'General').trim() || 'General',
      quantity,
      batchNumber: String(row.batchNumber || '').trim(),
      expiryDate: String(row.expiryDate || '').trim(),
      ptr,
      mrp,
      ptc,
      lowConfidenceFields: Array.from(flags),
      confidenceNote: row.confidenceNote ? String(row.confidenceNote).trim() : undefined,
    };
  });

  return {
    supplierName: String(parsed.supplierName || '').trim(),
    billNumber: String(parsed.billNumber || '').trim(),
    billDate: String(parsed.billDate || '').trim(),
    warnings: Array.isArray(parsed.warnings)
      ? parsed.warnings.filter((w: unknown): w is string => typeof w === 'string' && w.trim().length > 0)
      : [],
    lines,
  };
}
