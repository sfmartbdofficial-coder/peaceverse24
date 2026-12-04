import OneSignal from 'react-onesignal';
import { getDailyAyatForDate } from '../data/dailyAyats';
import { loadPeaceSettings, savePeaceSettings } from '../utils/settingsStorage';
import { enableWebPushNotifications, registerPushServiceWorker } from './fcm';

export const ONESIGNAL_APP_ID = 'd7171105-cf96-46f8-89a7-f694833f1b97';
export const ONESIGNAL_FIRST_PROMPT_MESSAGE =
  'Allow Peaceverse24 to send you Prayer Time and Islamic reminders?';
export const ONESIGNAL_PROMPTED_STORAGE_KEY = 'peaceverse_onesignal_prompted_v1';

let oneSignalInitAttempted = false;
let oneSignalReady = false;

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

export function canInitOneSignalInCurrentContext(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.self !== window.top) return false;
  } catch {
    return false;
  }
  const host = window.location.hostname || '';
  if (host.endsWith('.run.app')) {
    // AI Studio cloud preview hosts sit under *.run.app; OneSignal Dashboard origin lock restricts Web Push SDK to peaceverse24.com / localhost.
    return false;
  }
  return true;
}

export function isNotificationsMasterEnabled(): boolean {
  const prefs = loadPeaceSettings();
  return prefs.notificationsEnabled !== false;
}

function subtractMinutes(hhmm: string, minsToSubtract: number): string {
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

export async function showAndroidCompatibleLocalNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  postId?: string;
}): Promise<boolean> {
  if (!isNotificationsMasterEnabled()) return false;
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const targetUrl = params.url || '/';
  const options: NotificationOptions = {
    body: params.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: params.tag || `peaceverse-${Date.now()}`,
    data: { url: targetUrl, postId: params.postId || '' },
  };

  try {
    // Android Chrome & Android TWA REQUIRE ServiceWorkerRegistration.showNotification()
    if ('serviceWorker' in navigator) {
      const reg =
        (await registerPushServiceWorker()) ||
        (await navigator.serviceWorker.ready.catch(() => null));
      if (reg) {
        await reg.showNotification(params.title, {
          ...options,
          vibrate: [200, 100, 200],
          renotify: true,
        } as NotificationOptions);
        return true;
      }
    }
    if (!isAndroidDevice()) {
      new Notification(params.title, options);
      return true;
    }
  } catch {}
  return false;
}

export async function initOneSignalSdk(userId?: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (oneSignalInitAttempted) {
    if (oneSignalReady && userId) {
      try {
        await OneSignal.login(userId);
      } catch {}
    }
    return oneSignalReady;
  }
  oneSignalInitAttempted = true;

  if (!canInitOneSignalInCurrentContext()) {
    return false;
  }

  try {
    await OneSignal.init({
      appId: ONESIGNAL_APP_ID,
      allowLocalhostAsSecureOrigin: true,
      autoResubscribe: true,
      serviceWorkerPath: '/OneSignalSDKWorker.js',
      serviceWorkerParam: { scope: '/onesignal/' },
      promptOptions: {
        slidedown: {
          prompts: [
            {
              type: 'push',
              autoPrompt: false,
              delay: { pageViews: 1, timeDelay: 1 },
              text: {
                actionMessage: ONESIGNAL_FIRST_PROMPT_MESSAGE,
                acceptButton: 'Allow',
                cancelButton: 'Not Now',
              },
            },
          ],
        },
      },
      welcomeNotification: {
        disable: false,
        title: 'Peaceverse24',
        message: 'Prayer Time & Daily Quran Ayat reminders are now active.',
      },
    });

    oneSignalReady = true;

    const enabled = isNotificationsMasterEnabled();
    OneSignal.User.addTags({
      notifications_enabled: enabled ? 'true' : 'false',
      dhaka_prayer_5min: enabled ? 'true' : 'false',
      daily_ayat_7am: enabled ? 'true' : 'false',
      new_video_alert: enabled ? 'true' : 'false',
      city: 'Dhaka',
      platform: isAndroidDevice() ? 'android' : 'web',
    });

    if (userId) {
      await OneSignal.login(userId).catch(() => {});
    }

    if (!enabled) {
      await OneSignal.User.PushSubscription.optOut().catch(() => {});
    }

    OneSignal.Notifications.addEventListener('click', (event) => {
      try {
        const launchUrl = event.notification?.launchURL || event.result?.url || '';
        const data = (event.notification?.additionalData || {}) as Record<string, string>;
        const postId = data.postId || '';
        if (postId) {
          window.dispatchEvent(
            new CustomEvent('peaceverse:open-post', { detail: { postId, url: launchUrl } })
          );
        }
      } catch {}
    });

    return true;
  } catch (err) {
    console.warn('[OneSignal] init notice:', err);
    return false;
  }
}

