import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { PeaceLiveRoom, PeaceLiveType } from '../types';
import { db } from './firebase';
import { fetchChannelSubscribersFromServer } from './publicFeed';

export type BellNotificationPref = 'all' | 'personalized' | 'none';

export interface SubscribedChannelEntry {
  id: string;
  name: string;
  avatar: string;
  bell: BellNotificationPref;
  subscribedAtMillis: number;
}

export interface ChannelSubscriberEntry {
  id: string;
  name: string;
  avatar: string;
  subscribedAtMillis: number;
}

export interface ChannelGiftRecord {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  recipientId: string;
  recipientName: string;
  giftId: string;
  giftName: string;
  giftIcon: string;
  coins: number;
  beans: number;
  contextLabel?: string;
  liveType?: PeaceLiveType;
  createdAtMillis: number;
}

export interface LiveHistoryItem {
  id: string;
  title: string;
  category: string;
  hostId: string;
  hostName: string;
  liveType: PeaceLiveType;
  startedAtMillis: number;
  endedAtMillis: number;
  durationSec: number;
  viewersCount: number;
  likesCount: number;
  totalBeans: number;
  soloState?: 'saved' | 'uploaded' | 'deleted';
  recordedVideoUrl?: string;
}

const BELL_PREF_KEY = 'peaceverse_bell_prefs_v1';
const SUBSCRIPTIONS_META_KEY = 'peaceverse_subscriptions_meta_v1';
const GIFT_HISTORY_KEY = 'peaceverse_gift_history_v1';
const LIVE_HISTORY_KEY = 'peaceverse_live_history_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

// =========================================================================
// 1. BELL NOTIFICATIONS (All | Personalized | None) & SUBSCRIPTIONS META
// =========================================================================
export function getChannelBellPref(targetKey: string): BellNotificationPref {
  const map = readJson<Record<string, BellNotificationPref>>(BELL_PREF_KEY, {});
  return map[targetKey] || 'all';
}

export function setChannelBellPref(targetKey: string, pref: BellNotificationPref): void {
  const map = readJson<Record<string, BellNotificationPref>>(BELL_PREF_KEY, {});
  map[targetKey] = pref;
  writeJson(BELL_PREF_KEY, map);

  const subs = readJson<Record<string, SubscribedChannelEntry>>(SUBSCRIPTIONS_META_KEY, {});
  if (subs[targetKey]) {
    subs[targetKey].bell = pref;
    writeJson(SUBSCRIPTIONS_META_KEY, subs);
  }
}

export function recordLocalSubscriptionMeta(
  subscribed: boolean,
  targetId: string,
  targetName: string,
  targetAvatar: string
): void {
  const key = (targetId || targetName || '').trim();
  if (!key) return;
  const subs = readJson<Record<string, SubscribedChannelEntry>>(SUBSCRIPTIONS_META_KEY, {});
  if (subscribed) {
    subs[key] = {
      id: targetId || key,
      name: targetName || 'Creator',
      avatar: targetAvatar || '/icon-192.png',
      bell: getChannelBellPref(key),
      subscribedAtMillis: subs[key]?.subscribedAtMillis || Date.now(),
    };
  } else {
    delete subs[key];
  }
  writeJson(SUBSCRIPTIONS_META_KEY, subs);
}

export function getLocalSubscriptionsList(): SubscribedChannelEntry[] {
  const subs = readJson<Record<string, SubscribedChannelEntry>>(SUBSCRIPTIONS_META_KEY, {});
  return Object.values(subs).sort((a, b) => b.subscribedAtMillis - a.subscribedAtMillis);
}

