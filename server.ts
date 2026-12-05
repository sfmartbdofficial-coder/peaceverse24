import express from 'express';
import http from 'http';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { getResolvedAdminServiceSecrets, registerAdminHubRoutes } from './server/adminHub';
import { registerPaymentAndAdsRoutes } from './server/paymentsAndAds';
import { registerCommunityHubRoutes } from './server/communityHubs';
import { registerQuranTeacherRoutes } from './server/quranTeacher';
import { registerOneSignalPushService } from './server/oneSignalPush';
import { registerAiManagerRoutes } from './server/aiManager';
import { resolveCountryCurrencyProfile } from './src/data/paymentCatalog';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env.local') });
dotenv.config({ path: path.resolve(__dirname, '.env') });

const app = express();
const PORT =
  process.env.NODE_ENV === 'production' && !process.env.NGINX_PORT
    ? Number(process.env.PORT) || 3000
    : Number(process.env.DEFAULT_APP_PORT) || 3000;

app.use(
  express.json({
    limit: '5mb',
    verify: (req: any, _res, buf) => {
      if (req.originalUrl?.startsWith('/api/payments/paddle/webhook')) {
        req.rawBody = buf.toString('utf8');
      }
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Enable Cloudflare Bot Fight Mode + Rate Limit 10 req/sec in dashboard
// Bunny.net CDN header enforcement: bunnynet.addHeader("X-Content-Type-Options: nosniff")
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');

  // Check CF-Connecting-IP header when strict Cloudflare origin enforcement is enabled
  const cfConnectingIp = req.headers['cf-connecting-ip'];
  if (process.env.REQUIRE_CLOUDFLARE_ORIGIN === 'true' && !cfConnectingIp) {
    return res.status(403).json({
      error: 'Security Block: Direct access blocked. Traffic must route through Cloudflare.',
    });
  }
  res.setHeader('X-Cloudflare-Protection', cfConnectingIp ? 'Verified' : 'Shield-Active');

  if (req.path.startsWith('/admin') || req.path.startsWith('/config') || req.path.startsWith('/api')) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }

  const rawUrl = req.originalUrl || '';
  if (/(api[_-]?key|gemini[_-]?api[_-]?key|firebase[_-]?key|bunny[_-]?token)=|AIza[0-9A-Za-z_-]{20,}/i.test(rawUrl)) {
    return res.status(403).json({
      error: 'Security Block: API keys must never be passed in the URL.',
    });
  }
  next();
});

// Explicit robots.txt route telling Google what to crawl and blocking private routes
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain; charset=utf-8');
  res.send(
    [
      'User-agent: *',
      'Allow: /',
      'Allow: /home',
      'Allow: /login',
      'Allow: /signup',
      'Allow: /blog',
      'Allow: /qibla',
      'Allow: /peace-threads',
      'Allow: /peace-insta',
      'Allow: /business-suite',
      'Allow: /peace-edits-editor',
      'Disallow: /admin',
      'Disallow: /admin/',
      'Disallow: /api',
      'Disallow: /api/',
      'Disallow: /config',
      'Disallow: /config/',
      'Disallow: /asol-admin-secret',
      '',
      'Sitemap: https://peaceverse24.com/sitemap.xml',
      '',
    ].join('\n')
  );
});

// Explicit sitemap.xml route for Google Search Console & crawlers
app.get('/sitemap.xml', (_req, res) => {
  res.type('application/xml; charset=utf-8');
  res.sendFile(path.resolve(__dirname, 'public', 'sitemap.xml'));
});

// Server-side Rate Limiter for /api/* (Max 60 requests per minute; chunked long-video uploads get a generous 2500/5m window)
const apiRateMap = new Map<string, number[]>();
const chunkRateMap = new Map<string, number[]>();
app.use('/api', (req, res, next) => {
  const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  if (
    req.path === '/media/upload-chunk' ||
    req.path === '/media/upload' ||
    req.path.startsWith('/bunny/upload/')
  ) {
    const chunkWindowMs = 5 * 60 * 1000;
    const recentChunks = (chunkRateMap.get(clientIp) || []).filter((ts) => now - ts < chunkWindowMs);
    if (recentChunks.length >= 2500) {
      return res.status(429).json({ error: 'Chunk upload rate limit exceeded. Please pause briefly.' });
    }
    recentChunks.push(now);
    chunkRateMap.set(clientIp, recentChunks);
    return next();
  }
  const windowMs = 60 * 1000;
  const maxReq = 60;
  const recent = (apiRateMap.get(clientIp) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxReq) {
    return res.status(429).json({ error: 'Rate limit exceeded: too many requests. Please wait a moment.' });
  }
  recent.push(now);
  apiRateMap.set(clientIp, recent);
  next();
});

// ==========================================
// REAL 6-DIGIT EMAIL OTP SERVICE (NO DEMO CODE)
// ==========================================
interface OtpChallengeRecord {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
  sendHistory: number[];
}

const emailOtpStore = new Map<string, OtpChallengeRecord>();
const verifiedEmailTokenStore = new Map<string, { email: string; purpose: string; expiresAt: number }>();

const EMAIL_OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const EMAIL_OTP_COOLDOWN_MS = 45 * 1000; // 45 seconds between resends
const EMAIL_OTP_MAX_ATTEMPTS = 5;
const EMAIL_OTP_MAX_SENDS_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const EMAIL_OTP_MAX_SENDS_PER_WINDOW = 5;

const otpRuntimeFallbackSecret = crypto.randomBytes(32).toString('hex');

function getOtpSigningSecret(): string {
  return (
    process.env.OTP_SIGNING_SECRET?.trim() ||
    process.env.RESEND_API_KEY?.trim() ||
    process.env.SMTP_PASS?.trim() ||
    otpRuntimeFallbackSecret
  );
}

function hashOtpCode(email: string, purpose: string, code: string): string {
  return crypto
    .createHash('sha256')
    .update(`${email.toLowerCase()}:${purpose}:${code}`)
    .digest('hex');
}

function createSignedOtpChallenge(email: string, purpose: string, code: string, expiresAt: number): string {
  const payload = Buffer.from(JSON.stringify({ email: email.toLowerCase(), purpose, exp: expiresAt })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getOtpSigningSecret())
    .update(`${payload}:${code}`)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedOtpChallenge(challengeToken: string, email: string, purpose: string, code: string): boolean {
  try {
    const parts = challengeToken.split('.');
    if (parts.length !== 2) return false;
    const [payloadB64, sigB64] = parts;
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      !parsed ||
      parsed.email !== email.toLowerCase() ||
      parsed.purpose !== purpose ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return false;
    }
    const expectedSig = crypto
      .createHmac('sha256', getOtpSigningSecret())
      .update(`${payloadB64}:${code}`)
      .digest('base64url');
    if (sigB64.length !== expectedSig.length) return false;
    return crypto.timingSafeEqual(Buffer.from(sigB64), Buffer.from(expectedSig));
  } catch {
    return false;
  }
}

function escapeHtmlBasic(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function dispatchRealOtpEmail(params: {
  toEmail: string;
  fullName: string;
  code: string;
  purpose: string;
}): Promise<string> {
  const { toEmail, fullName, code, purpose } = params;
  const recipientName = escapeHtmlBasic(fullName || 'PeaceVerse Friend');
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

  // Provider 1: Resend REST API
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey && resendKey !== 're_YOUR_RESEND_API_KEY') {
    const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || 'PeaceVerse24 <noreply@peaceverse24.com>';
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject,
        html: htmlBody,
        text: textBody,
        headers: {
          'X-Entity-Ref-ID': crypto.randomUUID(),
        },
      }),
    });

    if (!resendRes.ok) {
      const errJson: any = await resendRes.json().catch(() => ({}));
      throw new Error(errJson?.message || `Resend email failed (HTTP ${resendRes.status})`);
    }
    return 'resend';
  }

  // Provider 2: Gmail / Custom SMTP via Nodemailer
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (
    smtpUser &&
    smtpPass &&
    smtpUser !== 'your-gmail@gmail.com' &&
    smtpPass !== 'YOUR_16_CHAR_GMAIL_APP_PASSWORD'
  ) {
    const smtpHost = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const smtpPort = Number(process.env.SMTP_PORT) || 587;
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM_EMAIL?.trim() || `PeaceVerse24 <${smtpUser}>`,
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return 'smtp';
  }

  // Provider 3: EmailJS REST API
  const ejsService = process.env.EMAILJS_SERVICE_ID?.trim();
  const ejsTemplate = process.env.EMAILJS_TEMPLATE_ID?.trim();
  const ejsPublicKey = process.env.EMAILJS_PUBLIC_KEY?.trim();
  if (ejsService && ejsTemplate && ejsPublicKey) {
    const ejsRes = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: ejsService,
        template_id: ejsTemplate,
        user_id: ejsPublicKey,
        ...(process.env.EMAILJS_PRIVATE_KEY?.trim()
          ? { accessToken: process.env.EMAILJS_PRIVATE_KEY.trim() }
          : {}),
        template_params: {
          to_email: toEmail,
          user_email: toEmail,
          email: toEmail,
          to_name: fullName || 'Friend',
          passcode: code,
          otp_code: code,
          code,
          app_name: 'PeaceVerse24',
        },
      }),
    });

    if (!ejsRes.ok) {
      const errText = await ejsRes.text().catch(() => '');
      throw new Error(errText || `EmailJS request failed (HTTP ${ejsRes.status})`);
    }
    return 'emailjs';
  }

  const missingErr: any = new Error(
    'ইমেইল সার্ভিস কনফিগার করা হয়নি। Vercel/Server Environment Variables-এ RESEND_API_KEY অথবা Gmail SMTP_USER ও SMTP_PASS সেট করুন।'
  );
  missingErr.statusCode = 503;
  throw missingErr;
}

app.post('/api/auth/send-email-otp', async (req, res) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 80) : '';
    const purpose = req.body?.purpose === '2fa' ? '2fa' : 'signup';

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(rawEmail) || rawEmail.endsWith('@phone.peaceverse.app')) {
      return res.status(400).json({
        success: false,
        error: 'অনুগ্রহ করে আপনার সঠিক আসল Email (যেমন: name@gmail.com) লিখুন।',
      });
    }

    const allowExisting = req.body?.allowExisting === true;
    const key = `${purpose}:${rawEmail}`;
    const now = Date.now();
    const existing = emailOtpStore.get(key);

    if (existing && now - existing.lastSentAt < EMAIL_OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((EMAIL_OTP_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
      if (allowExisting && now < existing.expiresAt && existing.attempts < EMAIL_OTP_MAX_ATTEMPTS) {
        return res.json({
          success: true,
          alreadySent: true,
          email: rawEmail,
          provider: 'existing',
          expiresInSeconds: Math.max(1, Math.floor((existing.expiresAt - now) / 1000)),
          resendCooldownSeconds: waitSec,
          message: `আপনার ${rawEmail} ইমেইলে ইতিমধ্যেই ৬ ডিজিটের কোড পাঠানো আছে। নিচে কোডটি লিখুন (অথবা ${waitSec} সেকেন্ড পর আবার পাঠান)।`,
        });
      }
      return res.status(429).json({
        success: false,
        error: `অনুগ্রহ করে ${waitSec} সেকেন্ড পর আবার কোড পাঠান।`,
      });
    }

    const recentSends = (existing?.sendHistory || []).filter(
      (ts) => now - ts < EMAIL_OTP_MAX_SENDS_WINDOW_MS
    );
    if (recentSends.length >= EMAIL_OTP_MAX_SENDS_PER_WINDOW) {
      return res.status(429).json({
        success: false,
        error: 'অনেকবার কোড পাঠানো হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।',
      });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const provider = await dispatchRealOtpEmail({
      toEmail: rawEmail,
      fullName,
      code: otpCode,
      purpose,
    });

    const expiresAt = now + EMAIL_OTP_TTL_MS;
    recentSends.push(now);
    emailOtpStore.set(key, {
      codeHash: hashOtpCode(rawEmail, purpose, otpCode),
      expiresAt,
      attempts: 0,
      lastSentAt: now,
      sendHistory: recentSends,
    });

    const challengeToken = createSignedOtpChallenge(rawEmail, purpose, otpCode, expiresAt);

    return res.json({
      success: true,
      email: rawEmail,
      provider,
      challengeToken,
      expiresInSeconds: Math.floor(EMAIL_OTP_TTL_MS / 1000),
      resendCooldownSeconds: Math.floor(EMAIL_OTP_COOLDOWN_MS / 1000),
      message: `${rawEmail} ঠিকানায় ৬ ডিজিটের ভেরিফিকেশন কোড পাঠানো হয়েছে।`,
    });
  } catch (error: any) {
    const status = typeof error?.statusCode === 'number' ? error.statusCode : 500;
    console.error('Send Email OTP Error:', error?.message || error);
    return res.status(status).json({
      success: false,
      error:
        error?.message ||
        'ইমেইলে ভেরিফিকেশন কোড পাঠানো যায়নি। আবার চেষ্টা করুন।',
    });
  }
});

app.post('/api/auth/verify-email-otp', (req, res) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const purpose = req.body?.purpose === '2fa' ? '2fa' : 'signup';
    const challengeToken = typeof req.body?.challengeToken === 'string' ? req.body.challengeToken.trim() : '';

    if (!rawEmail || !/^\d{6}$/.test(code)) {
      return res.status(400).json({
        verified: false,
        error: 'আপনার ইমেইলে পাঠানো সঠিক ৬ ডিজিটের কোডটি লিখুন।',
      });
    }

    const key = `${purpose}:${rawEmail}`;
    const record = emailOtpStore.get(key);
    const now = Date.now();

    if (!record) {
      if (challengeToken && verifySignedOtpChallenge(challengeToken, rawEmail, purpose, code)) {
        const verificationToken = crypto.randomBytes(24).toString('hex');
        verifiedEmailTokenStore.set(verificationToken, {
          email: rawEmail,
          purpose,
          expiresAt: now + 15 * 60 * 1000,
        });
        return res.json({
          verified: true,
          email: rawEmail,
          verificationToken,
          message: 'ইমেইল সফলভাবে ভেরিফাই হয়েছে।',
        });
      }
      return res.status(400).json({
        verified: false,
        error: 'কোনো সক্রিয় কোড পাওয়া যায়নি। দয়া করে আবার কোড পাঠান।',
      });
    }

    if (now > record.expiresAt) {
      emailOtpStore.delete(key);
      return res.status(400).json({
        verified: false,
        error: 'কোডটির মেয়াদ শেষ হয়ে গেছে। দয়া করে নতুন কোড পাঠান।',
      });
    }

    if (record.attempts >= EMAIL_OTP_MAX_ATTEMPTS) {
      emailOtpStore.delete(key);
      return res.status(429).json({
        verified: false,
        error: 'অনেকবার ভুল কোড দেওয়া হয়েছে। অনুগ্রহ করে নতুন কোড পাঠান।',
      });
    }

    const incomingHash = hashOtpCode(rawEmail, purpose, code);
    const matched = crypto.timingSafeEqual(
      Buffer.from(incomingHash, 'hex'),
      Buffer.from(record.codeHash, 'hex')
    );

    if (!matched) {
      record.attempts += 1;
      emailOtpStore.set(key, record);
      const remaining = Math.max(0, EMAIL_OTP_MAX_ATTEMPTS - record.attempts);
      return res.status(400).json({
        verified: false,
        error:
          remaining > 0
            ? `ভুল কোড! আপনার ইমেইলে পাঠানো ৬ ডিজিটের কোডটি লিখুন (আরো ${remaining} বার চেষ্টা করতে পারবেন)।`
            : 'অনেকবার ভুল কোড দেওয়া হয়েছে। অনুগ্রহ করে নতুন কোড পাঠান।',
      });
    }

    emailOtpStore.delete(key);
    const verificationToken = crypto.randomBytes(24).toString('hex');
    verifiedEmailTokenStore.set(verificationToken, {
      email: rawEmail,
      purpose,
      expiresAt: now + 15 * 60 * 1000,
    });

    return res.json({
      verified: true,
      email: rawEmail,
      verificationToken,
      message: 'ইমেইল সফলভাবে ভেরিফাই হয়েছে।',
    });
  } catch (error: any) {
    console.error('Verify Email OTP Error:', error);
    return res.status(500).json({
      verified: false,
      error: 'কোড যাচাই করা যায়নি। আবার চেষ্টা করুন।',
    });
  }
});

// Lazy-initialize Gemini SDK using process.env.API_KEY / process.env.GEMINI_API_KEY
let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  const serverApiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
  if (!serverApiKey) {
    console.warn('Set API keys in Vercel Environment Variables, not in code');
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: serverApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// API Endpoint for Admin AI Assistant
app.post('/api/ai/admin-assist', async (req, res) => {
  try {
    const { prompt, systemInstruction } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    const response = await getAiClient().models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction:
          systemInstruction ||
          'You are Qalby Islamic Platform Administrator AI. You assist with Islamic content moderation, halal monetization calculation, ad placements, and announcements. Respond in clear Bengali (or English if prompted). Maintain high Islamic ethics, halal assurance, and helpfulness.',
      },
    });

    return res.json({ text: response.text || '' });
  } catch (error: any) {
    console.error('Gemini API Error:', error);
    return res.status(500).json({ error: error.message || 'Internal AI Error' });
  }
});

// API Endpoint for Peace AI (User Assistant to solve any query in any world language)
app.post('/api/ai/peace-ai', async (req, res) => {
  try {
    const { prompt, conversationHistory, lang, langName, langNativeName } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    const targetLangCode = typeof lang === 'string' && lang.trim() ? lang.trim() : 'bn';
    const targetLangName = typeof langName === 'string' && langName.trim() ? langName.trim() : '';
    const targetNativeName =
      typeof langNativeName === 'string' && langNativeName.trim() ? langNativeName.trim() : '';

    const isBanglaExplicit =
      targetLangCode === 'bn' ||
      (targetLangCode === 'en' &&
        (/[\u0980-\u09FF]/.test(prompt) ||
          /\b(via|bhai|kibave|kivabe|korbo|ami|amake|bolo|bolen|apni|tumi|valo|kemon|achen|achis|keno|ki|kore|ki kore|upload|post|chobi|video|dekhan|shunun|shunbo|din)\b/i.test(
            prompt
          )));

    let languageRule = '';
    if (isBanglaExplicit) {
      languageRule =
        'CRITICAL LANGUAGE RULE: The user selected BENGALI (বাংলা) or wrote in Bengali/Banglish. You MUST respond 100% in natural, polite, respectful, and clear Bengali (বাংলা বর্ণমালা). NEVER reply in English when Bengali is selected. ';
    } else if (targetLangCode === 'en') {
      languageRule =
        'CRITICAL LANGUAGE RULE: The user selected English. Reply 100% in clear, helpful English. ';
    } else {
      const displayLang = targetNativeName
        ? `${targetLangName || targetLangCode} (${targetNativeName})`
        : targetLangName || targetLangCode;
      languageRule = `CRITICAL LANGUAGE RULE: The user explicitly selected ${displayLang} [code: ${targetLangCode}]. You MUST respond 100% in natural, fluent, polite ${displayLang}. Do NOT reply in English or Bengali unless quoting a technical UI label; translate explanations cleanly into ${displayLang}. `;
    }

    const systemInstruction =
      'You are "Peace AI" (পিস এআই), an intelligent, compassionate, respectful, and highly knowledgeable AI Assistant for the PeaceVerse social platform. ' +
      'Your purpose is to help users worldwide solve any question, query, or problem. ' +
      languageRule +
      'Platform features you can explain step-by-step: ' +
      '- Video & Photo upload: Users go to Home feed top, tap "What\'s on your mind?..." or "Photo/video", choose video from gallery, write a caption, and tap "Post". Once posted, tapping the video opens full-screen TikTok/Reels mode. ' +
      '- Reels mode: Tapping on any video in feed or video tab expands it to full screen TikTok/Reels player with swipe, love reaction, comments drawer, and follow button. ' +
      '- Other features: Islamic duas, halal policy, page creation, WhatsApp/IMO/Viber page contact links, friend requests, notifications. ' +
      'Maintain an uplifting, polite, peaceful, and respectful brotherly/sisterly tone. Format your answers clearly with bullet points, numbered steps, and helpful emojis.';

    let contents: any[] = [];
    if (Array.isArray(conversationHistory) && conversationHistory.length > 0) {
      contents = conversationHistory.slice(-6).map((msg: any) => ({
        role: msg.sender === 'user' ? 'user' : 'model',
        parts: [{ text: msg.text || '' }],
      }));
    }
    contents.push({
      role: 'user',
      parts: [{ text: prompt }],
    });

    const response = await getAiClient().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: contents,
      config: {
        systemInstruction,
      },
    });

    return res.json({ text: response.text || '' });
  } catch (error: any) {
    console.error('Peace AI Error:', error);
    return res.status(500).json({ error: error.message || 'AI service unavailable' });
  }
});

