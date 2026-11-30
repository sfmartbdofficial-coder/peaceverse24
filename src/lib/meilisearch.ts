import { Meilisearch } from 'meilisearch';
import { PostItem, SearchedUserProfile } from '../types';
import { sanitizeInput, sanitizeUrl } from '../utils/security';
import { searchSupabasePosts, searchSupabaseUsers } from './supabase';

const MEILISEARCH_HOST =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MEILISEARCH_HOST) || '';

const MEILISEARCH_API_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MEILISEARCH_API_KEY) || '';

const normalizedHost = String(MEILISEARCH_HOST).trim().replace(/\/+$/, '');
const normalizedApiKey = String(MEILISEARCH_API_KEY).trim();

export const MEILISEARCH_POSTS_INDEX = 'posts';
export const MEILISEARCH_USERS_INDEX = 'users';

export const isMeilisearchConfigured = Boolean(
  normalizedHost &&
    normalizedApiKey &&
    /^https?:\/\//i.test(normalizedHost) &&
    !normalizedHost.includes('YOUR_') &&
    !normalizedApiKey.includes('YOUR_')
);

export const meilisearchClient = isMeilisearchConfigured
  ? new Meilisearch({
      host: normalizedHost,
      apiKey: normalizedApiKey,
    })
  : null;

function mapHitToSearchedUser(hit: Record<string, any>): SearchedUserProfile | null {
  const id = String(hit.id || hit.uid || '').trim();
  const displayName = sanitizeInput(
    String(hit.displayName || hit.display_name || hit.name || ''),
    120
  );
  if (!id || !displayName) return null;

  return {
    id,
    uid: String(hit.uid || id).trim(),
    displayName,
    username: hit.username ? sanitizeInput(String(hit.username), 80) : undefined,
    avatar:
      sanitizeUrl(String(hit.avatar || hit.photoURL || hit.photo_url || '')) ||
      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
        displayName
      )}&backgroundColor=1877f2,0ea5e9,3b82f6`,
    coverPhoto: hit.coverPhoto ? sanitizeUrl(String(hit.coverPhoto)) : undefined,
    bio: hit.bio ? sanitizeInput(String(hit.bio), 300) : undefined,
    location: hit.location ? sanitizeInput(String(hit.location), 120) : undefined,
    verified: Boolean(hit.verified),
    allowFriendRequests: hit.allowFriendRequests !== false,
  };
}

function mapHitToPostItem(hit: Record<string, any>): PostItem | null {
  const id = String(hit.id || '').trim();
  if (!id) return null;

  const authorName = sanitizeInput(
    String(hit.authorName || hit.author_name || hit.author?.name || 'Peaceverse Creator'),
    80
  );
  const authorAvatar =
    sanitizeUrl(String(hit.authorAvatar || hit.author_avatar || hit.author?.avatar || '')) ||
    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
      authorName
    )}&backgroundColor=16a34a,0866ff`;

  const mediaUrl = sanitizeUrl(
    String(hit.mediaUrl || hit.media_url || hit.videoUrl || hit.video_url || '')
  );
  const rawMediaType = String(hit.mediaType || hit.media_type || '').toLowerCase();
  const mediaType: PostItem['mediaType'] =
    rawMediaType === 'video' || rawMediaType === 'image' || rawMediaType === 'verseCard'
      ? rawMediaType
      : mediaUrl && /\.(mp4|webm|mov|ogg|m4v)($|\?)/i.test(mediaUrl)
      ? 'video'
      : mediaUrl
      ? 'image'
      : 'none';

  return {
    id,
    authorId: hit.authorId ? String(hit.authorId) : hit.author_id ? String(hit.author_id) : undefined,
    author: {
      name: authorName,
      avatar: authorAvatar,
      verified: Boolean(hit.authorVerified ?? hit.author?.verified ?? true),
      subtitle: sanitizeInput(String(hit.author?.subtitle || hit.category || 'Peaceverse24'), 80),
    },
    timeAgo: String(hit.timeAgo || hit.time_ago || 'Recently'),
    createdAtMillis:
      typeof hit.createdAtMillis === 'number'
        ? hit.createdAtMillis
        : typeof hit.created_at === 'number'
        ? hit.created_at
        : Date.now(),
    isPublic: hit.isPublic !== false,
    privacy: hit.privacy || 'public',
    status: hit.status || 'approved',
    contentBangla: sanitizeInput(
      String(hit.contentBangla || hit.content_bangla || hit.title || hit.content || ''),
      2000
    ),
    arabicVerse: hit.arabicVerse ? sanitizeInput(String(hit.arabicVerse), 2000) : undefined,
    translation: hit.translation ? sanitizeInput(String(hit.translation), 2000) : undefined,
    mediaType,
    mediaUrl: mediaUrl || undefined,
    mediaUrls: Array.isArray(hit.mediaUrls) ? hit.mediaUrls.filter(Boolean) : undefined,
    thumbnailUrl: hit.thumbnailUrl ? sanitizeUrl(String(hit.thumbnailUrl)) : undefined,
    youtubeId: hit.youtubeId ? String(hit.youtubeId) : undefined,
    duration: hit.duration ? String(hit.duration) : undefined,
    durationSeconds:
      typeof hit.durationSeconds === 'number' ? hit.durationSeconds : undefined,
    videoKind:
      hit.videoKind === 'reel' || hit.videoKind === 'long' ? hit.videoKind : undefined,
    isShort: typeof hit.isShort === 'boolean' ? hit.isShort : undefined,
    category: hit.category || 'Community',
    hashtags: Array.isArray(hit.hashtags)
      ? hit.hashtags.map((h: any) => String(h))
      : undefined,
    musicTitle: hit.musicTitle ? String(hit.musicTitle) : undefined,
    backgroundMusic:
      hit.backgroundMusic && typeof hit.backgroundMusic === 'object'
        ? hit.backgroundMusic
        : undefined,
    viewsCount: typeof hit.viewsCount === 'number' ? hit.viewsCount : undefined,
    reactions: hit.reactions || {
      total: Number(hit.likesCount || 0),
      likeCount: Number(hit.likesCount || 0),
      loveCount: 0,
      subhanallahCount: 0,
      mashaallahCount: 0,
    },
    userReaction: null,
    comments: Array.isArray(hit.comments) ? hit.comments : [],
    sharesCount: Number(hit.sharesCount || 0),
    isSaved: false,
  };
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs = 2600): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Meilisearch request timeout')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function searchUsersInMeilisearch(
  query: string,
  limit = 20
): Promise<SearchedUserProfile[] | null> {
  const cleanQ = query.trim();
  if (!cleanQ || !meilisearchClient) return null;
  try {
    const res = await withTimeout(
      meilisearchClient.index(MEILISEARCH_USERS_INDEX).search(cleanQ, { limit })
    );
    const hits = Array.isArray(res?.hits) ? res.hits : [];
    return hits
      .map((h) => mapHitToSearchedUser(h as Record<string, any>))
      .filter((u): u is SearchedUserProfile => Boolean(u));
  } catch (err) {
    console.warn('Meilisearch users search notice:', err);
    return null;
  }
}

