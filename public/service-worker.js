/* Peaceverse24 Offline Caching + Firebase Cloud Messaging & Instant Push Service Worker */

const STATIC_CACHE = 'peaceverse24-shell-v17';
const RUNTIME_CACHE = 'peaceverse24-runtime-v17';
const ACTIVE_CACHES = [STATIC_CACHE];

const SHELL_ASSETS = [
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-512-maskable.png',
  '/apple-touch-icon.png',
  '/icon.svg',
];

// Attempt to initialize Firebase Messaging only when runtime config is provided by the app (never hardcode API keys)
let messaging = null;
try {
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

  self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'PEACEVERSE_INIT_SW_FIREBASE' && event.data.config) {
      try {
        if (typeof firebase !== 'undefined' && !firebase.apps.length && event.data.config.apiKey) {
          firebase.initializeApp(event.data.config);
          messaging = firebase.messaging();
          messaging.onBackgroundMessage((payload) => {
            const notif = payload.notification || {};
            const data = payload.data || {};
            const postId = data.postId || '';
            const targetUrl =
              data.link ||
              data.url ||
              (postId ? `/?postId=${encodeURIComponent(postId)}` : '/');
            const title = notif.title || data.title || 'নতুন পোস্ট আসছে, দেখে আসুন';
            const options = {
              body: notif.body || data.body || 'নতুন ছবি বা ভিডিও দেখতে এখনই ট্যাপ করুন',
              icon: data.icon || notif.icon || '/icon-192.png',
              badge: '/icon-192.png',
              image: notif.image || data.image || undefined,
              vibrate: data.vibrate === 'false' ? undefined : [200, 100, 200],
              tag: postId ? `peaceverse-${postId}` : `peaceverse-${Date.now()}`,
              renotify: true,
              data: {
                url: targetUrl,
                postId,
              },
            };
            return self.registration.showNotification(title, options);
          });
        }
      } catch (_initErr) {}
    }
  });
} catch (_err) {
  // Fallback seamlessly to native Web Push API events below
}

// Install: precache essential static icons/manifest & activate immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.allSettled(
          SHELL_ASSETS.map((asset) =>
            cache.add(new Request(asset, { cache: 'reload' })).catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

// Activate: remove ALL outdated caches (including old cached HTML/JS) and claim open clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!ACTIVE_CACHES.includes(key)) {
              return caches.delete(key);
            }
            return Promise.resolve();
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch: pass navigations, HTML, JS, CSS, and API calls straight to the network (never serve stale HTML/JS shells)
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (!url.protocol.startsWith('http')) return;
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    ['document', 'script', 'style'].includes(request.destination)
  ) {
    return;
  }

  // Only cache static icons/manifest assets
  const isStaticIcon =
    url.pathname === '/manifest.json' ||
    url.pathname === '/icon-192.png' ||
    url.pathname === '/icon-512.png' ||
    url.pathname === '/icon-512-maskable.png' ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname === '/icon.svg';

  if (isStaticIcon) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return response;
          })
          .catch(() => cached || Response.error());

        return cached || networkFetch;
      })
    );
  }
});