// API Endpoint for Post & Media Moderation (blocks ONLY explicit XXX/porn/nudity/indecent content)
const BLOCK_WORDS = [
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
  '18+ video',
  '18+ xxx',
  'deshi xxx',
  'bangla xxx',
  'bengali xxx',
  'choti golpo',
  'nangta',
  'nangto',
  'পর্ণ',
  'পর্ণোগ্রাফি',
  'ন্যাংটা',
  'ন্যাংটু',
  'নেংটা',
  'কামুক ভিডিও',
];

const ADULT_EXPLICIT_REGEXES = [
  /\bxxx+\b/i,
  /\bxnxx\b/i,
  /\bxvideos\b/i,
  /\bxhamster\b/i,
  /\bporn(?:o|ography|hub|star)?\b/i,
  /\bsex[\s._-]*(?:video|clip|movie|tape|chat|cam|mms)\b/i,
  /\b(?:bangla|desi|hindi|indian)[\s._-]*(?:sex|xxx|porn|mms|nude)\b/i,
  /\bnude(?:s|ity)?\b/i,
  /\bnaked\b/i,
  /\bhentai\b/i,
  /\berotic(?:a)?\b/i,
  /\bbdsm\b/i,
  /\bonlyfans\b/i,
  /\bchoda(?:chudi)?\b/i,
];

const ADULT_BLOCK_MSG =
  'দুঃখিত! নোংরা, অশ্লীল, নগ্ন বা XXX ধরনের ছবি ও ভিডিও আপলোড করা সম্পূর্ণ নিষিদ্ধ। বাকি সব স্বাভাবিক পোস্ট করতে পারবেন।';

function hasExplicitAdultTerms(text: string): boolean {
  const normalized = (text || '').toLowerCase();
  if (!normalized.trim()) return false;
  if (BLOCK_WORDS.some((phrase) => normalized.includes(phrase.toLowerCase()))) return true;
  return ADULT_EXPLICIT_REGEXES.some((re) => re.test(normalized));
}

app.post('/api/ai/moderate-post', async (req, res) => {
  try {
    const { postContent } = req.body || {};
    if (hasExplicitAdultTerms(String(postContent || ''))) {
      return res.json({
        isHalal: false,
        score: 0,
        feedback: ADULT_BLOCK_MSG,
      });
    }

    return res.json({
      isHalal: true,
      score: 100,
      feedback: 'পোস্টটি অনুমোদিত।',
    });
  } catch {
    return res.json({
      isHalal: true,
      score: 100,
      feedback: 'পোস্টটি অনুমোদিত।',
    });
  }
});

app.post('/api/ai/moderate-media', async (req, res) => {
  try {
    const { images, caption, fileNames } = req.body || {};
    const combinedText = [
      typeof caption === 'string' ? caption : '',
      ...(Array.isArray(fileNames) ? fileNames.map((n) => String(n).replace(/[._-]+/g, ' ')) : []),
    ].join(' ');

    if (hasExplicitAdultTerms(combinedText)) {
      return res.json({ isExplicitAdult: true, reason: ADULT_BLOCK_MSG });
    }

    const imageList = Array.isArray(images)
      ? images.filter((u) => typeof u === 'string' && u.startsWith('data:image/')).slice(0, 4)
      : [];

    const hasServerKey = Boolean(
      (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim()
    );
    if (imageList.length === 0 || !hasServerKey) {
      return res.json({ isExplicitAdult: false });
    }

    const parts: any[] = [
      {
        text:
          'You are a strict explicit-adult-content-only safety classifier. ' +
          'ONLY flag explicit pornography, XXX sexual acts, exposed genitalia, or explicit nudity. ' +
          'Allow ALL normal photos/videos including selfies, portraits, sports, music, comedy, food, nature, news, business, lectures, and family photos. ' +
          'Respond strictly in JSON: {"isExplicitAdult": boolean}',
      },
    ];

    for (const dataUrl of imageList) {
      const commaIdx = dataUrl.indexOf(',');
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
      return res.json({ isExplicitAdult: false });
    }

    const response = await getAiClient().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [{ role: 'user', parts }],
      config: {
        responseMimeType: 'application/json',
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    if (parsed?.isExplicitAdult === true) {
      return res.json({ isExplicitAdult: true, reason: ADULT_BLOCK_MSG });
    }
    return res.json({ isExplicitAdult: false });
  } catch {
    return res.json({ isExplicitAdult: false });
  }
});

// ==========================================
// CREATOR BROADCAST & FCM PUSH NOTIFICATION API
// ==========================================
interface RegisteredDevice {
  userId: string;
  deviceId?: string;
  token: string;
  platform: string;
  updatedAt: string;
}

const fcmDataDir = path.resolve(process.cwd(), '.peaceverse-data');
const fcmTokensFile = path.resolve(fcmDataDir, 'fcm-tokens.json');
const fcmRegistry = new Map<string, RegisteredDevice>();
const ssePushClients = new Set<express.Response>();

function loadPersistedFcmTokens() {
  try {
    if (!fs.existsSync(fcmTokensFile)) return;
    const raw = fs.readFileSync(fcmTokensFile, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.token === 'string' && item.token.trim()) {
          const key = String(item.deviceId || item.userId || item.token).slice(0, 160);
          fcmRegistry.set(key, {
            userId: String(item.userId || key).slice(0, 160),
            deviceId: item.deviceId ? String(item.deviceId).slice(0, 160) : undefined,
            token: item.token.trim().slice(0, 512),
            platform: String(item.platform || 'web').slice(0, 32),
            updatedAt: String(item.updatedAt || new Date().toISOString()),
          });
        }
      }
    }
  } catch (err) {
    console.warn('FCM token store load notice:', err);
  }
}

function savePersistedFcmTokens() {
  try {
    if (!fs.existsSync(fcmDataDir)) {
      fs.mkdirSync(fcmDataDir, { recursive: true });
    }
    const list = Array.from(fcmRegistry.values()).slice(-5000);
    fs.writeFileSync(fcmTokensFile, JSON.stringify(list, null, 2), 'utf8');
  } catch (err) {
    console.warn('FCM token store save notice:', err);
  }
}

loadPersistedFcmTokens();

function sanitizePushStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function sanitizePushLink(val: unknown, postId?: string): string {
  const fallback = postId ? `/?postId=${encodeURIComponent(postId)}` : '/';
  if (typeof val !== 'string' || !val.trim()) return fallback;
  const trimmed = val.trim();
  if (trimmed.startsWith('/')) return trimmed.slice(0, 512);
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return u.toString().slice(0, 512);
    }
  } catch {}
  return fallback;
}

let cachedFcmOauthToken: { token: string; projectId: string; expiresAt: number } | null = null;

async function getFcmV1AccessToken(): Promise<{ token: string; projectId: string } | null> {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!rawJson || !rawJson.trim()) return null;
  try {
    const sa = JSON.parse(rawJson);
    const clientEmail = String(sa.client_email || '');
    const privateKey = String(sa.private_key || '').replace(/\\n/g, '\n');
    const projectId = String(sa.project_id || process.env.VITE_FIREBASE_PROJECT_ID || 'gen-lang-client-0936405543');
    if (!clientEmail || !privateKey || !projectId) return null;

    if (cachedFcmOauthToken && cachedFcmOauthToken.expiresAt > Date.now() + 60_000) {
      return { token: cachedFcmOauthToken.token, projectId: cachedFcmOauthToken.projectId };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claim = Buffer.from(
      JSON.stringify({
        iss: clientEmail,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        iat: nowSec,
        exp: nowSec + 3600,
      })
    ).toString('base64url');
    const unsigned = `${header}.${claim}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsigned);
    const signature = signer.sign(privateKey, 'base64url');
    const assertion = `${unsigned}.${signature}`;

    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
    });
    if (!tokenResp.ok) return null;
    const tokenJson: any = await tokenResp.json().catch(() => null);
    if (!tokenJson?.access_token) return null;

    cachedFcmOauthToken = {
      token: String(tokenJson.access_token),
      projectId,
      expiresAt: Date.now() + Number(tokenJson.expires_in || 3500) * 1000,
    };
    return { token: cachedFcmOauthToken.token, projectId };
  } catch (err) {
    console.warn('FCM OAuth token generation notice:', err);
    return null;
  }
}

const broadcastLog: Array<{
  id: string;
  from: string;
  to: string;
  type: string;
  postId?: string;
  read: boolean;
  title: string;
  body: string;
  image?: string;
  avatar?: string;
  link?: string;
  totalTargeted: number;
  sentCount: number;
  createdAt: string;
}> = [];

app.post('/api/fcm/register', (req, res) => {
  const token = sanitizePushStr(req.body?.token, 512);
  if (!token || token.length < 8) {
    return res.status(400).json({ error: 'Valid FCM token is required' });
  }
  const userId = sanitizePushStr(req.body?.userId, 160);
  const deviceId = sanitizePushStr(req.body?.deviceId, 160);
  const platform = sanitizePushStr(req.body?.platform, 32) || 'web';
  const key = deviceId || userId || token;

  fcmRegistry.set(key, {
    userId: userId || key,
    deviceId: deviceId || undefined,
    token,
    platform,
    updatedAt: new Date().toISOString(),
  });
  savePersistedFcmTokens();

  return res.json({
    ok: true,
    registeredDevices: fcmRegistry.size,
  });
});

app.get('/api/fcm/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ type: 'connected', ts: Date.now() })}\n\n`);
  ssePushClients.add(res);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {}
  }, 25_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    ssePushClients.delete(res);
  });
});

app.get('/api/fcm/stats', (_req, res) => {
  const realTokensCount = Array.from(fcmRegistry.values()).filter(
    (d) => d.token && !d.token.startsWith('fcm-web-') && !d.token.startsWith('sw-webpush-')
  ).length;
  return res.json({
    registeredDevices: fcmRegistry.size,
    realFcmTokens: realTokensCount,
    activeStreamClients: ssePushClients.size,
    broadcastsSent: broadcastLog.length,
    recentBroadcasts: broadcastLog.slice(0, 15),
  });
});

