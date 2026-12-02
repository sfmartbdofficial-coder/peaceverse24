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