// Standard Web Push handler (works even when app is closed or SW cold-started)
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {
      title: 'নতুন পোস্ট আসছে, দেখে আসুন',
      body: event.data ? event.data.text() : 'নতুন ছবি বা ভিডিও দেখতে এখনই ট্যাপ করুন',
    };
  }

  // Avoid duplicate notification if firebase-messaging-compat already registered and owns this FCM message
  const isFcmPayload = Boolean(payload && (payload.from || payload.fcmMessageId || payload.FCM_MSG));
  if (messaging !== null && isFcmPayload) {
    return;
  }

  const notif = payload.notification || payload;
  const data = payload.data || {};
  const postId = data.postId || notif.postId || '';
  const targetUrl =
    data.link ||
    data.url ||
    notif.link ||
    notif.url ||
    (postId ? `/?postId=${encodeURIComponent(postId)}` : '/');

  const title = notif.title || data.title || 'নতুন পোস্ট আসছে, দেখে আসুন';
  const options = {
    body: notif.body || data.body || 'নতুন ছবি বা ভিডিও দেখতে এখনই ট্যাপ করুন',
    icon: notif.icon || data.icon || '/icon-192.png',
    badge: '/icon-192.png',
    image: notif.image || data.image || undefined,
    vibrate: notif.vibrate === false ? undefined : [200, 100, 200],
    silent: notif.sound === false,
    tag: postId ? `peaceverse-${postId}` : `peaceverse-push-${Date.now()}`,
    renotify: true,
    data: {
      url: targetUrl,
      postId,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Allow foreground/admin pages to display a real SW push notification immediately
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (event.data && event.data.type === 'PEACEVERSE_SYNC_PRAYER_SCHEDULE') {
    const { schedule, city, enabled } = event.data.payload || {};
    if (Array.isArray(schedule) && schedule.length > 0) {
      globalPrayerSchedule = schedule;
    }
    if (typeof city === 'string' && city.trim()) {
      adhanCity = city.trim();
    }
    if (typeof enabled === 'boolean') {
      adhanEnabled = enabled;
    }
    return;
  }

  if (event.data && event.data.type === 'PEACEVERSE_SYNC_ONESIGNAL_SCHEDULES') {
    const p = event.data.payload || {};
    if (typeof p.enabled === 'boolean') {
      oneSignalSchedulesEnabled = p.enabled;
    }
    if (Array.isArray(p.dhakaPrayerAlerts) && p.dhakaPrayerAlerts.length > 0) {
      dhakaPrayerAlerts = p.dhakaPrayerAlerts;
    }
    if (p.dailyAyat && typeof p.dailyAyat === 'object') {
      dailyAyatPayload = p.dailyAyat;
    }
    return;
  }

  if (event.data && event.data.type === 'PEACEVERSE_TRIGGER_ADHAN_TEST') {
    const { prayerName = 'Maghrib', time = '17:15', city } = event.data.payload || {};
    if (typeof city === 'string' && city.trim()) {
      adhanCity = city.trim();
    }
    event.waitUntil(showAdhanSwNotification(prayerName, time));
    return;
  }

  if (event.data && event.data.type === 'PEACEVERSE_SHOW_PUSH') {
    const { title, body, image, icon, link, postId, vibrate, sound } = event.data.payload || {};
    const targetUrl =
      link || (postId ? `/?postId=${encodeURIComponent(postId)}` : '/');
    event.waitUntil(
      self.registration.showNotification(title || 'নতুন পোস্ট আসছে, দেখে আসুন', {
        body: body || 'নতুন ছবি বা ভিডিও দেখতে এখনই ট্যাপ করুন',
        icon: icon || '/icon-192.png',
        badge: '/icon-192.png',
        image: image || undefined,
        vibrate: vibrate === false ? undefined : [200, 100, 200],
        silent: sound === false,
        tag: postId ? `peaceverse-${postId}` : `peaceverse-${Date.now()}`,
        renotify: true,
        data: {
          url: targetUrl,
          postId: postId || '',
        },
      })
    );
  }
});

// Notification click: focus existing Peaceverse tab or open target post directly
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const fcmMsg = data.FCM_MSG || {};
  const fcmData = fcmMsg.data || {};
  const fcmOptions = fcmMsg.fcmOptions || {};

  let postId = data.postId || fcmData.postId || '';
  const rawLink = data.url || fcmData.link || fcmData.url || fcmOptions.link || '';

  if (!postId && rawLink) {
    try {
      const parsed = new URL(rawLink, self.location.origin);
      postId = parsed.searchParams.get('postId') || '';
    } catch {}
  }

  const targetUrl = postId
    ? `/?postId=${encodeURIComponent(postId)}`
    : rawLink || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'PEACEVERSE_OPEN_POST',
            postId: postId || '',
            url: targetUrl,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

// ==========================================
// ADHAN PRAYER TIME PUSH SCHEDULER (60s CHECK)
// ==========================================
let adhanEnabled = true;
let adhanCity = 'Dhaka';
let globalPrayerSchedule = [
  { name: 'Fajr', time: '04:55' },
  { name: 'Dhuhr', time: '11:45' },
  { name: 'Asr', time: '15:02' },
  { name: 'Maghrib', time: '17:15' },
  { name: 'Isha', time: '18:32' },
];
let lastAdhanNotifiedKey = '';

function getCurrentHHMM() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return hh + ':' + mm;
}

function showAdhanSwNotification(prayerName, time) {
  const cityLabel = adhanCity || 'Dhaka';
  return self.registration.showNotification('🕌 ' + prayerName + ' Adhan', {
    body: cityLabel + ' • ' + prayerName + ' (' + time + ') • Time to pray. May Allah accept it.',
    icon: '/icon-512.png',
    badge: '/icon-192.png',
    vibrate: [200, 100, 200],
    tag: 'adhan-' + prayerName,
    renotify: true,
    requireInteraction: true,
    data: {
      url: '/qibla',
      prayerName: prayerName,
      time: time,
    },
  });
}