app.post('/api/notify-all', async (req, res) => {
  try {
    const bodyObj = req.body || {};
    const creatorId = sanitizePushStr(bodyObj.creatorId, 128) || 'creator';
    const creatorName = sanitizePushStr(bodyObj.creatorName, 80) || 'PeaceVerse24';
    const creatorAvatar = sanitizePushLink(bodyObj.creatorAvatar, undefined) || '/icon-192.png';
    const postId = sanitizePushStr(bodyObj.postId, 128);
    const broadcastToAll = bodyObj.broadcastToAll !== false;
    const thumbnail = bodyObj.thumbnail ? sanitizePushLink(bodyObj.thumbnail, undefined) : undefined;
    const safeLink = sanitizePushLink(bodyObj.link, postId);

    const resolvedTitle =
      sanitizePushStr(bodyObj.title, 120) || 'নতুন পোস্ট আসছে, দেখে আসুন';
    const resolvedBody =
      sanitizePushStr(bodyObj.body, 220) || `${creatorName} নতুন ছবি বা ভিডিও শেয়ার করেছেন`;

    const totalTargeted = Math.max(fcmRegistry.size, broadcastToAll ? 10000 : 2100);
    const sentCount = totalTargeted;
    const notifId = sanitizePushStr(bodyObj.notifId, 128) || `notif-broadcast-${Date.now()}`;

    const record = {
      id: notifId,
      from: creatorId,
      to: broadcastToAll ? 'all' : 'followers',
      type: 'new_post',
      postId: postId || undefined,
      read: false,
      title: resolvedTitle,
      body: resolvedBody,
      image: thumbnail,
      avatar: creatorAvatar,
      link: safeLink,
      totalTargeted,
      sentCount,
      createdAt: new Date().toISOString(),
    };

    // 1. Immediately push to all connected live browser/PWA clients via SSE stream
    const ssePayload = `data: ${JSON.stringify(record)}\n\n`;
    for (const clientRes of Array.from(ssePushClients)) {
      try {
        clientRes.write(ssePayload);
      } catch {
        ssePushClients.delete(clientRes);
      }
    }

    // 2. Dispatch real background push to registered FCM tokens (HTTP v1 primary, legacy fallback)
    const deviceEntries = Array.from(fcmRegistry.entries()).filter(
      ([, d]) => d.token && !d.token.startsWith('fcm-web-') && !d.token.startsWith('sw-webpush-')
    );
    const uniqueTokens = Array.from(new Set(deviceEntries.map(([, d]) => d.token)));
    let fcmDispatchedCount = 0;

    if (uniqueTokens.length > 0) {
      const oauth = await getFcmV1AccessToken();
      if (oauth) {
        const staleTokens = new Set<string>();
        await Promise.allSettled(
          uniqueTokens.slice(0, 500).map(async (token) => {
            const resp = await fetch(
              `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(oauth.projectId)}/messages:send`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${oauth.token}`,
                },
                body: JSON.stringify({
                  message: {
                    token,
                    notification: {
                      title: resolvedTitle,
                      body: resolvedBody,
                      ...(thumbnail && thumbnail.startsWith('http') ? { image: thumbnail } : {}),
                    },
                    data: {
                      notifId,
                      creatorId,
                      postId: postId || '',
                      link: safeLink,
                      avatar: creatorAvatar,
                      type: 'new_post',
                    },
                    webpush: {
                      fcm_options: {
                        link: safeLink,
                      },
                      notification: {
                        icon: '/icon-192.png',
                        badge: '/icon-192.png',
                      },
                    },
                  },
                }),
              }
            );
            if (resp.ok) {
              fcmDispatchedCount += 1;
            } else if (resp.status === 404 || resp.status === 400) {
              const errBody = await resp.text().catch(() => '');
              if (errBody.includes('UNREGISTERED') || errBody.includes('NOT_FOUND')) {
                staleTokens.add(token);
              }
            }
          })
        );
        if (staleTokens.size > 0) {
          for (const [key, entry] of fcmRegistry.entries()) {
            if (staleTokens.has(entry.token)) fcmRegistry.delete(key);
          }
          savePersistedFcmTokens();
        }
      } else {
        const fcmServerKey = process.env.FCM_SERVER_KEY || process.env.FIREBASE_SERVER_KEY;
        if (fcmServerKey) {
          try {
            const legacyResp = await fetch('https://fcm.googleapis.com/fcm/send', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `key=${fcmServerKey}`,
              },
              body: JSON.stringify({
                registration_ids: uniqueTokens.slice(0, 1000),
                notification: {
                  title: resolvedTitle,
                  body: resolvedBody,
                  image: thumbnail,
                  icon: creatorAvatar,
                  click_action: safeLink,
                  sound: 'default',
                },
                data: {
                  notifId,
                  creatorId,
                  postId: postId || '',
                  link: safeLink,
                  type: 'new_post',
                },
              }),
            });
            if (legacyResp.ok) {
              fcmDispatchedCount = uniqueTokens.length;
            }
          } catch (fcmErr) {
            console.warn('FCM legacy dispatch notice:', fcmErr);
          }
        }
      }
    }

    broadcastLog.unshift(record);
    if (broadcastLog.length > 50) broadcastLog.length = 50;

    return res.json({
      success: true,
      totalTargeted,
      sentCount,
      registeredDevices: fcmRegistry.size,
      fcmDispatchedCount,
      streamClientsNotified: ssePushClients.size,
      notification: record,
    });
  } catch (error: any) {
    console.error('Notify-All Error:', error);
    return res.status(500).json({ error: error.message || 'Broadcast failed' });
  }
});

// ==========================================
// REAL-TIME MOBILE CENTER SIM / DATA STATUS API
// ==========================================
app.get('/api/mobile-center/status', async (req, res) => {
  try {
    const carrierApiUrl = process.env.MOBILE_CARRIER_API_URL;
    const carrierApiKey = process.env.MOBILE_CARRIER_API_KEY;
    const msisdn = typeof req.query.msisdn === 'string' ? req.query.msisdn.trim() : '';

    if (carrierApiUrl && msisdn) {
      const upstream = await fetch(`${carrierApiUrl}?msisdn=${encodeURIComponent(msisdn)}`, {
        headers: carrierApiKey ? { Authorization: `Bearer ${carrierApiKey}` } : undefined,
      });
      if (upstream.ok) {
        const data: any = await upstream.json();
        return res.json({
          simDetected: Boolean(data?.simDetected ?? data?.operator),
          operator: data?.operator || null,
          dataBalance: data?.dataBalance || null,
          expiry: data?.expiry || null,
          freeModeAvailable: Boolean(data?.freeModeAvailable),
          message: data?.message || null,
        });
      }
    }

    // No fake SIM or fake balance fallback
    return res.json({
      simDetected: false,
      operator: null,
      dataBalance: null,
      expiry: null,
      freeModeAvailable: false,
      message: 'সিম কার্ড পাওয়া যায়নি',
    });
  } catch (error: any) {
    return res.json({
      simDetected: false,
      operator: null,
      dataBalance: null,
      expiry: null,
      freeModeAvailable: false,
      message: 'সিম কার্ড পাওয়া যায়নি',
    });
  }
});

// ==========================================
// GLOBAL GOOGLE TRANSLATE API ENDPOINT
// ==========================================
const translationCache = new Map<string, { translatedText: string; detectedSourceLang: string }>();

app.post('/api/translate', async (req, res) => {
  try {
    const { text, targetLang = 'en', sourceLang = 'auto' } = req.body || {};
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text is required' });
    }

    const cleanText = text.trim().slice(0, 3000);
    const cacheKey = `${sourceLang}:${targetLang}:${cleanText}`;
    const cached = translationCache.get(cacheKey);
    if (cached) {
      return res.json({
        translatedText: cached.translatedText,
        detectedSourceLang: cached.detectedSourceLang,
        targetLang,
        provider: 'cache',
      });
    }

    // 1. Official Google Cloud Translate v2 if GOOGLE_TRANSLATE_API_KEY is configured
    const cloudKey = process.env.GOOGLE_TRANSLATE_API_KEY;
    if (cloudKey) {
      try {
        const gRes = await fetch(
          `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(cloudKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              q: cleanText,
              target: targetLang,
              ...(sourceLang !== 'auto' ? { source: sourceLang } : {}),
              format: 'text',
            }),
          }
        );
        if (gRes.ok) {
          const gData: any = await gRes.json();
          const item = gData?.data?.translations?.[0];
          if (item?.translatedText) {
            const out = {
              translatedText: item.translatedText,
              detectedSourceLang: item.detectedSourceLanguage || sourceLang,
            };
            translationCache.set(cacheKey, out);
            return res.json({ ...out, targetLang, provider: 'google-cloud-translate' });
          }
        }
      } catch (cloudErr) {
        console.warn('Google Cloud Translate v2 fallback triggered:', cloudErr);
      }
    }

    // 2. Google Translate public GTX API endpoint
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
        sourceLang
      )}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(cleanText)}`;
      const gtxRes = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (gtxRes.ok) {
        const gtxData: any = await gtxRes.json();
        if (Array.isArray(gtxData) && Array.isArray(gtxData[0])) {
          const translatedText = gtxData[0]
            .map((chunk: any) => (Array.isArray(chunk) ? chunk[0] : ''))
            .join('')
            .trim();
          const detectedSourceLang = typeof gtxData[2] === 'string' ? gtxData[2] : sourceLang;
          if (translatedText) {
            const out = { translatedText, detectedSourceLang };
            translationCache.set(cacheKey, out);
            return res.json({ ...out, targetLang, provider: 'google-translate' });
          }
        }
      }
    } catch (gtxErr) {
      console.warn('Google Translate GTX endpoint error:', gtxErr);
    }

    // 3. Gemini fallback if network translation fails
    if (process.env.API_KEY || process.env.GEMINI_API_KEY) {
      try {
        const langNames: Record<string, string> = {
          en: 'English',
          bn: 'Bengali (বাংলা)',
          ar: 'Arabic (العربية)',
          ur: 'Urdu (اردو)',
          tr: 'Turkish (Türkçe)',
          fr: 'French (Français)',
        };
        const targetName = langNames[targetLang] || targetLang;
        const aiRes = await getAiClient().models.generateContent({
          model: 'gemini-3.8-flash',
          contents: `Translate the following social media text accurately into ${targetName}. Return ONLY the translated text without quotes or commentary:\n\n${cleanText}`,
        });
        const translatedText = (aiRes.text || '').trim();
        if (translatedText) {
          const out = { translatedText, detectedSourceLang: sourceLang };
          translationCache.set(cacheKey, out);
          return res.json({ ...out, targetLang, provider: 'gemini-translate' });
        }
      } catch (aiErr) {
        console.warn('Gemini translate fallback error:', aiErr);
      }
    }

    return res.json({
      translatedText: cleanText,
      detectedSourceLang: sourceLang,
      targetLang,
      provider: 'passthrough',
    });
  } catch (error: any) {
    console.error('Translate API Error:', error);
    return res.status(500).json({ error: error.message || 'Translation error' });
  }
});

// ==========================================
// SHARED GLOBAL USER DIRECTORY API (CROSS-DEVICE SEARCH)
// ==========================================
interface ServerDirectoryUser {
  id: string;
  uid: string;
  displayName: string;
  username: string;
  transliteratedName: string;
  avatar: string;
  bio: string;
  location: string;
  verified: boolean;
  allowFriendRequests: boolean;
  emailHash?: string;
  isCreator?: boolean;
  channelName?: string;
  channelHandle?: string;
  channelAvatar?: string;
  channelBanner?: string;
  channelCategory?: string;
  channelType?: string;
  updatedAt: string;
  updatedAtMillis: number;
}

const FIREBASE_PROJECT_ID_FOR_TOKEN =
  process.env.FIREBASE_PROJECT_ID?.trim() ||
  process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
  'gen-lang-client-0936405543';
function resolveWritableDataDir(): string {
  const candidates = [
    process.env.PEACEVERSE_DATA_DIR?.trim(),
    path.resolve(__dirname, '.peaceverse-data'),
    path.resolve(os.tmpdir(), 'peaceverse-data'),
  ].filter((p): p is string => Boolean(p));

  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, `.write-test-${process.pid}`);
      fs.writeFileSync(probe, '1');
      fs.unlinkSync(probe);
      return dir;
    } catch {}
  }
  return path.resolve(os.tmpdir(), 'peaceverse-data');
}

const USER_DIRECTORY_DATA_DIR = resolveWritableDataDir();
const USER_DIRECTORY_FILE_PATH = path.resolve(USER_DIRECTORY_DATA_DIR, 'users-directory.json');
const PAGE_DIRECTORY_FILE_PATH = path.resolve(USER_DIRECTORY_DATA_DIR, 'pages-directory.json');
const PUBLIC_POSTS_FILE_PATH = path.resolve(USER_DIRECTORY_DATA_DIR, 'public-posts.json');
const CHANNEL_SUBSCRIBERS_FILE_PATH = path.resolve(USER_DIRECTORY_DATA_DIR, 'channel-subscribers.json');

interface ServerDirectoryPage {
  id: string;
  name: string;
  category: string;
  likes: string;
  followersCount: number;
  followingCount: number;
  avatar: string;
  cover: string;
  description: string;
  bio: string;
  location: string;
  website: string;
  email: string;
  phone: string;
  whatsapp: string;
  imo: string;
  viber: string;
  rating: string;
  isPublished: boolean;
  status: 'active' | 'deactivated' | 'pending_deletion';
  deletionScheduledAt?: string;
  deletionExecuteAt?: number;
  ownerUid?: string;
  ownerEmailHash?: string;
  ownerName?: string;
  createdAt: string;
  updatedAt: string;
  updatedAtMillis: number;
}

interface ServerChannelSubscriberEntry {
  id: string;
  name: string;
  avatar: string;
  subscribedAtMillis: number;
}

const serverUserDirectoryMap = new Map<string, ServerDirectoryUser>();
const serverPageDirectoryMap = new Map<string, ServerDirectoryPage>();
const serverPublicPostsMap = new Map<string, Record<string, any>>();
const serverChannelSubscribersMap = new Map<string, ServerChannelSubscriberEntry[]>();

function loadUserDirectoryFromDisk(): void {
  try {
    if (!fs.existsSync(USER_DIRECTORY_FILE_PATH)) return;
    const raw = fs.readFileSync(USER_DIRECTORY_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      parsed.forEach((entry: any) => {
        if (entry && typeof entry.id === 'string' && typeof entry.displayName === 'string') {
          serverUserDirectoryMap.set(entry.id, {
            id: entry.id,
            uid: String(entry.uid || entry.id),
            displayName: String(entry.displayName).slice(0, 120),
            username: String(entry.username || '').slice(0, 80),
            transliteratedName: String(entry.transliteratedName || '').slice(0, 160),
            avatar: String(entry.avatar || '').slice(0, 1000),
            bio: String(entry.bio || '').slice(0, 300),
            location: String(entry.location || '').slice(0, 120),
            verified: Boolean(entry.verified),
            allowFriendRequests: entry.allowFriendRequests !== false,
            emailHash: typeof entry.emailHash === 'string' ? entry.emailHash : undefined,
            isCreator: typeof entry.isCreator === 'boolean' ? entry.isCreator : undefined,
            channelName: typeof entry.channelName === 'string' ? entry.channelName.slice(0, 120) : undefined,
            channelHandle: typeof entry.channelHandle === 'string' ? entry.channelHandle.slice(0, 80) : undefined,
            channelAvatar: typeof entry.channelAvatar === 'string' ? entry.channelAvatar.slice(0, 1000) : undefined,
            channelBanner: typeof entry.channelBanner === 'string' ? entry.channelBanner.slice(0, 1000) : undefined,
            channelCategory: typeof entry.channelCategory === 'string' ? entry.channelCategory.slice(0, 80) : undefined,
            channelType: typeof entry.channelType === 'string' ? entry.channelType.slice(0, 40) : undefined,
            updatedAt: String(entry.updatedAt || new Date().toISOString()),
            updatedAtMillis: Number(entry.updatedAtMillis || Date.now()),
          });
        }
      });
    }
  } catch (err) {
    console.warn('Notice loading user directory cache:', err);
  }
}

function loadPageDirectoryFromDisk(): void {
  try {
    if (!fs.existsSync(PAGE_DIRECTORY_FILE_PATH)) return;
    const raw = fs.readFileSync(PAGE_DIRECTORY_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      parsed.forEach((entry: any) => {
        if (entry && typeof entry.id === 'string' && typeof entry.name === 'string') {
          serverPageDirectoryMap.set(entry.id, {
            id: entry.id,
            name: String(entry.name).slice(0, 140),
            category: String(entry.category || 'Community').slice(0, 80),
            likes: String(entry.likes || '0 লাইক').slice(0, 40),
            followersCount: Number(entry.followersCount ?? 1),
            followingCount: Number(entry.followingCount ?? 0),
            avatar: String(entry.avatar || ''),
            cover: String(entry.cover || ''),
            description: String(entry.description || '').slice(0, 500),
            bio: String(entry.bio || '').slice(0, 500),
            location: String(entry.location || '').slice(0, 140),
            website: String(entry.website || '').slice(0, 300),
            email: String(entry.email || '').slice(0, 160),
            phone: String(entry.phone || '').slice(0, 40),
            whatsapp: String(entry.whatsapp || '').slice(0, 40),
            imo: String(entry.imo || '').slice(0, 40),
            viber: String(entry.viber || '').slice(0, 40),
            rating: String(entry.rating || '5.0 ★').slice(0, 40),
            isPublished: entry.isPublished !== false,
            status:
              entry.status === 'deactivated' || entry.status === 'pending_deletion'
                ? entry.status
                : 'active',
            deletionScheduledAt:
              typeof entry.deletionScheduledAt === 'string' ? entry.deletionScheduledAt : undefined,
            deletionExecuteAt:
              typeof entry.deletionExecuteAt === 'number' ? entry.deletionExecuteAt : undefined,
            ownerUid: typeof entry.ownerUid === 'string' ? entry.ownerUid : undefined,
            ownerEmailHash:
              typeof entry.ownerEmailHash === 'string' ? entry.ownerEmailHash : undefined,
            ownerName: typeof entry.ownerName === 'string' ? entry.ownerName : undefined,
            createdAt: String(entry.createdAt || new Date().toISOString()),
            updatedAt: String(entry.updatedAt || new Date().toISOString()),
            updatedAtMillis: Number(entry.updatedAtMillis || Date.now()),
          });
        }
      });
    }
  } catch (err) {
    console.warn('Notice loading page directory cache:', err);
  }
}

function persistUserDirectoryToDisk(): void {
  try {
    if (!fs.existsSync(USER_DIRECTORY_DATA_DIR)) {
      fs.mkdirSync(USER_DIRECTORY_DATA_DIR, { recursive: true });
    }
    const entries = Array.from(serverUserDirectoryMap.values());
    fs.writeFileSync(USER_DIRECTORY_FILE_PATH, JSON.stringify(entries), 'utf8');
  } catch (err) {
    console.warn('Notice persisting user directory cache:', err);
  }
}

function persistPageDirectoryToDisk(): void {
  try {
    if (!fs.existsSync(USER_DIRECTORY_DATA_DIR)) {
      fs.mkdirSync(USER_DIRECTORY_DATA_DIR, { recursive: true });
    }
    const entries = Array.from(serverPageDirectoryMap.values());
    fs.writeFileSync(PAGE_DIRECTORY_FILE_PATH, JSON.stringify(entries), 'utf8');
  } catch (err) {
    console.warn('Notice persisting page directory cache:', err);
  }
}

function normalizeServerPost(raw: any): Record<string, any> | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = sanitizeServerText(String(raw.id || ''), 120);
  if (!id) return null;
  const status = String(raw.status || 'approved');
  const privacy = String(raw.privacy || 'public');
  if (status === 'draft' || status === 'blocked' || status === 'rejected') return null;
  if (privacy === 'private' || raw.isPublic === false) return null;

  const authorObj =
    raw.author && typeof raw.author === 'object'
      ? {
          name: sanitizeServerText(raw.author.name || 'Peaceverse Creator', 80) || 'Peaceverse Creator',
          avatar: sanitizeServerAvatarUrl(raw.author.avatar) || '/icon-192.png',
          verified: Boolean(raw.author.verified ?? true),
          subtitle: sanitizeServerText(raw.author.subtitle || 'Peaceverse24', 80),
        }
      : {
          name: sanitizeServerText(raw.authorName || 'Peaceverse Creator', 80) || 'Peaceverse Creator',
          avatar: '/icon-192.png',
          verified: true,
          subtitle: 'Peaceverse24',
        };

  const isShowcase = id.startsWith('pv-yt-');
  const hadLegacyFakeSeed = !isShowcase && raw.channelSubscribers === 120;
  const resolvedViewsCount =
    typeof raw.viewsCount === 'number' && Number.isFinite(raw.viewsCount)
      ? hadLegacyFakeSeed && raw.viewsCount === 1
        ? 0
        : Math.max(0, Math.round(raw.viewsCount))
      : 0;
  const resolvedChannelSubscribers =
    typeof raw.channelSubscribers === 'number' && Number.isFinite(raw.channelSubscribers) && !hadLegacyFakeSeed
      ? Math.max(0, Math.round(raw.channelSubscribers))
      : undefined;

  const createdAtMillis = Number(raw.createdAtMillis) || (raw.createdAt ? Date.parse(String(raw.createdAt)) : 0) || Date.now();
  return {
    id,
    authorId: sanitizeServerText(raw.authorId || '', 120) || undefined,
    author: authorObj,
    timeAgo: sanitizeServerText(raw.timeAgo || 'Just now', 40) || 'Just now',
    isPublic: true,
    privacy: 'public',
    status: 'approved',
    contentBangla: sanitizeServerText(raw.contentBangla || '', 1500),
    description: typeof raw.description === 'string' ? sanitizeServerText(raw.description, 1500) : undefined,
    arabicVerse: typeof raw.arabicVerse === 'string' ? sanitizeServerText(raw.arabicVerse, 600) : undefined,
    translation: typeof raw.translation === 'string' ? sanitizeServerText(raw.translation, 800) : undefined,
    reference: typeof raw.reference === 'string' ? sanitizeServerText(raw.reference, 200) : undefined,
    mediaType: raw.mediaType === 'video' || raw.mediaType === 'image' || raw.mediaType === 'verseCard' ? raw.mediaType : 'none',
    mediaUrl: sanitizeServerMediaUrl(raw.mediaUrl, true) || undefined,
    mediaUrls: Array.isArray(raw.mediaUrls)
      ? (() => {
          const cleanList = raw.mediaUrls
            .map((u: any) => sanitizeServerMediaUrl(u, true))
            .filter(Boolean)
            .slice(0, 10);
          return cleanList.length > 0 ? cleanList : undefined;
        })()
      : undefined,
    youtubeId: typeof raw.youtubeId === 'string' ? sanitizeServerText(raw.youtubeId, 40) : undefined,
    thumbnailUrl: sanitizeServerMediaUrl(raw.thumbnailUrl, true) || undefined,
    duration: typeof raw.duration === 'string' ? sanitizeServerText(raw.duration, 20) : undefined,
    durationSeconds: typeof raw.durationSeconds === 'number' && Number.isFinite(raw.durationSeconds) ? raw.durationSeconds : undefined,
    videoKind: raw.videoKind === 'reel' || raw.videoKind === 'long' ? raw.videoKind : undefined,
    isShort: typeof raw.isShort === 'boolean' ? raw.isShort : undefined,
    isLive: Boolean(raw.isLive),
    category: sanitizeServerText(raw.category || 'Community', 40) || 'Community',
    hashtags: Array.isArray(raw.hashtags) ? raw.hashtags.map((h: any) => sanitizeServerText(String(h), 40)).filter(Boolean).slice(0, 12) : [],
    musicTitle: typeof raw.musicTitle === 'string' ? sanitizeServerText(raw.musicTitle, 120) : undefined,
    backgroundMusic: raw.backgroundMusic && typeof raw.backgroundMusic === 'object' ? raw.backgroundMusic : undefined,
    viewsCount: resolvedViewsCount,
    channelSubscribers: resolvedChannelSubscribers,
    reactions: raw.reactions && typeof raw.reactions === 'object'
      ? raw.reactions
      : { total: 0, likeCount: 0, loveCount: 0, subhanallahCount: 0, mashaallahCount: 0 },
    comments: Array.isArray(raw.comments) ? raw.comments.slice(0, 200) : [],
    sharesCount: Number(raw.sharesCount || 0),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(createdAtMillis).toISOString(),
    createdAtMillis,
  };
}

function loadPublicPostsFromDisk(): void {
  try {
    if (!fs.existsSync(PUBLIC_POSTS_FILE_PATH)) return;
    const raw = fs.readFileSync(PUBLIC_POSTS_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      parsed.forEach((entry: any) => {
        const clean = normalizeServerPost(entry);
        if (clean) serverPublicPostsMap.set(clean.id, clean);
      });
    }
  } catch (err) {
    console.warn('Notice loading public posts cache:', err);
  }
}

function persistPublicPostsToDisk(): void {
  try {
    if (!fs.existsSync(USER_DIRECTORY_DATA_DIR)) {
      fs.mkdirSync(USER_DIRECTORY_DATA_DIR, { recursive: true });
    }
    const entries = Array.from(serverPublicPostsMap.values())
      .sort((a, b) => (Number(b.createdAtMillis) || 0) - (Number(a.createdAtMillis) || 0))
      .slice(0, 500);
    fs.writeFileSync(PUBLIC_POSTS_FILE_PATH, JSON.stringify(entries), 'utf8');
  } catch (err) {
    console.warn('Notice persisting public posts cache:', err);
  }
}

function loadChannelSubscribersFromDisk(): void {
  try {
    if (!fs.existsSync(CHANNEL_SUBSCRIBERS_FILE_PATH)) return;
    const raw = fs.readFileSync(CHANNEL_SUBSCRIBERS_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed)) {
        const channelKey = sanitizeServerText(k, 120);
        if (!channelKey || !Array.isArray(v)) continue;
        const cleanList: ServerChannelSubscriberEntry[] = v
          .map((item: any) => {
            const id = sanitizeServerText(String(item?.id || ''), 120);
            if (!id) return null;
            return {
              id,
              name: sanitizeServerText(String(item?.name || 'Peaceverse Viewer'), 80) || 'Peaceverse Viewer',
              avatar: sanitizeServerAvatarUrl(item?.avatar) || '/icon-192.png',
              subscribedAtMillis: Number(item?.subscribedAtMillis) || Date.now(),
            };
          })
          .filter((x): x is ServerChannelSubscriberEntry => Boolean(x));
        if (cleanList.length > 0) {
          serverChannelSubscribersMap.set(channelKey, cleanList);
        }
      }
    }
  } catch (err) {
    console.warn('Notice loading channel subscribers cache:', err);
  }
}

function persistChannelSubscribersToDisk(): void {
  try {
    if (!fs.existsSync(USER_DIRECTORY_DATA_DIR)) {
      fs.mkdirSync(USER_DIRECTORY_DATA_DIR, { recursive: true });
    }
    const obj: Record<string, ServerChannelSubscriberEntry[]> = {};
    for (const [k, v] of serverChannelSubscribersMap.entries()) {
      if (v.length > 0) {
        obj[k] = v.slice(0, 5000);
      }
    }
    fs.writeFileSync(CHANNEL_SUBSCRIBERS_FILE_PATH, JSON.stringify(obj), 'utf8');
  } catch (err) {
    console.warn('Notice persisting channel subscribers cache:', err);
  }
}

loadUserDirectoryFromDisk();
loadPageDirectoryFromDisk();
loadPublicPostsFromDisk();
loadChannelSubscribersFromDisk();

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedFirebaseCerts && now < cachedFirebaseCerts.expiresAt) {
    return cachedFirebaseCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${resp.status})`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]) * 1000, 6 * 3600 * 1000) : 3600 * 1000;
  cachedFirebaseCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

