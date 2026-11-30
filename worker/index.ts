import {
  BUILD_RESEND_API_KEY,
  BUILD_RESEND_FROM_EMAIL,
  BUILD_BUNNY_STORAGE_ZONE,
  BUILD_BUNNY_STORAGE_API_KEY,
  BUILD_BUNNY_STORAGE_REGION,
  BUILD_BUNNY_CDN_URL,
  BUILD_BUNNY_STREAM_LIBRARY_ID,
  BUILD_BUNNY_STREAM_API_KEY,
  BUILD_BUNNY_STREAM_CDN_HOST,
  BUILD_PIXABAY_API_KEY,
  BUILD_LIVEKIT_API_KEY,
  BUILD_LIVEKIT_API_SECRET,
  BUILD_LIVEKIT_URL,
  BUILD_JAMENDO_CLIENT_ID,
  BUILD_MEILISEARCH_HOST,
  BUILD_MEILISEARCH_ADMIN_KEY,
} from './build-env';
import { handleWorkerAdminRoutes } from './adminHub';

interface WorkerAssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface WorkerR2Range {
  offset?: number;
  length?: number;
}

interface WorkerR2Object {
  body: ReadableStream | null;
  size: number;
  etag: string;
  httpMetadata?: {
    contentType?: string;
    cacheControl?: string;
  };
  text(): Promise<string>;
}

interface WorkerR2UploadedPart {
  partNumber: number;
  etag: string;
}

interface WorkerR2MultipartUpload {
  uploadId: string;
  uploadPart(partNumber: number, value: ArrayBuffer | Uint8Array): Promise<WorkerR2UploadedPart>;
  complete(parts: WorkerR2UploadedPart[]): Promise<WorkerR2Object>;
  abort(): Promise<void>;
}

interface WorkerR2Bucket {
  get(key: string, options?: { range?: WorkerR2Range }): Promise<WorkerR2Object | null>;
  head(key: string): Promise<WorkerR2Object | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: {
      httpMetadata?: {
        contentType?: string;
        cacheControl?: string;
      };
    }
  ): Promise<WorkerR2Object | null>;
  delete(key: string): Promise<void>;
  createMultipartUpload(
    key: string,
    options?: {
      httpMetadata?: {
        contentType?: string;
        cacheControl?: string;
      };
    }
  ): Promise<WorkerR2MultipartUpload>;
  resumeMultipartUpload(key: string, uploadId: string): WorkerR2MultipartUpload;
}

interface WorkerEnv {
  ASSETS: WorkerAssetsBinding;
  MEDIA_BUCKET?: WorkerR2Bucket;
  ORIGIN_API_URL?: string;
  FIREBASE_PROJECT_ID?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  OTP_SIGNING_SECRET?: string;
  GEMINI_API_KEY?: string;
  PIXABAY_API_KEY?: string;
  VITE_PIXABAY_API_KEY?: string;
  BUNNY_STORAGE_ZONE?: string;
  BUNNY_STORAGE_ZONE_NAME?: string;
  BUNNY_STORAGE_API_KEY?: string;
  BUNNY_STORAGE_PASSWORD?: string;
  BUNNY_ACCESS_KEY?: string;
  BUNNY_STORAGE_REGION?: string;
  BUNNY_STORAGE_ENDPOINT?: string;
  BUNNY_CDN_URL?: string;
  BUNNY_CDN_HOSTNAME?: string;
  BUNNY_PULL_ZONE_URL?: string;
  BUNNY_STREAM_LIBRARY_ID?: string;
  BUNNY_LIBRARY_ID?: string;
  BUNNY_STREAM_API_KEY?: string;
  BUNNY_API_KEY?: string;
  BUNNY_STREAM_CDN_HOST?: string;
  BUNNY_STREAM_CDN_HOSTNAME?: string;
  BUNNY_CDN_HOST?: string;
  ZEGO_APP_ID?: string;
  ZEGO_SERVER_SECRET?: string;
  LIVEKIT_API_KEY?: string;
  LIVEKIT_API_SECRET?: string;
  LIVEKIT_URL?: string;
  LIVEKIT_WS_URL?: string;
  VITE_LIVEKIT_API_KEY?: string;
  VITE_LIVEKIT_URL?: string;
  JAMENDO_CLIENT_ID?: string;
  VITE_JAMENDO_CLIENT_ID?: string;
  MEILISEARCH_HOST?: string;
  MEILISEARCH_API_KEY?: string;
  MEILISEARCH_ADMIN_KEY?: string;
  VITE_MEILISEARCH_HOST?: string;
}

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-cache, no-store, must-revalidate',
  'X-Content-Type-Options': 'nosniff',
};

const WORKER_ALLOWED_EXT_TO_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogg: 'video/ogg',
  '3gp': 'video/3gpp',
  mkv: 'video/x-matroska',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
};

let cachedWorkerJwks: { keys: Record<string, JsonWebKey>; expiresAt: number } | null = null;

async function getFirebasePublicJwks(): Promise<Record<string, JsonWebKey>> {
  const now = Date.now();
  if (cachedWorkerJwks && now < cachedWorkerJwks.expiresAt) {
    return cachedWorkerJwks.keys;
  }
  const resp = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error(`JWK fetch failed (${resp.status})`);
  }
  const payload: any = await resp.json();
  const keys: Record<string, JsonWebKey> = {};
  if (Array.isArray(payload?.keys)) {
    for (const k of payload.keys) {
      if (k && typeof k.kid === 'string') {
        keys[k.kid] = k;
      }
    }
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]) * 1000, 6 * 3600 * 1000) : 3600 * 1000;
  cachedWorkerJwks = { keys, expiresAt: now + ttlMs };
  return keys;
}

async function verifyWorkerFirebaseToken(
  authHeader: string | null,
  projectId: string
): Promise<{ uid: string } | null> {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
  if (!match) return null;
  const token = match[1];
  const [headerB64, payloadB64, sigB64] = token.split('.');

  try {
    const decoder = new TextDecoder();
    const header = JSON.parse(decoder.decode(fromBase64Url(headerB64)));
    const payload = JSON.parse(decoder.decode(fromBase64Url(payloadB64)));
    if (header?.alg !== 'RS256' || typeof header?.kid !== 'string') return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      typeof payload?.sub !== 'string' ||
      !payload.sub ||
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec
    ) {
      return null;
    }

    let jwks = await getFirebasePublicJwks();
    let jwk = jwks[header.kid];
    if (!jwk) {
      cachedWorkerJwks = null;
      jwks = await getFirebasePublicJwks();
      jwk = jwks[header.kid];
    }
    if (!jwk) return null;

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = fromBase64Url(sigB64);
    const dataBytes = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sigCopy = new Uint8Array(sigBytes.length);
    sigCopy.set(sigBytes);
    const dataCopy = new Uint8Array(dataBytes.length);
    dataCopy.set(dataBytes);

    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, sigCopy.buffer, dataCopy.buffer);
    return ok ? { uid: payload.sub } : null;
  } catch {
    return null;
  }
}

function resolveWorkerMediaExt(mimeType: string, requestedExt?: string): string | null {
  const cleanMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (
    cleanMime.includes('svg') ||
    cleanMime.includes('html') ||
    cleanMime.includes('javascript') ||
    cleanMime.includes('php') ||
    cleanMime.includes('msdownload')
  ) {
    return null;
  }
  const safeReqExt = (requestedExt || '').trim().toLowerCase();
  const normalizedReqExt = safeReqExt === 'jpeg' ? 'jpg' : safeReqExt;

  if (cleanMime === 'video/mp4' || cleanMime === 'video/x-m4v' || cleanMime === 'application/mp4') return 'mp4';
  if (cleanMime === 'video/webm') return 'webm';
  if (cleanMime === 'video/quicktime') return 'mov';
  if (cleanMime === 'video/ogg') return 'ogg';
  if (cleanMime === 'video/3gpp') return '3gp';
  if (cleanMime === 'video/x-matroska') return 'mkv';
  if (cleanMime === 'image/jpeg' || cleanMime === 'image/jpg') return 'jpg';
  if (cleanMime === 'image/png') return 'png';
  if (cleanMime === 'image/webp') return 'webp';
  if (cleanMime === 'image/gif') return 'gif';
  if (cleanMime === 'audio/mpeg') return 'mp3';
  if (cleanMime === 'audio/mp4') return 'm4a';
  if (normalizedReqExt && WORKER_ALLOWED_EXT_TO_MIME[normalizedReqExt]) return normalizedReqExt;
  if (cleanMime.startsWith('video/')) return 'mp4';
  if (cleanMime.startsWith('image/')) return 'jpg';
  if (cleanMime.startsWith('audio/')) return 'mp3';
  return null;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function signChallenge(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return toBase64Url(new Uint8Array(sig));
}

function normalizeWorkerLiveKitWsUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('wss://') || trimmed.startsWith('ws://')) return trimmed;
  if (trimmed.startsWith('https://')) return 'wss://' + trimmed.slice('https://'.length);
  if (trimmed.startsWith('http://')) return 'ws://' + trimmed.slice('http://'.length);
  return `wss://${trimmed}`;
}

function normalizeWorkerLiveKitHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  if (trimmed.startsWith('wss://')) return 'https://' + trimmed.slice('wss://'.length);
  if (trimmed.startsWith('ws://')) return 'http://' + trimmed.slice('ws://'.length);
  return `https://${trimmed}`;
}

function resolveWorkerLiveKitConfig(env: WorkerEnv): {
  apiKey: string;
  apiSecret: string;
  wsUrl: string;
  httpUrl: string;
} | null {
  const apiKey = (
    env.LIVEKIT_API_KEY ||
    env.VITE_LIVEKIT_API_KEY ||
    BUILD_LIVEKIT_API_KEY ||
    ''
  ).trim();
  const apiSecret = (
    env.LIVEKIT_API_SECRET ||
    BUILD_LIVEKIT_API_SECRET ||
    ''
  ).trim();
  const rawUrl = (
    env.LIVEKIT_URL ||
    env.LIVEKIT_WS_URL ||
    env.VITE_LIVEKIT_URL ||
    BUILD_LIVEKIT_URL ||
    ''
  ).trim();
  if (!apiKey || !apiSecret || !rawUrl) return null;
  const wsUrl = normalizeWorkerLiveKitWsUrl(rawUrl);
  const httpUrl = normalizeWorkerLiveKitHttpUrl(rawUrl);
  if (!wsUrl || !httpUrl) return null;
  return { apiKey, apiSecret, wsUrl, httpUrl };
}

