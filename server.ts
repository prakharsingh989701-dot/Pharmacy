import 'dotenv/config';
import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { extractBillWithGemini, type BillFileInput } from './server/ocr.ts';
import {
  applyConfirmedBill,
  claimInitialAdminPassword,
  computeExpiryAlerts,
  createSession,
  deleteSession,
  getDb,
  getSession,
  isAdminSetupRequired,
  isEnvPasswordConfigured,
  normalizeMedicineInput,
  resetDemoData,
  rollbackBillById,
  sanitizeBillEntryForClient,
  saveDb,
  touchTimestamps,
  verifyAdminPassword,
} from './server/store.ts';
import { DEFAULT_LOW_STOCK_THRESHOLD, makeMedicineMatchKey } from './src/utils/stock.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);

// Gzip compression for fast mobile loads
app.use(compression());

// Basic security & SEO headers
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// HTTPS canonical redirect in production when behind reverse proxy
app.use((req: Request, res: Response, next: NextFunction) => {
  if (isProd) {
    const appUrl = (process.env.APP_URL || '').trim();
    const proto = req.headers['x-forwarded-proto'];
    if (appUrl.startsWith('https://') && proto === 'http' && req.path !== '/api/health') {
      const targetHost = req.headers['x-forwarded-host'] || req.headers.host;
      return res.redirect(301, `https://${targetHost}${req.originalUrl}`);
    }
  }
  next();
});

app.use(express.json({ limit: '25mb' }));

// Simple per-IP rate limiter for admin login/setup endpoints
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(req: Request, res: Response): boolean {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const rec = authAttempts.get(key);
  if (!rec || now > rec.resetAt) {
    authAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (rec.count >= 12) {
    res.status(429).json({ error: 'Too many attempts. Please wait 15 minutes and try again.' });
    return false;
  }
  rec.count += 1;
  return true;
}

// Bearer token middleware (in-memory client token, never cookies/localStorage)
interface AuthedRequest extends Request {
  staffName?: string;
  adminToken?: string;
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+([a-f0-9]{32,128})$/i);
  const token = match?.[1];
  const session = getSession(token);
  if (!session) {
    return res.status(401).json({ error: 'Admin sign-in required. Please log in again.' });
  }
  req.staffName = session.staffName;
  req.adminToken = token;
  next();
}

// --- Explicit SEO files (never fall through to SPA!) ---
const publicDir = path.resolve(process.cwd(), 'public');
const distDir = path.resolve(process.cwd(), 'dist');

app.get('/robots.txt', (_req, res) => {
  const robotsPath = fs.existsSync(path.join(distDir, 'robots.txt'))
    ? path.join(distDir, 'robots.txt')
    : path.join(publicDir, 'robots.txt');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (fs.existsSync(robotsPath)) {
    return res.sendFile(robotsPath);
  }
  res.send('User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n');
});