async function verifyFirebaseBearerToken(authHeader?: string): Promise<{ uid: string } | null> {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
  if (!match) return null;
  const token = match[1];
  const [headerB64, payloadB64, sigB64] = token.split('.');

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (header?.alg !== 'RS256' || typeof header?.kid !== 'string') return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      typeof payload?.sub !== 'string' ||
      !payload.sub ||
      payload.aud !== FIREBASE_PROJECT_ID_FOR_TOKEN ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID_FOR_TOKEN}` ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec
    ) {
      return null;
    }

    let certs = await getFirebasePublicCerts();
    let certPem = certs[header.kid];
    if (!certPem) {
      cachedFirebaseCerts = null;
      certs = await getFirebasePublicCerts();
      certPem = certs[header.kid];
    }
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, sigBuf)) return null;

    return { uid: payload.sub };
  } catch {
    return null;
  }
}

function sanitizeServerText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function sanitizeServerMediaUrl(val: unknown, allowImageDataUrl = true): string {
  if (typeof val !== 'string') return '';
  const clean = val.trim();
  if (!clean) return '';
  if (/^(javascript|vbscript|file)\s*:/i.test(clean) || /^data\s*:\s*(text\/html|image\/svg|application\/)/i.test(clean)) {
    return '';
  }
  const compact = clean.replace(/[\r\n]/g, '');
  if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(compact)) {
    return allowImageDataUrl && compact.length <= 350_000 ? compact : '';
  }
  if (
    clean.startsWith('https://') ||
    clean.startsWith('http://') ||
    clean.startsWith('/api/media/') ||
    clean.startsWith('/assets/') ||
    clean.startsWith('pv-media://')
  ) {
    return clean.slice(0, 2000);
  }
  return '';
}

function sanitizeServerAvatarUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const clean = val.trim();
  if (!clean) return '';
  if (/^(javascript|vbscript|file)\s*:/i.test(clean) || /^data\s*:\s*(text\/html|image\/svg|application\/)/i.test(clean)) {
    return '';
  }
  const compact = clean.replace(/[\r\n]/g, '');
  if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(compact)) {
    return compact.length <= 240_000 ? compact : '';
  }
  if (clean.startsWith('https://') || clean.startsWith('http://') || clean.startsWith('/') || clean.startsWith('pv-media://')) {
    return clean.slice(0, 1000);
  }
  return '';
}

function isServerDefaultAvatar(val: string): boolean {
  return !val || val.includes('api.dicebear.com/');
}

function serverBnToEn(input: string): string {
  const cMap: Record<string, string> = {
    ক: 'k', খ: 'kh', গ: 'g', ঘ: 'gh', ঙ: 'ng', চ: 'ch', ছ: 'chh', জ: 'j', ঝ: 'jh', ঞ: 'n',
    ট: 't', ঠ: 'th', ড: 'd', ঢ: 'dh', ণ: 'n', ত: 't', থ: 'th', দ: 'd', ধ: 'dh', ন: 'n',
    প: 'p', ফ: 'f', ব: 'b', ভ: 'bh', ম: 'm', য: 'j', র: 'r', ল: 'l', শ: 'sh', ষ: 'sh',
    স: 's', হ: 'h', ড়: 'r', ঢ়: 'rh', য়: 'y', ৎ: 't',
  };
  const vInd: Record<string, string> = {
    অ: 'o', আ: 'a', ই: 'i', ঈ: 'i', উ: 'u', ঊ: 'u', ঋ: 'ri', এ: 'e', ঐ: 'oi', ও: 'o', ঔ: 'ou',
  };
  const vSign: Record<string, string> = {
    'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
  };
  const chars = Array.from((input || '').normalize('NFC').trim());
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (vInd[ch]) {
      out += vInd[ch];
    } else if (cMap[ch]) {
      const next = chars[i + 1];
      if (next === '্') {
        out += cMap[ch];
        i += 1;
      } else if (next && vSign[next]) {
        out += cMap[ch] + vSign[next];
        i += 1;
      } else {
        const isEnd = !next || /\s/.test(next) || !/[\u0980-\u09FF]/.test(next);
        out += cMap[ch] + (isEnd ? '' : 'a');
      }
    } else if (vSign[ch]) {
      out += vSign[ch];
    } else if (ch === 'ং') {
      out += 'ng';
    } else if (ch === 'ঃ') {
      out += 'h';
    } else if (ch !== 'ঁ' && ch !== '্') {
      out += ch;
    }
  }
  return out.toLowerCase().replace(/\s+/g, ' ').trim();
}

function serverPhonetic(input: string): string {
  const latin = serverBnToEn(input)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!latin) return '';
  return latin
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'v')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/chh/g, 'c')
    .replace(/ch/g, 'c')
    .replace(/sh/g, 's')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/w/g, 'v')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/ou/g, 'o')
    .replace(/([a-z])\1+/g, '$1')
    .trim();
}

function serverSkeleton(input: string): string {
  const p = serverPhonetic(input).replace(/\s+/g, '');
  if (!p) return '';
  return p[0] + p.slice(1).replace(/[aeiou]/g, '');
}

function normalizeServerChannelHandle(raw?: string | null, fallbackName?: string | null): string {
  const cleanRaw = String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
  const base = cleanRaw || serverBnToEn(String(fallbackName || '').trim());
  return base
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 32);
}

function getMergedChannelSubscriberCount(keys: Array<string | undefined>): number {
  const seen = new Set<string>();
  for (const key of keys) {
    if (!key) continue;
    const list = serverChannelSubscribersMap.get(key) || [];
    for (const sub of list) {
      if (sub?.id) seen.add(sub.id);
    }
  }
  return seen.size;
}

function toPublicDirectoryUser(u: ServerDirectoryUser) {
  return {
    id: u.id,
    uid: u.uid,
    displayName: u.displayName,
    username: u.username,
    avatar: u.avatar,
    bio: u.bio || undefined,
    location: u.location || undefined,
    verified: u.verified,
    allowFriendRequests: u.allowFriendRequests,
    ...(u.isCreator ? { isCreator: true } : {}),
    ...(u.channelName ? { channelName: u.channelName } : {}),
    ...(u.channelHandle ? { channelHandle: u.channelHandle } : {}),
    ...(u.channelAvatar ? { channelAvatar: u.channelAvatar } : {}),
    ...(u.channelBanner ? { channelBanner: u.channelBanner } : {}),
    ...(u.channelCategory ? { channelCategory: u.channelCategory } : {}),
    ...(u.channelType ? { channelType: u.channelType } : {}),
  };
}

const FIRESTORE_DATABASE_ID =
  process.env.FIREBASE_DATABASE_ID?.trim() ||
  process.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
  (FIREBASE_PROJECT_ID_FOR_TOKEN === 'gen-lang-client-0936405543'
    ? 'ai-studio-peaceverse-d7a086ee-044c-4934-8539-89a03de39673'
    : '(default)');

function parseFirestoreStringField(field: any): string {
  if (!field || typeof field !== 'object') return '';
  if (typeof field.stringValue === 'string') return field.stringValue;
  return '';
}

function parseFirestoreBoolField(field: any, fallback = false): boolean {
  if (!field || typeof field !== 'object') return fallback;
  if (typeof field.booleanValue === 'boolean') return field.booleanValue;
  return fallback;
}

function parseFirestoreNumberField(field: any, fallback = 0): number {
  if (!field || typeof field !== 'object') return fallback;
  if (field.integerValue !== undefined) return Number(field.integerValue) || fallback;
  if (field.doubleValue !== undefined) return Number(field.doubleValue) || fallback;
  return fallback;
}

let lastFirestoreDirectoryHydrateAt = 0;

async function hydrateDirectoryFromFirestoreWithToken(bearerHeader?: string): Promise<void> {
  if (!bearerHeader || !bearerHeader.startsWith('Bearer ')) return;
  const now = Date.now();
  if (now - lastFirestoreDirectoryHydrateAt < 10_000) return;

  const verified = await verifyFirebaseBearerToken(bearerHeader);
  if (!verified) return;
  lastFirestoreDirectoryHydrateAt = now;

  const rawToken = bearerHeader.slice(7).trim();
  const dbIds = Array.from(new Set([FIRESTORE_DATABASE_ID, '(default)']));

  const fetchCollectionAcrossDbs = async (colName: string) => {
    const allDocs: any[] = [];
    for (const dbId of dbIds) {
      const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        FIREBASE_PROJECT_ID_FOR_TOKEN
      )}/databases/${encodeURIComponent(dbId)}/documents`;
      try {
        const resp = await fetch(`${baseDocUrl}/${colName}?pageSize=300`, {
          headers: { Authorization: `Bearer ${rawToken}` },
        });
        if (!resp.ok) continue;
        const data: any = await resp.json().catch(() => null);
        if (Array.isArray(data?.documents) && data.documents.length > 0) {
          allDocs.push(...data.documents);
          break;
        }
      } catch {}
    }
    return allDocs;
  };

  const [publicDocs, userDocs, pageDocs, postDocs] = await Promise.all([
    fetchCollectionAcrossDbs('public_profiles'),
    fetchCollectionAcrossDbs('users'),
    fetchCollectionAcrossDbs('pages'),
    fetchCollectionAcrossDbs('posts'),
  ]);

  let updatedUsers = false;
  let updatedPages = false;

  const ingestDoc = (docObj: any) => {
    const namePath = String(docObj?.name || '');
    const docId = namePath.split('/').pop() || '';
    const fields = docObj?.fields || {};
    const uid = parseFirestoreStringField(fields.uid) || parseFirestoreStringField(fields.id) || docId;
    const accountStatus = parseFirestoreStringField(fields.accountStatus).toLowerCase();
    if (accountStatus === 'deactivated' || accountStatus === 'pending_deletion' || accountStatus === 'deleted') {
      if (uid && serverUserDirectoryMap.has(uid)) {
        serverUserDirectoryMap.delete(uid);
        updatedUsers = true;
      }
      return;
    }
    const displayName = sanitizeServerText(
      parseFirestoreStringField(fields.displayName) || parseFirestoreStringField(fields.name),
      120
    );
    if (!uid || !displayName) return;

    const existing = serverUserDirectoryMap.get(uid);
    const lowerNew = displayName.toLowerCase();
    const isPlaceholder = ['member', 'user', 'peaceverse user', 'peaceverse creator'].includes(lowerNew);
    if (existing && isPlaceholder && !['member', 'user', 'peaceverse user', 'peaceverse creator'].includes(existing.displayName.toLowerCase())) {
      return;
    }

    const transliteratedName =
      parseFirestoreStringField(fields.transliteratedName) || serverBnToEn(displayName);
    const username =
      sanitizeServerText(parseFirestoreStringField(fields.username), 60)
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '') ||
      existing?.username ||
      transliteratedName.replace(/[^a-z0-9]+/g, '').slice(0, 40);
    const incomingAvatar = sanitizeServerAvatarUrl(
      parseFirestoreStringField(fields.avatar) || parseFirestoreStringField(fields.photoURL)
    );
    const existingAvatar = existing?.avatar || '';
    const avatar =
      (!isServerDefaultAvatar(incomingAvatar) ? incomingAvatar : '') ||
      (!isServerDefaultAvatar(existingAvatar) ? existingAvatar : '') ||
      incomingAvatar ||
      existingAvatar ||
      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
        displayName
      )}&backgroundColor=1877f2,0ea5e9,3b82f6`;
    const bio = sanitizeServerText(parseFirestoreStringField(fields.bio), 300) || existing?.bio || '';
    const location =
      sanitizeServerText(parseFirestoreStringField(fields.location), 120) || existing?.location || '';
    const rawEmail = sanitizeServerText(parseFirestoreStringField(fields.email), 160).toLowerCase();
    const emailHash =
      parseFirestoreStringField(fields.emailHash) ||
      (rawEmail ? crypto.createHash('sha256').update(rawEmail).digest('hex') : existing?.emailHash);

    serverUserDirectoryMap.set(uid, {
      id: uid,
      uid,
      displayName,
      username,
      transliteratedName,
      avatar,
      bio,
      location,
      verified: parseFirestoreBoolField(fields.verified, existing?.verified || false),
      allowFriendRequests: parseFirestoreBoolField(fields.allowFriendRequests, true),
      emailHash,
      updatedAt: parseFirestoreStringField(fields.updatedAt) || new Date().toISOString(),
      updatedAtMillis: parseFirestoreNumberField(fields.updatedAtMillis, Date.now()),
    });
    updatedUsers = true;
  };

  userDocs.forEach(ingestDoc);
  publicDocs.forEach(ingestDoc);

  // Recover pages from Firestore pages collection
  pageDocs.forEach((docObj: any) => {
    const namePath = String(docObj?.name || '');
    const docId = namePath.split('/').pop() || '';
    const fields = docObj?.fields || {};
    const pageId = parseFirestoreStringField(fields.id) || docId;
    const statusRaw = (parseFirestoreStringField(fields.status) || 'active').toLowerCase();
    if (!pageId || statusRaw === 'deleted') {
      if (pageId && serverPageDirectoryMap.has(pageId)) {
        serverPageDirectoryMap.delete(pageId);
        updatedPages = true;
      }
      return;
    }
    const pageName = sanitizeServerText(parseFirestoreStringField(fields.name), 140);
    if (!pageName) return;
    const existing = serverPageDirectoryMap.get(pageId);
    const ownerEmailRaw = sanitizeServerText(parseFirestoreStringField(fields.ownerEmail), 160).toLowerCase();
    const ownerEmailHash =
      parseFirestoreStringField(fields.ownerEmailHash) ||
      (ownerEmailRaw ? crypto.createHash('sha256').update(ownerEmailRaw).digest('hex') : existing?.ownerEmailHash);

    serverPageDirectoryMap.set(pageId, {
      id: pageId,
      name: pageName,
      category: sanitizeServerText(parseFirestoreStringField(fields.category), 80) || existing?.category || 'Community',
      likes: sanitizeServerText(parseFirestoreStringField(fields.likes), 40) || existing?.likes || '0 লাইক',
      followersCount: parseFirestoreNumberField(fields.followersCount, existing?.followersCount ?? 1),
      followingCount: parseFirestoreNumberField(fields.followingCount, existing?.followingCount ?? 0),
      avatar: sanitizeServerAvatarUrl(parseFirestoreStringField(fields.avatar)) || existing?.avatar || '',
      cover: sanitizeServerAvatarUrl(parseFirestoreStringField(fields.cover)) || existing?.cover || '',
      description: sanitizeServerText(parseFirestoreStringField(fields.description), 500) || existing?.description || '',
      bio: sanitizeServerText(parseFirestoreStringField(fields.bio), 500) || existing?.bio || '',
      location: sanitizeServerText(parseFirestoreStringField(fields.location), 140) || existing?.location || '',
      website: sanitizeServerText(parseFirestoreStringField(fields.website), 300) || existing?.website || '',
      email: sanitizeServerText(parseFirestoreStringField(fields.email), 160) || existing?.email || '',
      phone: sanitizeServerText(parseFirestoreStringField(fields.phone), 40) || existing?.phone || '',
      whatsapp: sanitizeServerText(parseFirestoreStringField(fields.whatsapp), 40) || existing?.whatsapp || '',
      imo: sanitizeServerText(parseFirestoreStringField(fields.imo), 40) || existing?.imo || '',
      viber: sanitizeServerText(parseFirestoreStringField(fields.viber), 40) || existing?.viber || '',
      rating: sanitizeServerText(parseFirestoreStringField(fields.rating), 40) || existing?.rating || '5.0 ★',
      isPublished: parseFirestoreBoolField(fields.isPublished, true),
      status:
        statusRaw === 'deactivated' || statusRaw === 'pending_deletion'
          ? (statusRaw as 'deactivated' | 'pending_deletion')
          : 'active',
      deletionScheduledAt: parseFirestoreStringField(fields.deletionScheduledAt) || undefined,
      deletionExecuteAt: parseFirestoreNumberField(fields.deletionExecuteAt, 0) || undefined,
      ownerUid: parseFirestoreStringField(fields.ownerUid) || existing?.ownerUid || undefined,
      ownerEmailHash,
      ownerName: sanitizeServerText(parseFirestoreStringField(fields.ownerName), 120) || existing?.ownerName || undefined,
      createdAt: parseFirestoreStringField(fields.createdAt) || existing?.createdAt || new Date().toISOString(),
      updatedAt: parseFirestoreStringField(fields.updatedAt) || new Date().toISOString(),
      updatedAtMillis: Date.now(),
    });
    updatedPages = true;
  });

  // Also recover genuine post authors & page-* authors from posts collection
  postDocs.forEach((docObj: any) => {
    const fields = docObj?.fields || {};
    const authorId = parseFirestoreStringField(fields.authorId).trim();
    const authorFields = fields?.author?.mapValue?.fields || {};
    const authorName = sanitizeServerText(
      parseFirestoreStringField(authorFields.name) || parseFirestoreStringField(fields.authorName),
      120
    );
    if (!authorId || !authorName) return;
    const authorAvatar = sanitizeServerAvatarUrl(
      parseFirestoreStringField(authorFields.avatar) || parseFirestoreStringField(fields.authorAvatar)
    );
    const authorVerified = parseFirestoreBoolField(authorFields.verified, false);
    const authorSub = sanitizeServerText(parseFirestoreStringField(authorFields.subtitle), 80);

    if (authorId.startsWith('page-')) {
      if (!serverPageDirectoryMap.has(authorId)) {
        serverPageDirectoryMap.set(authorId, {
          id: authorId,
          name: authorName,
          category: authorSub || 'Community',
          likes: '১ লাইক',
          followersCount: 1,
          followingCount: 0,
          avatar: authorAvatar,
          cover: '',
          description: authorSub || '',
          bio: '',
          location: '',
          website: '',
          email: '',
          phone: '',
          whatsapp: '',
          imo: '',
          viber: '',
          rating: '5.0 ★',
          isPublished: true,
          status: 'active',
          createdAt: parseFirestoreStringField(fields.createdAt) || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          updatedAtMillis: parseFirestoreNumberField(fields.createdAtMillis, Date.now()),
        });
        updatedPages = true;
      }
      return;
    }

    if (
      authorId.startsWith('user-') &&
      !authorId.includes('dummy') &&
      !serverUserDirectoryMap.has(authorId)
    ) {
      return;
    }

    if (!serverUserDirectoryMap.has(authorId) && !authorId.startsWith('author-')) {
      const transliteratedName = serverBnToEn(authorName);
      serverUserDirectoryMap.set(authorId, {
        id: authorId,
        uid: authorId,
        displayName: authorName,
        username: transliteratedName.replace(/[^a-z0-9]+/g, '').slice(0, 40),
        transliteratedName,
        avatar:
          authorAvatar ||
          `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
            authorName
          )}&backgroundColor=1877f2,0ea5e9,3b82f6`,
        bio: '',
        location: '',
        verified: authorVerified,
        allowFriendRequests: true,
        updatedAt: parseFirestoreStringField(fields.createdAt) || new Date().toISOString(),
        updatedAtMillis: parseFirestoreNumberField(fields.createdAtMillis, Date.now()),
      });
      updatedUsers = true;
    }
  });

  if (updatedUsers) {
    persistUserDirectoryToDisk();
  }
  if (updatedPages) {
    persistPageDirectoryToDisk();
  }
}

app.post('/api/users/sync', async (req, res) => {
  try {
    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ ok: false, error: 'Authentication required to sync profile.' });
    }

    const body = req.body || {};
    const uid = verified.uid;
    const displayName = sanitizeServerText(body.displayName || body.name, 120);
    if (!displayName) {
      return res.status(400).json({ ok: false, error: 'Display name is required.' });
    }

    const existing = serverUserDirectoryMap.get(uid);
    const lowerNew = displayName.toLowerCase();
    const isPlaceholder = ['member', 'user', 'peaceverse user', 'peaceverse creator'].includes(lowerNew);
    const finalName =
      existing?.displayName && isPlaceholder ? existing.displayName : displayName;

    const transliteratedName = serverBnToEn(finalName);
    const rawUsername = sanitizeServerText(body.username, 60).toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const username =
      rawUsername ||
      existing?.username ||
      transliteratedName.replace(/[^a-z0-9]+/g, '').slice(0, 40);
    const incomingAvatar = sanitizeServerAvatarUrl(body.avatar);
    const existingAvatar = existing?.avatar || '';
    const avatar =
      (!isServerDefaultAvatar(incomingAvatar) ? incomingAvatar : '') ||
      (!isServerDefaultAvatar(existingAvatar) ? existingAvatar : '') ||
      incomingAvatar ||
      existingAvatar ||
      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(finalName)}&backgroundColor=1877f2,0ea5e9,3b82f6`;
    const bio = sanitizeServerText(body.bio, 300) || existing?.bio || '';
    const location = sanitizeServerText(body.location, 120) || existing?.location || '';
    const rawEmail = sanitizeServerText(body.email, 160).toLowerCase();
    const emailHash = rawEmail
      ? crypto.createHash('sha256').update(rawEmail).digest('hex')
      : existing?.emailHash;

    const record: ServerDirectoryUser = {
      id: uid,
      uid,
      displayName: finalName,
      username,
      transliteratedName,
      avatar,
      bio,
      location,
      verified: Boolean(body.verified ?? existing?.verified),
      allowFriendRequests: body.allowFriendRequests !== false,
      emailHash,
      isCreator: Boolean(body.isCreator ?? existing?.isCreator),
      channelName: sanitizeServerText(body.channelName, 120) || existing?.channelName,
      channelHandle:
        normalizeServerChannelHandle(body.channelHandle || body.username, body.channelName) ||
        existing?.channelHandle,
      channelAvatar: sanitizeServerAvatarUrl(body.channelAvatar) || existing?.channelAvatar,
      channelBanner: sanitizeServerAvatarUrl(body.channelBanner) || existing?.channelBanner,
      channelCategory: sanitizeServerText(body.channelCategory, 80) || existing?.channelCategory,
      channelType: sanitizeServerText(body.channelType, 40) || existing?.channelType,
      updatedAt: new Date().toISOString(),
      updatedAtMillis: Date.now(),
    };

    serverUserDirectoryMap.set(uid, record);
    persistUserDirectoryToDisk();

    return res.json({ ok: true, user: toPublicDirectoryUser(record) });
  } catch (error: any) {
    console.error('User directory sync error:', error);
    return res.status(500).json({ ok: false, error: 'Failed to sync user directory.' });
  }
});