export async function searchPostsInMeilisearch(
  query: string,
  limit = 30
): Promise<PostItem[] | null> {
  const cleanQ = query.trim();
  if (!cleanQ || !meilisearchClient) return null;
  try {
    const res = await withTimeout(
      meilisearchClient.index(MEILISEARCH_POSTS_INDEX).search(cleanQ, { limit })
    );
    const hits = Array.isArray(res?.hits) ? res.hits : [];
    return hits
      .map((h) => mapHitToPostItem(h as Record<string, any>))
      .filter((p): p is PostItem => Boolean(p));
  } catch (err) {
    console.warn('Meilisearch posts search notice:', err);
    return null;
  }
}

/**
 * Search both `users` and `posts` indexes in Meilisearch simultaneously.
 * Falls back to Supabase search if Meilisearch is unconfigured, fails, or returns empty.
 */
export async function searchMeilisearchWithSupabaseFallback(query: string): Promise<{
  users: SearchedUserProfile[];
  posts: PostItem[];
  usedFallback: boolean;
}> {
  const cleanQ = query.trim();
  if (!cleanQ) {
    return { users: [], posts: [], usedFallback: false };
  }

  let users: SearchedUserProfile[] = [];
  let posts: PostItem[] = [];
  let needUsersFallback = true;
  let needPostsFallback = true;

  if (meilisearchClient) {
    const [usersRes, postsRes] = await Promise.allSettled([
      searchUsersInMeilisearch(cleanQ, 20),
      searchPostsInMeilisearch(cleanQ, 30),
    ]);

    if (usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) && usersRes.value.length > 0) {
      users = usersRes.value;
      needUsersFallback = false;
    }
    if (postsRes.status === 'fulfilled' && Array.isArray(postsRes.value) && postsRes.value.length > 0) {
      posts = postsRes.value;
      needPostsFallback = false;
    }
  }

  if (needUsersFallback || needPostsFallback) {
    const [sbUsersRes, sbPostsRes] = await Promise.allSettled([
      needUsersFallback ? searchSupabaseUsers(cleanQ, 20) : Promise.resolve(users),
      needPostsFallback ? searchSupabasePosts(cleanQ, 30) : Promise.resolve(posts),
    ]);

    if (needUsersFallback && sbUsersRes.status === 'fulfilled') {
      users = sbUsersRes.value.map((u) => ({
        id: u.id,
        uid: u.uid || u.id,
        displayName: u.displayName,
        username: u.username,
        avatar: u.avatar,
        bio: u.bio,
        location: u.location,
        verified: u.verified,
        allowFriendRequests: u.allowFriendRequests,
      }));
    }
    if (needPostsFallback && sbPostsRes.status === 'fulfilled') {
      posts = sbPostsRes.value;
    }
  }

  return {
    users,
    posts,
    usedFallback: needUsersFallback || needPostsFallback,
  };
}