app.get('/sitemap.xml', (_req, res) => {
  const baseUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '')
    || 'https://ais-pre-u3u3ghuucfl46x3oldig75-291142378396.asia-northeast1.run.app';
  const db = getDb();
  const lastMod = (db.profile.lastUpdated || new Date().toISOString()).slice(0, 10);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${baseUrl}/compliance-guide</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
</urlset>`;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(xml);
});

// --- Public API ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/public/data', (_req, res) => {
  const db = getDb();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    profile: db.profile,
    medicines: db.medicines,
  });
});

// --- Admin Auth API ---
app.get('/api/admin/status', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    isSetupRequired: isAdminSetupRequired(),
    isEnvManaged: isEnvPasswordConfigured(),
  });
});

app.post('/api/admin/setup', (req, res) => {
  if (!checkAuthRateLimit(req, res)) return;
  const password = String(req.body?.password ?? '');
  const staffName = String(req.body?.staffName ?? 'Pharmacy Owner').trim().slice(0, 60);
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }
  try {
    claimInitialAdminPassword(password, staffName);
    const session = createSession(staffName);
    res.json(session);
  } catch (err: any) {
    res.status(409).json({ error: err?.message || 'Admin password is already set.' });
  }
});

app.post('/api/admin/login', (req, res) => {
  if (!checkAuthRateLimit(req, res)) return;
  const password = String(req.body?.password ?? '');
  const staffName = String(req.body?.staffName ?? '').trim().slice(0, 60);

  if (isAdminSetupRequired()) {
    return res.status(409).json({ error: 'First-run admin password setup required.' });
  }
  if (!password || !verifyAdminPassword(password)) {
    return res.status(401).json({ error: 'Incorrect password. Please try again.' });
  }
  const db = getDb();
  const displayName = staffName || db.adminAuth?.defaultStaffName || 'Pharmacy Staff';
  const session = createSession(displayName);
  res.json(session);
});

app.post('/api/admin/logout', (req: AuthedRequest, res) => {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+([a-f0-9]{32,128})$/i);
  deleteSession(match?.[1]);
  res.json({ ok: true });
});

// --- Protected Admin Data & Mutation API ---
app.get('/api/admin/data', requireAdmin, (_req: AuthedRequest, res) => {
  const db = getDb();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    profile: db.profile,
    medicines: db.medicines,
    logs: db.logs,
    billHistory: db.billHistory.map(sanitizeBillEntryForClient),
    expiryAlerts: computeExpiryAlerts(db.medicines),
  });
});

app.post('/api/admin/extract-bill', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const rawFiles = Array.isArray(req.body?.files) ? req.body.files : [];
    if (rawFiles.length === 0) {
      return res.status(400).json({ error: 'Please upload at least one bill photo or PDF page.' });
    }
    if (rawFiles.length > 6) {
      return res.status(400).json({ error: 'Maximum 6 pages per bill upload are supported.' });
    }

    const allowedTypes = new Set(['image/jpeg', 'image/png', 'application/pdf']);
    const files: BillFileInput[] = [];
    for (const f of rawFiles) {
      const mimeType = String(f?.mimeType || '').toLowerCase();
      const base64Data = String(f?.base64Data || '').replace(/^data:[^;]+;base64,/, '');
      if (!allowedTypes.has(mimeType)) {
        return res.status(400).json({ error: `Unsupported file type: ${mimeType}. Use JPG, PNG, or PDF.` });
      }
      if (!base64Data || base64Data.length > 12_000_000) {
        return res.status(400).json({ error: 'One of the uploaded files is empty or exceeds the 8MB limit.' });
      }
      files.push({
        mimeType: mimeType as BillFileInput['mimeType'],
        base64Data,
        fileName: typeof f?.fileName === 'string' ? f.fileName.slice(0, 100) : undefined,
      });
    }

    const result = await extractBillWithGemini(files);
    res.json(result);
  } catch (err: any) {
    const msg = err?.message || 'Failed to read the purchase bill. Please try again with a clearer image.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/admin/apply-bill', requireAdmin, (req: AuthedRequest, res) => {
  try {
    const lines = Array.isArray(req.body?.lines) ? req.body.lines : [];
    if (lines.length === 0) {
      return res.status(400).json({ error: 'Add at least one medicine line before confirming.' });
    }
    const staffName = String(req.body?.staffName || req.staffName || 'Pharmacy Staff').trim().slice(0, 60);
    const result = applyConfirmedBill({
      lines,
      billNumber: String(req.body?.billNumber || ''),
      supplierName: String(req.body?.supplierName || ''),
      billDate: String(req.body?.billDate || ''),
      thumbnails: Array.isArray(req.body?.thumbnails) ? req.body.thumbnails : [],
      updatedBy: staffName,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Could not apply bill update.' });
  }
});

app.post('/api/admin/bill-history/:id/rollback', requireAdmin, (req: AuthedRequest, res) => {
  try {
    const billId = String(req.params.id || '');
    const result = rollbackBillById(billId, req.staffName || 'Pharmacy Staff');
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Rollback failed.' });
  }
});

app.post('/api/admin/medicines', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const threshold = db.profile.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
  const brandName = String(req.body?.brandName ?? '').trim();
  if (!brandName) {
    return res.status(400).json({ error: 'Brand name is required.' });
  }
  const item = normalizeMedicineInput(req.body, threshold);

  // Prevent duplicates if matching brand + pack + manufacturer already exists
  const matchKey = makeMedicineMatchKey(item.brandName, item.packSize, item.manufacturer);
  const duplicateIdx = db.medicines.findIndex(
    (m) => makeMedicineMatchKey(m.brandName, m.packSize, m.manufacturer) === matchKey
  );
  if (duplicateIdx >= 0) {
    return res.status(409).json({
      error: `${item.brandName} (${item.packSize}) by ${item.manufacturer} already exists. Please edit the existing entry instead.`,
    });
  }

  db.medicines.unshift(item);
  touchTimestamps(db, `Added ${item.brandName} (${item.quantity} qty)`, 'Manual Entry', req.staffName || 'Pharmacy Staff');
  saveDb(db);
  res.status(201).json({
    medicine: item,
    medicines: db.medicines,
    profile: db.profile,
    logs: db.logs,
    expiryAlerts: computeExpiryAlerts(db.medicines),
  });
});

app.put('/api/admin/medicines/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const id = String(req.params.id || '');
  const idx = db.medicines.findIndex((m) => m.id === id);
  if (idx < 0) {
    return res.status(404).json({ error: 'Medicine not found.' });
  }
  const threshold = db.profile.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
  const existing = db.medicines[idx];
  const updated = normalizeMedicineInput({ ...existing, ...req.body, id: existing.id }, threshold, existing.id);
  db.medicines[idx] = updated;
  touchTimestamps(db, `Updated ${updated.brandName} (Qty: ${updated.quantity})`, 'Manual Edit', req.staffName || 'Pharmacy Staff');
  saveDb(db);
  res.json({
    medicine: updated,
    medicines: db.medicines,
    profile: db.profile,
    logs: db.logs,
    expiryAlerts: computeExpiryAlerts(db.medicines),
  });
});

app.delete('/api/admin/medicines/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const id = String(req.params.id || '');
  const target = db.medicines.find((m) => m.id === id);
  if (!target) {
    return res.status(404).json({ error: 'Medicine not found.' });
  }
  db.medicines = db.medicines.filter((m) => m.id !== id);
  touchTimestamps(db, `Removed ${target.brandName}`, 'Manual Entry', req.staffName || 'Pharmacy Staff');
  saveDb(db);
  res.json({
    medicines: db.medicines,
    profile: db.profile,
    logs: db.logs,
    expiryAlerts: computeExpiryAlerts(db.medicines),
  });
});

app.post('/api/admin/medicines/bulk', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const threshold = db.profile.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
  const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
  const rows = Array.isArray(req.body?.items) ? req.body.items : [];
  const source = String(req.body?.source || 'Excel / CSV Upload').slice(0, 80);
  if (rows.length === 0) {
    return res.status(400).json({ error: 'No rows provided in upload.' });
  }

  let updatedCount = 0;
  let addedCount = 0;

  if (mode === 'replace') {
    const nextList = rows.map((r: any, idx: number) =>
      normalizeMedicineInput(r, threshold, `imp-${Date.now()}-${idx}`)
    );
    db.medicines = nextList;
    addedCount = nextList.length;
  } else {
    for (let i = 0; i < rows.length; i++) {
      const normalized = normalizeMedicineInput(rows[i], threshold, `imp-${Date.now()}-${i}`);
      const key = makeMedicineMatchKey(normalized.brandName, normalized.packSize, normalized.manufacturer);
      const existingIdx = db.medicines.findIndex(
        (m) => makeMedicineMatchKey(m.brandName, m.packSize, m.manufacturer) === key
      );
      if (existingIdx >= 0) {
        const existing = db.medicines[existingIdx];
        const nextQty = (Number(existing.quantity) || 0) + normalized.quantity;
        db.medicines[existingIdx] = normalizeMedicineInput(
          {
            ...existing,
            ...normalized,
            id: existing.id,
            quantity: nextQty,
            ptr: normalized.ptr > 0 ? normalized.ptr : existing.ptr,
            ptc: normalized.ptc > 0 ? normalized.ptc : existing.ptc,
            mrp: normalized.mrp > 0 ? normalized.mrp : existing.mrp,
          },
          threshold,
          existing.id
        );
        updatedCount += 1;
      } else {
        db.medicines.unshift(normalized);
        addedCount += 1;
      }
    }
  }

  touchTimestamps(
    db,
    mode === 'replace'
      ? `Replaced stock register (${db.medicines.length} items)`
      : `CSV merge: ${updatedCount} updated, ${addedCount} added`,
    source,
    req.staffName || 'Pharmacy Staff'
  );
  saveDb(db);
  res.json({
    updatedCount,
    addedCount,
    medicines: db.medicines,
    profile: db.profile,
    logs: db.logs,
    expiryAlerts: computeExpiryAlerts(db.medicines),
  });
});

app.put('/api/admin/profile', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const next = req.body || {};
  const allowedUrl = String(next.publicUrl ?? db.profile.publicUrl).trim();
  const safeUrl = /^https?:\/\//i.test(allowedUrl) ? allowedUrl : db.profile.publicUrl;
  const nextPharmacist = next.pharmacist ? { ...db.profile.pharmacist, ...next.pharmacist } : db.profile.pharmacist;
  if (typeof nextPharmacist.photoUrl === 'string') {
    const trimmedPhoto = nextPharmacist.photoUrl.trim();
    const isSafePhoto =
      trimmedPhoto.startsWith('/') ||
      /^https?:\/\//i.test(trimmedPhoto) ||
      /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmedPhoto);
    nextPharmacist.photoUrl = isSafePhoto ? trimmedPhoto : db.profile.pharmacist.photoUrl;
  }
  db.profile = {
    ...db.profile,
    name: String(next.name ?? db.profile.name).trim().slice(0, 120) || db.profile.name,
    institutionName: String(next.institutionName ?? db.profile.institutionName).trim().slice(0, 140),
    licenceHolderName: String(next.licenceHolderName ?? db.profile.licenceHolderName).trim().slice(0, 120),
    address: String(next.address ?? db.profile.address).trim().slice(0, 300),
    district: String(next.district ?? db.profile.district).trim().slice(0, 120),
    pincode: String(next.pincode ?? db.profile.pincode).trim().slice(0, 12),
    contactPhone: String(next.contactPhone ?? db.profile.contactPhone).trim().slice(0, 30),
    whatsappNumber: String(next.whatsappNumber ?? db.profile.whatsappNumber ?? '').trim().slice(0, 20),
    operatingHours: String(next.operatingHours ?? db.profile.operatingHours).trim().slice(0, 120),
    publicUrl: safeUrl,
    mode: next.mode === 'retail' ? 'retail' : 'hospital',
    lowStockThreshold:
      Number.isFinite(Number(next.lowStockThreshold)) && Number(next.lowStockThreshold) > 0
        ? Math.floor(Number(next.lowStockThreshold))
        : DEFAULT_LOW_STOCK_THRESHOLD,
    licences: Array.isArray(next.licences) ? next.licences : db.profile.licences,
    pharmacist: nextPharmacist,
  };
  saveDb(db);
  res.json({ profile: db.profile });
});

app.post('/api/admin/reset-demo', requireAdmin, (_req: AuthedRequest, res) => {
  const fresh = resetDemoData();
  res.json({
    profile: fresh.profile,
    medicines: fresh.medicines,
    logs: fresh.logs,
    billHistory: [],
    expiryAlerts: computeExpiryAlerts(fresh.medicines),
  });
});

// Helper to inject real canonical URL into index.html
function injectSeoOrigin(html: string, reqPath: string): string {
  const baseUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '')
    || 'https://ais-pre-u3u3ghuucfl46x3oldig75-291142378396.asia-northeast1.run.app';
  const cleanPath = reqPath === '/compliance-guide' ? '/compliance-guide' : reqPath === '/admin' ? '/admin' : '/';
  const canonicalUrl = `${baseUrl}${cleanPath === '/' ? '/' : cleanPath}`;
  let out = html
    .replace(/https:\/\/arogya-kendra-pharmacy\.example/g, baseUrl)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${canonicalUrl}" />`)
    .replace(/<meta property="og:url" content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${canonicalUrl}" />`);
  if (reqPath === '/admin') {
    out = out.replace(
      /<meta name="robots" content="[^"]*"\s*\/?>/i,
      '<meta name="robots" content="noindex, nofollow" />'
    );
  }
  return out;
}

async function startServer() {
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) return next();
      try {
        const url = req.originalUrl;
        const templatePath = path.resolve(process.cwd(), 'index.html');
        let template = fs.readFileSync(templatePath, 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        template = injectSeoOrigin(template, req.path);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );

    app.use('*', (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) return next();
      const indexFile = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexFile)) return next();
      const html = injectSeoOrigin(fs.readFileSync(indexFile, 'utf8'), req.path);
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Arogya Kendra Pharmacy server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