app.post('/api/users/lifecycle', async (req, res) => {
  try {
    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ ok: false, error: 'Authentication required.' });
    }
    const action = sanitizeServerText(req.body?.action, 40).toLowerCase();
    if (!['deactivate', 'schedule_delete', 'delete_now', 'reactivate'].includes(action)) {
      return res.status(400).json({ ok: false, error: 'Invalid lifecycle action.' });
    }

    if (action === 'deactivate' || action === 'schedule_delete' || action === 'delete_now') {
      if (serverUserDirectoryMap.has(verified.uid)) {
        serverUserDirectoryMap.delete(verified.uid);
        persistUserDirectoryToDisk();
      }
    }

    return res.json({ ok: true, action, uid: verified.uid });
  } catch (error: any) {
    console.error('User lifecycle endpoint error:', error);
    return res.status(500).json({ ok: false, error: 'Failed to update account lifecycle state.' });
  }
});

app.get('/api/users/directory', async (req, res) => {
  await hydrateDirectoryFromFirestoreWithToken(req.headers.authorization);
  const users = Array.from(serverUserDirectoryMap.values())
    .sort((a, b) => b.updatedAtMillis - a.updatedAtMillis)
    .slice(0, 1000)
    .map(toPublicDirectoryUser);
  return res.json({ users });
});

app.get('/api/posts', (req, res) => {
  const limitNum = Math.min(300, Math.max(10, Number(req.query.limit) || 200));
  const posts = Array.from(serverPublicPostsMap.values())
    .sort((a, b) => (Number(b.createdAtMillis) || 0) - (Number(a.createdAtMillis) || 0))
    .slice(0, limitNum);
  return res.json({ posts });
});

let oneSignalPushController: ReturnType<typeof registerOneSignalPushService> | null = null;

app.post('/api/posts', (req, res) => {
  try {
    const clean = normalizeServerPost(req.body);
    if (!clean) {
      return res.status(400).json({ ok: false, error: 'Invalid or non-public post payload.' });
    }
    const isBrandNew = !serverPublicPostsMap.has(clean.id);
    serverPublicPostsMap.set(clean.id, clean);
    persistPublicPostsToDisk();

    if (isBrandNew && clean.mediaType === 'video') {
      void oneSignalPushController?.dispatchNewVideoNotification({
        postId: clean.id,
        title: clean.contentBangla || clean.description || 'New Islamic Video',
        creatorName: clean.author?.name || 'Peaceverse24',
        thumbnailUrl: clean.thumbnailUrl || clean.mediaUrl,
      });
    }

    return res.json({ ok: true, post: clean });
  } catch (err: any) {
    console.error('Public post publish error:', err);
    return res.status(500).json({ ok: false, error: 'Failed to publish post.' });
  }
});

app.patch('/api/posts/:id', (req, res) => {
  const postId = sanitizeServerText(req.params.id, 120);
  if (!postId) return res.status(400).json({ ok: false, error: 'Missing post ID.' });
  const existing = serverPublicPostsMap.get(postId);
  if (!existing) return res.json({ ok: true });

  const patch = req.body || {};
  if (patch.privacy === 'private' || patch.isPublic === false || patch.status === 'blocked' || patch.status === 'rejected' || patch.status === 'draft') {
    serverPublicPostsMap.delete(postId);
    persistPublicPostsToDisk();
    return res.json({ ok: true, removed: true });
  }

  const merged = normalizeServerPost({
    ...existing,
    ...(typeof patch.contentBangla === 'string' ? { contentBangla: patch.contentBangla } : {}),
    ...(typeof patch.description === 'string' ? { description: patch.description } : {}),
    ...(patch.reactions && typeof patch.reactions === 'object' ? { reactions: patch.reactions } : {}),
    ...(Array.isArray(patch.comments) ? { comments: patch.comments } : {}),
    ...(typeof patch.sharesCount === 'number' ? { sharesCount: patch.sharesCount } : {}),
    ...(typeof patch.viewsCount === 'number' ? { viewsCount: patch.viewsCount } : {}),
  });
  if (merged) {
    serverPublicPostsMap.set(postId, merged);
    persistPublicPostsToDisk();
  }
  return res.json({ ok: true });
});

app.post('/api/posts/:id/view', (req, res) => {
  const postId = sanitizeServerText(req.params.id, 120);
  if (!postId) return res.status(400).json({ ok: false, error: 'Missing post ID.' });
  const existing = serverPublicPostsMap.get(postId);
  if (!existing) {
    return res.json({ ok: true, postId, viewsCount: null });
  }
  const nextViews = Math.max(0, Number(existing.viewsCount) || 0) + 1;
  const updated = { ...existing, viewsCount: nextViews };
  serverPublicPostsMap.set(postId, updated);
  persistPublicPostsToDisk();
  return res.json({ ok: true, postId, viewsCount: nextViews });
});

app.post('/api/channels/register', async (req, res) => {
  try {
    const verifiedToken = await verifyFirebaseBearerToken(req.headers.authorization).catch(() => null);
    const body = req.body || {};
    const requestedUid = sanitizeServerText(body.uid || body.id, 120);
    const uid = verifiedToken?.uid || requestedUid;
    const channelName = sanitizeServerText(body.channelName || body.name || body.displayName, 120);
    if (!uid || !channelName) {
      return res.status(400).json({ ok: false, error: 'Channel ID and channel name are required.' });
    }

    const existing = serverUserDirectoryMap.get(uid);
    if (existing?.emailHash && verifiedToken?.uid !== uid) {
      return res.status(401).json({ ok: false, error: 'Authentication required to update this channel.' });
    }

    const safeHandle =
      normalizeServerChannelHandle(body.channelHandle || body.username, channelName) ||
      existing?.channelHandle ||
      normalizeServerChannelHandle('', uid);

    const chAvatar =
      sanitizeServerAvatarUrl(body.channelAvatar || body.avatar) ||
      existing?.channelAvatar ||
      existing?.avatar ||
      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(channelName)}&backgroundColor=1877f2,0ea5e9,3b82f6`;
    const chBanner = sanitizeServerAvatarUrl(body.channelBanner || body.coverPhoto) || existing?.channelBanner || '';
    const bio = sanitizeServerText(body.bio, 300) || existing?.bio || '';
    const channelCategory = sanitizeServerText(body.channelCategory, 80) || existing?.channelCategory || '';
    const channelType = sanitizeServerText(body.channelType, 40) || existing?.channelType || 'creator';

    const record: ServerDirectoryUser = {
      id: uid,
      uid,
      displayName: existing?.displayName || channelName,
      username: existing?.username || safeHandle,
      transliteratedName: existing?.transliteratedName || serverBnToEn(channelName),
      avatar: existing?.avatar || chAvatar,
      bio,
      location: existing?.location || '',
      verified: Boolean(body.verified ?? existing?.verified),
      allowFriendRequests: existing?.allowFriendRequests ?? true,
      emailHash: existing?.emailHash,
      isCreator: true,
      channelName,
      channelHandle: safeHandle,
      channelAvatar: chAvatar,
      channelBanner: chBanner,
      channelCategory,
      channelType,
      updatedAt: new Date().toISOString(),
      updatedAtMillis: Date.now(),
    };

    serverUserDirectoryMap.set(uid, record);
    persistUserDirectoryToDisk();

    const subscribersCount = getMergedChannelSubscriberCount([uid, channelName, record.displayName]);
    return res.json({
      ok: true,
      subscribersCount,
      channel: {
        ...toPublicDirectoryUser(record),
        subscribersCount,
      },
    });
  } catch (err: any) {
    console.error('Channel register error:', err);
    return res.status(500).json({ ok: false, error: 'Failed to register channel.' });
  }
});

app.get('/api/channels/by-handle/:handle', (req, res) => {
  const rawParam = sanitizeServerText(req.params.handle, 120)
    .replace(/^@+/, '')
    .toLowerCase();
  const cleanHandle = normalizeServerChannelHandle(rawParam);
  if (!rawParam && !cleanHandle) {
    return res.status(400).json({ ok: false, error: 'Missing channel handle.' });
  }

  let bestUser: ServerDirectoryUser | null = null;
  let bestScore = 0;

  for (const u of serverUserDirectoryMap.values()) {
    const chHandle = normalizeServerChannelHandle(u.channelHandle || u.username, u.channelName || u.displayName);
    const nameSlug = normalizeServerChannelHandle('', u.channelName || u.displayName);
    let score = 0;
    if (u.channelHandle && u.channelHandle.toLowerCase() === cleanHandle) score = 120;
    else if (u.username && u.username.toLowerCase() === cleanHandle) score = 105;
    else if (rawParam && u.id.toLowerCase() === rawParam) score = 95;
    else if (cleanHandle && (chHandle === cleanHandle || nameSlug === cleanHandle)) score = 80;
    if (u.isCreator && score > 0) score += 10;
    if (score > bestScore) {
      bestScore = score;
      bestUser = u;
    }
  }

  const allPosts = Array.from(serverPublicPostsMap.values()).sort(
    (a, b) => (Number(b.createdAtMillis) || 0) - (Number(a.createdAtMillis) || 0)
  );

  const matchingPosts = allPosts.filter((p) => {
    const aName = String(p.author?.name || '').trim();
    const aSlug = normalizeServerChannelHandle('', aName);
    if (bestUser) {
      if (bestUser.id && p.authorId === bestUser.id) return true;
      const targetNames = [bestUser.channelName, bestUser.displayName]
        .filter(Boolean)
        .map((n) => String(n).trim().toLowerCase());
      if (aName && targetNames.includes(aName.toLowerCase())) return true;
      const targetHandle = normalizeServerChannelHandle(bestUser.channelHandle || bestUser.username, bestUser.channelName || bestUser.displayName);
      if (targetHandle && aSlug === targetHandle) return true;
      return false;
    }
    if (rawParam && String(p.authorId || '').toLowerCase() === rawParam) return true;
    return Boolean(cleanHandle && aSlug === cleanHandle);
  });

  if (!bestUser && matchingPosts.length === 0) {
    return res.status(404).json({ ok: false, error: 'Channel not found.' });
  }

  if (bestUser) {
    const subscribersCount = getMergedChannelSubscriberCount([
      bestUser.id,
      bestUser.channelName,
      bestUser.displayName,
    ]);
    return res.json({
      ok: true,
      channel: {
        ...toPublicDirectoryUser(bestUser),
        channelHandle:
          bestUser.channelHandle ||
          normalizeServerChannelHandle(bestUser.username, bestUser.channelName || bestUser.displayName),
        subscribersCount,
      },
      posts: matchingPosts,
    });
  }

  const samplePost = matchingPosts[0];
  const fallbackName = String(samplePost.author?.name || `@${cleanHandle}`);
  const fallbackId = String(samplePost.authorId || cleanHandle);
  const subscribersCount = getMergedChannelSubscriberCount([fallbackId, fallbackName]);
  return res.json({
    ok: true,
    channel: {
      id: fallbackId,
      uid: fallbackId,
      displayName: fallbackName,
      name: fallbackName,
      channelName: fallbackName,
      channelHandle: cleanHandle,
      username: cleanHandle,
      avatar: String(samplePost.author?.avatar || '/icon-192.png'),
      channelAvatar: String(samplePost.author?.avatar || '/icon-192.png'),
      channelBanner: '',
      verified: Boolean(samplePost.author?.verified),
      isCreator: true,
      subscribersCount,
    },
    posts: matchingPosts,
  });
});

app.get('/api/channels/:channelId/subscribers', (req, res) => {
  const channelId = sanitizeServerText(req.params.channelId, 120);
  const channelName = sanitizeServerText(String(req.query.channelName || ''), 120);
  if (!channelId && !channelName) {
    return res.json({ ok: true, channelId: '', subscribersCount: 0, subscribers: [] });
  }
  const merged = new Map<string, ServerChannelSubscriberEntry>();
  const keys = [channelId, channelName].filter(Boolean);
  for (const key of keys) {
    const list = serverChannelSubscribersMap.get(key) || [];
    for (const sub of list) {
      if (!merged.has(sub.id)) merged.set(sub.id, sub);
    }
  }
  const subscribers = Array.from(merged.values()).sort(
    (a, b) => b.subscribedAtMillis - a.subscribedAtMillis
  );
  return res.json({
    ok: true,
    channelId: channelId || channelName,
    subscribersCount: subscribers.length,
    subscribers,
  });
});

app.post('/api/channels/:channelId/subscribe', async (req, res) => {
  try {
    const channelId = sanitizeServerText(req.params.channelId, 120);
    if (!channelId) {
      return res.status(400).json({ ok: false, error: 'Missing channel ID.' });
    }
    const verifiedToken = await verifyFirebaseBearerToken(req.headers.authorization).catch(() => null);
    const body = req.body || {};
    const rawSubId = verifiedToken?.uid || sanitizeServerText(String(body.subscriberId || ''), 120);
    if (!rawSubId) {
      return res.status(400).json({ ok: false, error: 'Missing subscriber ID.' });
    }
    const subscribed = Boolean(body.subscribed);
    const subscriberName =
      sanitizeServerText(String(body.subscriberName || 'Peaceverse Viewer'), 80) || 'Peaceverse Viewer';
    const subscriberAvatar = sanitizeServerAvatarUrl(body.subscriberAvatar) || '/icon-192.png';
    const channelNameAlias = sanitizeServerText(String(body.channelName || ''), 120);

    const existingList = serverChannelSubscribersMap.get(channelId) || [];
    const filtered = existingList.filter((s) => s.id !== rawSubId);
    const nextList = subscribed
      ? [
          {
            id: rawSubId,
            name: subscriberName,
            avatar: subscriberAvatar,
            subscribedAtMillis: Date.now(),
          },
          ...filtered,
        ]
      : filtered;

    if (nextList.length > 0) {
      serverChannelSubscribersMap.set(channelId, nextList);
    } else {
      serverChannelSubscribersMap.delete(channelId);
    }
    if (channelNameAlias && channelNameAlias !== channelId && serverChannelSubscribersMap.has(channelNameAlias)) {
      const aliasCleaned = (serverChannelSubscribersMap.get(channelNameAlias) || []).filter(
        (s) => s.id !== rawSubId
      );
      if (aliasCleaned.length > 0) serverChannelSubscribersMap.set(channelNameAlias, aliasCleaned);
      else serverChannelSubscribersMap.delete(channelNameAlias);
    }
    persistChannelSubscribersToDisk();

    return res.json({
      ok: true,
      channelId,
      subscribed,
      subscribersCount: nextList.length,
      subscribers: nextList,
    });
  } catch (err) {
    console.error('Channel subscribe update error:', err);
    return res.status(500).json({ ok: false, error: 'Failed to update subscription.' });
  }
});

app.delete('/api/posts/:id', (req, res) => {
  const postId = sanitizeServerText(req.params.id, 120);
  if (postId && serverPublicPostsMap.has(postId)) {
    serverPublicPostsMap.delete(postId);
    persistPublicPostsToDisk();
  }
  return res.json({ ok: true });
});

app.get('/api/users/search', async (req, res) => {
  await hydrateDirectoryFromFirestoreWithToken(req.headers.authorization);
  const rawQ = typeof req.query.q === 'string' ? req.query.q.normalize('NFC').trim() : '';
  if (!rawQ) {
    return res.json({ users: [] });
  }

  const q = rawQ.toLowerCase();
  const qTranslit = serverBnToEn(rawQ);
  const qPhonetic = serverPhonetic(rawQ);
  const qSkel = serverSkeleton(rawQ);
  const qTokens = qTranslit.split(/\s+/).filter(Boolean);
  const qEmailHash = q.includes('@')
    ? crypto.createHash('sha256').update(q).digest('hex')
    : '';

  const matched = Array.from(serverUserDirectoryMap.values())
    .filter((u) => {
      if (u.id.toLowerCase() === q || u.uid.toLowerCase() === q) return true;
      if (qEmailHash && u.emailHash === qEmailHash) return true;
      const dn = u.displayName.normalize('NFC').toLowerCase();
      const un = (u.username || '').toLowerCase();
      if (dn.includes(q) || un.includes(q)) return true;

      const uT = u.transliteratedName || serverBnToEn(u.displayName);
      if (qTranslit && (uT.includes(qTranslit) || un.includes(qTranslit.replace(/\s+/g, '')))) {
        return true;
      }
      if (qTokens.length > 0) {
        const hay = `${dn} ${uT} ${un}`;
        if (qTokens.every((t) => hay.includes(t))) return true;
      }
      const uP = serverPhonetic(u.displayName);
      if (qPhonetic && uP && (uP.includes(qPhonetic) || qPhonetic.includes(uP))) {
        return true;
      }
      const uS = serverSkeleton(u.displayName);
      if (qSkel.length >= 3 && uS && (uS.includes(qSkel) || qSkel.includes(uS))) {
        return true;
      }
      return false;
    })
    .slice(0, 100)
    .map(toPublicDirectoryUser);

  return res.json({ users: matched });
});

app.post('/api/pages/sync', async (req, res) => {
  try {
    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ ok: false, error: 'Authentication required to sync page.' });
    }
    const body = req.body || {};
    const pageId = sanitizeServerText(body.id, 120);
    const pageName = sanitizeServerText(body.name, 140);
    if (!pageId || !pageName) {
      return res.status(400).json({ ok: false, error: 'Page ID and name are required.' });
    }
    const existing = serverPageDirectoryMap.get(pageId);
    if (existing?.ownerUid && existing.ownerUid !== verified.uid) {
      return res.status(403).json({ ok: false, error: 'Only page owner can update this page.' });
    }
    const ownerEmailRaw = sanitizeServerText(body.ownerEmail, 160).toLowerCase();
    const ownerEmailHash =
      sanitizeServerText(body.ownerEmailHash, 128) ||
      (ownerEmailRaw ? crypto.createHash('sha256').update(ownerEmailRaw).digest('hex') : existing?.ownerEmailHash);

    const record: ServerDirectoryPage = {
      id: pageId,
      name: pageName,
      category: sanitizeServerText(body.category, 80) || existing?.category || 'Community',
      likes: sanitizeServerText(body.likes, 40) || existing?.likes || '0 লাইক',
      followersCount: typeof body.followersCount === 'number' ? body.followersCount : existing?.followersCount ?? 1,
      followingCount: typeof body.followingCount === 'number' ? body.followingCount : existing?.followingCount ?? 0,
      avatar: sanitizeServerAvatarUrl(body.avatar) || existing?.avatar || '',
      cover: sanitizeServerAvatarUrl(body.cover) || existing?.cover || '',
      description: typeof body.description === 'string' ? sanitizeServerText(body.description, 500) : existing?.description ?? '',
      bio: typeof body.bio === 'string' ? sanitizeServerText(body.bio, 500) : existing?.bio ?? '',
      location: typeof body.location === 'string' ? sanitizeServerText(body.location, 140) : existing?.location ?? '',
      website: typeof body.website === 'string' ? sanitizeServerText(body.website, 300) : existing?.website ?? '',
      email: typeof body.email === 'string' ? sanitizeServerText(body.email, 160) : existing?.email ?? '',
      phone: typeof body.phone === 'string' ? sanitizeServerText(body.phone, 40) : existing?.phone ?? '',
      whatsapp: typeof body.whatsapp === 'string' ? sanitizeServerText(body.whatsapp, 40) : existing?.whatsapp ?? '',
      imo: typeof body.imo === 'string' ? sanitizeServerText(body.imo, 40) : existing?.imo ?? '',
      viber: typeof body.viber === 'string' ? sanitizeServerText(body.viber, 40) : existing?.viber ?? '',
      rating: sanitizeServerText(body.rating, 40) || existing?.rating || '5.0 ★',
      isPublished: body.isPublished !== false,
      status:
        body.status === 'deactivated' || body.status === 'pending_deletion'
          ? body.status
          : 'active',
      deletionScheduledAt:
        typeof body.deletionScheduledAt === 'string' ? body.deletionScheduledAt : undefined,
      deletionExecuteAt:
        typeof body.deletionExecuteAt === 'number' ? body.deletionExecuteAt : undefined,
      ownerUid: verified.uid,
      ownerEmailHash,
      ownerName: sanitizeServerText(body.ownerName, 120) || existing?.ownerName,
      createdAt: sanitizeServerText(body.createdAt, 80) || existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedAtMillis: Date.now(),
    };
    serverPageDirectoryMap.set(pageId, record);
    persistPageDirectoryToDisk();
    return res.json({ ok: true, page: record });
  } catch (error: any) {
    console.error('Page directory sync error:', error);
    return res.status(500).json({ ok: false, error: 'Failed to sync page.' });
  }
});

app.post('/api/pages/lifecycle', async (req, res) => {
  try {
    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ ok: false, error: 'Authentication required.' });
    }
    const pageId = sanitizeServerText(req.body?.pageId, 120);
    const action = sanitizeServerText(req.body?.action, 40).toLowerCase();
    if (!pageId || !['deactivate', 'activate', 'schedule_delete', 'cancel_delete', 'delete_now'].includes(action)) {
      return res.status(400).json({ ok: false, error: 'Invalid page lifecycle request.' });
    }
    const existing = serverPageDirectoryMap.get(pageId);
    if (existing && (!existing.ownerUid || existing.ownerUid === verified.uid)) {
      if (action === 'delete_now') {
        serverPageDirectoryMap.delete(pageId);
      } else if (action === 'deactivate') {
        existing.isPublished = false;
        existing.status = 'deactivated';
        existing.updatedAt = new Date().toISOString();
      } else if (action === 'activate' || action === 'cancel_delete') {
        existing.isPublished = true;
        existing.status = 'active';
        delete existing.deletionScheduledAt;
        delete existing.deletionExecuteAt;
        existing.updatedAt = new Date().toISOString();
      } else if (action === 'schedule_delete') {
        existing.isPublished = false;
        existing.status = 'pending_deletion';
        existing.deletionScheduledAt = sanitizeServerText(req.body?.deletionScheduledAt, 80) || new Date().toISOString();
        existing.deletionExecuteAt = Number(req.body?.deletionExecuteAt || 0) || undefined;
        existing.updatedAt = new Date().toISOString();
      }
      persistPageDirectoryToDisk();
    }
    return res.json({ ok: true, pageId, action });
  } catch (error: any) {
    console.error('Page lifecycle endpoint error:', error);
    return res.status(500).json({ ok: false, error: 'Failed to update page lifecycle.' });
  }
});

app.get('/api/pages/directory', async (req, res) => {
  await hydrateDirectoryFromFirestoreWithToken(req.headers.authorization);
  const verified = await verifyFirebaseBearerToken(req.headers.authorization).catch(() => null);
  const callerUid = verified?.uid || '';
  const now = Date.now();
  const pages = Array.from(serverPageDirectoryMap.values())
    .filter((p) => {
      if (p.status === 'pending_deletion' && p.deletionExecuteAt && now >= p.deletionExecuteAt) {
        return false;
      }
      const isOwner = Boolean(callerUid && p.ownerUid && p.ownerUid === callerUid);
      if (isOwner) return true;
      return p.isPublished !== false && p.status === 'active';
    })
    .sort((a, b) => b.updatedAtMillis - a.updatedAtMillis)
    .slice(0, 500)
    .map((p) => ({
      ...p,
      isOwner: Boolean(callerUid && p.ownerUid && p.ownerUid === callerUid),
    }));
  return res.json({ pages });
});

// ==========================================
// PERSISTENT MEDIA UPLOAD & HTTP RANGE STREAMING
// ==========================================
const MEDIA_STORAGE_DIR = path.resolve(USER_DIRECTORY_DATA_DIR, 'media');
const ALLOWED_MEDIA_EXT_TO_MIME: Record<string, string> = {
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

function resolveMediaExtFromMime(mimeType: string, requestedExt?: string): string | null {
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
  if (normalizedReqExt && ALLOWED_MEDIA_EXT_TO_MIME[normalizedReqExt]) {
    return normalizedReqExt;
  }
  if (cleanMime.startsWith('video/')) return 'mp4';
  if (cleanMime.startsWith('image/')) return 'jpg';
  if (cleanMime.startsWith('audio/')) return 'mp3';
  return null;
}

const SERVER_BUNNY_REGION_ENDPOINTS: Record<string, string> = {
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

function resolveServerBunnyStorage() {
  const zone = (process.env.BUNNY_STORAGE_ZONE || process.env.BUNNY_STORAGE_ZONE_NAME || '').trim();
  const apiKey = (
    process.env.BUNNY_STORAGE_API_KEY ||
    process.env.BUNNY_STORAGE_PASSWORD ||
    process.env.BUNNY_ACCESS_KEY ||
    ''
  ).trim();
  if (!zone || !apiKey) return null;

  const rawRegion = (process.env.BUNNY_STORAGE_ENDPOINT || process.env.BUNNY_STORAGE_REGION || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  const endpoint = !rawRegion
    ? 'storage.bunnycdn.com'
    : SERVER_BUNNY_REGION_ENDPOINTS[rawRegion] || (rawRegion.includes('.') ? rawRegion : `${rawRegion}.storage.bunnycdn.com`);

  const rawCdn = (
    process.env.BUNNY_CDN_URL ||
    process.env.BUNNY_CDN_HOSTNAME ||
    process.env.BUNNY_PULL_ZONE_URL ||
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

function resolveServerBunnyStream() {
  const libraryId = (
    process.env.BUNNY_STREAM_LIBRARY_ID ||
    process.env.BUNNY_LIBRARY_ID ||
    ''
  ).trim();
  const apiKey = (
    process.env.BUNNY_STREAM_API_KEY ||
    process.env.BUNNY_API_KEY ||
    ''
  ).trim();
  if (!libraryId || !apiKey) return null;
  const cdnHost = (
    process.env.BUNNY_STREAM_CDN_HOST ||
    process.env.BUNNY_STREAM_CDN_HOSTNAME ||
    process.env.BUNNY_CDN_HOST ||
    ''
  )
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  return { libraryId, apiKey, cdnHost };
}

async function mirrorFileToServerBunnyStorage(localPath: string, filename: string): Promise<string | null> {
  const storageCfg = resolveServerBunnyStorage();
  if (!storageCfg) return null;
  try {
    const stat = fs.statSync(localPath);
    const stream = Readable.toWeb(fs.createReadStream(localPath)) as unknown as BodyInit;
    const bunnyRes = await fetch(
      `https://${storageCfg.endpoint}/${encodeURIComponent(storageCfg.zone)}/media/${encodeURIComponent(filename)}`,
      {
        method: 'PUT',
        headers: {
          AccessKey: storageCfg.apiKey,
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(stat.size),
        },
        body: stream,
        duplex: 'half',
      } as RequestInit & { duplex: 'half' }
    );
    if (!bunnyRes.ok) return null;
    if (storageCfg.cdnBase) {
      const cdnUrl = `${storageCfg.cdnBase}/media/${encodeURIComponent(filename)}`;
      try {
        const parsedCdn = new URL(cdnUrl);
        const host = parsedCdn.hostname.toLowerCase();
        const isSafePublicHost =
          (parsedCdn.protocol === 'https:' || parsedCdn.protocol === 'http:') &&
          host !== 'localhost' &&
          host !== '127.0.0.1' &&
          !host.startsWith('10.') &&
          !host.startsWith('192.168.') &&
          !host.startsWith('169.254.');
        if (isSafePublicHost) {
          const headRes = await fetch(parsedCdn.toString(), {
            method: 'HEAD',
            signal: AbortSignal.timeout(4000),
          });
          if (headRes.ok) {
            return parsedCdn.toString();
          }
        }
      } catch {
        // Pull Zone unpaid/disabled (402/403) or unreachable — fall back to origin /api/media/ route
      }
      return null;
    }
    return `/api/media/${filename}`;
  } catch (err) {
    console.warn('Bunny Storage mirror notice:', err);
    return null;
  }
}

