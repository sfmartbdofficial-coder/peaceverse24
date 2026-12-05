import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import {
  getCreatorMonetizationApplication,
  getPlatformMonetizationPolicy,
  getPublicMonetizationControls,
  getResolvedAdminServiceSecrets,
  submitMonetizationApplication,
} from './adminHub';
import {
  GLOBAL_CURRENCY_COUNTRIES,
  SERVER_BOOST_PLANS,
  SERVER_COIN_ITEMS,
  SERVER_PREMIUM_PLANS,
  computeLocalPrice,
  formatCurrencyAmount,
  resolveCountryCurrencyProfile,
} from '../src/data/paymentCatalog';
import type {
  BoostCampaignRecord,
  BoostDraftInput,
  BoostGoalType,
  PremiumPlanId,
} from '../src/types';

export interface PaymentOrderRecord {
  tranId: string;
  gateway: 'aamarpay' | 'paddle';
  mode: 'live' | 'sandbox_preview';
  status: 'pending' | 'paid' | 'failed' | 'cancelled';
  claimed: boolean;
  userId: string;
  userName: string;
  userEmail: string;
  countryCode: string;
  displayCurrency: string;
  displayAmount: number;
  chargeCurrency: string;
  chargeAmount: number;
  itemId: string;
  kind: 'coins' | 'premium' | 'boost';
  coinsToCredit: number;
  premiumPlanId?: PremiumPlanId;
  premiumDays?: number;
  boostPlanId?: 'boost_starter' | 'boost_growth' | 'boost_viral' | 'boost_mega';
  boostDurationDays?: number;
  boostEstimatedReachMin?: number;
  boostEstimatedReachMax?: number;
  boostDraft?: BoostDraftInput;
  paddleTransactionId?: string;
  createdAt: string;
  paidAt?: string;
  claimedAt?: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.peaceverse-data');
const ORDERS_FILE = path.join(DATA_DIR, 'payment-orders.json');
const BOOSTS_FILE = path.join(DATA_DIR, 'boost-campaigns.json');
const RUNTIME_SIGNING_KEY = crypto.randomBytes(32).toString('hex');

function getPreviewSigningKey(): string {
  return (
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.OTP_SIGNING_SECRET?.trim() ||
    RUNTIME_SIGNING_KEY
  );
}

function signPreviewToken(tranId: string, itemId: string): string {
  return crypto
    .createHmac('sha256', getPreviewSigningKey())
    .update(`pv24_pay:${tranId}:${itemId}`)
    .digest('hex');
}

function verifyPreviewToken(tranId: string, itemId: string, token: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const expected = signPreviewToken(tranId, itemId);
  const a = Buffer.from(token.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

let ordersMemory: Map<string, PaymentOrderRecord> | null = null;

function readOrdersMap(): Map<string, PaymentOrderRecord> {
  if (ordersMemory) return ordersMemory;
  const map = new Map<string, PaymentOrderRecord>();
  try {
    if (fs.existsSync(ORDERS_FILE)) {
      const raw = fs.readFileSync(ORDERS_FILE, 'utf8');
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (item && typeof item.tranId === 'string') {
            map.set(item.tranId, item);
          }
        }
      }
    }
  } catch {}
  ordersMemory = map;
  return map;
}

function saveOrderRecord(order: PaymentOrderRecord): void {
  const map = readOrdersMap();
  map.set(order.tranId, order);
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const list = Array.from(map.values()).slice(-500);
    fs.writeFileSync(ORDERS_FILE, JSON.stringify(list, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Payment order persistence notice:', (err as Error)?.message || err);
  }
}

export function getPaidBdtOrdersSummary(): {
  monthPaidBdt: number;
  yearPaidBdt: number;
  totalPaidOrdersCount: number;
} {
  const map = readOrdersMap();
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth();

  let monthPaidBdt = 0;
  let yearPaidBdt = 0;
  let totalPaidOrdersCount = 0;

  for (const order of map.values()) {
    if (order.status !== 'paid') continue;
    const isBangladeshTaka =
      order.displayCurrency === 'BDT' ||
      order.chargeCurrency === 'BDT' ||
      order.countryCode === 'BD';
    if (!isBangladeshTaka) continue;

    const amountBdt =
      order.displayCurrency === 'BDT'
        ? Number(order.displayAmount || 0)
        : order.chargeCurrency === 'BDT'
        ? Number(order.chargeAmount || 0)
        : 0;
    if (!Number.isFinite(amountBdt) || amountBdt <= 0) continue;

    const ts = Date.parse(order.paidAt || order.createdAt || '');
    if (!Number.isFinite(ts)) continue;
    const d = new Date(ts);
    if (d.getUTCFullYear() === currentYear) {
      yearPaidBdt += Math.round(amountBdt);
      totalPaidOrdersCount += 1;
      if (d.getUTCMonth() === currentMonth) {
        monthPaidBdt += Math.round(amountBdt);
      }
    }
  }

  return {
    monthPaidBdt,
    yearPaidBdt,
    totalPaidOrdersCount,
  };
}

function sanitizeSafeString(input: unknown, maxLen = 120): string {
  return String(input ?? '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeSafeHttpUrl(input: unknown, maxLen = 500): string {
  const raw = sanitizeSafeString(input, maxLen);
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString().slice(0, maxLen);
      }
    } catch {
      return '';
    }
  }
  return '';
}

function sanitizeSafeMediaUrl(input: unknown, maxLen = 400000): string {
  const raw = String(input ?? '').trim();
  if (!raw || raw.length > maxLen) return '';
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return '';
    }
  }
  if (/^\/[a-zA-Z0-9._\-\/]+$/.test(raw)) return raw;
  if (/^idb:\/\/[a-zA-Z0-9._\-]+$/.test(raw)) return raw;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
    return raw;
  }
  return '';
}

