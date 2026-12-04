import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { getDailyAyatForDate } from '../src/data/dailyAyats';
import { getResolvedAdminServiceSecrets, verifyAdminSessionToken } from './adminHub';

export const ONESIGNAL_APP_ID =
  process.env.ONESIGNAL_APP_ID?.trim() || 'd7171105-cf96-46f8-89a7-f694833f1b97';

type PrayerName = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

interface DhakaScheduleCache {
  dhakaDate: string;
  times: Record<PrayerName, string>;
  source: 'aladhan' | 'calculated';
}

interface OneSignalStateFile {
  lastPrayerSentKeys: Record<string, string>;
  lastDailyAyatDate: string;
  notifiedVideoIds: string[];
  totalDispatched: number;
  recentLogs: Array<{
    id: string;
    category: 'prayer_5min' | 'daily_ayat_7am' | 'new_video' | 'admin_broadcast';
    title: string;
    message: string;
    sentAt: string;
    oneSignalId?: string;
    deliveredVia: 'onesignal_and_realtime' | 'realtime_fallback';
  }>;
}

export interface OneSignalDispatchPayload {
  category: 'prayer_5min' | 'daily_ayat_7am' | 'new_video' | 'admin_broadcast';
  title: string;
  message: string;
  url?: string;
  imageUrl?: string;
  postId?: string;
  tagKey?: string;
}

export interface OneSignalServerDeps {
  dataDir: string;
  onBroadcastRealtime?: (record: {
    id: string;
    title: string;
    body: string;
    link: string;
    image?: string;
    postId?: string;
    category: string;
  }) => Promise<void> | void;
}

function sanitizeStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u0000-\u001F\u007F<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeSafeUrl(val: unknown): string {
  if (typeof val !== 'string') return '/';
  const clean = val.trim();
  if (!clean) return '/';
  if (clean.startsWith('/') && !clean.startsWith('//')) return clean.slice(0, 300);
  if (/^https?:\/\//i.test(clean)) return clean.slice(0, 500);
  return '/';
}

function getDhakaNowParts(): { dateStr: string; hhmm: string; hour: number; minute: number } {
  const now = new Date();
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const dateStr = dateFmt.format(now);
  const rawTime = timeFmt.format(now);
  const [hhStr, mmStr] = rawTime.split(':');
  const hour = Math.min(23, Math.max(0, Number(hhStr) || 0));
  const minute = Math.min(59, Math.max(0, Number(mmStr) || 0));
  return {
    dateStr,
    hhmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    hour,
    minute,
  };
}

export function subtractMinutesHHMM(hhmm: string, minsToSubtract: number): string {
  const clean = String(hhmm || '').split(' ')[0].trim();
  const [hStr, mStr] = clean.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '';
  let total = h * 60 + m - minsToSubtract;
  while (total < 0) total += 1440;
  total %= 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function formatHHMM12h(hhmm: string): string {
  const clean = String(hhmm || '').split(' ')[0].trim();
  const [hStr, mStr] = clean.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return clean;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function calculateDhakaFallbackTimes(dateStr: string): Record<PrayerName, string> {
  const dt = new Date(`${dateStr}T06:00:00+06:00`);
  const start = new Date(dt.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((dt.getTime() - start.getTime()) / 86400000);

  const deg2rad = (d: number) => (d * Math.PI) / 180;
  const rad2deg = (r: number) => (r * 180) / Math.PI;
  const lat = 23.8103;
  const lng = 90.4125;
  const tz = 6;

  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const solarNoonMin = 720 - 4 * lng - eqTime + tz * 60;
  const hourAngleForZenith = (zenithDeg: number) => {
    const cosH =
      (Math.cos(deg2rad(zenithDeg)) - Math.sin(deg2rad(lat)) * Math.sin(decl)) /
      (Math.cos(deg2rad(lat)) * Math.cos(decl));
    const clamped = Math.max(-0.999, Math.min(0.999, cosH));
    return rad2deg(Math.acos(clamped)) * 4;
  };

  const toHHMM = (mins: number) => {
    let m = Math.round(mins) % 1440;
    if (m < 0) m += 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };

  const fajrHa = hourAngleForZenith(108);
  const sunsetHa = hourAngleForZenith(90.833);
  const ishaHa = hourAngleForZenith(108);

  const noonAbsLatDiff = Math.abs(deg2rad(lat) - decl);
  const asrCot = 2 + Math.tan(noonAbsLatDiff); // Hanafi school=1
  const asrAltRad = Math.atan(1 / asrCot);
  const cosAsr =
    (Math.sin(asrAltRad) - Math.sin(deg2rad(lat)) * Math.sin(decl)) /
    (Math.cos(deg2rad(lat)) * Math.cos(decl));
  const asrHa = rad2deg(Math.acos(Math.max(-0.999, Math.min(0.999, cosAsr)))) * 4;

  return {
    Fajr: toHHMM(solarNoonMin - fajrHa),
    Dhuhr: toHHMM(solarNoonMin + 2),
    Asr: toHHMM(solarNoonMin + asrHa),
    Maghrib: toHHMM(solarNoonMin + sunsetHa + 2),
    Isha: toHHMM(solarNoonMin + ishaHa),
  };
}

let cachedDhakaSchedule: DhakaScheduleCache | null = null;

async function getDhakaPrayerSchedule(dateStr: string): Promise<DhakaScheduleCache> {
  if (cachedDhakaSchedule && cachedDhakaSchedule.dhakaDate === dateStr) {
    return cachedDhakaSchedule;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const resp = await fetch(
      'https://api.aladhan.com/v1/timingsByCity?city=Dhaka&country=Bangladesh&method=1&school=1',
      { signal: controller.signal }
    );
    clearTimeout(timer);

    if (resp.ok) {
      const json: any = await resp.json();
      const t = json?.data?.timings;
      if (t?.Fajr && t?.Dhuhr && t?.Asr && t?.Maghrib && t?.Isha) {
        const clean = (v: string) => String(v).split(' ')[0].slice(0, 5);
        cachedDhakaSchedule = {
          dhakaDate: dateStr,
          times: {
            Fajr: clean(t.Fajr),
            Dhuhr: clean(t.Dhuhr),
            Asr: clean(t.Asr),
            Maghrib: clean(t.Maghrib),
            Isha: clean(t.Isha),
          },
          source: 'aladhan',
        };
        return cachedDhakaSchedule;
      }
    }
  } catch {}

  cachedDhakaSchedule = {
    dhakaDate: dateStr,
    times: calculateDhakaFallbackTimes(dateStr),
    source: 'calculated',
  };
  return cachedDhakaSchedule;
}

function getOneSignalRestApiKey(): string {
  const fromEnv = process.env.ONESIGNAL_REST_API_KEY?.trim() || '';
  if (fromEnv && !fromEnv.includes('YOUR_')) return fromEnv;
  try {
    const fromVault = getResolvedAdminServiceSecrets('onesignal').primary?.trim() || '';
    if (fromVault && !fromVault.includes('YOUR_')) return fromVault;
  } catch {}
  return '';
}

function resolveAppOrigin(): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/$/, '');
  }
  return 'https://peaceverse24.com';
}

export function registerOneSignalPushService(app: Express, deps: OneSignalServerDeps) {
  const statePath = path.resolve(deps.dataDir, 'onesignal-push-state.json');
  let state: OneSignalStateFile = {
    lastPrayerSentKeys: {},
    lastDailyAyatDate: '',
    notifiedVideoIds: [],
    totalDispatched: 0,
    recentLogs: [],
  };

  try {
    if (fs.existsSync(statePath)) {
      const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        state = {
          lastPrayerSentKeys:
            parsed.lastPrayerSentKeys && typeof parsed.lastPrayerSentKeys === 'object'
              ? parsed.lastPrayerSentKeys
              : {},
          lastDailyAyatDate: String(parsed.lastDailyAyatDate || ''),
          notifiedVideoIds: Array.isArray(parsed.notifiedVideoIds) ? parsed.notifiedVideoIds : [],
          totalDispatched: Number(parsed.totalDispatched) || 0,
          recentLogs: Array.isArray(parsed.recentLogs) ? parsed.recentLogs.slice(0, 30) : [],
        };
      }
    }
  } catch {}

  function persistState() {
    try {
      fs.mkdirSync(deps.dataDir, { recursive: true });
      const tmp = `${statePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
      fs.renameSync(tmp, statePath);
    } catch {}
  }

  async function dispatchPush(payload: OneSignalDispatchPayload) {
    const cleanTitle = sanitizeStr(payload.title, 120) || 'Peaceverse24 Reminder';
    const cleanMsg = sanitizeStr(payload.message, 240) || 'Open Peaceverse24';
    const safeUrl = sanitizeSafeUrl(payload.url || '/');
    const origin = resolveAppOrigin();
    const fullUrl = safeUrl.startsWith('http') ? safeUrl : `${origin}${safeUrl}`;
    const restKey = getOneSignalRestApiKey();

    let oneSignalId: string | undefined;
    let deliveredVia: 'onesignal_and_realtime' | 'realtime_fallback' = 'realtime_fallback';

    if (restKey && !restKey.includes('YOUR_')) {
      try {
        const body: Record<string, any> = {
          app_id: ONESIGNAL_APP_ID,
          target_channel: 'push',
          included_segments: ['Subscribed Users'],
          headings: { en: cleanTitle },
          contents: { en: cleanMsg },
          url: fullUrl,
          chrome_web_icon: `${origin}/icon-192.png`,
          chrome_web_badge: `${origin}/icon-192.png`,
          small_icon: 'ic_stat_onesignal_default',
          android_accent_color: 'FF16A34A',
          android_visibility: 1,
          priority: 10,
          data: {
            category: payload.category,
            postId: payload.postId || '',
            link: safeUrl,
          },
        };

        if (payload.imageUrl && /^https?:\/\//i.test(payload.imageUrl)) {
          body.chrome_web_image = payload.imageUrl;
          body.big_picture = payload.imageUrl;
        }

        const resp = await fetch('https://api.onesignal.com/notifications', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            Authorization: `Key ${restKey}`,
          },
          body: JSON.stringify(body),
        });

        if (resp.ok) {
          const json: any = await resp.json().catch(() => null);
          if (json?.id) {
            oneSignalId = String(json.id);
            deliveredVia = 'onesignal_and_realtime';
          }
        }
      } catch (err) {
        console.warn('[OneSignal] REST dispatch notice:', err);
      }
    }

    const logId = `os-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (deps.onBroadcastRealtime) {
      await deps.onBroadcastRealtime({
        id: logId,
        title: cleanTitle,
        body: cleanMsg,
        link: safeUrl,
        image: payload.imageUrl,
        postId: payload.postId,
        category: payload.category,
      });
    }

    state.totalDispatched += 1;
    state.recentLogs.unshift({
      id: logId,
      category: payload.category,
      title: cleanTitle,
      message: cleanMsg,
      sentAt: new Date().toISOString(),
      oneSignalId,
      deliveredVia,
    });
    if (state.recentLogs.length > 30) state.recentLogs.length = 30;
    persistState();

    return {
      ok: true,
      id: logId,
      oneSignalId,
      deliveredVia,
      title: cleanTitle,
      message: cleanMsg,
    };
  }

  async function runAutomaticSchedulesTick() {
    const dhaka = getDhakaNowParts();
    const schedule = await getDhakaPrayerSchedule(dhaka.dateStr);
    const prayerOrder: PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

    // 1. Prayer Time: Send notification 5 minutes BEFORE every prayer time in Dhaka, Bangladesh
    for (const prayer of prayerOrder) {
      const prayerHHMM = schedule.times[prayer];
      const fiveMinBeforeHHMM = subtractMinutesHHMM(prayerHHMM, 5);
      if (fiveMinBeforeHHMM && dhaka.hhmm === fiveMinBeforeHHMM) {
        const sentKey = `${dhaka.dateStr}:${prayer}`;
        if (state.lastPrayerSentKeys[prayer] !== sentKey) {
          state.lastPrayerSentKeys[prayer] = sentKey;
          await dispatchPush({
            category: 'prayer_5min',
            title: `🕌 ${prayer} Prayer in 5 Minutes (Dhaka)`,
            message: `${prayer} starts at ${formatHHMM12h(prayerHHMM)} in Dhaka, Bangladesh. Time to prepare for Wudu & Salah.`,
            url: '/?tab=home',
            tagKey: sentKey,
          });
        }
      }
    }

    // 2. Daily Ayat: Send 1 Quran Ayat every morning at 7:00 AM (Dhaka time)
    if (dhaka.hhmm === '07:00' && state.lastDailyAyatDate !== dhaka.dateStr) {
      state.lastDailyAyatDate = dhaka.dateStr;
      const dhakaDateObj = new Date(`${dhaka.dateStr}T07:00:00+06:00`);
      const ayat = getDailyAyatForDate(dhakaDateObj);
      await dispatchPush({
        category: 'daily_ayat_7am',
        title: `📖 Daily Quran Ayat — ${ayat.surahName} (${ayat.ref})`,
        message: `${ayat.english} • ${ayat.bangla}`,
        url: '/?tab=home',
        tagKey: `ayat:${dhaka.dateStr}`,
      });
    }
  }

  // Run scheduler every 30s (does not block event loop)
  void runAutomaticSchedulesTick();
  const schedulerInterval = setInterval(() => {
    void runAutomaticSchedulesTick();
  }, 30_000);
  schedulerInterval.unref?.();

  // Public status endpoint (exposes only non-secret appId & Dhaka prayer schedule)
  app.get('/api/onesignal/status', async (_req: Request, res: Response) => {
    const dhaka = getDhakaNowParts();
    const schedule = await getDhakaPrayerSchedule(dhaka.dateStr);
    const prayerAlerts = (['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as PrayerName[]).map(
      (name) => ({
        prayer: name,
        prayerTime: schedule.times[name],
        notifyAt: subtractMinutesHHMM(schedule.times[name], 5),
        prayerTime12h: formatHHMM12h(schedule.times[name]),
      })
    );
    const ayat = getDailyAyatForDate(new Date(`${dhaka.dateStr}T07:00:00+06:00`));

    return res.json({
      ok: true,
      appId: ONESIGNAL_APP_ID,
      restKeyConfigured: Boolean(getOneSignalRestApiKey() && !getOneSignalRestApiKey().includes('YOUR_')),
      dhakaDate: dhaka.dateStr,
      dhakaClock: dhaka.hhmm,
      scheduleSource: schedule.source,
      dhakaPrayerAlerts: prayerAlerts,
      dailyAyatSchedule: {
        time: '07:00',
        timezone: 'Asia/Dhaka',
        todayAyat: ayat,
      },
      totalDispatched: state.totalDispatched,
      recentLogs: state.recentLogs.slice(0, 10),
    });
  });

  // Protected admin broadcast / test trigger endpoint
  app.post('/api/onesignal/admin-broadcast', async (req: Request, res: Response) => {
    const session = verifyAdminSessionToken(req.headers.authorization);
    if (!session) {
      return res.status(401).json({ ok: false, error: 'Unauthorized /admin session.' });
    }

    const b = req.body || {};
    const kind = sanitizeStr(b.kind, 40) || 'custom';
    const dhaka = getDhakaNowParts();

    if (kind === 'test_prayer_5min') {
      const schedule = await getDhakaPrayerSchedule(dhaka.dateStr);
      const prayerName = (sanitizeStr(b.prayerName, 20) as PrayerName) || 'Maghrib';
      const time = schedule.times[prayerName] || schedule.times.Maghrib;
      const result = await dispatchPush({
        category: 'prayer_5min',
        title: `🕌 ${prayerName} Prayer in 5 Minutes (Dhaka)`,
        message: `${prayerName} begins at ${formatHHMM12h(time)} in Dhaka, Bangladesh. Prepare for Salah.`,
        url: '/?tab=home',
      });
      return res.json(result);
    }

    if (kind === 'test_daily_ayat') {
      const ayat = getDailyAyatForDate(new Date(`${dhaka.dateStr}T07:00:00+06:00`));
      const result = await dispatchPush({
        category: 'daily_ayat_7am',
        title: `📖 Daily Quran Ayat — ${ayat.surahName} (${ayat.ref})`,
        message: `${ayat.english} • ${ayat.bangla}`,
        url: '/?tab=home',
      });
      return res.json(result);
    }

    if (kind === 'new_video') {
      const videoTitle = sanitizeStr(b.title, 120) || 'New Islamic Video on Peaceverse24';
      const creatorName = sanitizeStr(b.creatorName, 80) || 'Peaceverse24 Admin';
      const postId = sanitizeStr(b.postId, 120);
      const result = await dispatchPush({
        category: 'new_video',
        title: '🎬 New Video Added — Peaceverse24',
        message: `${creatorName}: ${videoTitle}`,
        postId: postId || undefined,
        url: postId ? `/?postId=${encodeURIComponent(postId)}` : '/',
        imageUrl: typeof b.thumbnailUrl === 'string' ? b.thumbnailUrl : undefined,
      });
      return res.json(result);
    }

    const customTitle = sanitizeStr(b.title, 120);
    const customMsg = sanitizeStr(b.message, 240) || customTitle;
    if (!customTitle) {
      return res.status(400).json({ ok: false, error: 'Notification title is required.' });
    }
    const result = await dispatchPush({
      category: 'admin_broadcast',
      title: customTitle,
      message: customMsg,
      url: sanitizeSafeUrl(b.url || '/'),
    });
    return res.json(result);
  });

  return {
    dispatchPush,
    async dispatchNewVideoNotification(params: {
      postId: string;
      title: string;
      creatorName: string;
      thumbnailUrl?: string;
    }) {
      const cleanId = sanitizeStr(params.postId, 120);
      if (!cleanId) return null;
      if (state.notifiedVideoIds.includes(cleanId)) return null;
      state.notifiedVideoIds.unshift(cleanId);
      if (state.notifiedVideoIds.length > 500) state.notifiedVideoIds.length = 500;
      persistState();

      return dispatchPush({
        category: 'new_video',
        title: '🎬 New Video on Peaceverse24',
        message: `${sanitizeStr(params.creatorName, 60) || 'Peaceverse24'}: ${sanitizeStr(params.title, 140) || 'Watch the latest Islamic video now'}`,
        postId: cleanId,
        url: `/?postId=${encodeURIComponent(cleanId)}`,
        imageUrl: params.thumbnailUrl,
      });
    },
  };
}