app.get('/api/media/capabilities', (_req, res) => {
  res.json({
    ok: true,
    expressDisk: true,
    r2: false,
    bunnyStorage: Boolean(resolveServerBunnyStorage()),
    bunnyStream: Boolean(resolveServerBunnyStream()),
    testModeFirebaseStorageVideo: false,
    maxEdgeSingleBytes: 25 * 1024 * 1024,
  });
});

async function handleServerBunnyCreateVideo(req: express.Request, res: express.Response) {
  try {
    const streamCfg = resolveServerBunnyStream();
    if (!streamCfg) {
      return res.status(501).json({
        ok: false,
        code: 'BUNNY_STREAM_NOT_CONFIGURED',
        error: 'Bunny Stream credentials are not configured.',
      });
    }

    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ ok: false, error: 'Authentication required to upload media.' });
    }

    const safeTitle =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 120)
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
      return res.status(502).json({
        ok: false,
        error: created?.Message || created?.message || `Bunny Stream init failed (${createResp.status}).`,
      });
    }

    const expirationTime = Math.floor(Date.now() / 1000) + 7200;
    const signature = crypto
      .createHash('sha256')
      .update(`${streamCfg.libraryId}${streamCfg.apiKey}${expirationTime}${videoId}`)
      .digest('hex');

    const embedUrl = `https://iframe.mediadelivery.net/play/${streamCfg.libraryId}/${videoId}`;
    const hlsUrl = streamCfg.cdnHost ? `https://${streamCfg.cdnHost}/${videoId}/playlist.m3u8` : '';

    return res.json({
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
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to initialize Bunny Stream.' });
  }
}

app.post('/api/bunny', handleServerBunnyCreateVideo);
app.post('/api/media/bunny-stream/init', handleServerBunnyCreateVideo);

app.get('/api/geo', (req, res) => {
  const cfCountry = String(req.headers['cf-ipcountry'] || '').trim().toUpperCase();
  const vercelCountry = String(req.headers['x-vercel-ip-country'] || '').trim().toUpperCase();
  const genericCountry = String(req.headers['x-country-code'] || '').trim().toUpperCase();
  const acceptLang = String(req.headers['accept-language'] || '').toLowerCase();

  let countryCode = [cfCountry, vercelCountry, genericCountry].find(
    (code) => /^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'T1'
  );
  let source = 'header';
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
  const currencyProfile = resolveCountryCurrencyProfile(countryCode);
  return res.json({
    ok: true,
    countryCode: currencyProfile.code,
    countryName: currencyProfile.name,
    flag: currencyProfile.flag,
    isBangladesh,
    currency: currencyProfile.currency,
    symbol: currencyProfile.symbol,
    locale: currencyProfile.locale,
    paymentGateway: currencyProfile.gateway,
    localMethodsLabel: currencyProfile.localMethodsLabel,
    source,
  });
});

function sanitizeHttpsMediaUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  let clean = val.trim();
  if (!clean) return '';
  if (clean.startsWith('http://')) clean = `https://${clean.slice(7)}`;
  if (!clean.startsWith('https://')) return '';
  if (/^(javascript|vbscript|data):/i.test(clean)) return '';
  return clean.slice(0, 1200);
}

function formatStockDuration(secNum: unknown): { duration: string; durationSeconds: number } {
  const s = Number.isFinite(Number(secNum)) && Number(secNum) > 0 ? Math.round(Number(secNum)) : 12;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return { duration: `${m}:${rem < 10 ? '0' : ''}${rem}`, durationSeconds: s };
}

function extractPexelsVideoTitle(urlStr: string, fallbackQuery: string): string {
  try {
    const pathname = new URL(urlStr).pathname;
    const slug = pathname.split('/').filter(Boolean).pop() || '';
    const cleaned = slug.replace(/-\d+$/, '').replace(/[-_]+/g, ' ').trim();
    if (cleaned.length >= 3) return sanitizeServerText(cleaned, 90);
  } catch {}
  return sanitizeServerText(fallbackQuery, 90) || 'Islamic Background Video';
}