function sanitizeBoostDraft(raw: any, fallbackUserName: string): BoostDraftInput | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const title = sanitizeSafeString(raw.title || 'Peaceverse24 Promoted Post', 140) || 'Peaceverse24 Promoted Post';
  const mediaType = raw.mediaType === 'image' ? 'image' : 'video';
  const goalRaw = sanitizeSafeString(raw.goal || 'views', 24);
  const allowedGoals: BoostGoalType[] = ['views', 'followers', 'website', 'whatsapp'];
  const goal: BoostGoalType = allowedGoals.includes(goalRaw as BoostGoalType)
    ? (goalRaw as BoostGoalType)
    : 'views';

  const promotionType: 'post' | 'channel' = raw.promotionType === 'channel' ? 'channel' : 'post';
  const channelHandle = sanitizeSafeString(raw.channelHandle || '', 60)
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '');
  const channelCategory = sanitizeSafeString(raw.channelCategory || '', 48);

  return {
    postId: sanitizeSafeString(raw.postId || '', 120) || undefined,
    promotionType,
    channelHandle: channelHandle || undefined,
    channelCategory: channelCategory || undefined,
    title,
    mediaType,
    mediaUrl: sanitizeSafeMediaUrl(raw.mediaUrl) || undefined,
    thumbnailUrl: sanitizeSafeMediaUrl(raw.thumbnailUrl) || undefined,
    advertiserName: sanitizeSafeString(raw.advertiserName || fallbackUserName || 'Peaceverse24 Member', 80),
    advertiserAvatar: sanitizeSafeMediaUrl(raw.advertiserAvatar, 2000) || undefined,
    hasChannel: Boolean(raw.hasChannel || promotionType === 'channel'),
    targetRegion: sanitizeSafeString(raw.targetRegion || 'Worldwide', 64) || 'Worldwide',
    goal,
    ctaLabel: sanitizeSafeString(raw.ctaLabel || (promotionType === 'channel' ? 'Visit Channel' : mediaType === 'video' ? 'Watch Video' : 'Learn More'), 32) || 'Watch Video',
    ctaUrl: sanitizeSafeHttpUrl(raw.ctaUrl) || undefined,
  };
}

let boostsMemory: Map<string, BoostCampaignRecord> | null = null;

function readBoostsMap(): Map<string, BoostCampaignRecord> {
  if (boostsMemory) return boostsMemory;
  const map = new Map<string, BoostCampaignRecord>();
  try {
    if (fs.existsSync(BOOSTS_FILE)) {
      const raw = fs.readFileSync(BOOSTS_FILE, 'utf8');
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (item && typeof item.id === 'string') {
            map.set(item.id, item);
          }
        }
      }
    }
  } catch {}
  boostsMemory = map;
  return map;
}

function saveBoostCampaign(campaign: BoostCampaignRecord): void {
  const map = readBoostsMap();
  map.set(campaign.id, campaign);
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const list = Array.from(map.values()).slice(-300);
    fs.writeFileSync(BOOSTS_FILE, JSON.stringify(list, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Boost campaign persistence notice:', (err as Error)?.message || err);
  }
}

function activateBoostCampaignFromOrder(order: PaymentOrderRecord): BoostCampaignRecord | null {
  if (order.kind !== 'boost' || !order.boostPlanId) return null;
  const boosts = readBoostsMap();
  for (const existing of boosts.values()) {
    if (existing.tranId === order.tranId) {
      return existing;
    }
  }
  const draft = order.boostDraft;
  const days = Math.max(1, Number(order.boostDurationDays || 7));
  const nowMs = Date.now();
  const expiresMs = nowMs + days * 24 * 60 * 60 * 1000;
  const campaign: BoostCampaignRecord = {
    id: `boost_${order.tranId}`,
    tranId: order.tranId,
    planId: order.boostPlanId,
    userId: order.userId,
    advertiserName: draft?.advertiserName || order.userName || 'Peaceverse24 Member',
    advertiserAvatar: draft?.advertiserAvatar,
    hasChannel: Boolean(draft?.hasChannel),
    promotionType: draft?.promotionType || 'post',
    channelHandle: draft?.channelHandle,
    channelCategory: draft?.channelCategory,
    postId: draft?.postId,
    title: draft?.title || 'Peaceverse24 Promoted Post',
    mediaType: draft?.mediaType === 'image' ? 'image' : 'video',
    mediaUrl: draft?.mediaUrl,
    thumbnailUrl: draft?.thumbnailUrl,
    targetRegion: draft?.targetRegion || 'Worldwide',
    goal: draft?.goal || 'views',
    ctaLabel: draft?.ctaLabel || 'Watch Video',
    ctaUrl: draft?.ctaUrl,
    gateway: order.gateway,
    countryCode: order.countryCode,
    currency: order.displayCurrency,
    amountPaid: order.displayAmount,
    formattedAmount: formatCurrencyAmount(order.displayAmount, order.displayCurrency),
    durationDays: days,
    estimatedReachMin: Number(order.boostEstimatedReachMin || 2500),
    estimatedReachMax: Number(order.boostEstimatedReachMax || 6000),
    impressions: 1,
    reach: 1,
    videoViews: 0,
    clicks: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    follows: 0,
    status: 'active',
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(expiresMs).toISOString(),
  };
  saveBoostCampaign(campaign);
  return campaign;
}

function lookupCatalogItem(itemId: string) {
  const coinPack = SERVER_COIN_ITEMS.find((c) => c.id === itemId);
  if (coinPack) {
    return {
      kind: 'coins' as const,
      id: coinPack.id,
      title: coinPack.label,
      bdt: coinPack.bdt,
      usd: coinPack.usd,
      coinsToCredit: coinPack.coins,
      premiumPlanId: undefined,
      premiumDays: undefined,
      boostPlanId: undefined,
      boostDurationDays: undefined,
      boostEstimatedReachMin: undefined,
      boostEstimatedReachMax: undefined,
    };
  }
  const premium = SERVER_PREMIUM_PLANS.find((p) => p.id === itemId);
  if (premium) {
    return {
      kind: 'premium' as const,
      id: premium.id,
      title: premium.title,
      bdt: premium.bdt,
      usd: premium.usd,
      coinsToCredit: premium.bonusCoins,
      premiumPlanId: premium.id,
      premiumDays: premium.durationDays,
      boostPlanId: undefined,
      boostDurationDays: undefined,
      boostEstimatedReachMin: undefined,
      boostEstimatedReachMax: undefined,
    };
  }
  const boost = SERVER_BOOST_PLANS.find((b) => b.id === itemId);
  if (boost) {
    return {
      kind: 'boost' as const,
      id: boost.id,
      title: boost.title,
      bdt: boost.bdt,
      usd: boost.usd,
      coinsToCredit: 0,
      premiumPlanId: undefined,
      premiumDays: undefined,
      boostPlanId: boost.id,
      boostDurationDays: boost.durationDays,
      boostEstimatedReachMin: boost.estimatedReachMin,
      boostEstimatedReachMax: boost.estimatedReachMax,
    };
  }
  return null;
}

function resolveRequestOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured) && !configured.includes('localhost')) {
    return configured.replace(/\/+$/, '');
  }
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
    .split(',')[0]
    .trim();
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${protoHeader}://${hostHeader}`;
}

