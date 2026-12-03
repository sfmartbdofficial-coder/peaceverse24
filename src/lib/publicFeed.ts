import { PostItem } from '../types';

export async function fetchServerPublicPosts(limitCount = 200): Promise<PostItem[]> {
  try {
    const resp = await fetch(`/api/posts?limit=${Math.min(300, Math.max(10, limitCount))}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!resp.ok) return [];
    const data = await resp.json().catch(() => null);
    if (!Array.isArray(data?.posts)) return [];
    return data.posts as PostItem[];
  } catch {
    return [];
  }
}

export async function publishServerPublicPost(post: PostItem): Promise<boolean> {
  if (!post?.id) return false;
  if (post.status === 'draft' || post.status === 'blocked' || post.status === 'rejected') {
    return false;
  }
  if (post.privacy === 'private' || post.isPublic === false) {
    return false;
  }
  try {
    const resp = await fetch('/api/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(post),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function updateServerPublicPost(
  postId: string,
  patch: Partial<PostItem>
): Promise<boolean> {
  if (!postId) return false;
  try {
    const resp = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function deleteServerPublicPost(postId: string): Promise<boolean> {
  if (!postId) return false;
  try {
    const resp = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function incrementServerPostView(postId: string): Promise<number | null> {
  if (!postId) return null;
  try {
    const resp = await fetch(`/api/posts/${encodeURIComponent(postId)}/view`, {
      method: 'POST',
    });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => null);
    return typeof data?.viewsCount === 'number' ? data.viewsCount : null;
  } catch {
    return null;
  }
}

export function getOrCreateGuestSubscriberId(): string {
  const key = 'peaceverse_visitor_id_v1';
  try {
    const existing = localStorage.getItem(key);
    if (existing && existing.trim()) return existing.trim();
    const created = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(key, created);
    return created;
  } catch {
    return `guest-${Date.now()}`;
  }
}

export interface ServerChannelSubscriberItem {
  id: string;
  name: string;
  avatar: string;
  subscribedAtMillis: number;
}

export async function fetchChannelSubscribersFromServer(
  channelId?: string,
  channelName?: string
): Promise<{ subscribersCount: number; subscribers: ServerChannelSubscriberItem[] }> {
  const cleanId = (channelId || channelName || '').trim();
  if (!cleanId) return { subscribersCount: 0, subscribers: [] };
  try {
    const qs =
      channelName && channelName.trim() && channelName.trim() !== cleanId
        ? `?channelName=${encodeURIComponent(channelName.trim())}`
        : '';
    const resp = await fetch(`/api/channels/${encodeURIComponent(cleanId)}/subscribers${qs}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!resp.ok) return { subscribersCount: 0, subscribers: [] };
    const data = await resp.json().catch(() => null);
    if (!data?.ok || !Array.isArray(data.subscribers)) {
      return { subscribersCount: 0, subscribers: [] };
    }
    return {
      subscribersCount: Number(data.subscribersCount ?? data.subscribers.length) || 0,
      subscribers: data.subscribers as ServerChannelSubscriberItem[],
    };
  } catch {
    return { subscribersCount: 0, subscribers: [] };
  }
}

export async function syncChannelSubscribeOnServer(params: {
  channelId: string;
  channelName?: string;
  subscriberId: string;
  subscriberName: string;
  subscriberAvatar: string;
  subscribed: boolean;
  idToken?: string | null;
}): Promise<{ subscribersCount: number; subscribers: ServerChannelSubscriberItem[] } | null> {
  const cleanChannelId = (params.channelId || params.channelName || '').trim();
  if (!cleanChannelId || !params.subscriberId) return null;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.idToken) {
      headers.Authorization = `Bearer ${params.idToken}`;
    }
    const resp = await fetch(
      `/api/channels/${encodeURIComponent(cleanChannelId)}/subscribe`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          subscriberId: params.subscriberId,
          subscriberName: params.subscriberName,
          subscriberAvatar: params.subscriberAvatar,
          channelName: params.channelName,
          subscribed: params.subscribed,
        }),
      }
    );
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => null);
    if (!data?.ok) return null;
    return {
      subscribersCount: Number(data.subscribersCount ?? 0) || 0,
      subscribers: Array.isArray(data.subscribers) ? data.subscribers : [],
    };
  } catch {
    return null;
  }
}