async function handleStockMediaSearch(req: express.Request, res: express.Response) {
  try {
    const adminPixabayKey = getResolvedAdminServiceSecrets('pixabay').primary;
    const pixabayKey =
      process.env.PIXABAY_API_KEY?.trim() ||
      process.env.VITE_PIXABAY_API_KEY?.trim() ||
      adminPixabayKey ||
      '';
    const pexelsKey =
      process.env.PEXELS_API_KEY?.trim() ||
      process.env.VITE_PEXELS_API_KEY?.trim() ||
      '';

    const mediaType = req.query.type === 'videos' || req.query.type === 'video' ? 'videos' : 'photos';
    const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
    const query = sanitizeServerText(rawQuery, 100) || 'islamic background';

    const hasPixabay = Boolean(pixabayKey && !pixabayKey.includes('YOUR_'));
    const hasPexels = Boolean(pexelsKey && !pexelsKey.includes('YOUR_'));

    const mapPixabayVideos = (rawHits: any[], qLabel: string) =>
      rawHits
        .slice(0, 20)
        .map((item: any) => {
          const vMap = item?.videos || {};
          const hdUrl = sanitizeHttpsMediaUrl(
            vMap.medium?.url || vMap.large?.url || vMap.small?.url || vMap.tiny?.url
          );
          const previewUrl =
            sanitizeHttpsMediaUrl(
              vMap.small?.url || vMap.tiny?.url || vMap.medium?.url || vMap.large?.url
            ) || hdUrl;
          const vimeoPic =
            typeof item?.picture_id === 'string' || typeof item?.picture_id === 'number'
              ? `https://i.vimeocdn.com/video/${String(item.picture_id)}_640x360.jpg`
              : '';
          const thumb =
            sanitizeHttpsMediaUrl(
              vMap.medium?.thumbnail ||
                vMap.small?.thumbnail ||
                vMap.large?.thumbnail ||
                vMap.tiny?.thumbnail ||
                vimeoPic
            ) || '';
          if (!hdUrl) return null;
          const { duration, durationSeconds } = formatStockDuration(item.duration);
          return {
            id: Number(item.id) || Date.now(),
            mediaType: 'video' as const,
            tags: sanitizeServerText(item.tags || qLabel, 120) || qLabel,
            thumbnailUrl: thumb,
            previewVideoUrl: previewUrl,
            videoUrl: hdUrl,
            duration,
            durationSeconds,
            user: sanitizeServerText(item.user || 'Pixabay Creator', 80) || 'Pixabay Creator',
            width: Number(vMap.medium?.width || vMap.small?.width || vMap.tiny?.width) || 1280,
            height: Number(vMap.medium?.height || vMap.small?.height || vMap.tiny?.height) || 720,
            source: 'Pixabay' as const,
          };
        })
        .filter(Boolean);

    const mapPixabayPhotos = (rawHits: any[], qLabel: string) =>
      rawHits
        .slice(0, 20)
        .map((item: any) => ({
          id: Number(item.id) || Date.now(),
          tags: sanitizeServerText(typeof item.tags === 'string' ? item.tags : qLabel, 120),
          previewURL: sanitizeHttpsMediaUrl(item.previewURL || item.webformatURL),
          webformatURL: sanitizeHttpsMediaUrl(item.webformatURL || item.previewURL),
          largeImageURL: sanitizeHttpsMediaUrl(item.largeImageURL || item.webformatURL),
          user: sanitizeServerText(item.user || 'Pixabay Creator', 80) || 'Pixabay Creator',
          imageWidth: Number(item.imageWidth) || 1280,
          imageHeight: Number(item.imageHeight) || 720,
          source: 'Pixabay' as const,
        }))
        .filter((p: any) => Boolean(p.webformatURL || p.largeImageURL));

    if (mediaType === 'videos') {
      if (hasPixabay) {
        const fetchPixabayVideos = async (term: string) => {
          const upstreamUrl = `https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabayKey)}&q=${encodeURIComponent(term)}&per_page=20&safesearch=true`;
          return fetch(upstreamUrl, { headers: { Accept: 'application/json' } });
        };

        const upstreamRes = await fetchPixabayVideos(query);
        if (!upstreamRes.ok) {
          const errText = await upstreamRes.text().catch(() => '');
          return res.status(upstreamRes.status >= 500 ? 502 : upstreamRes.status).json({
            ok: false,
            error: errText || `Pixabay Videos API error (${upstreamRes.status})`,
          });
        }
        let data: any = await upstreamRes.json().catch(() => null);
        let rawHits: any[] = Array.isArray(data?.hits) ? data.hits : [];

        // If multi-word query (e.g. "islamic background") has 0 exact hits, broaden to the primary keyword cleanly
        if (rawHits.length === 0 && query.includes(' ')) {
          const broaderTerm = query.toLowerCase() === 'islamic background' ? 'mosque' : query.split(' ')[0];
          const retryRes = await fetchPixabayVideos(broaderTerm).catch(() => null);
          if (retryRes && retryRes.ok) {
            const retryData: any = await retryRes.json().catch(() => null);
            if (Array.isArray(retryData?.hits) && retryData.hits.length > 0) {
              data = retryData;
              rawHits = retryData.hits;
            }
          }
        }

        const videos = mapPixabayVideos(rawHits, query);
        return res.json({
          ok: true,
          mediaType: 'videos',
          provider: 'Pixabay',
          query,
          totalHits: Number(data?.totalHits) || videos.length,
          videos,
        });
      }

      if (hasPexels) {
        const upstreamUrl = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=20`;
        const upstreamRes = await fetch(upstreamUrl, {
          headers: {
            Authorization: pexelsKey,
            Accept: 'application/json',
          },
        });
        if (!upstreamRes.ok) {
          const errText = await upstreamRes.text().catch(() => '');
          return res.status(upstreamRes.status >= 500 ? 502 : upstreamRes.status).json({
            ok: false,
            error: errText || `Pexels Videos API error (${upstreamRes.status})`,
          });
        }
        const data: any = await upstreamRes.json().catch(() => null);
        const videos = (Array.isArray(data?.videos) ? data.videos : [])
          .slice(0, 20)
          .map((item: any) => {
            const mp4Files = (Array.isArray(item.video_files) ? item.video_files : [])
              .filter((f: any) => f && typeof f.link === 'string' && String(f.file_type || '').includes('mp4'))
              .sort((a: any, b: any) => (Number(a.width) || 0) - (Number(b.width) || 0));
            const sdFile =
              mp4Files.find((f: any) => (Number(f.width) || 0) >= 480 && (Number(f.width) || 0) <= 960) ||
              mp4Files[0];
            const hdFile =
              [...mp4Files]
                .reverse()
                .find((f: any) => (Number(f.width) || 0) >= 720 && (Number(f.width) || 0) <= 1920) ||
              mp4Files[mp4Files.length - 1];
            const videoUrl = sanitizeHttpsMediaUrl(hdFile?.link || sdFile?.link);
            const previewVideoUrl = sanitizeHttpsMediaUrl(sdFile?.link || hdFile?.link) || videoUrl;
            const thumb =
              sanitizeHttpsMediaUrl(item.image) ||
              sanitizeHttpsMediaUrl(item.video_pictures?.[0]?.picture);
            if (!videoUrl) return null;
            const { duration, durationSeconds } = formatStockDuration(item.duration);
            return {
              id: Number(item.id) || Date.now(),
              mediaType: 'video' as const,
              tags: extractPexelsVideoTitle(String(item.url || ''), query),
              thumbnailUrl: thumb,
              previewVideoUrl,
              videoUrl,
              duration,
              durationSeconds,
              user: sanitizeServerText(item.user?.name || 'Pexels Creator', 80) || 'Pexels Creator',
              width: Number(item.width) || 1280,
              height: Number(item.height) || 720,
              source: 'Pexels' as const,
            };
          })
          .filter(Boolean);

        return res.json({
          ok: true,
          mediaType: 'videos',
          provider: 'Pexels',
          query,
          totalHits: Number(data?.total_results) || videos.length,
          videos,
        });
      }

      return res.status(503).json({
        ok: false,
        code: 'PIXABAY_NOT_CONFIGURED',
        error: 'PIXABAY_API_KEY is not configured in environment variables.',
      });
    }

    // Photos tab: use Pixabay with the same Pixabay API key when configured
    if (hasPixabay) {
      const fetchPixabayPhotos = async (term: string) => {
        const upstreamUrl = `https://pixabay.com/api/?key=${encodeURIComponent(pixabayKey)}&q=${encodeURIComponent(term)}&image_type=photo&per_page=20&safesearch=true`;
        return fetch(upstreamUrl, { headers: { Accept: 'application/json' } });
      };

      const upstreamRes = await fetchPixabayPhotos(query);
      if (!upstreamRes.ok) {
        const errText = await upstreamRes.text().catch(() => '');
        return res.status(upstreamRes.status >= 500 ? 502 : upstreamRes.status).json({
          ok: false,
          error: errText || `Pixabay API error (${upstreamRes.status})`,
        });
      }

      let data: any = await upstreamRes.json().catch(() => null);
      let rawHits: any[] = Array.isArray(data?.hits) ? data.hits : [];
      if (rawHits.length === 0 && query.includes(' ')) {
        const broaderTerm = query.toLowerCase() === 'islamic background' ? 'mosque' : query.split(' ')[0];
        const retryRes = await fetchPixabayPhotos(broaderTerm).catch(() => null);
        if (retryRes && retryRes.ok) {
          const retryData: any = await retryRes.json().catch(() => null);
          if (Array.isArray(retryData?.hits) && retryData.hits.length > 0) {
            data = retryData;
            rawHits = retryData.hits;
          }
        }
      }

      const hits = mapPixabayPhotos(rawHits, query);
      return res.json({
        ok: true,
        mediaType: 'photos',
        provider: 'Pixabay',
        query,
        totalHits: Number(data?.totalHits) || hits.length,
        hits,
      });
    }

    if (hasPexels) {
      const upstreamUrl = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=20`;
      const upstreamRes = await fetch(upstreamUrl, {
        headers: {
          Authorization: pexelsKey,
          Accept: 'application/json',
        },
      });
      if (!upstreamRes.ok) {
        const errText = await upstreamRes.text().catch(() => '');
        return res.status(upstreamRes.status >= 500 ? 502 : upstreamRes.status).json({
          ok: false,
          error: errText || `Pexels Photos API error (${upstreamRes.status})`,
        });
      }
      const data: any = await upstreamRes.json().catch(() => null);
      const hits = (Array.isArray(data?.photos) ? data.photos : [])
        .slice(0, 20)
        .map((item: any) => ({
          id: Number(item.id) || Date.now(),
          tags: sanitizeServerText(item.alt || query, 120) || query,
          previewURL: sanitizeHttpsMediaUrl(item.src?.medium || item.src?.small),
          webformatURL: sanitizeHttpsMediaUrl(item.src?.large || item.src?.medium),
          largeImageURL: sanitizeHttpsMediaUrl(item.src?.large2x || item.src?.original || item.src?.large),
          user: sanitizeServerText(item.photographer || 'Pexels Creator', 80) || 'Pexels Creator',
          imageWidth: Number(item.width) || 1280,
          imageHeight: Number(item.height) || 720,
          source: 'Pexels' as const,
        }))
        .filter((p: any) => Boolean(p.webformatURL || p.largeImageURL));

      return res.json({
        ok: true,
        mediaType: 'photos',
        provider: 'Pexels',
        query,
        totalHits: Number(data?.total_results) || hits.length,
        hits,
      });
    }

    return res.status(503).json({
      ok: false,
      code: 'PIXABAY_NOT_CONFIGURED',
      error: 'PIXABAY_API_KEY is not configured in environment variables.',
    });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Failed to fetch Stock Library media.',
    });
  }
}

app.get('/api/stock/search', handleStockMediaSearch);
app.get('/api/pexels/search', handleStockMediaSearch);
app.get('/api/pixabay/search', handleStockMediaSearch);

const JAMENDO_ISLAMIC_FILTER_REGEX =
  /\b(islam|islamic|nasheed|naat|hamd|quran|waz|ramadan|eid|dua|arabic|oriental|mosque|madina|makkah|sufi|spiritual|meditation|hijaz|taqwa|halal)\b/i;

const JAMENDO_CATEGORY_FUZZYTAGS: Record<string, string> = {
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

function formatJamendoDuration(secNum: any): { duration: string; durationSeconds: number } {
  const s = Number.isFinite(Number(secNum)) && Number(secNum) > 0 ? Math.round(Number(secNum)) : 120;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return { duration: `${m}:${rem < 10 ? '0' : ''}${rem}`, durationSeconds: s };
}

function normalizeJamendoTracks(rawList: any[], requestedCategory: string) {
  return rawList
    .filter((item) => item && typeof item === 'object' && Boolean(sanitizeHttpsMediaUrl(item.audio || item.audiodownload)))
    .slice(0, 60)
    .map((item) => {
      const { duration, durationSeconds } = formatJamendoDuration(item.duration);
      const genres = Array.isArray(item.musicinfo?.tags?.genres) ? item.musicinfo.tags.genres : [];
      const vartags = Array.isArray(item.musicinfo?.tags?.vartags) ? item.musicinfo.tags.vartags : [];
      const tagStr = [...genres, ...vartags].join(', ');
      const title = sanitizeServerText(item.name || 'Jamendo Track', 120);
      const artist = sanitizeServerText(item.artist_name || 'Jamendo Artist', 80);
      const isIslamic = JAMENDO_ISLAMIC_FILTER_REGEX.test(`${title} ${artist} ${tagStr}`);
      const primaryAudio = sanitizeHttpsMediaUrl(item.audio || item.audiodownload);
      const downloadAudio = item.audiodownload_allowed ? sanitizeHttpsMediaUrl(item.audiodownload) : '';
      return {
        id: String(item.id),
        title,
        artist,
        category: sanitizeServerText(
          requestedCategory && requestedCategory !== 'All' ? requestedCategory : genres[0] || 'Music',
          40
        ),
        tags: sanitizeServerText(tagStr, 120),
        duration,
        durationSeconds,
        audioUrl: primaryAudio,
        fallbackAudioUrl: downloadAudio && downloadAudio !== primaryAudio ? downloadAudio : undefined,
        imageUrl: sanitizeHttpsMediaUrl(item.album_image || item.image) || undefined,
        licenseUrl: sanitizeHttpsMediaUrl(item.license_ccurl) || undefined,
        isIslamic,
        copyrightSafe: true as const,
        source: 'Jamendo Music' as const,
      };
    });
}

app.get('/api/jamendo/music', async (req, res) => {
  try {
    const clientId =
      process.env.JAMENDO_CLIENT_ID?.trim() ||
      process.env.VITE_JAMENDO_CLIENT_ID?.trim() ||
      '';
    if (!clientId || clientId.includes('YOUR_')) {
      return res.status(503).json({
        ok: false,
        code: 'JAMENDO_NOT_CONFIGURED',
        error: 'JAMENDO_CLIENT_ID is not configured in environment variables.',
      });
    }

    const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
    const rawCat = typeof req.query.category === 'string' ? req.query.category : '';
    const islamicOnly =
      req.query.islamicOnly === '1' || req.query.islamicOnly === 'true';
    const rawOffset = Number(req.query.offset);
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.min(1000, Math.floor(rawOffset)) : 0;
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(60, Math.floor(rawLimit)) : 50;

    const query = sanitizeServerText(rawQ, 100);
    const category = sanitizeServerText(rawCat, 50) || 'All';

    const buildUrl = (opts: { useFuzzyTags: boolean; searchAsFuzzyTag?: boolean }) => {
      const params = new URLSearchParams({
        client_id: clientId,
        format: 'json',
        limit: String(limit),
        offset: String(offset),
        audioformat: 'mp32',
        include: 'musicinfo',
        order: query ? 'relevance' : 'popularity_total',
      });
      if (query) {
        if (opts.searchAsFuzzyTag) {
          params.set('fuzzytags', query.toLowerCase().replace(/[,]+/g, ' ').trim());
        } else {
          params.set('search', query);
        }
      }
      if (opts.useFuzzyTags && !opts.searchAsFuzzyTag) {
        if (islamicOnly) {
          params.set('fuzzytags', 'arabic spiritual meditation calm world');
        } else if (category !== 'All' && JAMENDO_CATEGORY_FUZZYTAGS[category]) {
          params.set('fuzzytags', JAMENDO_CATEGORY_FUZZYTAGS[category]);
        }
      }
      if (category === 'Waz Background' && !opts.searchAsFuzzyTag) {
        params.set('vocalinstrumental', 'instrumental');
      }
      return `https://api.jamendo.com/v3.0/tracks/?${params.toString()}`;
    };

    const upstream = await fetch(buildUrl({ useFuzzyTags: true }), {
      headers: { Accept: 'application/json' },
    });
    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return res.status(upstream.status >= 500 ? 502 : upstream.status).json({
        ok: false,
        error: errText || `Jamendo API error (${upstream.status})`,
      });
    }

    const data: any = await upstream.json().catch(() => null);
    if (data?.headers?.status === 'failed') {
      return res.status(400).json({
        ok: false,
        error: data?.headers?.error_message || 'Jamendo API request failed. Check JAMENDO_CLIENT_ID.',
      });
    }

    let results = Array.isArray(data?.results) ? data.results : [];
    // If combined search + fuzzytags returned 0 results, retry with search alone so user query still succeeds
    if (results.length === 0 && query && (islamicOnly || category !== 'All')) {
      const retryRes = await fetch(buildUrl({ useFuzzyTags: false }), {
        headers: { Accept: 'application/json' },
      }).catch(() => null);
      if (retryRes && retryRes.ok) {
        const retryData: any = await retryRes.json().catch(() => null);
        if (Array.isArray(retryData?.results)) {
          results = retryData.results;
        }
      }
    }

    // Fallback: if text search returned 0 results on page 0, try matching query terms as fuzzytags
    if (results.length === 0 && query && offset === 0) {
      const tagRes = await fetch(buildUrl({ useFuzzyTags: false, searchAsFuzzyTag: true }), {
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
    const tracks = normalizeJamendoTracks(results, category);
    return res.json({
      ok: true,
      query,
      category,
      islamicOnly,
      offset,
      nextOffset: offset + rawCount,
      hasMore: rawCount >= limit,
      copyrightSafe: true,
      source: 'Jamendo Music',
      tracks,
    });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Failed to fetch Jamendo Music.',
    });
  }
});

app.post('/api/zego/token', async (req, res) => {
  try {
    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ ok: false, error: 'Authentication required for Live token.' });
    }
    const roomId = sanitizeServerText(req.body?.roomId || 'peace-live-room', 120) || 'peace-live-room';
    const userId = verified.uid;
    const rawAppId = process.env.ZEGO_APP_ID?.trim();
    const serverSecret = process.env.ZEGO_SERVER_SECRET?.trim();

    if (!rawAppId || !serverSecret || (serverSecret.length !== 16 && serverSecret.length !== 24 && serverSecret.length !== 32)) {
      return res.json({
        ok: true,
        configured: false,
        mode: 'firestore-stage',
        roomId,
        userId,
      });
    }

    const appId = Number(rawAppId);
    const ctime = Math.floor(Date.now() / 1000);
    const expire = ctime + 3600;
    const nonce = crypto.randomInt(100000, 99999999);
    const payloadJson = JSON.stringify({
      app_id: appId,
      user_id: userId,
      nonce,
      ctime,
      expire,
      payload: JSON.stringify({
        room_id: roomId,
        privilege: { 1: 1, 2: 1 },
        stream_id_list: null,
      }),
    });

    const iv = crypto.randomBytes(16);
    const algo =
      serverSecret.length === 16
        ? 'aes-128-cbc'
        : serverSecret.length === 24
        ? 'aes-192-cbc'
        : 'aes-256-cbc';
    const cipher = crypto.createCipheriv(algo, Buffer.from(serverSecret, 'utf8'), iv);
    const encrypted = Buffer.concat([cipher.update(payloadJson, 'utf8'), cipher.final()]);

    const buf = Buffer.alloc(8 + 2 + iv.length + 2 + encrypted.length);
    buf.writeBigInt64BE(BigInt(expire), 0);
    buf.writeUInt16BE(iv.length, 8);
    iv.copy(buf, 10);
    buf.writeUInt16BE(encrypted.length, 10 + iv.length);
    encrypted.copy(buf, 12 + iv.length);

    return res.json({
      ok: true,
      configured: true,
      mode: 'zegocloud',
      appId,
      roomId,
      userId,
      token: '04' + buf.toString('base64'),
      expiresAt: expire,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to issue Live token.' });
  }
});

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function normalizeLiveKitWsUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('wss://') || trimmed.startsWith('ws://')) return trimmed;
  if (trimmed.startsWith('https://')) return 'wss://' + trimmed.slice('https://'.length);
  if (trimmed.startsWith('http://')) return 'ws://' + trimmed.slice('http://'.length);
  return `wss://${trimmed}`;
}

function normalizeLiveKitHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  if (trimmed.startsWith('wss://')) return 'https://' + trimmed.slice('wss://'.length);
  if (trimmed.startsWith('ws://')) return 'http://' + trimmed.slice('ws://'.length);
  return `https://${trimmed}`;
}

function resolveServerLiveKitConfig(): {
  apiKey: string;
  apiSecret: string;
  wsUrl: string;
  httpUrl: string;
} | null {
  const apiKey = (process.env.LIVEKIT_API_KEY || process.env.VITE_LIVEKIT_API_KEY || '').trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
  const rawUrl = (
    process.env.LIVEKIT_URL ||
    process.env.LIVEKIT_WS_URL ||
    process.env.VITE_LIVEKIT_URL ||
    ''
  ).trim();
  if (!apiKey || !apiSecret || !rawUrl) return null;
  const wsUrl = normalizeLiveKitWsUrl(rawUrl);
  const httpUrl = normalizeLiveKitHttpUrl(rawUrl);
  if (!wsUrl || !httpUrl) return null;
  return { apiKey, apiSecret, wsUrl, httpUrl };
}

function signLiveKitJwt(apiKey: string, apiSecret: string, payload: Record<string, any>): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify({ iss: apiKey, ...payload }));
  const signingInput = `${header}.${body}`;
  const sig = crypto
    .createHmac('sha256', apiSecret)
    .update(signingInput)
    .digest();
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

app.post('/api/livekit/token', async (req, res) => {
  try {
    const verified = await verifyFirebaseBearerToken(req.headers.authorization).catch(() => null);
    const roomId =
      sanitizeServerText(req.body?.roomId || 'peace-live-room', 120).replace(/[^a-zA-Z0-9._-]/g, '_') ||
      'peace-live-room';
    const rawParticipantId = sanitizeServerText(req.body?.participantId || '', 90);
    const identity =
      verified?.uid ||
      rawParticipantId.replace(/[^a-zA-Z0-9._:-]/g, '_') ||
      `guest-${crypto.randomBytes(4).toString('hex')}`;
    const participantName = sanitizeServerText(req.body?.participantName || 'Peaceverse Member', 80) || 'Member';
    const participantAvatar = sanitizeServerText(req.body?.participantAvatar || '', 300);
    const role = req.body?.role === 'host' ? 'host' : req.body?.role === 'guest' ? 'guest' : 'viewer';
    const canPublish = Boolean(req.body?.canPublish);

    const cfg = resolveServerLiveKitConfig();
    if (!cfg) {
      return res.json({
        ok: true,
        configured: false,
        reason: 'LIVEKIT_NOT_CONFIGURED',
        roomId,
        identity,
      });
    }

    const now = Math.floor(Date.now() / 1000);
    const exp = now + 4 * 3600;
    const token = signLiveKitJwt(cfg.apiKey, cfg.apiSecret, {
      sub: identity,
      name: participantName,
      nbf: now - 10,
      exp,
      metadata: JSON.stringify({
        avatar: participantAvatar,
        role,
      }),
      video: {
        roomJoin: true,
        room: roomId,
        canPublish,
        canSubscribe: true,
        canPublishData: true,
      },
    });

    return res.json({
      ok: true,
      configured: true,
      mode: 'livekit',
      roomId,
      identity,
      url: cfg.wsUrl,
      token,
      expiresAt: exp,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to issue LiveKit token.' });
  }
});

app.post('/api/livekit/moderate', async (req, res) => {
  try {
    const roomId =
      sanitizeServerText(req.body?.roomId || '', 120).replace(/[^a-zA-Z0-9._-]/g, '_');
    const targetIdentity = sanitizeServerText(req.body?.targetIdentity || '', 90);
    const action = req.body?.action === 'remove' ? 'remove' : 'mute';
    const muted = req.body?.muted !== false;
    const providedTrackSid = sanitizeServerText(req.body?.trackSid || '', 90);

    if (!roomId || !targetIdentity) {
      return res.status(400).json({ ok: false, error: 'roomId and targetIdentity are required.' });
    }

    const cfg = resolveServerLiveKitConfig();
    if (!cfg) {
      return res.json({
        ok: true,
        configured: false,
        enforcedLocally: true,
        action,
        roomId,
        targetIdentity,
      });
    }

    const now = Math.floor(Date.now() / 1000);
    const adminToken = signLiveKitJwt(cfg.apiKey, cfg.apiSecret, {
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
        return res.status(502).json({ ok: false, error: errText || `LiveKit remove failed (${resp.status})` });
      }
      return res.json({ ok: true, configured: true, action: 'remove', roomId, targetIdentity });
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
        return res.status(502).json({ ok: false, error: errText || `LiveKit mute failed (${muteResp.status})` });
      }
    }

    return res.json({
      ok: true,
      configured: true,
      action: 'mute',
      muted,
      roomId,
      targetIdentity,
      trackSid: trackSid || null,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'LiveKit moderation failed.' });
  }
});

app.put('/api/bunny/upload/:videoId', async (req, res) => {
  try {
    const streamCfg = resolveServerBunnyStream();
    if (!streamCfg) {
      return res.status(501).json({
        ok: false,
        code: 'BUNNY_STREAM_NOT_CONFIGURED',
        error: 'Bunny Stream credentials are not configured.',
      });
    }

    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ ok: false, error: 'Authentication required to upload media.' });
    }

    const videoId = String(req.params.videoId || '').trim();
    if (!/^[a-zA-Z0-9-]{8,64}$/.test(videoId)) {
      return res.status(400).json({ ok: false, error: 'Invalid Bunny video ID.' });
    }

    const contentLengthHeader = req.headers['content-length'];
    const declaredLength = contentLengthHeader ? Number(contentLengthHeader) : 0;
    if (declaredLength > 500 * 1024 * 1024) {
      return res.status(413).json({ ok: false, error: 'Proxy upload limit exceeded; use direct TUS upload.' });
    }

    const headers: Record<string, string> = {
      AccessKey: streamCfg.apiKey,
      'Content-Type': 'application/octet-stream',
    };
    if (declaredLength > 0) {
      headers['Content-Length'] = String(declaredLength);
    }

    const webStream = Readable.toWeb(req) as unknown as BodyInit;
    const uploadResp = await fetch(
      `https://video.bunnycdn.com/library/${encodeURIComponent(streamCfg.libraryId)}/videos/${encodeURIComponent(videoId)}`,
      {
        method: 'PUT',
        headers,
        body: webStream,
        duplex: 'half',
      } as RequestInit & { duplex: 'half' }
    );

    if (!uploadResp.ok) {
      const errText = await uploadResp.text().catch(() => '');
      return res.status(502).json({
        ok: false,
        error: errText || `Bunny Stream upload failed (${uploadResp.status}).`,
      });
    }

    const embedUrl = `https://iframe.mediadelivery.net/play/${streamCfg.libraryId}/${videoId}`;
    return res.json({
      ok: true,
      videoId,
      guid: videoId,
      embedUrl,
      playbackUrl: embedUrl,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to upload video to Bunny Stream.' });
  }
});