function normalizeAdSenseClientId(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean || clean.includes('000000000000')) return '';
  if (clean.startsWith('ca-pub-')) return clean;
  if (clean.startsWith('pub-')) return `ca-${clean}`;
  return '';
}

function normalizeAdSensePubId(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean || clean.includes('000000000000')) return '';
  if (clean.startsWith('ca-pub-')) return clean.slice(3);
  if (clean.startsWith('pub-')) return clean;
  return '';
}

function verifyPaddleWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret || !rawBody) return false;
  const parts = signatureHeader.split(';').map((s) => s.trim());
  let ts = '';
  let h1 = '';
  for (const part of parts) {
    if (part.startsWith('ts=')) ts = part.slice(3);
    if (part.startsWith('h1=')) h1 = part.slice(3);
  }
  if (!ts || !h1) return false;

  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum)) return false;
  // Reject stale replay events older than 10 minutes
  if (Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 600) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(`${ts}:${rawBody}`)
    .digest('hex');

  const a = Buffer.from(h1, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function registerPaymentAndAdsRoutes(app: Express): void {
  // 1. Dynamic /ads.txt route (serves configured AdSense publisher ID cleanly)
  app.get('/ads.txt', (_req: Request, res: Response) => {
    const adsenseSecrets = getResolvedAdminServiceSecrets('adsense');
    const pubId = normalizeAdSensePubId(
      adsenseSecrets.secondary ||
        process.env.ADSENSE_PUBLISHER_ID ||
        process.env.VITE_ADSENSE_CLIENT_ID
    );
    res.type('text/plain; charset=utf-8');
    if (pubId) {
      return res.send(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`);
    }
    const staticFile = path.resolve(process.cwd(), 'public', 'ads.txt');
    if (fs.existsSync(staticFile)) {
      return res.sendFile(staticFile);
    }
    return res.send('# Peaceverse24 ads.txt — configure ADSENSE_PUBLISHER_ID in /admin\n');
  });

  // 2. Public Non-Secret Monetization Config (AdSense + Monetag + AdMob/AAB + Paddle client token)
  app.get('/api/public/monetization-config', (_req: Request, res: Response) => {
    const controls = getPublicMonetizationControls();
    const adsenseSecrets = getResolvedAdminServiceSecrets('adsense');
    const admobSecrets = getResolvedAdminServiceSecrets('admob');
    const monetagSecrets = getResolvedAdminServiceSecrets('monetag');
    const aamarpaySecrets = getResolvedAdminServiceSecrets('aamarpay');
    const paddleSecrets = getResolvedAdminServiceSecrets('paddle');

    const adsenseClientId = normalizeAdSenseClientId(
      process.env.VITE_ADSENSE_CLIENT_ID ||
        adsenseSecrets.secondary ||
        process.env.ADSENSE_PUBLISHER_ID
    );

    const monetagZoneId = sanitizeSafeString(
      monetagSecrets.secondary ||
        process.env.MONETAG_ZONE_ID ||
        process.env.VITE_MONETAG_ZONE_ID ||
        '',
      64
    );
    const rawMultitagUrl = (process.env.MONETAG_MULTITAG_URL || '').trim();
    const monetagMultitagUrl = /^https:\/\/[a-z0-9.-]+\//i.test(rawMultitagUrl)
      ? rawMultitagUrl
      : '';

    const admobAppId = sanitizeSafeString(
      admobSecrets.secondary || process.env.ADMOB_APP_ID || '',
      80
    );

    return res.json({
      ok: true,
      siteEnabled: controls.siteEnabled,
      adsenseEnabled: controls.adsenseEnabled,
      admobEnabled: controls.admobEnabled,
      monetizationPolicy: controls.monetizationPolicy,
      adsenseClientId,
      monetagMetaContent: '050a12a50671f85f82e042de0d7f4a70',
      monetagZoneId,
      monetagMultitagUrl,
      admob: {
        appId: admobAppId,
        bannerUnitId: sanitizeSafeString(process.env.ADMOB_BANNER_UNIT_ID || '', 80),
        interstitialUnitId: sanitizeSafeString(process.env.ADMOB_INTERSTITIAL_UNIT_ID || '', 80),
        rewardedUnitId: sanitizeSafeString(process.env.ADMOB_REWARDED_UNIT_ID || '', 80),
      },
      aamarpayConfigured: Boolean(aamarpaySecrets.primary && aamarpaySecrets.secondary),
      aamarpaySandbox: process.env.AAMARPAY_SANDBOX !== 'false',
      paddleConfigured: Boolean(paddleSecrets.primary),
      paddleClientToken: sanitizeSafeString(
        paddleSecrets.secondary || process.env.PADDLE_CLIENT_TOKEN || '',
        120
      ),
      paddleEnv: process.env.PADDLE_ENV === 'production' ? 'production' : 'sandbox',
    });
  });

  // 3. Server-Authoritative Localized Payment Catalog by Country Code
  app.get('/api/payments/catalog', (req: Request, res: Response) => {
    const countryParam = sanitizeSafeString(req.query.country || 'US', 8);
    const profile = resolveCountryCurrencyProfile(countryParam);

    const coinPackages = SERVER_COIN_ITEMS.map((item) => {
      const price = computeLocalPrice(item.bdt, item.usd, profile);
      return {
        ...item,
        ...price,
      };
    });

    const premiumPlans = SERVER_PREMIUM_PLANS.map((plan) => {
      const price = computeLocalPrice(plan.bdt, plan.usd, profile);
      return {
        ...plan,
        ...price,
      };
    });

    const boostPlans = SERVER_BOOST_PLANS.map((plan) => {
      const price = computeLocalPrice(plan.bdt, plan.usd, profile);
      return {
        ...plan,
        ...price,
      };
    });

    return res.json({
      ok: true,
      country: profile,
      supportedCountries: GLOBAL_CURRENCY_COUNTRIES.map((c) => ({
        code: c.code,
        name: c.name,
        flag: c.flag,
        currency: c.currency,
        symbol: c.symbol,
        gateway: c.gateway,
        localMethodsLabel: c.localMethodsLabel,
      })),
      coinPackages,
      premiumPlans,
      boostPlans,
    });
  });

  // 4. aamarPay (Bangladesh ONLY): Initiate Real Checkout or Signed Sandbox Preview
  app.post('/api/payments/aamarpay/initiate', async (req: Request, res: Response) => {
    try {
      const countryCode = sanitizeSafeString(req.body?.countryCode || 'BD', 8).toUpperCase();
      if (countryCode !== 'BD') {
        return res.status(400).json({
          ok: false,
          error: 'aamarPay is exclusively available for Bangladesh (BDT). Please use Paddle Worldwide.',
        });
      }

      const itemId = sanitizeSafeString(req.body?.itemId, 60);
      const item = lookupCatalogItem(itemId);
      if (!item) {
        return res.status(400).json({ ok: false, error: 'Invalid package or plan selected.' });
      }

      const profile = resolveCountryCurrencyProfile('BD');
      const price = computeLocalPrice(item.bdt, item.usd, profile);

      const userId = sanitizeSafeString(req.body?.userId || 'guest-user', 128) || 'guest-user';
      const userName = sanitizeSafeString(req.body?.userName || 'Peaceverse24 Member', 80) || 'Peaceverse24 Member';
      const userEmailRaw = sanitizeSafeString(req.body?.userEmail || '', 120);
      const userEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmailRaw)
        ? userEmailRaw
        : 'member@peaceverse24.com';
      const userPhone = sanitizeSafeString(req.body?.userPhone || '01700000000', 24) || '01700000000';

      const tranId = `PVBD${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const secrets = getResolvedAdminServiceSecrets('aamarpay');
      const storeId = secrets.secondary || process.env.AAMARPAY_STORE_ID?.trim() || '';
      const signatureKey = secrets.primary || process.env.AAMARPAY_SIGNATURE_KEY?.trim() || '';
      const isSandbox = process.env.AAMARPAY_SANDBOX !== 'false';

      const boostDraft =
        item.kind === 'boost'
          ? sanitizeBoostDraft(req.body?.boostDraft, userName)
          : undefined;

      const hasCredentials = Boolean(storeId && signatureKey);
      const order: PaymentOrderRecord = {
        tranId,
        gateway: 'aamarpay',
        mode: hasCredentials ? 'live' : 'sandbox_preview',
        status: 'pending',
        claimed: false,
        userId,
        userName,
        userEmail,
        countryCode: 'BD',
        displayCurrency: 'BDT',
        displayAmount: price.displayAmount,
        chargeCurrency: 'BDT',
        chargeAmount: price.chargeAmount,
        itemId: item.id,
        kind: item.kind,
        coinsToCredit: item.coinsToCredit,
        premiumPlanId: item.premiumPlanId,
        premiumDays: item.premiumDays,
        boostPlanId: item.boostPlanId,
        boostDurationDays: item.boostDurationDays,
        boostEstimatedReachMin: item.boostEstimatedReachMin,
        boostEstimatedReachMax: item.boostEstimatedReachMax,
        boostDraft,
        createdAt: new Date().toISOString(),
      };
      saveOrderRecord(order);

      if (!hasCredentials) {
        return res.json({
          ok: true,
          mode: 'sandbox_preview',
          gateway: 'aamarpay',
          tranId,
          previewToken: signPreviewToken(tranId, item.id),
          amount: price.chargeAmount,
          currency: 'BDT',
          formattedAmount: price.formattedDisplay,
          itemTitle: item.title,
          message:
            'aamarPay Store ID / Signature Key not configured in /admin yet — ready for signed Sandbox Test completion.',
        });
      }

      const origin = resolveRequestOrigin(req);
      const endpoint = isSandbox
        ? 'https://sandbox.aamarpay.com/jsonpost.php'
        : 'https://secure.aamarpay.com/jsonpost.php';

      const payload = {
        store_id: storeId,
        signature_key: signatureKey,
        tran_id: tranId,
        amount: String(price.chargeAmount),
        currency: 'BDT',
        desc: `${item.title} - Peaceverse24`,
        cus_name: userName,
        cus_email: userEmail,
        cus_phone: userPhone,
        cus_add1: 'Dhaka',
        cus_city: 'Dhaka',
        cus_country: 'Bangladesh',
        success_url: `${origin}/api/payments/aamarpay/callback?outcome=success&tran_id=${encodeURIComponent(tranId)}`,
        fail_url: `${origin}/api/payments/aamarpay/callback?outcome=fail&tran_id=${encodeURIComponent(tranId)}`,
        cancel_url: `${origin}/api/payments/aamarpay/callback?outcome=cancel&tran_id=${encodeURIComponent(tranId)}`,
        type: 'json',
        opt_a: userId,
        opt_b: item.id,
      };

      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json: any = await upstream.json().catch(() => ({}));
      const paymentUrl = typeof json?.payment_url === 'string' ? json.payment_url : '';

      if (!upstream.ok || !paymentUrl || json?.result !== 'true') {
        return res.status(502).json({
          ok: false,
          error: json?.error || json?.reason || 'aamarPay session creation failed. Please verify Store ID & Signature Key.',
        });
      }

      return res.json({
        ok: true,
        mode: 'aamarpay_redirect',
        gateway: 'aamarpay',
        tranId,
        paymentUrl,
        amount: price.chargeAmount,
        currency: 'BDT',
        formattedAmount: price.formattedDisplay,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Unable to initiate aamarPay payment.',
      });
    }
  });

  // 5. aamarPay Server Callback (Verifies transaction directly with aamarPay trxcheck API)
  app.all('/api/payments/aamarpay/callback', async (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const outcome = sanitizeSafeString(req.query.outcome || body.outcome || '', 20).toLowerCase();
    const tranId = sanitizeSafeString(
      req.query.tran_id || body.mer_txnid || body.tran_id || '',
      80
    );

    const orders = readOrdersMap();
    const order = orders.get(tranId);
    if (!order || order.gateway !== 'aamarpay') {
      return res.redirect('/?payment_status=invalid');
    }

    if (outcome === 'cancel') {
      order.status = 'cancelled';
      saveOrderRecord(order);
      return res.redirect(`/?payment_status=cancelled&gateway=aamarpay&tran_id=${encodeURIComponent(tranId)}`);
    }
    if (outcome === 'fail') {
      order.status = 'failed';
      saveOrderRecord(order);
      return res.redirect(`/?payment_status=failed&gateway=aamarpay&tran_id=${encodeURIComponent(tranId)}`);
    }

    const secrets = getResolvedAdminServiceSecrets('aamarpay');
    const storeId = secrets.secondary || process.env.AAMARPAY_STORE_ID?.trim() || '';
    const signatureKey = secrets.primary || process.env.AAMARPAY_SIGNATURE_KEY?.trim() || '';
    const isSandbox = process.env.AAMARPAY_SANDBOX !== 'false';

    if (!storeId || !signatureKey) {
      return res.redirect('/?payment_status=failed&reason=missing_config');
    }

    try {
      const verifyBase = isSandbox
        ? 'https://sandbox.aamarpay.com/api/v1/trxcheck/request.php'
        : 'https://secure.aamarpay.com/api/v1/trxcheck/request.php';
      const verifyUrl = `${verifyBase}?request_id=${encodeURIComponent(tranId)}&store_id=${encodeURIComponent(
        storeId
      )}&signature_key=${encodeURIComponent(signatureKey)}&type=json`;

      const checkRes = await fetch(verifyUrl);
      const checkData: any = await checkRes.json().catch(() => ({}));
      const payStatus = String(checkData?.pay_status || '').toLowerCase();
      const paidAmount = Number(checkData?.amount || 0);

      if (payStatus === 'successful' && Math.abs(paidAmount - order.chargeAmount) < 1) {
        order.status = 'paid';
        order.paidAt = order.paidAt || new Date().toISOString();
        saveOrderRecord(order);
        return res.redirect(
          `/?payment_status=success&gateway=aamarpay&tran_id=${encodeURIComponent(tranId)}`
        );
      }
    } catch {}

    order.status = 'failed';
    saveOrderRecord(order);
    return res.redirect(`/?payment_status=failed&gateway=aamarpay&tran_id=${encodeURIComponent(tranId)}`);
  });

  // 6. aamarPay Sandbox Preview Completion (only permitted when order is in sandbox_preview mode + signed token matches)
  app.post('/api/payments/aamarpay/sandbox-complete', (req: Request, res: Response) => {
    const tranId = sanitizeSafeString(req.body?.tranId, 80);
    const previewToken = sanitizeSafeString(req.body?.previewToken, 128);
    const order = readOrdersMap().get(tranId);
    if (!order || order.gateway !== 'aamarpay' || order.mode !== 'sandbox_preview') {
      return res.status(400).json({ ok: false, error: 'Invalid sandbox preview transaction.' });
    }
    if (!verifyPreviewToken(tranId, order.itemId, previewToken)) {
      return res.status(403).json({ ok: false, error: 'Invalid payment verification token.' });
    }
    order.status = 'paid';
    order.paidAt = order.paidAt || new Date().toISOString();
    saveOrderRecord(order);
    return res.json({ ok: true, tranId, status: 'paid' });
  });

  // 7. Paddle Worldwide (All Countries Outside BD, Localized Currency Checkout)
  app.post('/api/payments/paddle/create-checkout', async (req: Request, res: Response) => {
    try {
      const countryCode = sanitizeSafeString(req.body?.countryCode || 'US', 8).toUpperCase();
      if (countryCode === 'BD') {
        return res.status(400).json({
          ok: false,
          error: 'Bangladesh uses aamarPay (BDT). Select another country or use aamarPay.',
        });
      }

      const itemId = sanitizeSafeString(req.body?.itemId, 60);
      const item = lookupCatalogItem(itemId);
      if (!item) {
        return res.status(400).json({ ok: false, error: 'Invalid package or plan selected.' });
      }

      const profile = resolveCountryCurrencyProfile(countryCode);
      const price = computeLocalPrice(item.bdt, item.usd, profile);

      const userId = sanitizeSafeString(req.body?.userId || 'guest-user', 128) || 'guest-user';
      const userName = sanitizeSafeString(req.body?.userName || 'Peaceverse24 Member', 80) || 'Peaceverse24 Member';
      const userEmailRaw = sanitizeSafeString(req.body?.userEmail || '', 120);
      const userEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmailRaw)
        ? userEmailRaw
        : '';

      const tranId = `PVPD${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const secrets = getResolvedAdminServiceSecrets('paddle');
      const apiKey = secrets.primary || process.env.PADDLE_API_KEY?.trim() || '';
      const clientToken = sanitizeSafeString(
        secrets.secondary || process.env.PADDLE_CLIENT_TOKEN || '',
        120
      );
      const isProd = process.env.PADDLE_ENV === 'production';

      const boostDraft =
        item.kind === 'boost'
          ? sanitizeBoostDraft(req.body?.boostDraft, userName)
          : undefined;

      const order: PaymentOrderRecord = {
        tranId,
        gateway: 'paddle',
        mode: apiKey ? 'live' : 'sandbox_preview',
        status: 'pending',
        claimed: false,
        userId,
        userName,
        userEmail: userEmail || 'member@peaceverse24.com',
        countryCode: profile.code,
        displayCurrency: profile.currency,
        displayAmount: price.displayAmount,
        chargeCurrency: price.chargeCurrency,
        chargeAmount: price.chargeAmount,
        itemId: item.id,
        kind: item.kind,
        coinsToCredit: item.coinsToCredit,
        premiumPlanId: item.premiumPlanId,
        premiumDays: item.premiumDays,
        boostPlanId: item.boostPlanId,
        boostDurationDays: item.boostDurationDays,
        boostEstimatedReachMin: item.boostEstimatedReachMin,
        boostEstimatedReachMax: item.boostEstimatedReachMax,
        boostDraft,
        createdAt: new Date().toISOString(),
      };
      saveOrderRecord(order);

      if (!apiKey) {
        return res.json({
          ok: true,
          mode: 'sandbox_preview',
          gateway: 'paddle',
          tranId,
          previewToken: signPreviewToken(tranId, item.id),
          country: profile,
          displayCurrency: profile.currency,
          displayAmount: price.displayAmount,
          formattedDisplay: price.formattedDisplay,
          chargeCurrency: price.chargeCurrency,
          chargeAmount: price.chargeAmount,
          itemTitle: item.title,
          message:
            'Paddle API Key not configured in /admin yet — ready for signed multi-currency Sandbox Test completion.',
        });
      }

      const apiBase = isProd ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com';
      const origin = resolveRequestOrigin(req);

      const paddleRes = await fetch(`${apiBase}/transactions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          currency_code: price.chargeCurrency,
          collection_mode: 'automatic',
          items: [
            {
              quantity: 1,
              price: {
                description: `${item.title} (${profile.code} · ${price.formattedDisplay})`,
                name: item.title,
                unit_price: {
                  amount: String(price.chargeMinorUnits),
                  currency_code: price.chargeCurrency,
                },
                product: {
                  name: item.title,
                  description: `Peaceverse24 digital ${item.kind === 'premium' ? 'membership' : 'coins'}`,
                  tax_category: 'standard',
                },
              },
            },
          ],
          custom_data: {
            tranId,
            itemId: item.id,
            userId,
            countryCode: profile.code,
            displayCurrency: profile.currency,
          },
          checkout: {
            url: `${origin}/?payment_status=success&gateway=paddle&tran_id=${encodeURIComponent(tranId)}`,
          },
        }),
      });

      const paddleJson: any = await paddleRes.json().catch(() => ({}));
      const paddleTxnId = paddleJson?.data?.id;
      const checkoutUrl = paddleJson?.data?.checkout?.url || '';

      if (!paddleRes.ok || !paddleTxnId) {
        return res.status(502).json({
          ok: false,
          error:
            paddleJson?.error?.detail ||
            'Paddle transaction creation failed. Please verify Paddle API Key.',
        });
      }

      order.paddleTransactionId = paddleTxnId;
      saveOrderRecord(order);

      return res.json({
        ok: true,
        mode: 'paddle_checkout',
        gateway: 'paddle',
        tranId,
        transactionId: paddleTxnId,
        checkoutUrl,
        clientToken,
        env: isProd ? 'production' : 'sandbox',
        country: profile,
        displayCurrency: profile.currency,
        displayAmount: price.displayAmount,
        formattedDisplay: price.formattedDisplay,
        chargeCurrency: price.chargeCurrency,
        chargeAmount: price.chargeAmount,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Unable to create Paddle checkout session.',
      });
    }
  });

  // 8. Paddle Webhook (HMAC-SHA256 verified against raw body)
  app.post('/api/payments/paddle/webhook', (req: Request, res: Response) => {
    const webhookSecret = process.env.PADDLE_WEBHOOK_SECRET?.trim() || '';
    const sigHeader = req.headers['paddle-signature'] as string | undefined;
    const rawBody = (req as any).rawBody || JSON.stringify(req.body || {});

    if (!verifyPaddleWebhookSignature(rawBody, sigHeader, webhookSecret)) {
      return res.status(401).json({ ok: false, error: 'Invalid Paddle webhook signature.' });
    }

    const eventType = String(req.body?.event_type || '');
    const data = req.body?.data || {};
    if (eventType === 'transaction.completed' || eventType === 'transaction.paid') {
      const tranId = sanitizeSafeString(data?.custom_data?.tranId || '', 80);
      const order = readOrdersMap().get(tranId);
      if (order && order.gateway === 'paddle') {
        order.status = 'paid';
        order.paddleTransactionId = sanitizeSafeString(data?.id || order.paddleTransactionId || '', 80);
        order.paidAt = order.paidAt || new Date().toISOString();
        saveOrderRecord(order);
      }
    }

    return res.json({ ok: true });
  });

  // 9. Paddle Server-Side Transaction Confirmation (called after Paddle Overlay success callback)
  app.post('/api/payments/paddle/verify-client', async (req: Request, res: Response) => {
    const tranId = sanitizeSafeString(req.body?.tranId, 80);
    const paddleTxnId = sanitizeSafeString(req.body?.transactionId, 80);
    const order = readOrdersMap().get(tranId);
    if (!order || order.gateway !== 'paddle') {
      return res.status(404).json({ ok: false, error: 'Order not found.' });
    }

    const secrets = getResolvedAdminServiceSecrets('paddle');
    const apiKey = secrets.primary || process.env.PADDLE_API_KEY?.trim() || '';
    const isProd = process.env.PADDLE_ENV === 'production';

    if (!apiKey) {
      return res.status(400).json({ ok: false, error: 'Paddle API key not configured.' });
    }

    const txnToCheck = paddleTxnId || order.paddleTransactionId || '';
    if (!txnToCheck) {
      return res.status(400).json({ ok: false, error: 'Missing Paddle transaction ID.' });
    }

    try {
      const apiBase = isProd ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com';
      const checkRes = await fetch(`${apiBase}/transactions/${encodeURIComponent(txnToCheck)}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      const checkJson: any = await checkRes.json().catch(() => ({}));
      const status = String(checkJson?.data?.status || '').toLowerCase();
      if (status === 'completed' || status === 'billed' || status === 'paid') {
        order.status = 'paid';
        order.paddleTransactionId = txnToCheck;
        order.paidAt = order.paidAt || new Date().toISOString();
        saveOrderRecord(order);
        return res.json({ ok: true, paid: true, tranId });
      }
      return res.json({ ok: true, paid: false, status });
    } catch (err: any) {
      return res.status(502).json({ ok: false, error: err?.message || 'Verification failed.' });
    }
  });

  // 10. Paddle Sandbox Preview Completion
  app.post('/api/payments/paddle/sandbox-complete', (req: Request, res: Response) => {
    const tranId = sanitizeSafeString(req.body?.tranId, 80);
    const previewToken = sanitizeSafeString(req.body?.previewToken, 128);
    const order = readOrdersMap().get(tranId);
    if (!order || order.gateway !== 'paddle' || order.mode !== 'sandbox_preview') {
      return res.status(400).json({ ok: false, error: 'Invalid sandbox preview transaction.' });
    }
    if (!verifyPreviewToken(tranId, order.itemId, previewToken)) {
      return res.status(403).json({ ok: false, error: 'Invalid payment verification token.' });
    }
    order.status = 'paid';
    order.paidAt = order.paidAt || new Date().toISOString();
    saveOrderRecord(order);
    return res.json({ ok: true, tranId, status: 'paid' });
  });

  // 11. Idempotent Payment Claim / Verify Endpoint (prevents double-credit on page reload)
  app.get('/api/payments/verify', (req: Request, res: Response) => {
    const tranId = sanitizeSafeString(req.query.tran_id || req.query.tranId, 80);
    if (!tranId) {
      return res.status(400).json({ ok: false, error: 'Missing tran_id.' });
    }
    const order = readOrdersMap().get(tranId);
    if (!order) {
      return res.status(404).json({ ok: false, error: 'Transaction not found.' });
    }

    const paid = order.status === 'paid';
    const newlyClaimed = paid && !order.claimed;
    let boostCampaign: BoostCampaignRecord | null = null;
    if (newlyClaimed) {
      order.claimed = true;
      order.claimedAt = new Date().toISOString();
      saveOrderRecord(order);
    }
    if (paid && order.kind === 'boost') {
      boostCampaign = activateBoostCampaignFromOrder(order);
    }

    return res.json({
      ok: true,
      tranId: order.tranId,
      gateway: order.gateway,
      mode: order.mode,
      status: order.status,
      paid,
      newlyClaimed,
      alreadyClaimed: paid && !newlyClaimed,
      kind: order.kind,
      itemId: order.itemId,
      coinsToCredit: newlyClaimed ? order.coinsToCredit : 0,
      totalPackageCoins: order.coinsToCredit,
      premiumPlanId: order.premiumPlanId,
      premiumDays: order.premiumDays,
      boostCampaign,
      countryCode: order.countryCode,
      displayCurrency: order.displayCurrency,
      displayAmount: order.displayAmount,
      formattedAmount: formatCurrencyAmount(order.displayAmount, order.displayCurrency),
    });
  });

  // 12. Active Promoted / Boosted Posts & Channels (Ranked by Smart Delivery Algorithm: Budget Tier + Engagement Rate + Pacing Fairness + Freshness)
  app.get('/api/boosts/active', (req: Request, res: Response) => {
    const nowMs = Date.now();
    const viewerRegion = sanitizeSafeString(req.query.region || '', 32).toUpperCase();
    const planWeight: Record<string, number> = {
      boost_mega: 4.0,
      boost_viral: 3.0,
      boost_growth: 2.0,
      boost_starter: 1.2,
    };

    const computeBoostScore = (b: BoostCampaignRecord): number => {
      const tier = planWeight[b.planId] || 1.2;
      const impressions = Math.max(1, b.impressions || 1);
      const weightedActions =
        (b.clicks || 0) * 2 +
        (b.likes || 0) * 1.5 +
        (b.comments || 0) * 2.5 +
        (b.shares || 0) * 3 +
        (b.follows || 0) * 4;
      const engagementQuality = Math.min(3.0, (weightedActions / impressions) * 10);
      const targetMax = Math.max(1000, b.estimatedReachMax || 5000);
      const reachProgress = Math.min(1, (b.reach || 1) / targetMax);
      // Campaigns still far from their reach goal get higher delivery priority (pacing fairness)
      const pacingBoost = (1 - reachProgress) * 2.5;
      const regionMatch =
        viewerRegion === 'BD' && b.targetRegion.toLowerCase().includes('bangladesh') ? 1.25 : 1.0;
      const ageHours = Math.max(0.1, (nowMs - Date.parse(b.createdAt)) / (60 * 60 * 1000));
      const freshness = 1.5 / (1 + ageHours / 48);
      return (tier + engagementQuality + pacingBoost + freshness) * regionMatch;
    };

    const list = Array.from(readBoostsMap().values())
      .filter((b) => b.status === 'active' && Date.parse(b.expiresAt) > nowMs)
      .sort((a, b) => computeBoostScore(b) - computeBoostScore(a))
      .slice(0, 20);
    return res.json({ ok: true, campaigns: list });
  });

  // 13. Advertiser's Own Boost Campaigns (Works for Channel & Non-Channel Users)
  app.get('/api/boosts/mine', (req: Request, res: Response) => {
    const userId = sanitizeSafeString(req.query.userId || '', 128);
    if (!userId) {
      return res.json({ ok: true, campaigns: [] });
    }
    const list = Array.from(readBoostsMap().values())
      .filter((b) => b.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return res.json({ ok: true, campaigns: list });
  });

  // 14. Track Boost Campaign Impression, Reach, Clicks & Full Engagement Counters
  app.post('/api/boosts/:id/impression', (req: Request, res: Response) => {
    const id = sanitizeSafeString(req.params.id, 100);
    const uniqueViewer = Boolean(req.body?.uniqueViewer);
    const map = readBoostsMap();
    const item = map.get(id);
    if (!item || item.status !== 'active') return res.status(404).json({ ok: false });
    item.impressions = (item.impressions || 0) + 1;
    if (uniqueViewer || typeof item.reach !== 'number') {
      item.reach = (item.reach || 0) + 1;
    }
    saveBoostCampaign(item);
    return res.json({ ok: true, impressions: item.impressions, reach: item.reach });
  });

  app.post('/api/boosts/:id/click', (req: Request, res: Response) => {
    const id = sanitizeSafeString(req.params.id, 100);
    const map = readBoostsMap();
    const item = map.get(id);
    if (!item || item.status !== 'active') return res.status(404).json({ ok: false });
    item.clicks = (item.clicks || 0) + 1;
    item.videoViews = (item.videoViews || 0) + 1;
    saveBoostCampaign(item);
    return res.json({ ok: true, clicks: item.clicks, videoViews: item.videoViews });
  });

  app.post('/api/boosts/track-engagement', (req: Request, res: Response) => {
    const postId = sanitizeSafeString(req.body?.postId || '', 120);
    const campaignId = sanitizeSafeString(req.body?.campaignId || '', 120);
    const eventRaw = sanitizeSafeString(req.body?.event || '', 24);
    const allowedEvents = ['view', 'like', 'comment', 'share', 'follow'] as const;
    if (!allowedEvents.includes(eventRaw as (typeof allowedEvents)[number])) {
      return res.status(400).json({ ok: false, error: 'Invalid engagement event.' });
    }
    if (!postId && !campaignId) {
      return res.status(400).json({ ok: false, error: 'Missing target id.' });
    }

    const nowMs = Date.now();
    const map = readBoostsMap();
    let updatedCount = 0;

    for (const item of map.values()) {
      if (item.status !== 'active' || Date.parse(item.expiresAt) <= nowMs) continue;
      const matchesCampaign = campaignId && item.id === campaignId;
      const matchesPost = postId && (item.postId === postId || item.id === postId);
      if (!matchesCampaign && !matchesPost) continue;

      if (eventRaw === 'view') {
        item.videoViews = (item.videoViews || 0) + 1;
        item.impressions = (item.impressions || 0) + 1;
      } else if (eventRaw === 'like') {
        item.likes = (item.likes || 0) + 1;
      } else if (eventRaw === 'comment') {
        item.comments = (item.comments || 0) + 1;
      } else if (eventRaw === 'share') {
        item.shares = (item.shares || 0) + 1;
      } else if (eventRaw === 'follow') {
        item.follows = (item.follows || 0) + 1;
      }
      saveBoostCampaign(item);
      updatedCount += 1;
    }

    return res.json({ ok: true, updatedCount });
  });

  // 15. Owner Pause / Resume Boost Campaign
  app.post('/api/boosts/:id/status', (req: Request, res: Response) => {
    const id = sanitizeSafeString(req.params.id, 100);
    const userId = sanitizeSafeString(req.body?.userId || '', 128);
    const nextStatus = req.body?.status === 'paused' ? 'paused' : req.body?.status === 'active' ? 'active' : '';
    if (!userId || !nextStatus) {
      return res.status(400).json({ ok: false, error: 'Missing userId or valid status.' });
    }

    const map = readBoostsMap();
    const item = map.get(id);
    if (!item) {
      return res.status(404).json({ ok: false, error: 'Campaign not found.' });
    }
    if (item.userId !== userId) {
      return res.status(403).json({ ok: false, error: 'Not authorized to update this campaign.' });
    }
    if (item.status === 'ended' || Date.parse(item.expiresAt) <= Date.now()) {
      item.status = 'ended';
      saveBoostCampaign(item);
      return res.status(400).json({ ok: false, error: 'Campaign duration has already ended.' });
    }

    item.status = nextStatus;
    saveBoostCampaign(item);
    return res.json({ ok: true, campaign: item });
  });

  // 16. Creator Monetization Status & Application Endpoints
  app.get('/api/monetization/status', (req: Request, res: Response) => {
    const userId = sanitizeSafeString(req.query.userId || '', 128);
    const policy = getPlatformMonetizationPolicy();
    const application = userId ? getCreatorMonetizationApplication(userId) : null;
    return res.json({ ok: true, policy, application });
  });

  app.post('/api/monetization/apply', (req: Request, res: Response) => {
    const userId = sanitizeSafeString(req.body?.userId || '', 128);
    const channelName = sanitizeSafeString(req.body?.channelName || '', 80);
    const channelHandle = sanitizeSafeString(req.body?.channelHandle || '', 50);
    const subscribersCount = Number(req.body?.subscribersCount || 0);
    const watchHours = Number(req.body?.watchHours || 0);

    const result = submitMonetizationApplication({
      userId,
      channelName,
      channelHandle,
      subscribersCount,
      watchHours,
    });

    if (!result.ok) {
      return res.status(400).json({
        ok: false,
        error: result.error,
        policy: getPlatformMonetizationPolicy(),
      });
    }
    return res.json({
      ok: true,
      policy: getPlatformMonetizationPolicy(),
      application: result.application,
    });
  });
}