export async function requestOneSignalFirstOpenPermission(userId?: string): Promise<{
  granted: boolean;
  permission: NotificationPermission | 'unsupported';
}> {
  try {
    localStorage.setItem(ONESIGNAL_PROMPTED_STORAGE_KEY, '1');
  } catch {}

  let granted = false;

  if (oneSignalReady) {
    try {
      const ok = await OneSignal.Notifications.requestPermission();
      if (ok) {
        await OneSignal.User.PushSubscription.optIn().catch(() => {});
        OneSignal.User.addTags({
          notifications_enabled: 'true',
          dhaka_prayer_5min: 'true',
          daily_ayat_7am: 'true',
          new_video_alert: 'true',
          city: 'Dhaka',
          platform: isAndroidDevice() ? 'android' : 'web',
        });
        granted = true;
      }
    } catch {}
  }

  // Always pair with Service Worker + Web Push registration for Android Chrome & TWA reliability
  const webPush = await enableWebPushNotifications(userId);
  if (webPush.granted) {
    granted = true;
  }

  const prefs = loadPeaceSettings();
  savePeaceSettings({
    ...prefs,
    notificationsEnabled: granted ? true : prefs.notificationsEnabled,
    salahReminder: granted ? true : prefs.salahReminder,
    fcmPushSubscribed: granted,
  });
  try {
    window.dispatchEvent(new CustomEvent('peaceverse:settings-updated'));
  } catch {}

  return {
    granted,
    permission:
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported',
  };
}

export async function setNotificationsMasterEnabled(
  enabled: boolean,
  userId?: string
): Promise<{ enabled: boolean; permission: NotificationPermission | 'unsupported' }> {
  let finalEnabled = enabled;

  if (enabled) {
    if (oneSignalReady) {
      try {
        const permOk = OneSignal.Notifications.permission || (await OneSignal.Notifications.requestPermission());
        if (permOk) {
          await OneSignal.User.PushSubscription.optIn().catch(() => {});
        }
        OneSignal.User.addTags({
          notifications_enabled: 'true',
          dhaka_prayer_5min: 'true',
          daily_ayat_7am: 'true',
          new_video_alert: 'true',
        });
      } catch {}
    }
    const webPush = await enableWebPushNotifications(userId);
    if (!webPush.granted && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'denied') {
      finalEnabled = false;
    }
  } else {
    if (oneSignalReady) {
      try {
        await OneSignal.User.PushSubscription.optOut().catch(() => {});
        OneSignal.User.addTags({
          notifications_enabled: 'false',
          dhaka_prayer_5min: 'false',
          daily_ayat_7am: 'false',
          new_video_alert: 'false',
        });
      } catch {}
    }
  }

  const prefs = loadPeaceSettings();
  savePeaceSettings({
    ...prefs,
    notificationsEnabled: finalEnabled,
    salahReminder: finalEnabled,
    fcmPushSubscribed: finalEnabled,
  });

  try {
    localStorage.setItem('adhanEnabled', String(finalEnabled));
    window.dispatchEvent(new CustomEvent('peaceverse:settings-updated'));
  } catch {}

  return {
    enabled: finalEnabled,
    permission:
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported',
  };
}

export async function syncDhakaFiveMinAndAyatToSw(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const enabled = isNotificationsMasterEnabled();
    const res = await fetch('/api/onesignal/status', { cache: 'no-store' });
    let alerts: Array<{ prayer: string; prayerTime: string; notifyAt: string; prayerTime12h: string }> = [];
    let todayAyat = getDailyAyatForDate();

    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (Array.isArray(data?.dhakaPrayerAlerts)) {
        alerts = data.dhakaPrayerAlerts;
      }
      if (data?.dailyAyatSchedule?.todayAyat) {
        todayAyat = data.dailyAyatSchedule.todayAyat;
      }
    }

    if (alerts.length === 0) {
      const fallback = [
        { prayer: 'Fajr', prayerTime: '05:05', prayerTime12h: '5:05 AM' },
        { prayer: 'Dhuhr', prayerTime: '11:55', prayerTime12h: '11:55 AM' },
        { prayer: 'Asr', prayerTime: '15:18', prayerTime12h: '3:18 PM' },
        { prayer: 'Maghrib', prayerTime: '17:15', prayerTime12h: '5:15 PM' },
        { prayer: 'Isha', prayerTime: '18:34', prayerTime12h: '6:34 PM' },
      ];
      alerts = fallback.map((p) => ({
        ...p,
        notifyAt: subtractMinutes(p.prayerTime, 5),
      }));
    }

    const msg = {
      type: 'PEACEVERSE_SYNC_ONESIGNAL_SCHEDULES',
      payload: {
        enabled,
        dhakaPrayerAlerts: alerts,
        dailyAyat: todayAyat,
      },
    };

    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage(msg);
    }
    const reg = await navigator.serviceWorker.ready.catch(() => null);
    reg?.active?.postMessage(msg);
  } catch {}
}