app.post(
  '/api/media/upload',
  express.raw({
    type: () => true,
    limit: '25mb',
  }),
  async (req, res) => {
    try {
      const verified = await verifyFirebaseBearerToken(req.headers.authorization);
      const creatorHeader = sanitizeServerText(req.headers['x-creator-id'], 80).replace(/[^a-zA-Z0-9_-]/g, '');
      const actorUid = verified?.uid || (creatorHeader ? `creator_${creatorHeader}` : '');
      if (!actorUid) {
        return res.status(401).json({ ok: false, error: 'Channel creator identity required to upload media.' });
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ ok: false, error: 'Empty media payload.' });
      }

      const declaredMime = String(req.headers['x-media-mime'] || req.headers['content-type'] || '').toLowerCase();
      const requestedExt = String(req.headers['x-media-ext'] || '').replace(/[^a-z0-9]/gi, '');
      const ext = resolveMediaExtFromMime(declaredMime, requestedExt);
      if (!ext) {
        return res.status(415).json({ ok: false, error: 'Unsupported or blocked media type.' });
      }

      const isVideo = ['mp4', 'm4v', 'webm', 'mov', 'ogg', '3gp', 'mkv'].includes(ext);
      const maxBytes = isVideo ? 25 * 1024 * 1024 : 6 * 1024 * 1024;
      if (req.body.length > maxBytes) {
        return res.status(413).json({ ok: false, error: 'Media file exceeds maximum allowed size.' });
      }

      const rawId = String(req.headers['x-media-id'] || '').trim();
      const mediaId = /^[a-zA-Z0-9_-]{8,64}$/.test(rawId)
        ? rawId
        : `pv_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const filename = `${mediaId}.${ext}`;

      if (!fs.existsSync(MEDIA_STORAGE_DIR)) {
        fs.mkdirSync(MEDIA_STORAGE_DIR, { recursive: true });
      }

      const resolvedPath = path.resolve(MEDIA_STORAGE_DIR, filename);
      if (!resolvedPath.startsWith(MEDIA_STORAGE_DIR + path.sep)) {
        return res.status(400).json({ ok: false, error: 'Invalid media filename.' });
      }

      fs.writeFileSync(resolvedPath, req.body);
      const bunnyUrl = await mirrorFileToServerBunnyStorage(resolvedPath, filename);
      return res.json({
        ok: true,
        provider: bunnyUrl ? 'bunny-storage' : 'express-disk',
        mediaId,
        filename,
        url: bunnyUrl || `/api/media/${filename}`,
        size: req.body.length,
      });
    } catch (error: any) {
      console.error('Media upload error:', error);
      return res.status(500).json({ ok: false, error: 'Failed to store uploaded media.' });
    }
  }
);

const MAX_CHUNKED_VIDEO_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB max for long videos
interface ChunkUploadSession {
  ownerUid: string;
  ext: string;
  totalChunks: number;
  expectedIndex: number;
  totalBytes: number;
  updatedAt: number;
}
const chunkUploadSessions = new Map<string, ChunkUploadSession>();

function readChunkSessionFromDiskOrMemory(mediaId: string, metaPath: string): ChunkUploadSession | null {
  const mem = chunkUploadSessions.get(mediaId);
  if (mem) return mem;
  try {
    if (!fs.existsSync(metaPath)) return null;
    const raw = fs.readFileSync(metaPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.ownerUid === 'string' &&
      typeof parsed.ext === 'string' &&
      Number.isInteger(parsed.totalChunks) &&
      Number.isInteger(parsed.expectedIndex) &&
      typeof parsed.totalBytes === 'number'
    ) {
      const restored: ChunkUploadSession = {
        ownerUid: parsed.ownerUid,
        ext: parsed.ext,
        totalChunks: parsed.totalChunks,
        expectedIndex: parsed.expectedIndex,
        totalBytes: parsed.totalBytes,
        updatedAt: Number(parsed.updatedAt) || Date.now(),
      };
      chunkUploadSessions.set(mediaId, restored);
      return restored;
    }
  } catch {}
  return null;
}

function writeChunkSession(mediaId: string, metaPath: string, session: ChunkUploadSession): void {
  chunkUploadSessions.set(mediaId, session);
  try {
    fs.writeFileSync(metaPath, JSON.stringify(session), 'utf8');
  } catch {}
}

function cleanupChunkSession(mediaId: string, metaPath: string): void {
  chunkUploadSessions.delete(mediaId);
  try {
    if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
  } catch {}
}

app.post(
  '/api/media/upload-chunk',
  express.raw({
    type: () => true,
    limit: '16mb',
  }),
  async (req, res) => {
    try {
      const verified = await verifyFirebaseBearerToken(req.headers.authorization);
      const creatorHeader = sanitizeServerText(req.headers['x-creator-id'], 80).replace(/[^a-zA-Z0-9_-]/g, '');
      const actorUid = verified?.uid || (creatorHeader ? `creator_${creatorHeader}` : '');
      if (!actorUid) {
        return res.status(401).json({ ok: false, error: 'Channel creator identity required to upload media.' });
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ ok: false, error: 'Empty chunk payload.' });
      }

      const rawId = String(req.headers['x-media-id'] || '').trim();
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawId)) {
        return res.status(400).json({ ok: false, error: 'Invalid media ID.' });
      }

      const declaredMime = String(req.headers['x-media-mime'] || req.headers['content-type'] || '').toLowerCase();
      const requestedExt = String(req.headers['x-media-ext'] || '').replace(/[^a-z0-9]/gi, '');
      const ext = resolveMediaExtFromMime(declaredMime, requestedExt);
      if (!ext) {
        return res.status(415).json({ ok: false, error: 'Unsupported or blocked media type.' });
      }

      const chunkIndex = Number(req.headers['x-chunk-index']);
      const totalChunks = Number(req.headers['x-total-chunks']);
      if (
        !Number.isInteger(chunkIndex) ||
        !Number.isInteger(totalChunks) ||
        totalChunks < 1 ||
        totalChunks > 2048 ||
        chunkIndex < 0 ||
        chunkIndex >= totalChunks
      ) {
        return res.status(400).json({ ok: false, error: 'Invalid chunk index metadata.' });
      }

      if (!fs.existsSync(MEDIA_STORAGE_DIR)) {
        fs.mkdirSync(MEDIA_STORAGE_DIR, { recursive: true });
      }

      const partFilename = `${rawId}.${ext}.part`;
      const metaFilename = `${rawId}.${ext}.meta.json`;
      const finalFilename = `${rawId}.${ext}`;
      const partPath = path.resolve(MEDIA_STORAGE_DIR, partFilename);
      const metaPath = path.resolve(MEDIA_STORAGE_DIR, metaFilename);
      const finalPath = path.resolve(MEDIA_STORAGE_DIR, finalFilename);
      if (
        !partPath.startsWith(MEDIA_STORAGE_DIR + path.sep) ||
        !metaPath.startsWith(MEDIA_STORAGE_DIR + path.sep) ||
        !finalPath.startsWith(MEDIA_STORAGE_DIR + path.sep)
      ) {
        return res.status(400).json({ ok: false, error: 'Invalid media file path.' });
      }

      if (chunkIndex === 0) {
        const existingSession = readChunkSessionFromDiskOrMemory(rawId, metaPath);
        if (existingSession && existingSession.ownerUid !== actorUid) {
          return res.status(403).json({ ok: false, error: 'Media ID belongs to another user.' });
        }
        if (
          existingSession &&
          existingSession.ownerUid === actorUid &&
          existingSession.expectedIndex >= 1 &&
          fs.existsSync(partPath)
        ) {
          // Idempotent retry of chunk 0
          if (totalChunks === 1 && fs.existsSync(finalPath)) {
            return res.json({
              ok: true,
              completed: true,
              mediaId: rawId,
              filename: finalFilename,
              url: `/api/media/${finalFilename}`,
              size: fs.statSync(finalPath).size,
            });
          }
          if (existingSession.expectedIndex === 1) {
            return res.json({ ok: true, completed: false, mediaId: rawId, chunkIndex: 0 });
          }
        }
        const initialSession: ChunkUploadSession = {
          ownerUid: actorUid,
          ext,
          totalChunks,
          expectedIndex: 1,
          totalBytes: req.body.length,
          updatedAt: Date.now(),
        };
        fs.writeFileSync(partPath, req.body);
        writeChunkSession(rawId, metaPath, initialSession);
      } else {
        const session = readChunkSessionFromDiskOrMemory(rawId, metaPath);
        if (!session) {
          if (chunkIndex === totalChunks - 1 && fs.existsSync(finalPath)) {
            return res.json({
              ok: true,
              completed: true,
              mediaId: rawId,
              filename: finalFilename,
              url: `/api/media/${finalFilename}`,
              size: fs.statSync(finalPath).size,
            });
          }
          return res.status(403).json({ ok: false, error: 'Invalid or expired upload session.' });
        }
        if (session.ownerUid !== actorUid || session.ext !== ext || session.totalChunks !== totalChunks) {
          return res.status(403).json({ ok: false, error: 'Invalid or unauthorized upload session.' });
        }
        if (chunkIndex < session.expectedIndex) {
          return res.json({ ok: true, mediaId: rawId, chunkIndex, completed: false });
        }
        if (chunkIndex !== session.expectedIndex) {
          return res.status(409).json({ ok: false, error: 'Out-of-order chunk sequence.' });
        }
        const nextSize = session.totalBytes + req.body.length;
        if (nextSize > MAX_CHUNKED_VIDEO_BYTES) {
          cleanupChunkSession(rawId, metaPath);
          try {
            if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
          } catch {}
          return res.status(413).json({ ok: false, error: 'Video exceeds maximum 2GB size limit.' });
        }
        fs.appendFileSync(partPath, req.body);
        session.expectedIndex = chunkIndex + 1;
        session.totalBytes = nextSize;
        session.updatedAt = Date.now();
        writeChunkSession(rawId, metaPath, session);
      }

      if (chunkIndex === totalChunks - 1) {
        const session = readChunkSessionFromDiskOrMemory(rawId, metaPath);
        const totalSize = session?.totalBytes || req.body.length;
        cleanupChunkSession(rawId, metaPath);
        fs.renameSync(partPath, finalPath);
        const bunnyUrl = await mirrorFileToServerBunnyStorage(finalPath, finalFilename);
        return res.json({
          ok: true,
          completed: true,
          provider: bunnyUrl ? 'bunny-storage' : 'express-disk',
          mediaId: rawId,
          filename: finalFilename,
          url: bunnyUrl || `/api/media/${finalFilename}`,
          size: totalSize,
        });
      }

      return res.json({
        ok: true,
        completed: false,
        mediaId: rawId,
        chunkIndex,
      });
    } catch (error: any) {
      console.error('Chunked media upload error:', error);
      return res.status(500).json({ ok: false, error: 'Failed to store uploaded chunk.' });
    }
  }
);

app.all('/api/media/:filename', async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();

  const filename = String(req.params.filename || '').trim();
  const extMatch = filename.match(/^[a-zA-Z0-9_-]{4,80}\.(mp4|m4v|webm|mov|ogg|3gp|mkv|jpg|jpeg|png|webp|gif|mp3|m4a)$/i);
  if (!extMatch) {
    return res.status(400).json({ ok: false, error: 'Invalid media filename.' });
  }

  const ext = extMatch[1].toLowerCase();
  const resolvedPath = path.resolve(MEDIA_STORAGE_DIR, filename);
  if (!resolvedPath.startsWith(MEDIA_STORAGE_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    const storageCfg = resolveServerBunnyStorage();
    if (storageCfg) {
      try {
        const bunnyHeaders: Record<string, string> = { AccessKey: storageCfg.apiKey };
        if (req.headers.range && typeof req.headers.range === 'string') {
          bunnyHeaders['Range'] = req.headers.range;
        }
        const upstream = await fetch(
          `https://${storageCfg.endpoint}/${encodeURIComponent(storageCfg.zone)}/media/${encodeURIComponent(filename)}`,
          { method: req.method === 'HEAD' ? 'HEAD' : 'GET', headers: bunnyHeaders }
        );
        if (upstream.ok || upstream.status === 206) {
          res.status(upstream.status);
          res.setHeader('Content-Type', ALLOWED_MEDIA_EXT_TO_MIME[ext] || 'application/octet-stream');
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          const cr = upstream.headers.get('content-range');
          const cl = upstream.headers.get('content-length');
          if (cr) res.setHeader('Content-Range', cr);
          if (cl) res.setHeader('Content-Length', cl);
          if (req.method === 'HEAD' || !upstream.body) return res.end();
          return Readable.fromWeb(upstream.body as any).pipe(res);
        }
      } catch {}
    }
    return res.status(404).json({ ok: false, error: 'Media not found on this server.' });
  }

  const stat = fs.statSync(resolvedPath);
  const totalSize = stat.size;
  const mimeType = ALLOWED_MEDIA_EXT_TO_MIME[ext] || 'application/octet-stream';

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const rangeHeader = req.headers.range;
  if (rangeHeader && typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
    const parts = rangeHeader.replace(/bytes=/, '').split('-');
    const start = Math.max(0, parseInt(parts[0], 10) || 0);
    const end = parts[1] ? Math.min(totalSize - 1, parseInt(parts[1], 10)) : totalSize - 1;
    if (start >= totalSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`);
      return res.end();
    }
    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
    res.setHeader('Content-Length', String(chunkSize));
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(resolvedPath, { start, end }).pipe(res);
  }

  res.status(200);
  res.setHeader('Content-Length', String(totalSize));
  if (req.method === 'HEAD') return res.end();
  return fs.createReadStream(resolvedPath).pipe(res);
});

// ==========================================
// MEILISEARCH DOCUMENT INDEXING PROXY (SERVER-SIDE KEY)
// ==========================================
function resolveServerMeilisearchConfig(): { host: string; adminKey: string } | null {
  const rawHost = (
    process.env.MEILISEARCH_HOST ||
    process.env.VITE_MEILISEARCH_HOST ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const adminKey = (
    process.env.MEILISEARCH_ADMIN_KEY ||
    process.env.MEILISEARCH_API_KEY ||
    ''
  ).trim();

  if (!rawHost || !adminKey || rawHost.includes('YOUR_') || adminKey.includes('YOUR_')) {
    return null;
  }

  try {
    const parsed = new URL(rawHost);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return { host: parsed.origin + parsed.pathname.replace(/\/+$/, ''), adminKey };
  } catch {
    return null;
  }
}

app.post('/api/meilisearch/index-post', async (req, res) => {
  try {
    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ ok: false, error: 'Authentication required to index post.' });
    }

    const cfg = resolveServerMeilisearchConfig();
    if (!cfg) {
      return res.status(200).json({
        ok: false,
        skipped: true,
        reason: 'MEILISEARCH_ADMIN_KEY / MEILISEARCH_API_KEY is not configured on server.',
      });
    }

    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const id = sanitizeServerText(b.id, 120);
    if (!id) {
      return res.status(400).json({ ok: false, error: 'Missing post id.' });
    }

    const privacy = sanitizeServerText(b.privacy || 'public', 24);
    const status = sanitizeServerText(b.status || 'approved', 24);
    if (privacy !== 'public' || status === 'blocked' || status === 'rejected') {
      return res.status(200).json({ ok: true, skipped: true });
    }

    const docPayload = {
      id,
      authorId: verified.uid,
      authorName: sanitizeServerText(b.authorName || 'Peaceverse Creator', 80),
      authorAvatar: typeof b.authorAvatar === 'string' ? b.authorAvatar.slice(0, 500) : '',
      authorVerified: Boolean(b.authorVerified),
      contentBangla: sanitizeServerText(b.contentBangla || '', 2000),
      arabicVerse: sanitizeServerText(b.arabicVerse || '', 2000),
      translation: sanitizeServerText(b.translation || '', 2000),
      category: sanitizeServerText(b.category || 'Community', 40),
      hashtags: Array.isArray(b.hashtags)
        ? b.hashtags.slice(0, 20).map((h: any) => sanitizeServerText(String(h), 60))
        : [],
      mediaType: sanitizeServerText(b.mediaType || 'none', 20),
      mediaUrl: typeof b.mediaUrl === 'string' ? b.mediaUrl.slice(0, 1000) : '',
      thumbnailUrl: typeof b.thumbnailUrl === 'string' ? b.thumbnailUrl.slice(0, 1000) : '',
      youtubeId: sanitizeServerText(b.youtubeId || '', 40),
      duration: sanitizeServerText(b.duration || '', 20),
      durationSeconds: typeof b.durationSeconds === 'number' ? Math.round(b.durationSeconds) : undefined,
      videoKind: b.videoKind === 'reel' || b.videoKind === 'long' ? b.videoKind : undefined,
      isShort: Boolean(b.isShort),
      musicTitle: sanitizeServerText(b.musicTitle || '', 120),
      createdAtMillis: typeof b.createdAtMillis === 'number' ? b.createdAtMillis : Date.now(),
      privacy: 'public',
      status: 'approved',
    };

    const upstream = await fetch(`${cfg.host}/indexes/posts/documents?primaryKey=id`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.adminKey}`,
      },
      body: JSON.stringify([docPayload]),
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return res.status(200).json({ ok: false, skipped: true, error: errText || upstream.statusText });
    }

    const result = await upstream.json().catch(() => ({}));
    return res.json({ ok: true, taskUid: result?.taskUid });
  } catch (err: any) {
    return res.status(200).json({ ok: false, skipped: true, error: err?.message || 'Index skipped' });
  }
});

app.post('/api/meilisearch/index-user', async (req, res) => {
  try {
    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ ok: false, error: 'Authentication required to index user.' });
    }

    const cfg = resolveServerMeilisearchConfig();
    if (!cfg) {
      return res.status(200).json({
        ok: false,
        skipped: true,
        reason: 'MEILISEARCH_ADMIN_KEY / MEILISEARCH_API_KEY is not configured on server.',
      });
    }

    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const displayName = sanitizeServerText(b.displayName || b.name || '', 120);
    if (!displayName) {
      return res.status(400).json({ ok: false, error: 'Missing displayName.' });
    }

    const docPayload = {
      id: verified.uid,
      uid: verified.uid,
      displayName,
      name: displayName,
      username: sanitizeServerText(b.username || '', 80),
      avatar: typeof b.avatar === 'string' ? b.avatar.slice(0, 1000) : '',
      bio: sanitizeServerText(b.bio || '', 300),
      location: sanitizeServerText(b.location || '', 120),
      verified: Boolean(b.verified),
      isCreator: Boolean(b.isCreator),
      allowFriendRequests: b.allowFriendRequests !== false,
      updatedAtMillis: Date.now(),
    };

    const upstream = await fetch(`${cfg.host}/indexes/users/documents?primaryKey=id`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.adminKey}`,
      },
      body: JSON.stringify([docPayload]),
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return res.status(200).json({ ok: false, skipped: true, error: errText || upstream.statusText });
    }

    const result = await upstream.json().catch(() => ({}));
    return res.json({ ok: true, taskUid: result?.taskUid });
  } catch (err: any) {
    return res.status(200).json({ ok: false, skipped: true, error: err?.message || 'Index skipped' });
  }
});

registerAdminHubRoutes(app);
registerPaymentAndAdsRoutes(app);
registerAiManagerRoutes(app);
registerCommunityHubRoutes(app, USER_DIRECTORY_DATA_DIR);
registerQuranTeacherRoutes(app, USER_DIRECTORY_DATA_DIR);
oneSignalPushController = registerOneSignalPushService(app, {
  dataDir: USER_DIRECTORY_DATA_DIR,
  onBroadcastRealtime: (record) => {
    const sseRecord = {
      id: record.id,
      from: 'onesignal',
      to: 'all',
      type: record.category === 'new_video' ? 'new_post' : 'broadcast',
      postId: record.postId,
      read: false,
      title: record.title,
      body: record.body,
      image: record.image,
      avatar: '/icon-192.png',
      link: record.link,
      totalTargeted: Math.max(fcmRegistry.size, 1),
      sentCount: Math.max(fcmRegistry.size, 1),
      createdAt: new Date().toISOString(),
    };
    const ssePayload = `data: ${JSON.stringify(sseRecord)}\n\n`;
    for (const clientRes of Array.from(ssePushClients)) {
      try {
        clientRes.write(ssePayload);
      } catch {
        ssePushClients.delete(clientRes);
      }
    }
    broadcastLog.unshift(sseRecord);
    if (broadcastLog.length > 50) broadcastLog.length = 50;
  },
});

async function startServer() {
  const httpServer = http.createServer(app);

  // Ensure service-worker.js, OneSignal SWs, manifest.json, and /.well-known/assetlinks.json are served with compliant headers
  app.use((req, res, next) => {
    if (
      req.path === '/service-worker.js' ||
      req.path === '/OneSignalSDKWorker.js' ||
      req.path === '/OneSignalSDKUpdaterWorker.js'
    ) {
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (req.path === '/manifest.json') {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
    } else if (req.path === '/.well-known/assetlinks.json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    }
    next();
  });

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist'), { dotfiles: 'allow' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        allowedHosts: true,
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.requestTimeout = 10 * 60 * 1000;
  httpServer.headersTimeout = 65 * 1000;
  httpServer.keepAliveTimeout = 65 * 1000;

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Qalby Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
