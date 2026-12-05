import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { verifyAdminSessionToken } from './adminHub';
import { getPaidBdtOrdersSummary } from './paymentsAndAds';

const DATA_DIR = path.resolve(process.cwd(), '.peaceverse-data');
const VISITOR_ANALYTICS_FILE = path.join(DATA_DIR, 'visitor-analytics.json');
const BD_TAX_MANAGER_FILE = path.join(DATA_DIR, 'bd-tax-manager.json');

interface KnownVisitorMeta {
  firstSeenAt: string;
  lastSeenAt: string;
  visits: number;
  countryCode: string;
  device: 'mobile' | 'desktop';
}

interface VisitorAnalyticsStore {
  version: number;
  totalVisits: number;
  newVisitors: number;
  returningVisitors: number;
  mobileVisitors: number;
  desktopVisitors: number;
  countries: Record<string, number>;
  knownVisitors: Record<string, KnownVisitorMeta>;
  recentSessions: Record<string, number>;
  updatedAt: string;
}

interface BdTaxLedgerStore {
  version: number;
  monthlyDirectIncomeBdt: number;
  yearlyDirectIncomeBdt: number;
  bdAdsenseIncomeBdt: number;
  foreignIncomeBdt: number;
  taxAdviceOneLine: string;
  audienceAdviceLines: string[];
  lastAiUpdatedAt: string | null;
  updatedAt: string;
}

export interface AudienceCountryRow {
  countryCode: string;
  countryNameBn: string;
  visitors: number;
  percentage: number;
}

export interface AudienceSummaryPayload {
  totalVisitors: number;
  totalCountries: number;
  newVisitors: number;
  returningVisitors: number;
  mobileVisitors: number;
  desktopVisitors: number;
  countriesTable: AudienceCountryRow[];
  rawCountries: Record<string, number>;
  updatedAt: string;
}

export interface BdTaxSummaryPayload {
  monthlyDirectIncomeBdt: number;
  yearlyDirectIncomeBdt: number;
  bdAdsenseIncomeBdt: number;
  foreignIncomeBdt: number;
  gatewayPaidMonthBdt: number;
  gatewayPaidYearBdt: number;
  gatewayPaidOrdersCount: number;
  totalTaxableIncomeBdt: number;
  estimatedTaxBdt: number;
  taxFreeRemainingBdt: number;
  slabBreakdown: Array<{ labelBn: string; ratePct: number; taxableAmountBdt: number; taxBdt: number }>;
  updatedAt: string;
}

export interface AiManagerSummaryPayload {
  ok: true;
  audience: AudienceSummaryPayload;
  tax: BdTaxSummaryPayload;
  aiInsights: {
    taxAdviceOneLine: string;
    audienceAdviceLines: string[];
    lastAiUpdatedAt: string | null;
    geminiConfigured: boolean;
  };
}

const SESSION_DEDUPE_WINDOW_MS = 60 * 60 * 1000; // 1 hour per sessionId
const MAX_KNOWN_VISITORS = 25000;
const VISITOR_RATE_WINDOW_MS = 60 * 1000;
const MAX_VISITOR_PINGS_PER_MIN = 30;
const visitRateMap = new Map<string, number[]>();

let visitorStoreMemory: VisitorAnalyticsStore | null = null;
let taxLedgerMemory: BdTaxLedgerStore | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function createEmptyVisitorStore(): VisitorAnalyticsStore {
  return {
    version: 1,
    totalVisits: 0,
    newVisitors: 0,
    returningVisitors: 0,
    mobileVisitors: 0,
    desktopVisitors: 0,
    countries: {},
    knownVisitors: {},
    recentSessions: {},
    updatedAt: new Date().toISOString(),
  };
}