async function signWorkerLiveKitJwt(
  apiKey: string,
  apiSecret: string,
  payload: Record<string, any>
): Promise<string> {
  const enc = new TextEncoder();
  const headerB64 = toBase64Url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const bodyB64 = toBase64Url(enc.encode(JSON.stringify({ iss: apiKey, ...payload })));
  const signingInput = `${headerB64}.${bodyB64}`;
  const sigB64 = await signChallenge(apiSecret, signingInput);
  return `${signingInput}.${sigB64}`;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function generateSixDigitOtp(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + (buf[0] % 900000));
}

async function handleSendEmailOtp(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const body: any = await request.json().catch(() => ({}));
    const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim().slice(0, 80) : '';
    const purpose = body?.purpose === '2fa' ? '2fa' : 'signup';

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(rawEmail) || rawEmail.endsWith('@phone.peaceverse.app')) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'অনুগ্রহ করে আপনার সঠিক আসল Email (যেমন: name@gmail.com) লিখুন।',
        }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    const resendKey = (env.RESEND_API_KEY || BUILD_RESEND_API_KEY || '').trim();
    if (!resendKey || resendKey === 're_YOUR_RESEND_API_KEY') {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'ইমেইল সার্ভিস কনফিগার করা হয়নি। Cloudflare Settings > Builds > Variables-এ RESEND_API_KEY সেট করুন।',
        }),
        { status: 503, headers: JSON_HEADERS }
      );
    }

    const code = generateSixDigitOtp();
    const recipientName = escapeHtml(fullName || 'PeaceVerse Friend');
    const isTwoFactor = purpose === '2fa';
    const subject = isTwoFactor
      ? `PeaceVerse24 Login Verification Code: ${code}`
      : `PeaceVerse24 Sign Up Verification Code: ${code}`;

    const textBody = [
      `Assalamu Alaikum ${fullName || 'Friend'},`,
      '',
      `Your PeaceVerse24 6-digit verification code is: ${code}`,
      '',
      'এই কোডটি আগামী ১০ মিনিট পর্যন্ত কার্যকর থাকবে। নিরাপত্তার জন্য এই কোডটি কারো সাথে শেয়ার করবেন না।',
      'This code expires in 10 minutes. Do not share it with anyone.',
      '',
      '— PeaceVerse24.com Security Team',
    ].join('\n');

    const htmlBody = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#F0F2F5; padding:24px;">
        <div style="max-width:480px; margin:0 auto; background:#ffffff; border-radius:14px; border:1px solid #DADDE1; overflow:hidden;">
          <div style="background:#0866FF; padding:20px 24px; color:#ffffff;">
            <h1 style="margin:0; font-size:20px; font-weight:800;">PeaceVerse24.com</h1>
            <p style="margin:4px 0 0; font-size:12px; opacity:0.9;">শান্তি, ভালোবাসা আর পজিটিভ কমিউনিটি</p>
          </div>
          <div style="padding:24px; color:#1C1E21;">
            <p style="margin:0 0 12px; font-size:14px;">আসসালামু আলাইকুম <strong>${recipientName}</strong>,</p>
            <p style="margin:0 0 16px; font-size:14px; color:#4B4F56;">
              ${
                isTwoFactor
                  ? 'আপনার PeaceVerse24 অ্যাকাউন্টে লগইন সম্পন্ন করতে নিচের ৬ ডিজিটের ভেরিফিকেশন কোডটি ব্যবহার করুন:'
                  : 'PeaceVerse24.com-এ নতুন অ্যাকাউন্ট খুলতে নিচের ৬ ডিজিটের ইমেইল ভেরিফিকেশন কোডটি দিন:'
              }
            </p>
            <div style="background:#F0F7FF; border:2px dashed #0866FF; border-radius:10px; padding:16px; text-align:center; margin:16px 0;">
              <span style="font-family:monospace; font-size:32px; font-weight:900; letter-spacing:8px; color:#0866FF;">${code}</span>
            </div>
            <p style="margin:16px 0 0; font-size:12px; color:#65676B;">
              এই কোডটি <strong>১০ মিনিট</strong> পর্যন্ত কার্যকর থাকবে। কোডটি কারো সাথে শেয়ার করবেন না।
            </p>
          </div>
        </div>
      </div>
    `;

    const fromEmail =
      (env.RESEND_FROM_EMAIL || BUILD_RESEND_FROM_EMAIL || 'PeaceVerse24 <noreply@peaceverse24.com>').trim();

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [rawEmail],
        subject,
        html: htmlBody,
        text: textBody,
        headers: {
          'X-Entity-Ref-ID': crypto.randomUUID(),
        },
      }),
    });

    const resendData: any = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok) {
      return new Response(
        JSON.stringify({
          success: false,
          error: resendData?.message || `Resend email failed (HTTP ${resendRes.status})`,
        }),
        { status: 502, headers: JSON_HEADERS }
      );
    }

    const expiresAt = Date.now() + 10 * 60 * 1000;
    const payloadJson = JSON.stringify({ email: rawEmail, purpose, exp: expiresAt });
    const payloadB64 = toBase64Url(new TextEncoder().encode(payloadJson));
    const secret = env.OTP_SIGNING_SECRET?.trim() || resendKey;
    const sig = await signChallenge(secret, `${payloadB64}:${code}`);

    return new Response(
      JSON.stringify({
        success: true,
        email: rawEmail,
        provider: 'resend',
        emailId: typeof resendData?.id === 'string' ? resendData.id : undefined,
        challengeToken: `${payloadB64}.${sig}`,
        expiresInSeconds: 600,
        resendCooldownSeconds: 45,
        message: `${rawEmail} ঠিকানায় ৬ ডিজিটের ভেরিফিকেশন কোড পাঠানো হয়েছে।`,
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: err?.message || 'ইমেইলে ভেরিফিকেশন কোড পাঠানো যায়নি।',
      }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
}

async function handleVerifyEmailOtp(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const body: any = await request.json().catch(() => ({}));
    const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    const purpose = body?.purpose === '2fa' ? '2fa' : 'signup';
    const challengeToken = typeof body?.challengeToken === 'string' ? body.challengeToken.trim() : '';

    if (!rawEmail || !/^\d{6}$/.test(code) || !challengeToken.includes('.')) {
      return new Response(
        JSON.stringify({
          verified: false,
          error: 'আপনার ইমেইলে পাঠানো সঠিক ৬ ডিজিটের কোডটি লিখুন।',
        }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    const [payloadB64, sigB64] = challengeToken.split('.');
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    if (!parsed || parsed.email !== rawEmail || parsed.purpose !== purpose || typeof parsed.exp !== 'number') {
      return new Response(
        JSON.stringify({
          verified: false,
          error: 'কোডটি সঠিক নয়। অনুগ্রহ করে আবার চেষ্টা করুন।',
        }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    if (Date.now() > parsed.exp) {
      return new Response(
        JSON.stringify({
          verified: false,
          error: 'কোডটির মেয়াদ শেষ হয়ে গেছে। দয়া করে নতুন কোড পাঠান।',
        }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    const secret =
      env.OTP_SIGNING_SECRET?.trim() ||
      env.RESEND_API_KEY?.trim() ||
      BUILD_RESEND_API_KEY.trim() ||
      'peaceverse-otp-secret';
    const expectedSig = await signChallenge(secret, `${payloadB64}:${code}`);

    if (!constantTimeEqual(sigB64, expectedSig)) {
      return new Response(
        JSON.stringify({
          verified: false,
          error: 'ভুল কোড! আপনার ইমেইলে পাঠানো ৬ ডিজিটের কোডটি সঠিকভাবে লিখুন।',
        }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    const tokenBytes = new Uint8Array(24);
    crypto.getRandomValues(tokenBytes);
    const verificationToken = toBase64Url(tokenBytes);

    return new Response(
      JSON.stringify({
        verified: true,
        email: rawEmail,
        verificationToken,
        message: 'ইমেইল সফলভাবে ভেরিফাই হয়েছে।',
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch {
    return new Response(
      JSON.stringify({
        verified: false,
        error: 'কোড যাচাই করা যায়নি। আবার চেষ্টা করুন।',
      }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
}

const WORKER_ADULT_BLOCK_WORDS = [
  'নগ্ন ছবি',
  'নগ্ন ভিডিও',
  'উলঙ্গ ছবি',
  'উলঙ্গ ভিডিও',
  'উলঙ্গ',
  'পর্ন',
  'পর্নোগ্রাফি',
  'অশ্লীল ছবি',
  'অশ্লীল ভিডিও',
  'যৌন ভিডিও',
  'যৌন ছবি',
  'সেক্স ভিডিও',
  'ব্লু ফিল্ম',
  'এক্স এক্স এক্স',
  'নটি ভিডিও',
  'চটি গল্প',
  'sex video',
  'porn video',
  'pornography',
  'pornhub',
  'xvideos',
  'xnxx',
  'xhamster',
  'redtube',
  'youporn',
  'brazzers',
  'onlyfans',
  'blue film',
  'nude photo',
  'nude video',
  'naked video',
  'hentai',
  'nsfw',
];

const WORKER_ADULT_REGEXES = [
  /\bxxx+\b/i,
  /\bxnxx\b/i,
  /\bxvideos\b/i,
  /\bxhamster\b/i,
  /\bporn(?:o|ography|hub|star)?\b/i,
  /\bsex[\s._-]*(?:video|clip|movie|tape|chat|cam)\b/i,
  /\bnude(?:s)?\b/i,
  /\bnaked\b/i,
  /\bhentai\b/i,
  /\berotic(?:a)?\b/i,
  /\bbdsm\b/i,
  /\bonlyfans\b/i,
  /\bblowjob\b/i,
  /\bhandjob\b/i,
  /\bgangbang\b/i,
  /\bmilf\b/i,
  /\bmasturbat(?:e|ion)\b/i,
];

const WORKER_ADULT_BLOCK_MSG =
  'দুঃখিত! নোংরা, অশ্লীল, নগ্ন বা XXX ধরনের ছবি ও ভিডিও আপলোড করা সম্পূর্ণ নিষিদ্ধ। বাকি সব স্বাভাবিক পোস্ট করতে পারবেন।';

function hasExplicitAdultTerms(text: string): boolean {
  const normalized = (text || '').toLowerCase();
  if (!normalized.trim()) return false;
  if (WORKER_ADULT_BLOCK_WORDS.some((phrase) => normalized.includes(phrase.toLowerCase()))) return true;
  return WORKER_ADULT_REGEXES.some((re) => re.test(normalized));
}

async function handleModeratePost(request: Request): Promise<Response> {
  try {
    const body: any = await request.json().catch(() => ({}));
    const postContent = typeof body?.postContent === 'string' ? body.postContent : '';
    if (hasExplicitAdultTerms(postContent)) {
      return new Response(
        JSON.stringify({ isHalal: false, score: 0, feedback: WORKER_ADULT_BLOCK_MSG }),
        { status: 200, headers: JSON_HEADERS }
      );
    }
    return new Response(
      JSON.stringify({ isHalal: true, score: 100, feedback: 'পোস্টটি অনুমোদিত।' }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch {
    return new Response(
      JSON.stringify({ isHalal: true, score: 100, feedback: 'পোস্টটি অনুমোদিত।' }),
      { status: 200, headers: JSON_HEADERS }
    );
  }
}

async function handleModerateMedia(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const body: any = await request.json().catch(() => ({}));
    const caption = typeof body?.caption === 'string' ? body.caption : '';
    const fileNames = Array.isArray(body?.fileNames)
      ? body.fileNames.map((n: unknown) => String(n).replace(/[._-]+/g, ' '))
      : [];

    if (hasExplicitAdultTerms([caption, ...fileNames].join(' '))) {
      return new Response(
        JSON.stringify({ isExplicitAdult: true, reason: WORKER_ADULT_BLOCK_MSG }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    const imageList = Array.isArray(body?.images)
      ? body.images.filter((u: unknown) => typeof u === 'string' && u.startsWith('data:image/')).slice(0, 3)
      : [];

    const geminiKey = (env.GEMINI_API_KEY || '').trim();
    if (imageList.length === 0 || !geminiKey) {
      return new Response(JSON.stringify({ isExplicitAdult: false }), {
        status: 200,
        headers: JSON_HEADERS,
      });
    }

    const parts: any[] = [
      {
        text:
          'You are a strict explicit-adult-content-only safety classifier. ' +
          'ONLY flag explicit pornography, XXX sexual acts, exposed genitalia, or explicit nudity. ' +
          'Allow ALL normal photos/videos including selfies, portraits, sports, music, comedy, food, nature, news, business, and family photos. ' +
          'Respond strictly in JSON: {"isExplicitAdult": boolean}',
      },
    ];

    for (const dataUrl of imageList) {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx <= 0) continue;
      const meta = dataUrl.slice(0, commaIdx);
      const base64Data = dataUrl.slice(commaIdx + 1);
      const mimeMatch = meta.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64$/);
      if (mimeMatch && base64Data) {
        parts.push({
          inlineData: {
            mimeType: mimeMatch[1],
            data: base64Data,
          },
        });
      }
    }

    if (parts.length <= 1) {
      return new Response(JSON.stringify({ isExplicitAdult: false }), {
        status: 200,
        headers: JSON_HEADERS,
      });
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    if (!geminiRes.ok) {
      return new Response(JSON.stringify({ isExplicitAdult: false }), {
        status: 200,
        headers: JSON_HEADERS,
      });
    }

    const geminiJson: any = await geminiRes.json().catch(() => null);
    const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);
    if (parsed?.isExplicitAdult === true) {
      return new Response(
        JSON.stringify({ isExplicitAdult: true, reason: WORKER_ADULT_BLOCK_MSG }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    return new Response(JSON.stringify({ isExplicitAdult: false }), {
      status: 200,
      headers: JSON_HEADERS,
    });
  } catch {
    return new Response(JSON.stringify({ isExplicitAdult: false }), {
      status: 200,
      headers: JSON_HEADERS,
    });
  }
}

async function proxyMediaToOrigin(request: Request, url: URL, originBase: string): Promise<Response> {
  const cleanOrigin = originBase.replace(/\/+$/, '');
  const targetUrl = `${cleanOrigin}${url.pathname}${url.search}`;
  const proxiedReq = new Request(targetUrl, {
    method: request.method,
    headers: request.headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
  });
  return fetch(proxiedReq);
}

const BUNNY_REGION_ENDPOINTS: Record<string, string> = {
  de: 'storage.bunnycdn.com',
  default: 'storage.bunnycdn.com',
  ny: 'ny.storage.bunnycdn.com',
  la: 'la.storage.bunnycdn.com',
  sg: 'sg.storage.bunnycdn.com',
  syd: 'syd.storage.bunnycdn.com',
  uk: 'uk.storage.bunnycdn.com',
  se: 'se.storage.bunnycdn.com',
  br: 'br.storage.bunnycdn.com',
  jh: 'jh.storage.bunnycdn.com',
};

function resolveWorkerBunnyStorage(env: WorkerEnv): {
  zone: string;
  apiKey: string;
  endpoint: string;
  cdnBase: string;
} | null {
  const zone = (env.BUNNY_STORAGE_ZONE || env.BUNNY_STORAGE_ZONE_NAME || BUILD_BUNNY_STORAGE_ZONE || '').trim();
  const apiKey = (
    env.BUNNY_STORAGE_API_KEY ||
    env.BUNNY_STORAGE_PASSWORD ||
    env.BUNNY_ACCESS_KEY ||
    BUILD_BUNNY_STORAGE_API_KEY ||
    ''
  ).trim();
  if (!zone || !apiKey) return null;

  const rawRegion = (env.BUNNY_STORAGE_ENDPOINT || env.BUNNY_STORAGE_REGION || BUILD_BUNNY_STORAGE_REGION || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  const endpoint = !rawRegion
    ? 'storage.bunnycdn.com'
    : BUNNY_REGION_ENDPOINTS[rawRegion] || (rawRegion.includes('.') ? rawRegion : `${rawRegion}.storage.bunnycdn.com`);

  const rawCdn = (
    env.BUNNY_CDN_URL ||
    env.BUNNY_CDN_HOSTNAME ||
    env.BUNNY_PULL_ZONE_URL ||
    BUILD_BUNNY_CDN_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const cdnBase = rawCdn
    ? rawCdn.startsWith('http://') || rawCdn.startsWith('https://')
      ? rawCdn
      : `https://${rawCdn}`
    : '';

  return { zone, apiKey, endpoint, cdnBase };
}

