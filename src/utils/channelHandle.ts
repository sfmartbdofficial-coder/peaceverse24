import type { UserProfile } from '../types';

const BN_HANDLE_MAP: Record<string, string> = {
  'অ': 'o', 'আ': 'a', 'ই': 'i', 'ঈ': 'i', 'উ': 'u', 'ঊ': 'u', 'ঋ': 'ri',
  'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou',
  'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri',
  'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
  'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng',
  'চ': 'ch', 'ছ': 'chh', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'n',
  'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n',
  'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n',
  'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'bh', 'ম': 'm',
  'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh', 'স': 's', 'হ': 'h',
  'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y', 'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y',
  'ং': 'ng', 'ঃ': 'h', 'ঁ': '', 'ৎ': 't', '্': '',
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

function quickBnToLatin(input: string): string {
  let out = '';
  for (const ch of input.normalize('NFC')) {
    out += BN_HANDLE_MAP[ch] ?? ch;
  }
  return out;
}

export function normalizeChannelHandle(raw?: string, fallbackName?: string): string {
  const tryConvert = (value?: string): string => {
    const trimmed = (value || '').trim().replace(/^@+/, '');
    if (!trimmed) return '';
    const latin = quickBnToLatin(trimmed)
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '');
    return latin.slice(0, 32);
  };

  return tryConvert(raw) || tryConvert(fallbackName) || 'peacechannel';
}

export function buildChannelShareUrl(
  profile: Pick<UserProfile, 'channelHandle' | 'username' | 'channelName' | 'name' | 'id'>,
  origin?: string
): string {
  const handle = normalizeChannelHandle(
    profile.channelHandle || profile.username,
    profile.channelName || profile.name
  );
  const resolvedOrigin = (
    origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://peaceverse24.com')
  ).replace(/\/+$/, '');
  return `${resolvedOrigin}/@${encodeURIComponent(handle)}`;
}

export function extractHandleFromUrl(pathname?: string, search?: string): string | null {
  const cleanPath = (pathname || '').trim();
  if (cleanPath.startsWith('/@')) {
    const seg = cleanPath.slice(2).split('/')[0] || '';
    try {
      const decoded = decodeURIComponent(seg).trim().replace(/^@+/, '');
      if (decoded) {
        const normalized = normalizeChannelHandle(decoded);
        if (normalized) return normalized;
      }
    } catch {
      const fallback = seg.trim().replace(/^@+/, '');
      if (fallback) return normalizeChannelHandle(fallback);
    }
  }

  if (search) {
    try {
      const params = new URLSearchParams(search);
      const qVal = params.get('channel') || params.get('handle') || '';
      if (qVal.trim()) {
        return normalizeChannelHandle(qVal);
      }
    } catch {}
  }

  return null;
}