function createEmptyTaxLedger(): BdTaxLedgerStore {
  return {
    version: 1,
    monthlyDirectIncomeBdt: 0,
    yearlyDirectIncomeBdt: 0,
    bdAdsenseIncomeBdt: 0,
    foreignIncomeBdt: 0,
    taxAdviceOneLine: '',
    audienceAdviceLines: [],
    lastAiUpdatedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

function readVisitorStore(): VisitorAnalyticsStore {
  if (visitorStoreMemory) return visitorStoreMemory;
  const fallback = createEmptyVisitorStore();
  try {
    if (fs.existsSync(VISITOR_ANALYTICS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VISITOR_ANALYTICS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        visitorStoreMemory = {
          version: 1,
          totalVisits: Math.max(0, Number(parsed.totalVisits) || 0),
          newVisitors: Math.max(0, Number(parsed.newVisitors) || 0),
          returningVisitors: Math.max(0, Number(parsed.returningVisitors) || 0),
          mobileVisitors: Math.max(0, Number(parsed.mobileVisitors) || 0),
          desktopVisitors: Math.max(0, Number(parsed.desktopVisitors) || 0),
          countries:
            parsed.countries && typeof parsed.countries === 'object' ? parsed.countries : {},
          knownVisitors:
            parsed.knownVisitors && typeof parsed.knownVisitors === 'object'
              ? parsed.knownVisitors
              : {},
          recentSessions:
            parsed.recentSessions && typeof parsed.recentSessions === 'object'
              ? parsed.recentSessions
              : {},
          updatedAt:
            typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
        return visitorStoreMemory;
      }
    }
  } catch {}
  visitorStoreMemory = fallback;
  return visitorStoreMemory;
}

function writeVisitorStore(store: VisitorAnalyticsStore): void {
  visitorStoreMemory = store;
  try {
    ensureDataDir();
    // Prune stale sessions older than dedupe window
    const cutoff = Date.now() - SESSION_DEDUPE_WINDOW_MS;
    const prunedSessions: Record<string, number> = {};
    for (const [k, ts] of Object.entries(store.recentSessions)) {
      if (typeof ts === 'number' && ts >= cutoff) {
        prunedSessions[k] = ts;
      }
    }
    store.recentSessions = prunedSessions;

    // Cap knownVisitors cleanly by keeping most recent entries
    const visitorEntries = Object.entries(store.knownVisitors);
    if (visitorEntries.length > MAX_KNOWN_VISITORS) {
      visitorEntries.sort((a, b) => Date.parse(b[1].lastSeenAt) - Date.parse(a[1].lastSeenAt));
      store.knownVisitors = Object.fromEntries(visitorEntries.slice(0, MAX_KNOWN_VISITORS));
    }

    fs.writeFileSync(VISITOR_ANALYTICS_FILE, JSON.stringify(store, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Visitor analytics write warning:', (err as Error)?.message || err);
  }
}

function readTaxLedger(): BdTaxLedgerStore {
  if (taxLedgerMemory) return taxLedgerMemory;
  const fallback = createEmptyTaxLedger();
  try {
    if (fs.existsSync(BD_TAX_MANAGER_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BD_TAX_MANAGER_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        taxLedgerMemory = {
          version: 1,
          monthlyDirectIncomeBdt: Math.max(0, Number(parsed.monthlyDirectIncomeBdt) || 0),
          yearlyDirectIncomeBdt: Math.max(0, Number(parsed.yearlyDirectIncomeBdt) || 0),
          bdAdsenseIncomeBdt: Math.max(0, Number(parsed.bdAdsenseIncomeBdt) || 0),
          foreignIncomeBdt: Math.max(0, Number(parsed.foreignIncomeBdt) || 0),
          taxAdviceOneLine:
            typeof parsed.taxAdviceOneLine === 'string' ? parsed.taxAdviceOneLine.trim() : '',
          audienceAdviceLines: Array.isArray(parsed.audienceAdviceLines)
            ? parsed.audienceAdviceLines
                .map((x: unknown) => String(x || '').trim())
                .filter(Boolean)
                .slice(0, 3)
            : [],
          lastAiUpdatedAt:
            typeof parsed.lastAiUpdatedAt === 'string' ? parsed.lastAiUpdatedAt : null,
          updatedAt:
            typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
        return taxLedgerMemory;
      }
    }
  } catch {}
  taxLedgerMemory = fallback;
  return taxLedgerMemory;
}

function writeTaxLedger(ledger: BdTaxLedgerStore): void {
  taxLedgerMemory = ledger;
  try {
    ensureDataDir();
    fs.writeFileSync(BD_TAX_MANAGER_FILE, JSON.stringify(ledger, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Tax ledger write warning:', (err as Error)?.message || err);
  }
}

function sanitizeTokenId(raw: unknown, maxLen = 72): string {
  return String(raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, maxLen);
}

function sanitizeSafeText(raw: unknown, maxLen = 80): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function parseNonNegativeBdt(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 100_000_000_000) return null;
  return Math.round(num);
}

const TIMEZONE_COUNTRY_MAP: Record<string, string> = {
  'Asia/Dhaka': 'BD',
  'Asia/Dacca': 'BD',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Karachi': 'PK',
  'Asia/Dubai': 'AE',
  'Asia/Muscat': 'OM',
  'Asia/Riyadh': 'SA',
  'Asia/Qatar': 'QA',
  'Asia/Kuwait': 'KW',
  'Asia/Bahrain': 'BH',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Singapore': 'SG',
  'Asia/Jakarta': 'ID',
  'Asia/Tokyo': 'JP',
  'Europe/London': 'GB',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Rome': 'IT',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Detroit': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
};

function detectCountryCode(req: Request, timezone: string, language: string): string {
  const headerCandidates = [
    req.headers['cf-ipcountry'],
    req.headers['x-vercel-ip-country'],
    req.headers['x-country-code'],
    req.headers['cloudfront-viewer-country'],
    req.headers['fastly-geoip-countrycode'],
  ];

  for (const h of headerCandidates) {
    const val = String(Array.isArray(h) ? h[0] : h || '')
      .trim()
      .toUpperCase();
    if (/^[A-Z]{2}$/.test(val) && val !== 'XX' && val !== 'T1') {
      return val;
    }
  }

  if (timezone && TIMEZONE_COUNTRY_MAP[timezone]) {
    return TIMEZONE_COUNTRY_MAP[timezone];
  }
  if (timezone.startsWith('US/')) return 'US';

  // Fallback to explicit locale region subtag (e.g. bn-BD, hi-IN, en-US, ur-PK, ar-AE)
  const langMatch = /^([a-z]{2,3})[-_]([A-Z]{2})$/i.exec(language);
  if (langMatch) {
    const cc = langMatch[2].toUpperCase();
    if (/^[A-Z]{2}$/.test(cc) && cc !== 'XX') return cc;
  }

  const acceptLang = String(req.headers['accept-language'] || '').split(',')[0].trim();
  const hdrMatch = /^([a-z]{2,3})[-_]([A-Z]{2})/i.exec(acceptLang);
  if (hdrMatch) {
    return hdrMatch[2].toUpperCase();
  }

  return 'OTHER';
}

function detectDeviceType(req: Request, isMobileHint?: boolean): 'mobile' | 'desktop' {
  const ua = String(req.headers['user-agent'] || '');
  const chMobile = String(req.headers['sec-ch-ua-mobile'] || '');
  if (chMobile === '?1') return 'mobile';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) {
    return 'mobile';
  }
  if (/Windows NT|Macintosh|X11|CrOS|Linux x86_64/i.test(ua)) {
    return 'desktop';
  }
  if (typeof isMobileHint === 'boolean') {
    return isMobileHint ? 'mobile' : 'desktop';
  }
  return 'desktop';
}

export function calculateBdTax2026_27(totalTaxableIncomeBdt: number) {
  const income = Math.max(0, Math.round(totalTaxableIncomeBdt));
  let remaining = income;

  const slabs: Array<{ labelBn: string; limit: number; ratePct: number }> = [
    { labelBn: 'প্রথম ৪ লাখ টাকা', limit: 400_000, ratePct: 0 },
    { labelBn: 'পরের ৩ লাখ টাকা', limit: 300_000, ratePct: 10 },
    { labelBn: 'পরের ৪ লাখ টাকা', limit: 400_000, ratePct: 15 },
    { labelBn: 'পরের ৫ লাখ টাকা', limit: 500_000, ratePct: 20 },
    { labelBn: 'বাকি টাকার উপর', limit: Number.MAX_SAFE_INTEGER, ratePct: 25 },
  ];

  let totalTax = 0;
  const breakdown: Array<{
    labelBn: string;
    ratePct: number;
    taxableAmountBdt: number;
    taxBdt: number;
  }> = [];

  for (const slab of slabs) {
    if (remaining <= 0) break;
    const chunk = Math.min(remaining, slab.limit);
    const taxForChunk = Math.round((chunk * slab.ratePct) / 100);
    totalTax += taxForChunk;
    breakdown.push({
      labelBn: slab.labelBn,
      ratePct: slab.ratePct,
      taxableAmountBdt: chunk,
      taxBdt: taxForChunk,
    });
    remaining -= chunk;
  }

  return {
    estimatedTaxBdt: totalTax,
    taxFreeRemainingBdt: Math.max(0, 400_000 - income),
    slabBreakdown: breakdown,
  };
}

function buildAudienceSummary(store: VisitorAnalyticsStore): AudienceSummaryPayload {
  const countries = store.countries || {};
  const bdCount = Number(countries['BD'] || 0);
  const inCount = Number(countries['IN'] || 0);
  const usCount = Number(countries['US'] || 0);
  const pkCount = Number(countries['PK'] || 0);
  const aeCount = Number(countries['AE'] || 0);

  let otherCount = 0;
  let distinctKnownCountries = 0;
  for (const [code, count] of Object.entries(countries)) {
    const n = Number(count || 0);
    if (n > 0) {
      distinctKnownCountries += 1;
    }
    if (code !== 'BD' && code !== 'IN' && code !== 'US' && code !== 'PK' && code !== 'AE') {
      otherCount += n;
    }
  }

  const totalVisitors = Math.max(0, store.totalVisits);
  const pct = (val: number) =>
    totalVisitors > 0 ? Math.round((val / totalVisitors) * 1000) / 10 : 0;

  // Always keep বাংলাদেশ first row
  const countriesTable: AudienceCountryRow[] = [
    { countryCode: 'BD', countryNameBn: 'বাংলাদেশ', visitors: bdCount, percentage: pct(bdCount) },
    { countryCode: 'IN', countryNameBn: 'ভারত (India)', visitors: inCount, percentage: pct(inCount) },
    { countryCode: 'US', countryNameBn: 'আমেরিকা (USA)', visitors: usCount, percentage: pct(usCount) },
    { countryCode: 'PK', countryNameBn: 'পাকিস্তান (Pakistan)', visitors: pkCount, percentage: pct(pkCount) },
    { countryCode: 'AE', countryNameBn: 'দুবাই (UAE)', visitors: aeCount, percentage: pct(aeCount) },
    { countryCode: 'OTHER', countryNameBn: 'বাকি অন্য দেশ', visitors: otherCount, percentage: pct(otherCount) },
  ];

  return {
    totalVisitors,
    totalCountries: distinctKnownCountries,
    newVisitors: store.newVisitors,
    returningVisitors: store.returningVisitors,
    mobileVisitors: store.mobileVisitors,
    desktopVisitors: store.desktopVisitors,
    countriesTable,
    rawCountries: countries,
    updatedAt: store.updatedAt,
  };
}

function buildTaxSummary(ledger: BdTaxLedgerStore): BdTaxSummaryPayload {
  const gateway = getPaidBdtOrdersSummary();

  // Real taxable yearly Bangladeshi income = online BDT paid orders + admin-entered yearly direct company income
  // (Monthly direct company income is floored against yearly if admin only entered monthly)
  const effectiveManualYearlyDirect = Math.max(
    ledger.yearlyDirectIncomeBdt,
    ledger.monthlyDirectIncomeBdt
  );
  const totalTaxableIncomeBdt = effectiveManualYearlyDirect + gateway.yearPaidBdt;
  const taxCalc = calculateBdTax2026_27(totalTaxableIncomeBdt);

  return {
    monthlyDirectIncomeBdt: ledger.monthlyDirectIncomeBdt,
    yearlyDirectIncomeBdt: ledger.yearlyDirectIncomeBdt,
    bdAdsenseIncomeBdt: ledger.bdAdsenseIncomeBdt,
    foreignIncomeBdt: ledger.foreignIncomeBdt,
    gatewayPaidMonthBdt: gateway.monthPaidBdt,
    gatewayPaidYearBdt: gateway.yearPaidBdt,
    gatewayPaidOrdersCount: gateway.totalPaidOrdersCount,
    totalTaxableIncomeBdt,
    estimatedTaxBdt: taxCalc.estimatedTaxBdt,
    taxFreeRemainingBdt: taxCalc.taxFreeRemainingBdt,
    slabBreakdown: taxCalc.slabBreakdown,
    updatedAt: ledger.updatedAt,
  };
}

function getFullAiManagerSummary(): AiManagerSummaryPayload {
  const visitorStore = readVisitorStore();
  const taxLedger = readTaxLedger();
  const geminiConfigured = Boolean(
    (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim()
  );

  return {
    ok: true,
    audience: buildAudienceSummary(visitorStore),
    tax: buildTaxSummary(taxLedger),
    aiInsights: {
      taxAdviceOneLine: taxLedger.taxAdviceOneLine,
      audienceAdviceLines: taxLedger.audienceAdviceLines,
      lastAiUpdatedAt: taxLedger.lastAiUpdatedAt,
      geminiConfigured,
    },
  };
}

function buildGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function toBanglaDigitsServer(num: number): string {
  const map = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(Math.round(num))
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? map[Number(ch)] : ch))
    .join('');
}

export function registerAiManagerRoutes(app: Express): void {
  // 1. Real website visitor tracking beacon (called automatically when site loads, skips /admin)
  app.post('/api/analytics/visit', (req: Request, res: Response) => {
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
      .split(',')[0]
      .trim();
    const now = Date.now();
    const bucket = (visitRateMap.get(clientIp) || []).filter(
      (ts) => now - ts < VISITOR_RATE_WINDOW_MS
    );
    if (bucket.length >= MAX_VISITOR_PINGS_PER_MIN) {
      return res.status(429).json({ ok: false, error: 'Too many analytics pings.' });
    }
    bucket.push(now);
    visitRateMap.set(clientIp, bucket);

    const rawVisitorId = sanitizeTokenId(req.body?.visitorId, 72);
    const rawSessionId = sanitizeTokenId(req.body?.sessionId, 64);
    const timezone = sanitizeSafeText(req.body?.timezone, 64);
    const language = sanitizeSafeText(req.body?.language, 24);
    const isMobileHint =
      typeof req.body?.isMobile === 'boolean' ? req.body.isMobile : undefined;

    // Derive deterministic fallback visitor token via one-way HMAC if body omitted visitorId
    const fallbackHash = crypto
      .createHash('sha256')
      .update(`${clientIp}|${String(req.headers['user-agent'] || '')}`)
      .digest('hex')
      .slice(0, 24);
    const visitorId = rawVisitorId.length >= 8 ? rawVisitorId : `v_${fallbackHash}`;
    const sessionKey = rawSessionId.length >= 6 ? `${visitorId}:${rawSessionId}` : '';

    const store = readVisitorStore();
    if (sessionKey && store.recentSessions[sessionKey]) {
      const age = now - store.recentSessions[sessionKey];
      if (age < SESSION_DEDUPE_WINDOW_MS) {
        return res.json({
          ok: true,
          counted: false,
          totalVisitors: store.totalVisits,
        });
      }
    }

    const countryCode = detectCountryCode(req, timezone, language);
    const device = detectDeviceType(req, isMobileHint);
    const existing = store.knownVisitors[visitorId];
    const isoNow = new Date(now).toISOString();

    if (existing) {
      store.returningVisitors += 1;
      existing.lastSeenAt = isoNow;
      existing.visits += 1;
      existing.countryCode = countryCode;
      existing.device = device;
    } else {
      store.newVisitors += 1;
      store.knownVisitors[visitorId] = {
        firstSeenAt: isoNow,
        lastSeenAt: isoNow,
        visits: 1,
        countryCode,
        device,
      };
    }

    store.totalVisits += 1;
    if (device === 'mobile') {
      store.mobileVisitors += 1;
    } else {
      store.desktopVisitors += 1;
    }
    store.countries[countryCode] = (store.countries[countryCode] || 0) + 1;
    if (sessionKey) {
      store.recentSessions[sessionKey] = now;
    }
    store.updatedAt = isoNow;

    writeVisitorStore(store);

    return res.json({
      ok: true,
      counted: true,
      countryCode,
      device,
      isNewVisitor: !existing,
      totalVisitors: store.totalVisits,
    });
  });

  // 2. Admin-protected AI Manager summary (Bangladesh Tax + Global Audience)
  app.get('/api/admin/ai-manager/summary', (req: Request, res: Response) => {
    const session = verifyAdminSessionToken(req.headers.authorization);
    if (!session) {
      return res.status(401).json({ ok: false, error: 'Unauthorized admin session.' });
    }
    return res.json(getFullAiManagerSummary());
  });

  // 3. Admin-protected real Bangladesh income ledger update (recalculates tax immediately)
  app.post('/api/admin/ai-manager/ledger', (req: Request, res: Response) => {
    const session = verifyAdminSessionToken(req.headers.authorization);
    if (!session) {
      return res.status(401).json({ ok: false, error: 'Unauthorized admin session.' });
    }

    const monthly = parseNonNegativeBdt(req.body?.monthlyDirectIncomeBdt);
    const yearly = parseNonNegativeBdt(req.body?.yearlyDirectIncomeBdt);
    const adsense = parseNonNegativeBdt(req.body?.bdAdsenseIncomeBdt);
    const foreign = parseNonNegativeBdt(req.body?.foreignIncomeBdt);

    if (monthly === null || yearly === null || adsense === null) {
      return res.status(400).json({
        ok: false,
        error: 'সঠিক টাকার পরিমাণ লিখুন (০ বা তার বেশি সংখ্যা)।',
      });
    }

    const ledger = readTaxLedger();
    ledger.monthlyDirectIncomeBdt = monthly;
    ledger.yearlyDirectIncomeBdt = Math.max(yearly, monthly);
    ledger.bdAdsenseIncomeBdt = adsense;
    ledger.foreignIncomeBdt = foreign ?? ledger.foreignIncomeBdt;
    ledger.updatedAt = new Date().toISOString();
    writeTaxLedger(ledger);

    return res.json(getFullAiManagerSummary());
  });

  // 4. Admin-protected Gemini 4 Hydrogen AI advice generator
  app.post('/api/admin/ai-manager/generate', async (req: Request, res: Response) => {
    const session = verifyAdminSessionToken(req.headers.authorization);
    if (!session) {
      return res.status(401).json({ ok: false, error: 'Unauthorized admin session.' });
    }

    const ai = buildGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        code: 'GEMINI_API_KEY_MISSING',
        error: 'সার্ভারে Gemini API চাবি সেট করা নেই, তাই এখন AI পরামর্শ তৈরি করা যায়নি।',
      });
    }

    const summary = getFullAiManagerSummary();
    const { audience, tax } = summary;

    const topCountriesText = audience.countriesTable
      .map(
        (r) =>
          `${r.countryNameBn}: ${toBanglaDigitsServer(r.visitors)} জন (${toBanglaDigitsServer(r.percentage)}%)`
      )
      .join(', ');

    const prompt = [
      'তুমি Peaceverse24 ইসলামিক ওয়েবসাইটের ম্যানেজার।',
      'নিচের আসল হিসাব দেখে খুব সহজ গ্রামের মানুষের বোঝার মতো বাংলায় পরামর্শ দাও।',
      'শর্ত:',
      '১. কোনো কঠিন ইংরেজি শব্দ ব্যবহার করবা না।',
      '২. সব সংখ্যা বাংলায় (০-৯) লিখবা।',
      '৩. হিসাবগুলো ঠিকমতো মাথায় রেখে বাস্তব পরামর্শ দিবা (বানিয়ে কোনো সংখ্যা বলবা না)।',
      '',
      '--- বাংলাদেশ ট্যাক্সের আসল হিসাব (২০২৬-২৭ নিয়ম) ---',
      `এই বছর বাংলাদেশ থেকে করযোগ্য সরাসরি আয়: ${toBanglaDigitsServer(tax.totalTaxableIncomeBdt)} টাকা`,
      `এই মাসে সরাসরি/গেটওয়ে আয়: ${toBanglaDigitsServer(tax.monthlyDirectIncomeBdt + tax.gatewayPaidMonthBdt)} টাকা`,
      `বাংলাদেশ AdSense আয় (০% ট্যাক্স): ${toBanglaDigitsServer(tax.bdAdsenseIncomeBdt)} টাকা`,
      `এখন ট্যাক্স লাগবো: ${toBanglaDigitsServer(tax.estimatedTaxBdt)} টাকা`,
      `আর কত টাকা পর্যন্ত ট্যাক্স লাগবো না: ${toBanglaDigitsServer(tax.taxFreeRemainingBdt)} টাকা`,
      '',
      '--- ভিজিটর বা মানুষের আসল হিসাব ---',
      `মোট ভিজিটর: ${toBanglaDigitsServer(audience.totalVisitors)} জন, মোট দেশ: ${toBanglaDigitsServer(audience.totalCountries)} টা`,
      `দেশ অনুযায়ী ভাগ: ${topCountriesText}`,
      `নতুন মানুষ: ${toBanglaDigitsServer(audience.newVisitors)} জন, পুরাতন মানুষ: ${toBanglaDigitsServer(audience.returningVisitors)} জন`,
      `মোবাইল দিয়ে দেখেছে: ${toBanglaDigitsServer(audience.mobileVisitors)} জন, কম্পিউটার দিয়ে দেখেছে: ${toBanglaDigitsServer(audience.desktopVisitors)} জন`,
      '',
      'দরকারি আউটপুট:',
      '- taxAdviceOneLine: ট্যাক্স কার্ডের জন্য ঠিক ১ লাইনের সহজ পরামর্শ।',
      '- audienceAdviceLines: ভিজিটর কার্ডের জন্য ঠিক ৩টি ছোট আলাদা লাইনের পরামর্শ (কোন দেশ থেকে মানুষ বেশি আসছে, আর কোন দেশের জন্য কী ধরনের ইসলামিক পোস্ট/ভিডিও দিলে বেশি মানুষ দেখবে)।',
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          temperature: 0.4,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              taxAdviceOneLine: { type: Type.STRING },
              audienceAdviceLines: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['taxAdviceOneLine', 'audienceAdviceLines'],
          },
        },
      });

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText);
      const taxAdviceOneLine = sanitizeSafeText(parsed?.taxAdviceOneLine, 260);
      const audienceAdviceLines = Array.isArray(parsed?.audienceAdviceLines)
        ? parsed.audienceAdviceLines
            .map((line: unknown) => sanitizeSafeText(line, 260))
            .filter(Boolean)
            .slice(0, 3)
        : [];

      if (!taxAdviceOneLine || audienceAdviceLines.length === 0) {
        return res.status(502).json({
          ok: false,
          error: 'AI থেকে সঠিক উত্তর আসেনি। একটু পর আবার চেষ্টা করুন।',
        });
      }

      const ledger = readTaxLedger();
      ledger.taxAdviceOneLine = taxAdviceOneLine;
      ledger.audienceAdviceLines = audienceAdviceLines;
      ledger.lastAiUpdatedAt = new Date().toISOString();
      writeTaxLedger(ledger);

      return res.json(getFullAiManagerSummary());
    } catch (err: any) {
      console.error('AI Manager Gemini error:', err?.message || err);
      return res.status(502).json({
        ok: false,
        error: 'Gemini AI এর সাথে যোগাযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
    }
  });
}
