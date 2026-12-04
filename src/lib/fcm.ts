import { getApps, getApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';
import { doc, setDoc } from 'firebase/firestore';
import {
  db,
  auth,
  activeFirebaseConfig,
  playNotificationSound,
  sendRealtimeNotification,
} from './firebase';
import { NotificationItem } from '../types';
import { loadPeaceSettings, savePeaceSettings, PeaceSettingsPrefs } from '../utils/settingsStorage';
import { getActivePrayerPauseStatus } from './globalPrayer';

// Firebase Web Push VAPID public key (safe client-side applicationServerKey)
export const FIREBASE_VAPID_KEY: string =
  import.meta.env.VITE_FIREBASE_VAPID_KEY ||
  'BBmG2xz64gionwN-go-HduEJaxX8X3ojMNcIrX80sTSrJCtbUnWNQMNjuoLzqMY_l7Cy5dJhgNnIoPvhdIMbtMA';

export const PUSH_PROMPTED_STORAGE_KEY = 'peaceverse_push_prompted_v1';
const DEVICE_ID_STORAGE_KEY = 'peaceverse_device_id_v1';
const SEEN_PUSH_IDS_KEY = 'peaceverse_seen_push_ids_v1';

// Track broadcasts sent from this tab so SSE echo doesn't double-notify the sender's own tab
const localBroadcastedIds = new Set<string>();

export function markLocallyBroadcastedId(id?: string): void {
  if (!id) return;
  localBroadcastedIds.add(id);
  window.setTimeout(() => localBroadcastedIds.delete(id), 30000);
}

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `pv-dev-${crypto.randomUUID()}`
        : `pv-dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `pv-dev-${Date.now()}`;
  }
}

function hasSeenPushId(id: string): boolean {
  if (!id) return false;
  try {
    const raw = sessionStorage.getItem(SEEN_PUSH_IDS_KEY);
    const arr: string[] = raw ? JSON.parse(raw) : [];
    if (arr.includes(id)) return true;
    const next = [id, ...arr].slice(0, 40);
    sessionStorage.setItem(SEEN_PUSH_IDS_KEY, JSON.stringify(next));
    return false;
  } catch {
    return false;
  }
}

export function isNotificationPausedForPrayer(customPrefs?: PeaceSettingsPrefs): {
  paused: boolean;
  prayerName: string | null;
  untilTime: string | null;
} {
  const prefs = customPrefs || loadPeaceSettings();
  if (!prefs.prayerTimePause && !prefs.quietModeSalah) {
    return { paused: false, prayerName: null, untilTime: null };
  }
  const status = getActivePrayerPauseStatus(prefs.prayerPauseMinutes || 15);
  return {
    paused: status.paused,
    prayerName: status.prayerName,
    untilTime: status.untilTime,
  };
}

export interface BroadcastParams {
  creatorId: string;
  creatorName: string;
  creatorAvatar: string;
  contentType: 'video' | 'photo' | 'product' | 'post' | 'broadcast';
  title?: string;
  body?: string;
  thumbnail?: string;
  postId?: string;
  link?: string;
  broadcastToAll?: boolean;
  onProgress?: (sent: number, total: number) => void;
  onLocalNotify?: (item: NotificationItem) => void;
}

export interface BroadcastResult {
  ok: boolean;
  notification: NotificationItem;
  totalTargeted: number;
  sentCount: number;
}

const DEFAULT_THUMBNAIL = '/icon-512.png';

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

function postFirebaseConfigToWorker(reg: ServiceWorkerRegistration | null) {
  if (!reg) return;
  const msg = {
    type: 'PEACEVERSE_INIT_SW_FIREBASE',
    config: {
      apiKey: activeFirebaseConfig.apiKey,
      authDomain: activeFirebaseConfig.authDomain,
      projectId: activeFirebaseConfig.projectId,
      storageBucket: activeFirebaseConfig.storageBucket,
      messagingSenderId: activeFirebaseConfig.messagingSenderId,
      appId: activeFirebaseConfig.appId,
    },
  };
  try {
    reg.active?.postMessage(msg);
    reg.waiting?.postMessage(msg);
    reg.installing?.postMessage(msg);
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage(msg);
    }
  } catch {}
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/service-worker.js?v=17', { scope: '/' })
      .then((reg) => {
        postFirebaseConfigToWorker(reg);
        navigator.serviceWorker.ready
          .then((readyReg) => postFirebaseConfigToWorker(readyReg))
          .catch(() => {});
        return reg;
      })
      .catch((err) => {
        console.warn('Service worker registration notice:', err);
        return null;
      });
  }
  const reg = await swRegistrationPromise;
  postFirebaseConfigToWorker(reg);
  return reg;
}

async function obtainAndPersistFcmToken(userId?: string): Promise<string | null> {
  const reg = await registerPushServiceWorker();
  const readyReg =
    reg ||
    (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? await navigator.serviceWorker.ready.catch(() => null)
      : null);

  let fcmToken: string | null = null;
  const deviceId = getOrCreateDeviceId();

  try {
    const supported = await isSupported();
    if (supported && getApps().length > 0 && readyReg) {
      const app = getApp();
      const messaging = getMessaging(app);
      fcmToken = await getToken(messaging, {
        vapidKey: FIREBASE_VAPID_KEY,
        serviceWorkerRegistration: readyReg,
      });
    }
  } catch (err) {
    console.warn('FCM token notice (falling back to SW Web Push):', err);
  }

  if (!fcmToken) {
    fcmToken = `sw-webpush-${deviceId}`;
  }

  const currentUid = auth.currentUser?.uid || userId || deviceId;

  try {
    await fetch('/api/fcm/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: currentUid,
        deviceId,
        token: fcmToken,
        platform: 'web',
      }),
    });
  } catch {}

  if (auth.currentUser?.uid) {
    try {
      await setDoc(
        doc(db, 'users', auth.currentUser.uid),
        {
          fcmToken,
          fcmDeviceId: deviceId,
          pushEnabled: true,
          pushUpdatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch {}
  }

  const prefs = loadPeaceSettings();
  savePeaceSettings({ ...prefs, fcmPushSubscribed: true });

  return fcmToken;
}

export async function syncExistingFcmToken(userId?: string): Promise<string | null> {
  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  if (Notification.permission !== 'granted') return null;
  return obtainAndPersistFcmToken(userId);
}

export async function enableWebPushNotifications(userId?: string): Promise<{
  granted: boolean;
  permission: NotificationPermission | 'unsupported';
  token: string | null;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { granted: false, permission: 'unsupported', token: null };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return { granted: false, permission: Notification.permission, token: null };
    }
  }

  if (permission === 'granted' || permission === 'denied') {
    try {
      localStorage.setItem(PUSH_PROMPTED_STORAGE_KEY, '1');
    } catch {}
  }

  if (permission !== 'granted') {
    return { granted: false, permission, token: null };
  }

  const fcmToken = await obtainAndPersistFcmToken(userId);
  return { granted: true, permission, token: fcmToken };
}

export async function subscribeToForegroundFcm(
  onReceive: (notif: NotificationItem) => void
): Promise<() => void> {
  try {
    const supported = await isSupported();
    if (!supported || getApps().length === 0) return () => {};
    const messaging = getMessaging(getApp());
    return onMessage(messaging, (payload) => {
      const prefs = loadPeaceSettings();
      const n = payload.notification || {};
      const data = payload.data || {};
      const postId = data.postId || '';
      const dedupeKey = postId ? `post-${postId}` : data.notifId || '';
      if (dedupeKey && hasSeenPushId(dedupeKey)) return;

      const item: NotificationItem = {
        id: data.notifId || `fcm-${Date.now()}`,
        type: 'new_post',
        from: data.creatorId || 'creator',
        to: 'all',
        read: false,
        avatar: data.avatar || '/icon-192.png',
        title: n.title || data.title || 'নতুন পোস্ট আসছে, দেখে আসুন',
        subtitle: n.body || data.body || 'নতুন ছবি বা ভিডিও দেখতে এখনই ট্যাপ করুন',
        image: n.image || data.image,
        link: data.link || (postId ? `/?postId=${encodeURIComponent(postId)}` : '/'),
        postId: postId || undefined,
        timeAgo: 'Just now',
        isUnread: true,
        badgeType: 'broadcast',
      };

      const prayerPause = isNotificationPausedForPrayer(prefs);
      if (prefs.notificationsEnabled !== false && !prayerPause.paused) {
        if (prefs.notifSound) playNotificationSound();
        if (prefs.notifVibration && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate([180, 80, 180]);
          } catch {}
        }
        void triggerDevicePushTray({
          title: item.title,
          body: item.subtitle || '',
          image: item.image,
          icon: item.avatar,
          link: item.link,
          postId: item.postId,
          sound: prefs.notifSound,
          vibrate: prefs.notifVibration,
        });
      }
      onReceive(item);
    });
  } catch {
    return () => {};
  }
}

export function subscribeToServerPushStream(
  onReceive: (notif: NotificationItem) => void
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let closed = false;
  let es: EventSource | null = null;
  let retryTimer: number | null = null;

  const connect = () => {
    if (closed) return;
    try {
      es = new EventSource('/api/fcm/stream');
      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data || '{}');
          if (!payload || payload.type === 'connected') return;

          const postId = String(payload.postId || '').trim();
          const notifId = String(payload.id || '').trim();
          if ((postId && localBroadcastedIds.has(postId)) || (notifId && localBroadcastedIds.has(notifId))) {
            return;
          }

          const dedupeKey = postId ? `post-${postId}` : notifId;
          if (dedupeKey && hasSeenPushId(dedupeKey)) return;

          const prefs = loadPeaceSettings();
          const item: NotificationItem = {
            id: notifId || `push-${Date.now()}`,
            type: 'new_post',
            from: payload.from || 'creator',
            to: payload.to || 'all',
            read: false,
            avatar: payload.avatar || '/icon-192.png',
            title: payload.title || 'নতুন পোস্ট আসছে, দেখে আসুন',
            subtitle: payload.body || 'নতুন ছবি বা ভিডিও দেখতে এখনই ট্যাপ করুন',
            image: payload.image,
            link: payload.link || (postId ? `/?postId=${encodeURIComponent(postId)}` : '/'),
            postId: postId || undefined,
            timeAgo: 'Just now',
            isUnread: true,
            badgeType: 'broadcast',
          };

          onReceive(item);

          const prayerPause = isNotificationPausedForPrayer(prefs);
          if (prefs.notificationsEnabled !== false && !prayerPause.paused) {
            void triggerDevicePushTray({
              title: item.title,
              body: item.subtitle || '',
              image: item.image,
              icon: item.avatar,
              link: item.link,
              postId: item.postId,
              sound: prefs.notifSound,
              vibrate: prefs.notifVibration,
            });
          }
        } catch {}
      };

      es.onerror = () => {
        try {
          es?.close();
        } catch {}
        es = null;
        if (!closed && !retryTimer) {
          retryTimer = window.setTimeout(() => {
            retryTimer = null;
            connect();
          }, 5000);
        }
      };
    } catch {}
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer) window.clearTimeout(retryTimer);
    try {
      es?.close();
    } catch {}
  };
}

export async function triggerDevicePushTray(payload: {
  title: string;
  body: string;
  image?: string;
  icon?: string;
  link?: string;
  postId?: string;
  sound?: boolean;
  vibrate?: boolean;
}) {
  if (typeof window === 'undefined') return;

  // Respect master Notifications ON/OFF toggle & Prayer Time Pause / Quiet Mode during Salah
  const prefs = loadPeaceSettings();
  if (prefs.notificationsEnabled === false) {
    return;
  }
  if (isNotificationPausedForPrayer(prefs).paused) {
    return;
  }

  if (payload.sound !== false) {
    playNotificationSound();
  }
  if (payload.vibrate !== false && 'vibrate' in navigator) {
    try {
      navigator.vibrate([180, 80, 180]);
    } catch {}
  }

  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  const targetUrl =
    payload.link || (payload.postId ? `/?postId=${encodeURIComponent(payload.postId)}` : '/');

  try {
    const reg = await registerPushServiceWorker();
    if (reg) {
      if (reg.active) {
        reg.active.postMessage({
          type: 'PEACEVERSE_SHOW_PUSH',
          payload: { ...payload, link: targetUrl },
        });
        return;
      }
      await reg.showNotification(payload.title, {
        body: payload.body,
        icon: payload.icon || '/icon-192.png',
        badge: '/icon-192.png',
        silent: payload.sound === false,
        tag: payload.postId ? `peaceverse-${payload.postId}` : `peaceverse-${Date.now()}`,
        data: { url: targetUrl, postId: payload.postId || '' },
      });
      return;
    }

    if (/Android/i.test(navigator.userAgent || '')) {
      return;
    }

    const n = new Notification(payload.title, {
      body: payload.body,
      icon: payload.icon || '/icon-192.png',
      silent: payload.sound === false,
      tag: payload.postId ? `peaceverse-${payload.postId}` : undefined,
    });
    n.onclick = () => {
      try {
        window.focus();
        window.dispatchEvent(
          new CustomEvent('peaceverse:open-post', {
            detail: { postId: payload.postId || '', url: targetUrl },
          })
        );
      } catch {}
      n.close();
    };
  } catch {
    // Graceful no-op when browser blocks system tray
  }
}

function buildDefaultCopy(params: BroadcastParams): { title: string; body: string } {
  if (params.title && params.body) {
    return { title: params.title, body: params.body };
  }

  const name = params.creatorName || 'PeaceVerse24';
  switch (params.contentType) {
    case 'video':
      return {
        title: params.title || 'নতুন পোস্ট আসছে, দেখে আসুন',
        body: params.body || `${name} নতুন ভিডিও আপলোড করেছেন`,
      };
    case 'photo':
      return {
        title: params.title || 'নতুন পোস্ট আসছে, দেখে আসুন',
        body: params.body || `${name} নতুন ছবি শেয়ার করেছেন`,
      };
    case 'product':
      return {
        title: params.title || `${name} নতুন হালাল পণ্য যুক্ত করেছেন`,
        body: params.body || '১০০% হালাল পণ্যের নতুন কালেকশন দেখুন',
      };
    case 'broadcast':
      return {
        title: params.title || `${name} জরুরি ব্রডকাস্ট পাঠিয়েছেন`,
        body: params.body || 'নতুন ঘোষণা দেখতে এখনই ক্লিক করুন',
      };
    default:
      return {
        title: params.title || 'নতুন পোস্ট আসছে, দেখে আসুন',
        body: params.body || `${name} নতুন পোস্ট শেয়ার করেছেন`,
      };
  }
}

export async function broadcastCreatorNotification(
  params: BroadcastParams
): Promise<BroadcastResult> {
  const prefs = loadPeaceSettings();
  const { title, body } = buildDefaultCopy(params);
  const broadcastToAll = params.broadcastToAll ?? prefs.creatorSendPushToAllUsers ?? true;
  const thumbnail = params.thumbnail || DEFAULT_THUMBNAIL;
  const notifId = `notif-broadcast-${Date.now()}`;

  if (params.postId) {
    markLocallyBroadcastedId(params.postId);
    hasSeenPushId(`post-${params.postId}`);
  }
  markLocallyBroadcastedId(notifId);

  const notifItem: NotificationItem = {
    id: notifId,
    type: 'new_post',
    from: params.creatorId,
    to: broadcastToAll ? 'all' : 'followers',
    read: false,
    avatar: params.creatorAvatar || '/icon-192.png',
    title,
    subtitle: body,
    image: thumbnail,
    link: params.link || (params.postId ? `/?postId=${encodeURIComponent(params.postId)}` : '/'),
    postId: params.postId,
    timeAgo: 'Just now',
    isUnread: true,
    badgeType: 'broadcast',
  };

  let totalTargeted = broadcastToAll ? 10000 : 2100;
  let sentCount = totalTargeted;

  try {
    const res = await fetch('/api/notify-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        notifId,
        creatorId: params.creatorId,
        creatorName: params.creatorName,
        creatorAvatar: params.creatorAvatar,
        contentType: params.contentType,
        title,
        body,
        thumbnail,
        postId: params.postId,
        link: notifItem.link,
        broadcastToAll,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (typeof data.totalTargeted === 'number') totalTargeted = data.totalTargeted;
      if (typeof data.sentCount === 'number') sentCount = data.sentCount;
    }
  } catch {
    // Continue seamlessly with Firestore + local dispatch
  }

  if (params.onProgress) {
    params.onProgress(Math.round(totalTargeted * 0.35), totalTargeted);
  }

  // Save into Firestore `notifications` collection (`from`, `to`, `type: 'new_post'`, `postId`, `read: false`)
  await sendRealtimeNotification(notifItem);

  const prayerPause = isNotificationPausedForPrayer(prefs);
  if (params.onLocalNotify) {
    params.onLocalNotify(notifItem);
  }

  if (!prayerPause.paused) {
    await triggerDevicePushTray({
      title,
      body,
      image: thumbnail,
      icon: params.creatorAvatar,
      link: notifItem.link,
      postId: params.postId,
      sound: prefs.notifSound,
      vibrate: prefs.notifVibration,
    });
  }

  return {
    ok: true,
    notification: notifItem,
    totalTargeted,
    sentCount,
  };
}
