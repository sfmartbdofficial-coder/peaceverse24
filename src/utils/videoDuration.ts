import { PostItem } from '../types';

export const SHORT_VIDEO_MIN_SECONDS = 1;
export const SHORT_VIDEO_MAX_SECONDS = 180; // 3 minutes (1s to 3m = TikTok Shorts, 3m+ = YouTube Long Video)

export function parseDurationStringToSeconds(raw?: string): number {
  if (!raw) return 0;
  const clean = raw.trim();
  if (!clean) return 0;
  const parts = clean.split(':').map((part) => Number(part.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}

export function parsePostDurationSeconds(post: Pick<PostItem, 'durationSeconds' | 'duration'>): number {
  if (typeof post.durationSeconds === 'number' && Number.isFinite(post.durationSeconds) && post.durationSeconds > 0) {
    return Math.round(post.durationSeconds);
  }
  const fromStr = parseDurationStringToSeconds(post.duration);
  return fromStr > 0 ? Math.round(fromStr) : 0;
}

/**
 * Rule:
 * - 1s to 3m (1s..180s) -> Short video (TikTok vertical style)
 * - 3m+ (> 180s)       -> Long video (YouTube watch style)
 */
export function isShortDurationPost(
  post: Pick<PostItem, 'durationSeconds' | 'duration' | 'isShort' | 'videoKind' | 'mediaType'>
): boolean {
  if (post.mediaType === 'image') {
    return Boolean(post.isShort || post.videoKind === 'reel');
  }
  const sec = parsePostDurationSeconds(post);
  if (sec > SHORT_VIDEO_MAX_SECONDS) {
    return false;
  }
  if (sec >= SHORT_VIDEO_MIN_SECONDS && sec <= SHORT_VIDEO_MAX_SECONDS) {
    return true;
  }
  return Boolean(post.isShort || post.videoKind === 'reel');
}

export function isLongYouTubeVideoPost(
  post: Pick<PostItem, 'durationSeconds' | 'duration' | 'isShort' | 'videoKind' | 'mediaType'>
): boolean {
  return !isShortDurationPost(post);
}