function resolveWorkerBunnyStream(env: WorkerEnv): {
  libraryId: string;
  apiKey: string;
  cdnHost: string;
} | null {
  const libraryId = (
    env.BUNNY_STREAM_LIBRARY_ID ||
    env.BUNNY_LIBRARY_ID ||
    BUILD_BUNNY_STREAM_LIBRARY_ID ||
    ''
  ).trim();
  const apiKey = (
    env.BUNNY_STREAM_API_KEY ||
    env.BUNNY_API_KEY ||
    BUILD_BUNNY_STREAM_API_KEY ||
    ''
  ).trim();
  if (!libraryId || !apiKey) return null;

  const rawHost = (
    env.BUNNY_STREAM_CDN_HOST ||
    env.BUNNY_STREAM_CDN_HOSTNAME ||
    env.BUNNY_CDN_HOST ||
    BUILD_BUNNY_STREAM_CDN_HOST ||
    ''
  )
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');

  return { libraryId, apiKey, cdnHost: rawHost };
}

async function sha256HexWorker(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function handleWorkerBunnyStreamInit(request: Request, env: WorkerEnv): Promise<Response> {
  const streamCfg = resolveWorkerBunnyStream(env);
  if (!streamCfg) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'BUNNY_STREAM_NOT_CONFIGURED',
        error: 'Bunny Stream credentials are not configured.',
      }),
      { status: 501, headers: JSON_HEADERS }
    );
  }

  const projectId = env.FIREBASE_PROJECT_ID?.trim() || 'gen-lang-client-0936405543';
  const verified = await verifyWorkerFirebaseToken(request.headers.get('authorization'), projectId);
  if (!verified) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Authentication required to upload media.' }),
      { status: 401, headers: JSON_HEADERS }
    );
  }

  const body: any = await request.json().catch(() => ({}));
  const safeTitle =
    typeof body?.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : `PeaceVerse_${Date.now()}`;

  const createResp = await fetch(
    `https://video.bunnycdn.com/library/${encodeURIComponent(streamCfg.libraryId)}/videos`,
    {
      method: 'POST',
      headers: {
        AccessKey: streamCfg.apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ title: safeTitle }),
    }
  );
  const created: any = await createResp.json().catch(() => null);
  const videoId = typeof created?.guid === 'string' ? created.guid : '';
  if (!createResp.ok || !videoId) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: created?.Message || created?.message || `Bunny Stream init failed (${createResp.status}).`,
      }),
      { status: 502, headers: JSON_HEADERS }
    );
  }

  const expirationTime = Math.floor(Date.now() / 1000) + 7200;
  const signature = await sha256HexWorker(
    `${streamCfg.libraryId}${streamCfg.apiKey}${expirationTime}${videoId}`
  );
  const embedUrl = `https://iframe.mediadelivery.net/play/${streamCfg.libraryId}/${videoId}`;
  const hlsUrl = streamCfg.cdnHost ? `https://${streamCfg.cdnHost}/${videoId}/playlist.m3u8` : '';

  return new Response(
    JSON.stringify({
      ok: true,
      libraryId: streamCfg.libraryId,
      videoId,
      guid: videoId,
      expirationTime,
      signature,
      tusEndpoint: 'https://video.bunnycdn.com/tusupload',
      embedUrl,
      playbackUrl: embedUrl,
      hlsUrl,
      cdnHost: streamCfg.cdnHost,
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}

async function handleWorkerBunnyUploadProxy(
  request: Request,
  videoId: string,
  env: WorkerEnv
): Promise<Response> {
  const streamCfg = resolveWorkerBunnyStream(env);
  if (!streamCfg) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'BUNNY_STREAM_NOT_CONFIGURED',
        error: 'Bunny Stream credentials are not configured.',
      }),
      { status: 501, headers: JSON_HEADERS }
    );
  }

  const projectId = env.FIREBASE_PROJECT_ID?.trim() || 'gen-lang-client-0936405543';
  const verified = await verifyWorkerFirebaseToken(request.headers.get('authorization'), projectId);
  if (!verified) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Authentication required to upload media.' }),
      { status: 401, headers: JSON_HEADERS }
    );
  }

  if (!/^[a-zA-Z0-9-]{8,64}$/.test(videoId)) {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid Bunny video ID.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  if (!request.body) {
    return new Response(JSON.stringify({ ok: false, error: 'Empty video payload.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const putHeaders: Record<string, string> = {
    AccessKey: streamCfg.apiKey,
    'Content-Type': 'application/octet-stream',
  };
  const contentLength = request.headers.get('content-length');
  if (contentLength) {
    putHeaders['Content-Length'] = contentLength;
  }

  const uploadRes = await fetch(
    `https://video.bunnycdn.com/library/${encodeURIComponent(streamCfg.libraryId)}/videos/${encodeURIComponent(videoId)}`,
    {
      method: 'PUT',
      headers: putHeaders,
      body: request.body,
    }
  );
  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    return new Response(
      JSON.stringify({
        ok: false,
        error: errText || `Bunny Stream upload failed (${uploadRes.status}).`,
      }),
      { status: 502, headers: JSON_HEADERS }
    );
  }

  const embedUrl = `https://iframe.mediadelivery.net/play/${streamCfg.libraryId}/${videoId}`;
  return new Response(
    JSON.stringify({
      ok: true,
      videoId,
      guid: videoId,
      embedUrl,
      playbackUrl: embedUrl,
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}

async function handleWorkerMediaUpload(request: Request, env: WorkerEnv): Promise<Response> {
  const storageCfg = resolveWorkerBunnyStorage(env);
  if (!env.MEDIA_BUCKET && !storageCfg) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'MEDIA_STORAGE_NOT_CONFIGURED',
        error: 'Cloudflare R2 or Bunny Storage is not configured on this worker.',
      }),
      { status: 501, headers: JSON_HEADERS }
    );
  }

  const projectId = env.FIREBASE_PROJECT_ID?.trim() || 'gen-lang-client-0936405543';
  const verified = await verifyWorkerFirebaseToken(request.headers.get('authorization'), projectId);
  if (!verified) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Authentication required to upload media.' }),
      { status: 401, headers: JSON_HEADERS }
    );
  }

  const declaredMime = String(
    request.headers.get('x-media-mime') || request.headers.get('content-type') || ''
  ).toLowerCase();
  const requestedExt = String(request.headers.get('x-media-ext') || '').replace(/[^a-z0-9]/gi, '');
  const ext = resolveWorkerMediaExt(declaredMime, requestedExt);
  if (!ext) {
    return new Response(JSON.stringify({ ok: false, error: 'Unsupported or blocked media type.' }), {
      status: 415,
      headers: JSON_HEADERS,
    });
  }

  const rawId = String(request.headers.get('x-media-id') || '').trim();
  const mediaId = /^[a-zA-Z0-9_-]{8,64}$/.test(rawId)
    ? rawId
    : `pv_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const filename = `${mediaId}.${ext}`;
  const mimeType = WORKER_ALLOWED_EXT_TO_MIME[ext] || 'application/octet-stream';

  if (env.MEDIA_BUCKET) {
    const bodyBuf = await request.arrayBuffer();
    if (!bodyBuf || bodyBuf.byteLength === 0) {
      return new Response(JSON.stringify({ ok: false, error: 'Empty media payload.' }), {
        status: 400,
        headers: JSON_HEADERS,
      });
    }
    await env.MEDIA_BUCKET.put(`media/${filename}`, bodyBuf, {
      httpMetadata: {
        contentType: mimeType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
    return new Response(
      JSON.stringify({
        ok: true,
        provider: 'r2',
        mediaId,
        filename,
        url: `/api/media/${filename}`,
        size: bodyBuf.byteLength,
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  }

  if (!storageCfg || !request.body) {
    return new Response(JSON.stringify({ ok: false, error: 'Empty media payload.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const contentLength = request.headers.get('content-length');
  const bunnyPutHeaders: Record<string, string> = {
    AccessKey: storageCfg.apiKey,
    'Content-Type': 'application/octet-stream',
  };
  if (contentLength) {
    bunnyPutHeaders['Content-Length'] = contentLength;
  }

  const bunnyRes = await fetch(
    `https://${storageCfg.endpoint}/${encodeURIComponent(storageCfg.zone)}/media/${encodeURIComponent(filename)}`,
    {
      method: 'PUT',
      headers: bunnyPutHeaders,
      body: request.body,
    }
  );
  if (!bunnyRes.ok) {
    const errText = await bunnyRes.text().catch(() => '');
    return new Response(
      JSON.stringify({
        ok: false,
        error: `Bunny Storage upload failed (${bunnyRes.status})${errText ? `: ${errText.slice(0, 120)}` : ''}`,
      }),
      { status: 502, headers: JSON_HEADERS }
    );
  }

  const publicUrl = storageCfg.cdnBase
    ? `${storageCfg.cdnBase}/media/${filename}`
    : `/api/media/${filename}`;

  return new Response(
    JSON.stringify({
      ok: true,
      provider: 'bunny-storage',
      mediaId,
      filename,
      url: publicUrl,
      size: contentLength ? Number(contentLength) : undefined,
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}

interface WorkerChunkMeta {
  ownerUid: string;
  ext: string;
  totalChunks: number;
  uploadId: string;
  parts: WorkerR2UploadedPart[];
  totalBytes: number;
}

async function handleWorkerMediaUploadChunk(request: Request, env: WorkerEnv): Promise<Response> {
  if (!env.MEDIA_BUCKET) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'MEDIA_STORAGE_NOT_CONFIGURED',
        error: 'Cloudflare R2 MEDIA_BUCKET is not bound on this worker.',
      }),
      { status: 501, headers: JSON_HEADERS }
    );
  }

  const projectId = env.FIREBASE_PROJECT_ID?.trim() || 'gen-lang-client-0936405543';
  const verified = await verifyWorkerFirebaseToken(request.headers.get('authorization'), projectId);
  if (!verified) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Authentication required to upload media.' }),
      { status: 401, headers: JSON_HEADERS }
    );
  }

  const rawId = String(request.headers.get('x-media-id') || '').trim();
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawId)) {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid media ID.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const declaredMime = String(
    request.headers.get('x-media-mime') || request.headers.get('content-type') || ''
  ).toLowerCase();
  const requestedExt = String(request.headers.get('x-media-ext') || '').replace(/[^a-z0-9]/gi, '');
  const ext = resolveWorkerMediaExt(declaredMime, requestedExt);
  if (!ext) {
    return new Response(JSON.stringify({ ok: false, error: 'Unsupported or blocked media type.' }), {
      status: 415,
      headers: JSON_HEADERS,
    });
  }

  const chunkIndex = Number(request.headers.get('x-chunk-index'));
  const totalChunks = Number(request.headers.get('x-total-chunks'));
  if (
    !Number.isInteger(chunkIndex) ||
    !Number.isInteger(totalChunks) ||
    totalChunks < 1 ||
    totalChunks > 2048 ||
    chunkIndex < 0 ||
    chunkIndex >= totalChunks
  ) {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid chunk index metadata.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const bodyBuf = await request.arrayBuffer();
  if (!bodyBuf || bodyBuf.byteLength === 0) {
    return new Response(JSON.stringify({ ok: false, error: 'Empty chunk payload.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const finalFilename = `${rawId}.${ext}`;
  const objectKey = `media/${finalFilename}`;
  const metaKey = `chunks-meta/${rawId}.json`;
  const mimeType = WORKER_ALLOWED_EXT_TO_MIME[ext] || 'application/octet-stream';

  if (totalChunks === 1) {
    await env.MEDIA_BUCKET.put(objectKey, bodyBuf, {
      httpMetadata: {
        contentType: mimeType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
    return new Response(
      JSON.stringify({
        ok: true,
        completed: true,
        mediaId: rawId,
        filename: finalFilename,
        url: `/api/media/${finalFilename}`,
        size: bodyBuf.byteLength,
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  }

  let meta: WorkerChunkMeta | null = null;
  if (chunkIndex === 0) {
    const existingObj = await env.MEDIA_BUCKET.get(metaKey);
    if (existingObj) {
      try {
        const parsed = JSON.parse(await existingObj.text()) as WorkerChunkMeta;
        if (parsed.ownerUid !== verified.uid) {
          return new Response(JSON.stringify({ ok: false, error: 'Media ID belongs to another user.' }), {
            status: 403,
            headers: JSON_HEADERS,
          });
        }
        if (parsed.parts.some((p) => p.partNumber === 1)) {
          return new Response(
            JSON.stringify({ ok: true, completed: false, mediaId: rawId, chunkIndex: 0 }),
            { status: 200, headers: JSON_HEADERS }
          );
        }
      } catch {}
    }

    const multipart = await env.MEDIA_BUCKET.createMultipartUpload(objectKey, {
      httpMetadata: {
        contentType: mimeType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
    const part1 = await multipart.uploadPart(1, bodyBuf);
    meta = {
      ownerUid: verified.uid,
      ext,
      totalChunks,
      uploadId: multipart.uploadId,
      parts: [part1],
      totalBytes: bodyBuf.byteLength,
    };
    await env.MEDIA_BUCKET.put(metaKey, JSON.stringify(meta));
  } else {
    const metaObj = await env.MEDIA_BUCKET.get(metaKey);
    if (!metaObj) {
      const doneHead = await env.MEDIA_BUCKET.head(objectKey);
      if (chunkIndex === totalChunks - 1 && doneHead) {
        return new Response(
          JSON.stringify({
            ok: true,
            completed: true,
            mediaId: rawId,
            filename: finalFilename,
            url: `/api/media/${finalFilename}`,
            size: doneHead.size,
          }),
          { status: 200, headers: JSON_HEADERS }
        );
      }
      return new Response(
        JSON.stringify({ ok: false, error: 'Invalid or expired upload session.' }),
        { status: 403, headers: JSON_HEADERS }
      );
    }

    meta = JSON.parse(await metaObj.text()) as WorkerChunkMeta;
    if (meta.ownerUid !== verified.uid || meta.ext !== ext || meta.totalChunks !== totalChunks) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Unauthorized upload session.' }),
        { status: 403, headers: JSON_HEADERS }
      );
    }

    const partNumber = chunkIndex + 1;
    const alreadyUploaded = meta.parts.find((p) => p.partNumber === partNumber);
    if (!alreadyUploaded) {
      const nextTotal = meta.totalBytes + bodyBuf.byteLength;
      if (nextTotal > 2 * 1024 * 1024 * 1024) {
        await env.MEDIA_BUCKET.delete(metaKey).catch(() => {});
        return new Response(
          JSON.stringify({ ok: false, error: 'Video exceeds maximum 2GB size limit.' }),
          { status: 413, headers: JSON_HEADERS }
        );
      }
      const multipart = env.MEDIA_BUCKET.resumeMultipartUpload(objectKey, meta.uploadId);
      const uploadedPart = await multipart.uploadPart(partNumber, bodyBuf);
      meta.parts.push(uploadedPart);
      meta.totalBytes = nextTotal;
      await env.MEDIA_BUCKET.put(metaKey, JSON.stringify(meta));
    }
  }

  if (chunkIndex === totalChunks - 1 && meta) {
    const multipart = env.MEDIA_BUCKET.resumeMultipartUpload(objectKey, meta.uploadId);
    const orderedParts = [...meta.parts].sort((a, b) => a.partNumber - b.partNumber);
    await multipart.complete(orderedParts);
    await env.MEDIA_BUCKET.delete(metaKey).catch(() => {});
    return new Response(
      JSON.stringify({
        ok: true,
        completed: true,
        mediaId: rawId,
        filename: finalFilename,
        url: `/api/media/${finalFilename}`,
        size: meta.totalBytes,
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  }

  return new Response(
    JSON.stringify({
      ok: true,
      completed: false,
      mediaId: rawId,
      chunkIndex,
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}

async function handleWorkerMediaGet(
  request: Request,
  filename: string,
  env: WorkerEnv
): Promise<Response> {
  const storageCfg = resolveWorkerBunnyStorage(env);
  if (!env.MEDIA_BUCKET && !storageCfg) {
    return new Response(JSON.stringify({ ok: false, error: 'Media not found.' }), {
      status: 404,
      headers: JSON_HEADERS,
    });
  }

  const extMatch = filename.match(
    /^[a-zA-Z0-9_-]{4,80}\.(mp4|m4v|webm|mov|ogg|3gp|mkv|jpg|jpeg|png|webp|gif|mp3|m4a)$/i
  );
  if (!extMatch) {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid media filename.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const ext = extMatch[1].toLowerCase();

  if (!env.MEDIA_BUCKET && storageCfg) {
    const bunnyHeaders: Record<string, string> = {
      AccessKey: storageCfg.apiKey,
    };
    const rangeReq = request.headers.get('range');
    if (rangeReq) {
      bunnyHeaders['Range'] = rangeReq;
    }
    const upstream = await fetch(
      `https://${storageCfg.endpoint}/${encodeURIComponent(storageCfg.zone)}/media/${encodeURIComponent(filename)}`,
      {
        method: request.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: bunnyHeaders,
      }
    );
    if (!upstream.ok && upstream.status !== 206) {
      return new Response(JSON.stringify({ ok: false, error: 'Media not found on Bunny Storage.' }), {
        status: upstream.status === 404 ? 404 : 502,
        headers: JSON_HEADERS,
      });
    }
    const respHeaders = new Headers();
    respHeaders.set('Content-Type', WORKER_ALLOWED_EXT_TO_MIME[ext] || 'application/octet-stream');
    respHeaders.set('Accept-Ranges', 'bytes');
    respHeaders.set('Cache-Control', 'public, max-age=31536000, immutable');
    respHeaders.set('X-Content-Type-Options', 'nosniff');
    const cr = upstream.headers.get('content-range');
    const cl = upstream.headers.get('content-length');
    if (cr) respHeaders.set('Content-Range', cr);
    if (cl) respHeaders.set('Content-Length', cl);
    return new Response(request.method === 'HEAD' ? null : upstream.body, {
      status: upstream.status,
      headers: respHeaders,
    });
  }

  const bucket = env.MEDIA_BUCKET;
  if (!bucket) {
    return new Response(JSON.stringify({ ok: false, error: 'Media not found on this server.' }), {
      status: 404,
      headers: JSON_HEADERS,
    });
  }

  const key = `media/${filename}`;
  const headObj = await bucket.head(key);
  if (!headObj) {
    return new Response(JSON.stringify({ ok: false, error: 'Media not found on this server.' }), {
      status: 404,
      headers: JSON_HEADERS,
    });
  }

  const mimeType = headObj.httpMetadata?.contentType || WORKER_ALLOWED_EXT_TO_MIME[ext] || 'application/octet-stream';
  const totalSize = headObj.size;
  const baseHeaders: Record<string, string> = {
    'Content-Type': mimeType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  };

  const rangeHeader = request.headers.get('range');
  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    const parts = rangeHeader.replace(/bytes=/, '').split('-');
    const start = Math.max(0, parseInt(parts[0], 10) || 0);
    const end = parts[1] ? Math.min(totalSize - 1, parseInt(parts[1], 10)) : totalSize - 1;
    if (start >= totalSize || start > end) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${totalSize}` },
      });
    }
    const length = end - start + 1;
    if (request.method === 'HEAD') {
      return new Response(null, {
        status: 206,
        headers: {
          ...baseHeaders,
          'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          'Content-Length': String(length),
        },
      });
    }
    const rangedObj = await bucket.get(key, { range: { offset: start, length } });
    if (!rangedObj || !rangedObj.body) {
      return new Response(null, { status: 404 });
    }
    return new Response(rangedObj.body, {
      status: 206,
      headers: {
        ...baseHeaders,
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Content-Length': String(length),
      },
    });
  }

  if (request.method === 'HEAD') {
    return new Response(null, {
      status: 200,
      headers: { ...baseHeaders, 'Content-Length': String(totalSize) },
    });
  }

  const obj = await bucket.get(key);
  if (!obj || !obj.body) {
    return new Response(null, { status: 404 });
  }
  return new Response(obj.body, {
    status: 200,
    headers: { ...baseHeaders, 'Content-Length': String(totalSize) },
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204 });
      }

      if (url.pathname === '/api/auth/send-email-otp' && request.method === 'POST') {
        return handleSendEmailOtp(request, env);
      }

      if (url.pathname === '/api/auth/verify-email-otp' && request.method === 'POST') {
        return handleVerifyEmailOtp(request, env);
      }

      if (url.pathname === '/api/ai/moderate-post' && request.method === 'POST') {
        return handleModeratePost(request);
      }

      if (url.pathname === '/api/ai/moderate-media' && request.method === 'POST') {
        return handleModerateMedia(request, env);
      }

      const adminRes = await handleWorkerAdminRoutes(request, url, env, JSON_HEADERS);
      if (adminRes) return adminRes;

      if (url.pathname === '/api/geo' && request.method === 'GET') {
        const cfCountry = String(
          request.headers.get('cf-ipcountry') || (request as any).cf?.country || ''
        )
          .trim()
          .toUpperCase();
        const acceptLang = String(request.headers.get('accept-language') || '').toLowerCase();
        let countryCode = /^[A-Z]{2}$/.test(cfCountry) && cfCountry !== 'XX' && cfCountry !== 'T1' ? cfCountry : '';
        let source = 'cf-ipcountry';
        if (!countryCode) {
          if (acceptLang.includes('bn-bd') || acceptLang.includes('bn_bd') || acceptLang.startsWith('bn')) {
            countryCode = 'BD';
            source = 'accept-language';
          } else {
            countryCode = 'US';
            source = 'fallback';
          }
        }
        const isBangladesh = countryCode === 'BD';
        return new Response(
          JSON.stringify({
            ok: true,
            countryCode,
            isBangladesh,
            currency: isBangladesh ? 'BDT' : 'USD',
            source,
          }),
          { status: 200, headers: JSON_HEADERS }
        );
      }

      if (url.pathname === '/api/pixabay/search' && request.method === 'GET') {
        const apiKey = (env.VITE_PIXABAY_API_KEY || env.PIXABAY_API_KEY || BUILD_PIXABAY_API_KEY || '').trim();
        if (!apiKey || apiKey.includes('YOUR_')) {
          return new Response(
            JSON.stringify({
              ok: false,
              code: 'PIXABAY_NOT_CONFIGURED',
              error: 'PIXABAY_API_KEY is not configured in environment variables.',
            }),
            { status: 503, headers: JSON_HEADERS }
          );
        }

        const rawQ = url.searchParams.get('q') || '';
        const query = rawQ.replace(/[<>]/g, '').trim().slice(0, 100) || 'islamic background';
        const upstreamUrl = `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&image_type=photo&per_page=20&safesearch=true`;

        try {
          const upstreamRes = await fetch(upstreamUrl, {
            headers: { Accept: 'application/json' },
          });
          if (!upstreamRes.ok) {
            const errText = await upstreamRes.text().catch(() => '');
            return new Response(
              JSON.stringify({
                ok: false,
                error: errText || `Pixabay API error (${upstreamRes.status})`,
              }),
              { status: upstreamRes.status >= 500 ? 502 : upstreamRes.status, headers: JSON_HEADERS }
            );
          }

          const data: any = await upstreamRes.json();
          const hits = Array.isArray(data?.hits)
            ? data.hits.slice(0, 20).map((item: any) => ({
                id: item.id,
                tags: typeof item.tags === 'string' ? item.tags : '',
                previewURL: item.previewURL || item.webformatURL || '',
                webformatURL: item.webformatURL || item.previewURL || '',
                largeImageURL: item.largeImageURL || item.webformatURL || '',
                user: typeof item.user === 'string' ? item.user : 'Pixabay Creator',
                imageWidth: Number(item.imageWidth) || 1280,
                imageHeight: Number(item.imageHeight) || 720,
              }))
            : [];

          return new Response(
            JSON.stringify({
              ok: true,
              query,
              totalHits: Number(data?.totalHits) || hits.length,
              hits,
            }),
            { status: 200, headers: JSON_HEADERS }
          );
        } catch (err: any) {
          return new Response(
            JSON.stringify({ ok: false, error: err?.message || 'Failed to fetch Stock Library images.' }),
            { status: 500, headers: JSON_HEADERS }
          );
        }
      }

      if (url.pathname === '/api/jamendo/music' && request.method === 'GET') {
        const clientId = (
          env.JAMENDO_CLIENT_ID ||
          env.VITE_JAMENDO_CLIENT_ID ||
          BUILD_JAMENDO_CLIENT_ID ||
          ''
        ).trim();
        if (!clientId || clientId.includes('YOUR_')) {
          return new Response(
            JSON.stringify({
              ok: false,
              code: 'JAMENDO_NOT_CONFIGURED',
              error: 'JAMENDO_CLIENT_ID is not configured in environment variables.',
            }),
            { status: 503, headers: JSON_HEADERS }
          );
        }

        const islamicFilterRegex =
          /\b(islam|islamic|nasheed|naat|hamd|quran|waz|ramadan|eid|dua|arabic|oriental|mosque|madina|makkah|sufi|spiritual|meditation|hijaz|taqwa|halal)\b/i;

        const categoryFuzzyTags: Record<string, string> = {
          Islamic: 'arabic spiritual world meditation',
          Nasheed: 'vocal arabic spiritual acapella',
          Sad: 'sad melancholic emotional',
          Happy: 'happy upbeat cheerful',
          Pop: 'pop',
          'Hip-Hop': 'hiphop rap',
          Electronic: 'electronic edm synth',
          Cinematic: 'cinematic soundtrack orchestral epic',
          Motivational: 'motivational inspirational uplifting',
          'Waz Background': 'ambient calm meditation soft',
          Kids: 'kids children playful',
        };

        const rawQ = (url.searchParams.get('q') || '').replace(/[<>]/g, '').trim().slice(0, 100);
        const rawCat = (url.searchParams.get('category') || '').replace(/[<>]/g, '').trim().slice(0, 50) || 'All';
        const islamicOnly =
          url.searchParams.get('islamicOnly') === '1' ||
          url.searchParams.get('islamicOnly') === 'true';
        const rawOffset = Number(url.searchParams.get('offset'));
        const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.min(1000, Math.floor(rawOffset)) : 0;
        const rawLimit = Number(url.searchParams.get('limit'));
        const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(60, Math.floor(rawLimit)) : 50;

        const buildJamendoUrl = (opts: { useFuzzyTags: boolean; searchAsFuzzyTag?: boolean }) => {
          const params = new URLSearchParams({
            client_id: clientId,
            format: 'json',
            limit: String(limit),
            offset: String(offset),
            audioformat: 'mp32',
            include: 'musicinfo',
            order: rawQ ? 'relevance' : 'popularity_total',
          });
          if (rawQ) {
            if (opts.searchAsFuzzyTag) {
              params.set('fuzzytags', rawQ.toLowerCase().replace(/[,]+/g, ' ').trim());
            } else {
              params.set('search', rawQ);
            }
          }
          if (opts.useFuzzyTags && !opts.searchAsFuzzyTag) {
            if (islamicOnly) {
              params.set('fuzzytags', 'arabic spiritual meditation calm world');
            } else if (rawCat !== 'All' && categoryFuzzyTags[rawCat]) {
              params.set('fuzzytags', categoryFuzzyTags[rawCat]);
            }
          }
          if (rawCat === 'Waz Background' && !opts.searchAsFuzzyTag) {
            params.set('vocalinstrumental', 'instrumental');
          }
          return `https://api.jamendo.com/v3.0/tracks/?${params.toString()}`;
        };

        try {
          const upstream = await fetch(buildJamendoUrl({ useFuzzyTags: true }), {
            headers: { Accept: 'application/json' },
          });
          if (!upstream.ok) {
            const errText = await upstream.text().catch(() => '');
            return new Response(
              JSON.stringify({ ok: false, error: errText || `Jamendo API error (${upstream.status})` }),
              { status: upstream.status >= 500 ? 502 : upstream.status, headers: JSON_HEADERS }
            );
          }

          const data: any = await upstream.json().catch(() => null);
          if (data?.headers?.status === 'failed') {
            return new Response(
              JSON.stringify({
                ok: false,
                error: data?.headers?.error_message || 'Jamendo API request failed. Check JAMENDO_CLIENT_ID.',
              }),
              { status: 400, headers: JSON_HEADERS }
            );
          }

          let results = Array.isArray(data?.results) ? data.results : [];
          if (results.length === 0 && rawQ && (islamicOnly || rawCat !== 'All')) {
            const retryRes = await fetch(buildJamendoUrl({ useFuzzyTags: false }), {
              headers: { Accept: 'application/json' },
            }).catch(() => null);
            if (retryRes && retryRes.ok) {
              const retryData: any = await retryRes.json().catch(() => null);
              if (Array.isArray(retryData?.results)) {
                results = retryData.results;
              }
            }
          }

          if (results.length === 0 && rawQ && offset === 0) {
            const tagRes = await fetch(buildJamendoUrl({ useFuzzyTags: false, searchAsFuzzyTag: true }), {
              headers: { Accept: 'application/json' },
            }).catch(() => null);
            if (tagRes && tagRes.ok) {
              const tagData: any = await tagRes.json().catch(() => null);
              if (Array.isArray(tagData?.results)) {
                results = tagData.results;
              }
            }
          }

          const rawCount = results.length;
          const tracks = results
            .filter((item: any) => item && typeof item === 'object' && Boolean(item.audio))
            .slice(0, 60)
            .map((item: any) => {
              const durNum = Number(item.duration);
              const durationSeconds = Number.isFinite(durNum) && durNum > 0 ? Math.round(durNum) : 120;
              const m = Math.floor(durationSeconds / 60);
              const rem = durationSeconds % 60;
              const duration = `${m}:${rem < 10 ? '0' : ''}${rem}`;
              const genres = Array.isArray(item.musicinfo?.tags?.genres) ? item.musicinfo.tags.genres : [];
              const vartags = Array.isArray(item.musicinfo?.tags?.vartags) ? item.musicinfo.tags.vartags : [];
              const tagStr = [...genres, ...vartags].join(', ');
              const title = String(item.name || 'Jamendo Track').replace(/[<>]/g, '').slice(0, 120);
              const artist = String(item.artist_name || 'Jamendo Artist').replace(/[<>]/g, '').slice(0, 80);
              return {
                id: String(item.id),
                title,
                artist,
                category: (rawCat !== 'All' ? rawCat : genres[0] || 'Music').replace(/[<>]/g, '').slice(0, 40),
                tags: tagStr.replace(/[<>]/g, '').slice(0, 120),
                duration,
                durationSeconds,
                audioUrl: String(item.audio),
                imageUrl: item.album_image || item.image || undefined,
                licenseUrl: item.license_ccurl || undefined,
                isIslamic: islamicFilterRegex.test(`${title} ${artist} ${tagStr}`),
                copyrightSafe: true as const,
                source: 'Jamendo Music' as const,
              };
            });

          return new Response(
            JSON.stringify({
              ok: true,
              query: rawQ,
              category: rawCat,
              islamicOnly,
              offset,
              nextOffset: offset + rawCount,
              hasMore: rawCount >= limit,
              copyrightSafe: true,
              source: 'Jamendo Music',
              tracks,
            }),
            { status: 200, headers: JSON_HEADERS }
          );
        } catch (err: any) {
          return new Response(
            JSON.stringify({ ok: false, error: err?.message || 'Failed to fetch Jamendo Music.' }),
            { status: 500, headers: JSON_HEADERS }
          );
        }
      }

      if (url.pathname === '/api/zego/token' && request.method === 'POST') {
        const projectId = env.FIREBASE_PROJECT_ID?.trim() || 'gen-lang-client-0936405543';
        const verified = await verifyWorkerFirebaseToken(request.headers.get('authorization'), projectId);
        if (!verified) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Authentication required for Live token.' }),
            { status: 401, headers: JSON_HEADERS }
          );
        }
        const body: any = await request.json().catch(() => ({}));
        const roomId =
          typeof body?.roomId === 'string' && body.roomId.trim()
            ? body.roomId.replace(/[<>]/g, '').trim().slice(0, 120)
            : 'peace-live-room';
        const userId = verified.uid;
        const rawAppId = env.ZEGO_APP_ID?.trim();
        const serverSecret = env.ZEGO_SERVER_SECRET?.trim();
        if (!rawAppId || !serverSecret || (serverSecret.length !== 16 && serverSecret.length !== 32)) {
          return new Response(
            JSON.stringify({
              ok: true,
              configured: false,
              mode: 'firestore-stage',
              roomId,
              userId,
            }),
            { status: 200, headers: JSON_HEADERS }
          );
        }

        const appId = Number(rawAppId);
        const ctime = Math.floor(Date.now() / 1000);
        const expire = ctime + 3600;
        const nonceArr = new Uint32Array(1);
        crypto.getRandomValues(nonceArr);
        const payloadJson = JSON.stringify({
          app_id: appId,
          user_id: userId,
          nonce: nonceArr[0],
          ctime,
          expire,
          payload: JSON.stringify({
            room_id: roomId,
            privilege: { 1: 1, 2: 1 },
            stream_id_list: null,
          }),
        });

        const iv = new Uint8Array(16);
        crypto.getRandomValues(iv);
        const encoder = new TextEncoder();
        const secretBytes = encoder.encode(serverSecret);
        const aesKey = await crypto.subtle.importKey('raw', secretBytes, { name: 'AES-CBC' }, false, ['encrypt']);
        const encryptedBuf = await crypto.subtle.encrypt(
          { name: 'AES-CBC', iv },
          aesKey,
          encoder.encode(payloadJson)
        );
        const encrypted = new Uint8Array(encryptedBuf);

        const out = new Uint8Array(8 + 2 + iv.length + 2 + encrypted.length);
        const view = new DataView(out.buffer);
        view.setBigInt64(0, BigInt(expire), false);
        view.setUint16(8, iv.length, false);
        out.set(iv, 10);
        view.setUint16(10 + iv.length, encrypted.length, false);
        out.set(encrypted, 12 + iv.length);

        let bin = '';
        for (let i = 0; i < out.length; i++) {
          bin += String.fromCharCode(out[i]);
        }
        return new Response(
          JSON.stringify({
            ok: true,
            configured: true,
            mode: 'zegocloud',
            appId,
            roomId,
            userId,
            token: '04' + btoa(bin),
            expiresAt: expire,
          }),
          { status: 200, headers: JSON_HEADERS }
        );
      }

      if (url.pathname === '/api/livekit/token' && request.method === 'POST') {
        const projectId = env.FIREBASE_PROJECT_ID?.trim() || 'gen-lang-client-0936405543';
        const verified = await verifyWorkerFirebaseToken(request.headers.get('authorization'), projectId).catch(
          () => null
        );
        const body: any = await request.json().catch(() => ({}));
        const rawRoomId = typeof body?.roomId === 'string' ? body.roomId : 'peace-live-room';
        const roomId =
          rawRoomId.replace(/[<>]/g, '').trim().slice(0, 120).replace(/[^a-zA-Z0-9._-]/g, '_') ||
          'peace-live-room';
        const rawParticipantId =
          typeof body?.participantId === 'string' ? body.participantId.replace(/[<>]/g, '').trim().slice(0, 90) : '';
        const randBytes = new Uint8Array(4);
        crypto.getRandomValues(randBytes);
        const randHex = Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('');
        const identity =
          verified?.uid ||
          rawParticipantId.replace(/[^a-zA-Z0-9._:-]/g, '_') ||
          `guest-${randHex}`;
        const participantName =
          (typeof body?.participantName === 'string' ? body.participantName.replace(/[<>]/g, '').trim().slice(0, 80) : '') ||
          'Member';
        const participantAvatar =
          typeof body?.participantAvatar === 'string' ? body.participantAvatar.trim().slice(0, 300) : '';
        const role = body?.role === 'host' ? 'host' : body?.role === 'guest' ? 'guest' : 'viewer';
        const canPublish = Boolean(body?.canPublish);

        const cfg = resolveWorkerLiveKitConfig(env);
        if (!cfg) {
          return new Response(
            JSON.stringify({
              ok: true,
              configured: false,
              reason: 'LIVEKIT_NOT_CONFIGURED',
              roomId,
              identity,
            }),
            { status: 200, headers: JSON_HEADERS }
          );
        }

        const now = Math.floor(Date.now() / 1000);
        const exp = now + 4 * 3600;
        const token = await signWorkerLiveKitJwt(cfg.apiKey, cfg.apiSecret, {
          sub: identity,
          name: participantName,
          nbf: now - 10,
          exp,
          metadata: JSON.stringify({ avatar: participantAvatar, role }),
          video: {
            roomJoin: true,
            room: roomId,
            canPublish,
            canSubscribe: true,
            canPublishData: true,
          },
        });

        return new Response(
          JSON.stringify({
            ok: true,
            configured: true,
            mode: 'livekit',
            roomId,
            identity,
            url: cfg.wsUrl,
            token,
            expiresAt: exp,
          }),
          { status: 200, headers: JSON_HEADERS }
        );
      }

      if (url.pathname === '/api/livekit/moderate' && request.method === 'POST') {
        const body: any = await request.json().catch(() => ({}));
        const roomId =
          typeof body?.roomId === 'string'
            ? body.roomId.replace(/[<>]/g, '').trim().slice(0, 120).replace(/[^a-zA-Z0-9._-]/g, '_')
            : '';
        const targetIdentity =
          typeof body?.targetIdentity === 'string'
            ? body.targetIdentity.replace(/[<>]/g, '').trim().slice(0, 90)
            : '';
        const action = body?.action === 'remove' ? 'remove' : 'mute';
        const muted = body?.muted !== false;
        const providedTrackSid =
          typeof body?.trackSid === 'string' ? body.trackSid.replace(/[<>]/g, '').trim().slice(0, 90) : '';

        if (!roomId || !targetIdentity) {
          return new Response(
            JSON.stringify({ ok: false, error: 'roomId and targetIdentity are required.' }),
            { status: 400, headers: JSON_HEADERS }
          );
        }

        const cfg = resolveWorkerLiveKitConfig(env);
        if (!cfg) {
          return new Response(
            JSON.stringify({
              ok: true,
              configured: false,
              enforcedLocally: true,
              action,
              roomId,
              targetIdentity,
            }),
            { status: 200, headers: JSON_HEADERS }
          );
        }

        const now = Math.floor(Date.now() / 1000);
        const adminToken = await signWorkerLiveKitJwt(cfg.apiKey, cfg.apiSecret, {
          nbf: now - 10,
          exp: now + 120,
          video: {
            roomAdmin: true,
            room: roomId,
          },
        });

        const twirpHeaders = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        };

        if (action === 'remove') {
          const resp = await fetch(`${cfg.httpUrl}/twirp/livekit.RoomService/RemoveParticipant`, {
            method: 'POST',
            headers: twirpHeaders,
            body: JSON.stringify({ room: roomId, identity: targetIdentity }),
          });
          if (!resp.ok && resp.status !== 404) {
            const errText = await resp.text().catch(() => '');
            return new Response(
              JSON.stringify({ ok: false, error: errText || `LiveKit remove failed (${resp.status})` }),
              { status: 502, headers: JSON_HEADERS }
            );
          }
          return new Response(
            JSON.stringify({ ok: true, configured: true, action: 'remove', roomId, targetIdentity }),
            { status: 200, headers: JSON_HEADERS }
          );
        }

        let trackSid = providedTrackSid;
        if (!trackSid) {
          const participantResp = await fetch(`${cfg.httpUrl}/twirp/livekit.RoomService/GetParticipant`, {
            method: 'POST',
            headers: twirpHeaders,
            body: JSON.stringify({ room: roomId, identity: targetIdentity }),
          });
          if (participantResp.ok) {
            const pData: any = await participantResp.json().catch(() => null);
            const tracks = Array.isArray(pData?.tracks) ? pData.tracks : [];
            const audioTrack = tracks.find(
              (t: any) => t?.type === 'AUDIO' || t?.type === 0 || t?.source === 'MICROPHONE' || t?.source === 2
            );
            if (audioTrack?.sid) trackSid = String(audioTrack.sid);
          }
        }

        if (trackSid) {
          const muteResp = await fetch(`${cfg.httpUrl}/twirp/livekit.RoomService/MutePublishedTrack`, {
            method: 'POST',
            headers: twirpHeaders,
            body: JSON.stringify({
              room: roomId,
              identity: targetIdentity,
              track_sid: trackSid,
              muted,
            }),
          });
          if (!muteResp.ok && muteResp.status !== 404) {
            const errText = await muteResp.text().catch(() => '');
            return new Response(
              JSON.stringify({ ok: false, error: errText || `LiveKit mute failed (${muteResp.status})` }),
              { status: 502, headers: JSON_HEADERS }
            );
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            configured: true,
            action: 'mute',
            muted,
            roomId,
            targetIdentity,
            trackSid: trackSid || null,
          }),
          { status: 200, headers: JSON_HEADERS }
        );
      }

      if (url.pathname === '/api/bunny' && request.method === 'POST') {
        return handleWorkerBunnyStreamInit(request, env);
      }

      if (url.pathname.startsWith('/api/bunny/upload/') && request.method === 'PUT') {
        const videoId = decodeURIComponent(url.pathname.slice('/api/bunny/upload/'.length)).trim();
        return handleWorkerBunnyUploadProxy(request, videoId, env);
      }

      if (url.pathname.startsWith('/api/media/')) {
        if (url.pathname === '/api/media/capabilities' && request.method === 'GET') {
          return new Response(
            JSON.stringify({
              ok: true,
              expressDisk: false,
              r2: Boolean(env.MEDIA_BUCKET),
              bunnyStorage: Boolean(resolveWorkerBunnyStorage(env)),
              bunnyStream: Boolean(resolveWorkerBunnyStream(env)),
              testModeFirebaseStorageVideo: false,
              maxEdgeSingleBytes: 95 * 1024 * 1024,
            }),
            { status: 200, headers: JSON_HEADERS }
          );
        }
        if (url.pathname === '/api/media/bunny-stream/init' && request.method === 'POST') {
          return handleWorkerBunnyStreamInit(request, env);
        }
        if (!env.MEDIA_BUCKET && !resolveWorkerBunnyStorage(env) && env.ORIGIN_API_URL?.trim()) {
          return proxyMediaToOrigin(request, url, env.ORIGIN_API_URL.trim());
        }
        if (url.pathname === '/api/media/upload' && request.method === 'POST') {
          return handleWorkerMediaUpload(request, env);
        }
        if (url.pathname === '/api/media/upload-chunk' && request.method === 'POST') {
          return handleWorkerMediaUploadChunk(request, env);
        }
        const mediaFilename = decodeURIComponent(url.pathname.slice('/api/media/'.length));
        if (mediaFilename && (request.method === 'GET' || request.method === 'HEAD')) {
          return handleWorkerMediaGet(request, mediaFilename, env);
        }
      }

      if (url.pathname === '/api/users/directory' && request.method === 'GET') {
        return new Response(JSON.stringify({ users: [] }), {
          status: 200,
          headers: JSON_HEADERS,
        });
      }

      if (url.pathname === '/api/users/search' && request.method === 'GET') {
        return new Response(JSON.stringify({ users: [] }), {
          status: 200,
          headers: JSON_HEADERS,
        });
      }

      if (url.pathname === '/api/users/sync' && request.method === 'POST') {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: JSON_HEADERS,
        });
      }

      if (url.pathname === '/api/mobile-center/status' && request.method === 'GET') {
        return new Response(
          JSON.stringify({
            simDetected: false,
            operator: null,
            dataBalance: null,
            expiry: null,
            freeModeAvailable: false,
            message: 'সিম কার্ড পাওয়া যায়নি',
          }),
          { status: 200, headers: JSON_HEADERS }
        );
      }

      if (url.pathname === '/api/meilisearch/index-post' && request.method === 'POST') {
        const projectId = env.FIREBASE_PROJECT_ID?.trim() || 'gen-lang-client-0936405543';
        const verified = await verifyWorkerFirebaseToken(request.headers.get('authorization'), projectId);
        if (!verified) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Authentication required to index post.' }),
            { status: 401, headers: JSON_HEADERS }
          );
        }

        const rawHost = (
          env.MEILISEARCH_HOST ||
          env.VITE_MEILISEARCH_HOST ||
          BUILD_MEILISEARCH_HOST ||
          ''
        )
          .trim()
          .replace(/\/+$/, '');
        const adminKey = (
          env.MEILISEARCH_ADMIN_KEY ||
          env.MEILISEARCH_API_KEY ||
          BUILD_MEILISEARCH_ADMIN_KEY ||
          ''
        ).trim();

        if (!rawHost || !adminKey || rawHost.includes('YOUR_') || adminKey.includes('YOUR_')) {
          return new Response(
            JSON.stringify({ ok: false, skipped: true, reason: 'MEILISEARCH_ADMIN_KEY not configured.' }),
            { status: 200, headers: JSON_HEADERS }
          );
        }

        let targetOriginHost = '';
        try {
          const parsed = new URL(rawHost);
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            throw new Error('Invalid protocol');
          }
          targetOriginHost = parsed.origin + parsed.pathname.replace(/\/+$/, '');
        } catch {
          return new Response(JSON.stringify({ ok: false, skipped: true }), {
            status: 200,
            headers: JSON_HEADERS,
          });
        }

        const b: any = await request.json().catch(() => ({}));
        const id = typeof b?.id === 'string' ? b.id.replace(/[<>]/g, '').trim().slice(0, 120) : '';
        if (!id) {
          return new Response(JSON.stringify({ ok: false, error: 'Missing post id.' }), {
            status: 400,
            headers: JSON_HEADERS,
          });
        }

        const privacy = String(b?.privacy || 'public').trim();
        const status = String(b?.status || 'approved').trim();
        if (privacy !== 'public' || status === 'blocked' || status === 'rejected') {
          return new Response(JSON.stringify({ ok: true, skipped: true }), {
            status: 200,
            headers: JSON_HEADERS,
          });
        }

        const docPayload = {
          id,
          authorId: verified.uid,
          authorName: String(b?.authorName || 'Peaceverse Creator').replace(/[<>]/g, '').trim().slice(0, 80),
          authorAvatar: typeof b?.authorAvatar === 'string' ? b.authorAvatar.slice(0, 500) : '',
          authorVerified: Boolean(b?.authorVerified),
          contentBangla: String(b?.contentBangla || '').replace(/[<>]/g, '').trim().slice(0, 2000),
          arabicVerse: String(b?.arabicVerse || '').replace(/[<>]/g, '').trim().slice(0, 2000),
          translation: String(b?.translation || '').replace(/[<>]/g, '').trim().slice(0, 2000),
          category: String(b?.category || 'Community').replace(/[<>]/g, '').trim().slice(0, 40),
          hashtags: Array.isArray(b?.hashtags)
            ? b.hashtags.slice(0, 20).map((h: any) => String(h).replace(/[<>]/g, '').slice(0, 60))
            : [],
          mediaType: String(b?.mediaType || 'none').slice(0, 20),
          mediaUrl: typeof b?.mediaUrl === 'string' ? b.mediaUrl.slice(0, 1000) : '',
          thumbnailUrl: typeof b?.thumbnailUrl === 'string' ? b.thumbnailUrl.slice(0, 1000) : '',
          youtubeId: String(b?.youtubeId || '').slice(0, 40),
          duration: String(b?.duration || '').slice(0, 20),
          durationSeconds: typeof b?.durationSeconds === 'number' ? Math.round(b.durationSeconds) : undefined,
          videoKind: b?.videoKind === 'reel' || b?.videoKind === 'long' ? b.videoKind : undefined,
          isShort: Boolean(b?.isShort),
          musicTitle: String(b?.musicTitle || '').replace(/[<>]/g, '').slice(0, 120),
          createdAtMillis: typeof b?.createdAtMillis === 'number' ? b.createdAtMillis : Date.now(),
          privacy: 'public',
          status: 'approved',
        };

        try {
          const upstream = await fetch(`${targetOriginHost}/indexes/posts/documents?primaryKey=id`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminKey}`,
            },
            body: JSON.stringify([docPayload]),
          });
          const result: any = await upstream.json().catch(() => ({}));
          return new Response(
            JSON.stringify({ ok: upstream.ok, skipped: !upstream.ok, taskUid: result?.taskUid }),
            { status: 200, headers: JSON_HEADERS }
          );
        } catch {
          return new Response(JSON.stringify({ ok: false, skipped: true }), {
            status: 200,
            headers: JSON_HEADERS,
          });
        }
      }

      if (url.pathname === '/api/meilisearch/index-user' && request.method === 'POST') {
        const projectId = env.FIREBASE_PROJECT_ID?.trim() || 'gen-lang-client-0936405543';
        const verified = await verifyWorkerFirebaseToken(request.headers.get('authorization'), projectId);
        if (!verified) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Authentication required to index user.' }),
            { status: 401, headers: JSON_HEADERS }
          );
        }

        const rawHost = (
          env.MEILISEARCH_HOST ||
          env.VITE_MEILISEARCH_HOST ||
          BUILD_MEILISEARCH_HOST ||
          ''
        )
          .trim()
          .replace(/\/+$/, '');
        const adminKey = (
          env.MEILISEARCH_ADMIN_KEY ||
          env.MEILISEARCH_API_KEY ||
          BUILD_MEILISEARCH_ADMIN_KEY ||
          ''
        ).trim();

        if (!rawHost || !adminKey || rawHost.includes('YOUR_') || adminKey.includes('YOUR_')) {
          return new Response(
            JSON.stringify({ ok: false, skipped: true, reason: 'MEILISEARCH_ADMIN_KEY not configured.' }),
            { status: 200, headers: JSON_HEADERS }
          );
        }

        let targetOriginHost = '';
        try {
          const parsed = new URL(rawHost);
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            throw new Error('Invalid protocol');
          }
          targetOriginHost = parsed.origin + parsed.pathname.replace(/\/+$/, '');
        } catch {
          return new Response(JSON.stringify({ ok: false, skipped: true }), {
            status: 200,
            headers: JSON_HEADERS,
          });
        }

        const b: any = await request.json().catch(() => ({}));
        const displayName = String(b?.displayName || b?.name || '')
          .replace(/[<>]/g, '')
          .trim()
          .slice(0, 120);
        if (!displayName) {
          return new Response(JSON.stringify({ ok: false, error: 'Missing displayName.' }), {
            status: 400,
            headers: JSON_HEADERS,
          });
        }

        const docPayload = {
          id: verified.uid,
          uid: verified.uid,
          displayName,
          name: displayName,
          username: String(b?.username || '').replace(/[<>]/g, '').trim().slice(0, 80),
          avatar: typeof b?.avatar === 'string' ? b.avatar.slice(0, 1000) : '',
          bio: String(b?.bio || '').replace(/[<>]/g, '').trim().slice(0, 300),
          location: String(b?.location || '').replace(/[<>]/g, '').trim().slice(0, 120),
          verified: Boolean(b?.verified),
          isCreator: Boolean(b?.isCreator),
          allowFriendRequests: b?.allowFriendRequests !== false,
          updatedAtMillis: Date.now(),
        };

        try {
          const upstream = await fetch(`${targetOriginHost}/indexes/users/documents?primaryKey=id`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminKey}`,
            },
            body: JSON.stringify([docPayload]),
          });
          const result: any = await upstream.json().catch(() => ({}));
          return new Response(
            JSON.stringify({ ok: upstream.ok, skipped: !upstream.ok, taskUid: result?.taskUid }),
            { status: 200, headers: JSON_HEADERS }
          );
        } catch {
          return new Response(JSON.stringify({ ok: false, skipped: true }), {
            status: 200,
            headers: JSON_HEADERS,
          });
        }
      }

      return new Response(JSON.stringify({ ok: false, error: 'API route not found.' }), {
        status: 404,
        headers: JSON_HEADERS,
      });
    }

    return env.ASSETS.fetch(request);
  },
};