function checkSwPrayerTime() {
  if (!adhanEnabled || !Array.isArray(globalPrayerSchedule)) return;
  const currentHHMM = getCurrentHHMM();
  const todayKey = new Date().toISOString().slice(0, 10);

  for (let i = 0; i < globalPrayerSchedule.length; i++) {
    const entry = globalPrayerSchedule[i];
    if (!entry || !entry.name || !entry.time) continue;
    const cleanTime = String(entry.time).split(' ')[0].slice(0, 5);
    if (currentHHMM === cleanTime) {
      const dedupeKey = todayKey + '-' + entry.name + '-' + cleanTime;
      if (lastAdhanNotifiedKey === dedupeKey) return;
      lastAdhanNotifiedKey = dedupeKey;

      showAdhanSwNotification(entry.name, cleanTime).catch(() => {});

      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clients) => {
          clients.forEach((client) => {
            client.postMessage({
              type: 'PEACEVERSE_ADHAN_TRIGGERED',
              prayerName: entry.name,
              time: cleanTime,
            });
          });
        })
        .catch(() => {});
      break;
    }
  }
}

setInterval(checkSwPrayerTime, 60 * 1000);

// ==========================================
// DHAKA 5-MIN PRE-PRAYER + 7:00 AM DAILY AYAT SCHEDULER
// ==========================================
let oneSignalSchedulesEnabled = true;
let dhakaPrayerAlerts = [
  { prayer: 'Fajr', prayerTime: '05:05', notifyAt: '05:00', prayerTime12h: '5:05 AM' },
  { prayer: 'Dhuhr', prayerTime: '11:55', notifyAt: '11:50', prayerTime12h: '11:55 AM' },
  { prayer: 'Asr', prayerTime: '15:18', notifyAt: '15:13', prayerTime12h: '3:18 PM' },
  { prayer: 'Maghrib', prayerTime: '17:15', notifyAt: '17:10', prayerTime12h: '5:15 PM' },
  { prayer: 'Isha', prayerTime: '18:34', notifyAt: '18:29', prayerTime12h: '6:34 PM' },
];
let dailyAyatPayload = {
  ref: '94:5-6',
  surahName: 'Ash-Sharh',
  english: 'Indeed, with hardship comes ease.',
  bangla: 'নিশ্চয়ই কষ্টের সাথেই স্বস্তি আছে।',
};
let lastDhakaPrePrayerKey = '';
let lastDailyAyatDateKey = '';

function getDhakaDateAndHHMM() {
  try {
    const now = new Date();
    const dateKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    const hhmm = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    return { dateKey, hhmm };
  } catch {
    return { dateKey: new Date().toISOString().slice(0, 10), hhmm: getCurrentHHMM() };
  }
}

function checkDhakaPrePrayerAndAyat() {
  if (!oneSignalSchedulesEnabled) return;
  const { dateKey, hhmm } = getDhakaDateAndHHMM();

  // 1. 5 minutes before every Dhaka prayer time
  if (Array.isArray(dhakaPrayerAlerts)) {
    for (let i = 0; i < dhakaPrayerAlerts.length; i++) {
      const item = dhakaPrayerAlerts[i];
      if (!item || !item.notifyAt || !item.prayer) continue;
      if (hhmm === item.notifyAt) {
        const key = dateKey + ':' + item.prayer;
        if (lastDhakaPrePrayerKey === key) break;
        lastDhakaPrePrayerKey = key;
        self.registration
          .showNotification('🕌 ' + item.prayer + ' Prayer in 5 Minutes (Dhaka)', {
            body: item.prayer + ' begins at ' + (item.prayerTime12h || item.prayerTime) + ' in Dhaka, Bangladesh. Prepare for Wudu & Salah.',
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            vibrate: [200, 100, 200],
            tag: 'dhaka-prayer-5m-' + item.prayer + '-' + dateKey,
            renotify: true,
            data: { url: '/?tab=home' },
          })
          .catch(() => {});
        break;
      }
    }
  }

  // 2. Daily Quran Ayat at 7:00 AM Dhaka time
  if (hhmm === '07:00' && lastDailyAyatDateKey !== dateKey) {
    lastDailyAyatDateKey = dateKey;
    const ayat = dailyAyatPayload || {};
    self.registration
      .showNotification(
        '📖 Daily Quran Ayat — ' + (ayat.surahName || 'Al-Quran') + ' (' + (ayat.ref || '') + ')',
        {
          body: (ayat.english || '') + (ayat.bangla ? ' • ' + ayat.bangla : ''),
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          vibrate: [180, 80, 180],
          tag: 'daily-ayat-' + dateKey,
          renotify: true,
          data: { url: '/?tab=home' },
        }
      )
      .catch(() => {});
  }
}

setInterval(checkDhakaPrePrayerAndAyat, 30 * 1000);