export async function fetchMySubscriptionsFromFirestore(
  userId?: string
): Promise<SubscribedChannelEntry[]> {
  const local = getLocalSubscriptionsList();
  if (!userId) return local;
  try {
    const q = query(collection(db, 'follows'), where('followerId', '==', userId), limit(60));
    const snap = await getDocs(q);
    const map = new Map<string, SubscribedChannelEntry>();
    local.forEach((item) => map.set(item.id, item));
    snap.forEach((d) => {
      const data = d.data();
      const tId = String(data.targetId || '').trim();
      const tName = String(data.targetName || 'Creator').trim();
      if (tId && !map.has(tId)) {
        map.set(tId, {
          id: tId,
          name: tName,
          avatar: String(data.targetAvatar || '/icon-192.png'),
          bell: getChannelBellPref(tId),
          subscribedAtMillis: Number(data.createdAtMillis || Date.now()),
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.subscribedAtMillis - a.subscribedAtMillis);
  } catch {
    return local;
  }
}

export async function fetchMySubscribersFromFirestore(
  channelId?: string,
  channelName?: string
): Promise<ChannelSubscriberEntry[]> {
  const cleanId = (channelId || '').trim();
  const cleanName = (channelName || '').trim();
  if (!cleanId && !cleanName) return [];

  const merged = new Map<string, ChannelSubscriberEntry>();

  const [firestoreResult, serverResult] = await Promise.allSettled([
    (async () => {
      const queries = [];
      if (cleanId) {
        queries.push(getDocs(query(collection(db, 'follows'), where('targetId', '==', cleanId), limit(80))));
      }
      if (cleanName && cleanName !== cleanId) {
        queries.push(getDocs(query(collection(db, 'follows'), where('targetId', '==', cleanName), limit(80))));
      }
      const snaps = await Promise.all(queries);
      const list: ChannelSubscriberEntry[] = [];
      snaps.forEach((snap) => {
        snap.forEach((d) => {
          const data = d.data();
          list.push({
            id: String(data.followerId || d.id),
            name: String(data.followerName || 'Peaceverse Viewer'),
            avatar: String(data.followerAvatar || '/icon-192.png'),
            subscribedAtMillis: Number(data.createdAtMillis || Date.now()),
          });
        });
      });
      return list;
    })(),
    fetchChannelSubscribersFromServer(cleanId || cleanName, cleanName),
  ]);

  if (firestoreResult.status === 'fulfilled') {
    firestoreResult.value.forEach((entry) => {
      if (entry.id && !merged.has(entry.id)) {
        merged.set(entry.id, entry);
      }
    });
  }
  if (serverResult.status === 'fulfilled') {
    serverResult.value.subscribers.forEach((entry) => {
      if (entry.id && !merged.has(entry.id)) {
        merged.set(entry.id, entry);
      }
    });
  }

  return Array.from(merged.values()).sort((a, b) => b.subscribedAtMillis - a.subscribedAtMillis);
}

// =========================================================================
// 2. GIFT HISTORY & RECEIVED GIFTS
// =========================================================================
export function recordGiftHistoryEntry(entry: Omit<ChannelGiftRecord, 'id' | 'createdAtMillis'>): ChannelGiftRecord {
  const full: ChannelGiftRecord = {
    ...entry,
    id: `gift-rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAtMillis: Date.now(),
  };
  const existing = readJson<ChannelGiftRecord[]>(GIFT_HISTORY_KEY, []);
  writeJson(GIFT_HISTORY_KEY, [full, ...existing].slice(0, 120));
  return full;
}

export function getGiftHistoryList(): ChannelGiftRecord[] {
  return readJson<ChannelGiftRecord[]>(GIFT_HISTORY_KEY, []);
}

// =========================================================================
// 3. LIVE HISTORY & SOLO LIVE SAVED RECORDINGS
// =========================================================================
export function recordLiveHistoryFromRoom(
  room: PeaceLiveRoom,
  likesCount: number,
  extra?: { soloState?: 'saved' | 'uploaded' | 'deleted'; recordedVideoUrl?: string }
): LiveHistoryItem {
  const now = Date.now();
  const started = room.startedAtMillis || room.createdAtMillis || now;
  const item: LiveHistoryItem = {
    id: room.id,
    title: room.title,
    category: room.category,
    hostId: room.hostId,
    hostName: room.hostName,
    liveType: room.liveType || (room.roomFormat === 'solo' ? 'solo' : 'public'),
    startedAtMillis: started,
    endedAtMillis: now,
    durationSec: Math.max(1, Math.round((now - started) / 1000)),
    viewersCount: room.viewersCount || 1,
    likesCount,
    totalBeans: room.totalBeans || 0,
    soloState: extra?.soloState,
    recordedVideoUrl: extra?.recordedVideoUrl || room.recordedVideoUrl,
  };
  const existing = readJson<LiveHistoryItem[]>(LIVE_HISTORY_KEY, []);
  const next = [item, ...existing.filter((x) => x.id !== item.id)].slice(0, 60);
  writeJson(LIVE_HISTORY_KEY, next);
  return item;
}

export function getLiveHistoryList(hostId?: string): LiveHistoryItem[] {
  const all = readJson<LiveHistoryItem[]>(LIVE_HISTORY_KEY, []);
  if (!hostId) return all;
  return all.filter((x) => x.hostId === hostId && x.soloState !== 'deleted');
}

export function updateLiveHistorySoloState(
  liveId: string,
  soloState: 'saved' | 'uploaded' | 'deleted'
): void {
  const all = readJson<LiveHistoryItem[]>(LIVE_HISTORY_KEY, []);
  const next =
    soloState === 'deleted'
      ? all.filter((x) => x.id !== liveId)
      : all.map((x) => (x.id === liveId ? { ...x, soloState } : x));
  writeJson(LIVE_HISTORY_KEY, next);
}