/**
 * Automatically index a newly created post/reel/video into Meilisearch via the backend proxy
 * (keeps Meilisearch Admin/Write API key strictly on the server/worker).
 */
export async function indexPostInMeilisearch(post: PostItem, idToken?: string): Promise<boolean> {
  if (!post?.id) return false;
  if ((post.privacy && post.privacy !== 'public') || post.status === 'blocked' || post.status === 'rejected') {
    return false;
  }
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const res = await fetch('/api/meilisearch/index-post', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: post.id,
        authorId: post.authorId || '',
        authorName: post.author?.name || 'Peaceverse Creator',
        authorAvatar: post.author?.avatar || '',
        authorVerified: Boolean(post.author?.verified),
        contentBangla: post.contentBangla || '',
        arabicVerse: post.arabicVerse || '',
        translation: post.translation || '',
        category: post.category || 'Community',
        hashtags: Array.isArray(post.hashtags) ? post.hashtags : [],
        mediaType: post.mediaType || 'none',
        mediaUrl: post.mediaUrl || '',
        thumbnailUrl: post.thumbnailUrl || '',
        youtubeId: post.youtubeId || '',
        duration: post.duration || '',
        durationSeconds: typeof post.durationSeconds === 'number' ? post.durationSeconds : undefined,
        videoKind: post.videoKind || undefined,
        isShort: Boolean(post.isShort || post.videoKind === 'reel'),
        musicTitle: post.musicTitle || post.backgroundMusic?.title || '',
        createdAtMillis: post.createdAtMillis || Date.now(),
        privacy: post.privacy || 'public',
        status: post.status || 'approved',
      }),
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

/**
 * Automatically index a newly signed-up or updated user into Meilisearch via the backend proxy
 * (keeps Meilisearch Admin/Write API key strictly on the server/worker).
 */
export async function indexUserInMeilisearch(
  user: {
    id: string;
    displayName: string;
    username?: string;
    avatar?: string;
    bio?: string;
    location?: string;
    verified?: boolean;
    isCreator?: boolean;
    allowFriendRequests?: boolean;
  },
  idToken?: string
): Promise<boolean> {
  if (!user?.id || !user?.displayName?.trim()) return false;
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const res = await fetch('/api/meilisearch/index-user', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: user.id,
        uid: user.id,
        displayName: user.displayName.trim(),
        name: user.displayName.trim(),
        username: user.username || '',
        avatar: user.avatar || '',
        bio: user.bio || '',
        location: user.location || '',
        verified: Boolean(user.verified),
        isCreator: Boolean(user.isCreator),
        allowFriendRequests: user.allowFriendRequests !== false,
        updatedAtMillis: Date.now(),
      }),
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}
