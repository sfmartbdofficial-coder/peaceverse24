import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Music,
  Pause,
  Play,
  Search,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import { BackgroundMusicTrack } from '../../types';

interface YtJamendoMusicModalProps {
  isOpen: boolean;
  selectedTrack?: BackgroundMusicTrack | null;
  volume: number;
  onVolumeChange: (nextVolume: number) => void;
  onClose: () => void;
  onSelectTrack: (track: BackgroundMusicTrack) => void;
}

interface JamendoTrackItem {
  id: string;
  title: string;
  artist?: string;
  category?: string;
  tags?: string;
  duration: string;
  durationSeconds?: number;
  audioUrl: string;
  fallbackAudioUrl?: string;
  imageUrl?: string;
  licenseUrl?: string;
  isIslamic?: boolean;
  copyrightSafe?: boolean;
  source?: string;
}

const JAMENDO_CATEGORIES = [
  'All',
  'Islamic',
  'Nasheed',
  'Sad',
  'Happy',
  'Pop',
  'Hip-Hop',
  'Electronic',
  'Cinematic',
  'Motivational',
  'Waz Background',
  'Kids',
];

const QUICK_SEARCH_KEYWORDS = [
  'islamic',
  'nasheed',
  'quran',
  'ramadan',
  'arabic',
  'waz',
  'sad',
  'lofi',
  'romantic',
  'rock',
];

const CATEGORY_FUZZYTAGS: Record<string, string> = {
  Islamic: 'arabic spiritual world meditation',
  Nasheed: 'vocal arabic spiritual acapella',
  Sad: 'sad melancholic emotional',
  Happy: 'happy upbeat cheerful',
  Pop: 'pop',
  'Hip-Hop': 'hiphop rap',
  Electronic: 'electronic edm synth',
  Cinematic: 'cinematic soundtrack orchestral epic',
  Motivational: 'motivational inspirational uplifting',
  'Waz Background': 'ambient calm meditation soft',
  Kids: 'kids children playful',
};

const ISLAMIC_MATCH_REGEX =
  /\b(islam|islamic|nasheed|naat|hamd|quran|waz|ramadan|eid|dua|arabic|oriental|mosque|madina|makkah|sufi|spiritual|meditation|hijaz|taqwa|halal)\b/i;

const PAGE_LIMIT = 50;

function formatAudioSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function toSecureAudioUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let clean = raw.trim();
  if (!clean) return '';
  if (clean.startsWith('http://')) clean = `https://${clean.slice(7)}`;
  if (!clean.startsWith('https://')) return '';
  return clean;
}

function probeSingleAudioUrl(url: string, timeoutMs = 4500): Promise<boolean> {
  return new Promise((resolve) => {
    if (!url || typeof Audio === 'undefined') {
      resolve(false);
      return;
    }
    let settled = false;
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.muted = true;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      probe.onloadedmetadata = null;
      probe.oncanplay = null;
      probe.onerror = null;
      try {
        probe.src = '';
      } catch {}
      resolve(ok);
    };

    const timer = window.setTimeout(() => {
      // Do not falsely discard a slow-to-buffer CDN stream if it did not error
      finish(true);
    }, timeoutMs);

    probe.onloadedmetadata = () => finish(true);
    probe.oncanplay = () => finish(true);
    probe.onerror = () => finish(false);
    probe.src = url;
  });
}

export const YtJamendoMusicModal: React.FC<YtJamendoMusicModalProps> = ({
  isOpen,
  selectedTrack,
  volume,
  onVolumeChange,
  onClose,
  onSelectTrack,
}) => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [islamicOnly, setIslamicOnly] = useState(false);
  const [tracks, setTracks] = useState<JamendoTrackItem[]>([]);
  const [unplayableIds, setUnplayableIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [unavailableMsg, setUnavailableMsg] = useState<string | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fetchSeqRef = useRef(0);
  const probeSeqRef = useRef(0);
  const playSessionSeqRef = useRef(0);
  const latestQueryRef = useRef('');
  latestQueryRef.current = query;

  const tracksRef = useRef<JamendoTrackItem[]>([]);
  tracksRef.current = tracks;

  const unplayableIdsRef = useRef<Set<string>>(new Set());
  unplayableIdsRef.current = unplayableIds;

  const markTrackUnplayable = useCallback((trackId: string) => {
    if (!trackId) return;
    if (!unplayableIdsRef.current.has(trackId)) {
      const next = new Set(unplayableIdsRef.current);
      next.add(trackId);
      unplayableIdsRef.current = next;
      setUnplayableIds(next);
    }
  }, []);

  const visibleTracks = useMemo(
    () => tracks.filter((t) => !unplayableIds.has(t.id)),
    [tracks, unplayableIds]
  );

  const stopPreviewAudio = useCallback(() => {
    playSessionSeqRef.current += 1;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    setPlayingTrackId(null);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      probeSeqRef.current += 1;
      stopPreviewAudio();
    }
    return () => {
      probeSeqRef.current += 1;
      stopPreviewAudio();
    };
  }, [isOpen, stopPreviewAudio]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume / 100));
    }
  }, [volume]);

  // Silently probe loaded tracks and hide any unplayable streams from the list
  const runSilentTrackProbes = useCallback(
    async (items: JamendoTrackItem[]) => {
      const probeSeq = ++probeSeqRef.current;
      const queue = items.filter((item) => !unplayableIdsRef.current.has(item.id));
      const CONCURRENCY = 5;
      let cursor = 0;

      const worker = async () => {
        while (cursor < queue.length) {
          if (probeSeq !== probeSeqRef.current) return;
          const item = queue[cursor++];
          if (!item) break;
          const primaryOk = await probeSingleAudioUrl(item.audioUrl);
          if (probeSeq !== probeSeqRef.current) return;
          if (primaryOk) continue;

          if (item.fallbackAudioUrl) {
            const fallbackOk = await probeSingleAudioUrl(item.fallbackAudioUrl);
            if (probeSeq !== probeSeqRef.current) return;
            if (fallbackOk) {
              setTracks((prev) =>
                prev.map((t) => (t.id === item.id ? { ...t, audioUrl: item.fallbackAudioUrl! } : t))
              );
              continue;
            }
          }

          markTrackUnplayable(item.id);
        }
      };

      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker()));
    },
    [markTrackUnplayable]
  );

  const fetchJamendoMusic = useCallback(
    async (
      searchTerm: string,
      category: string,
      onlyIslamic: boolean,
      offset = 0,
      append = false
    ) => {
      const seq = ++fetchSeqRef.current;
      const cleanQ = searchTerm.trim();
      if (append) {
        setLoadingMore(true);
      } else {
        probeSeqRef.current += 1;
        setLoading(true);
      }
      setUnavailableMsg(null);

      try {
        const qs = new URLSearchParams();
        if (cleanQ) qs.set('q', cleanQ);
        if (category && category !== 'All') qs.set('category', category);
        qs.set('islamicOnly', onlyIslamic ? '1' : '0');
        qs.set('offset', String(offset));
        qs.set('limit', String(PAGE_LIMIT));

        const res = await fetch(`/api/jamendo/music?${qs.toString()}`, {
          headers: { Accept: 'application/json' },
        });
        const data = await res.json().catch(() => null);

        if (seq !== fetchSeqRef.current) return;

        // Optional direct client fallback if VITE_JAMENDO_CLIENT_ID is baked into Vite client env only
        const clientEnvId = String((import.meta as any)?.env?.VITE_JAMENDO_CLIENT_ID || '').trim();
        if (
          (!res.ok || data?.code === 'JAMENDO_NOT_CONFIGURED') &&
          clientEnvId &&
          !clientEnvId.includes('YOUR_')
        ) {
          const buildDirectParams = (useFuzzyTags: boolean, searchAsFuzzyTag = false) => {
            const jParams = new URLSearchParams({
              client_id: clientEnvId,
              format: 'json',
              limit: String(PAGE_LIMIT),
              offset: String(offset),
              audioformat: 'mp32',
              include: 'musicinfo',
              order: cleanQ ? 'relevance' : 'popularity_total',
            });
            if (cleanQ) {
              if (searchAsFuzzyTag) {
                jParams.set('fuzzytags', cleanQ.toLowerCase().replace(/[,]+/g, ' ').trim());
              } else {
                jParams.set('search', cleanQ);
              }
            }
            if (useFuzzyTags && !searchAsFuzzyTag) {
              if (onlyIslamic) {
                jParams.set('fuzzytags', 'arabic spiritual meditation calm world');
              } else if (category !== 'All' && CATEGORY_FUZZYTAGS[category]) {
                jParams.set('fuzzytags', CATEGORY_FUZZYTAGS[category]);
              }
            }
            if (category === 'Waz Background' && !searchAsFuzzyTag) {
              jParams.set('vocalinstrumental', 'instrumental');
            }
            return jParams;
          };

          const directRes = await fetch(
            `https://api.jamendo.com/v3.0/tracks/?${buildDirectParams(true).toString()}`,
            { headers: { Accept: 'application/json' } }
          ).catch(() => null);

          if (seq !== fetchSeqRef.current) return;

          if (directRes && directRes.ok) {
            const directJson: any = await directRes.json().catch(() => null);
            let rawList = Array.isArray(directJson?.results) ? directJson.results : [];

            if (rawList.length === 0 && cleanQ && (onlyIslamic || category !== 'All')) {
              const retryRes = await fetch(
                `https://api.jamendo.com/v3.0/tracks/?${buildDirectParams(false).toString()}`,
                { headers: { Accept: 'application/json' } }
              ).catch(() => null);
              if (retryRes && retryRes.ok) {
                const retryJson: any = await retryRes.json().catch(() => null);
                if (Array.isArray(retryJson?.results)) rawList = retryJson.results;
              }
            }

            if (rawList.length === 0 && cleanQ && offset === 0) {
              const tagRes = await fetch(
                `https://api.jamendo.com/v3.0/tracks/?${buildDirectParams(false, true).toString()}`,
                { headers: { Accept: 'application/json' } }
              ).catch(() => null);
              if (tagRes && tagRes.ok) {
                const tagJson: any = await tagRes.json().catch(() => null);
                if (Array.isArray(tagJson?.results)) rawList = tagJson.results;
              }
            }

            if (seq !== fetchSeqRef.current) return;

            const normalized: JamendoTrackItem[] = rawList
              .map((item: any) => {
                const primaryAudio = toSecureAudioUrl(item?.audio || item?.audiodownload);
                if (!primaryAudio) return null;
                const fallbackDl = item?.audiodownload_allowed ? toSecureAudioUrl(item?.audiodownload) : '';
                const durSec = Number(item.duration) || 120;
                const genres = Array.isArray(item.musicinfo?.tags?.genres)
                  ? item.musicinfo.tags.genres
                  : [];
                const vartags = Array.isArray(item.musicinfo?.tags?.vartags)
                  ? item.musicinfo.tags.vartags
                  : [];
                const tagStr = [...genres, ...vartags].join(', ');
                const title = String(item.name || 'Jamendo Track');
                const artist = String(item.artist_name || 'Jamendo Artist');
                const isIsl = ISLAMIC_MATCH_REGEX.test(`${title} ${artist} ${tagStr}`);
                return {
                  id: String(item.id),
                  title,
                  artist,
                  category: category !== 'All' ? category : genres[0] || 'Music',
                  tags: tagStr,
                  duration: formatAudioSec(durSec),
                  durationSeconds: durSec,
                  audioUrl: primaryAudio,
                  fallbackAudioUrl: fallbackDl && fallbackDl !== primaryAudio ? fallbackDl : undefined,
                  imageUrl: toSecureAudioUrl(item.album_image || item.image) || undefined,
                  licenseUrl: toSecureAudioUrl(item.license_ccurl) || undefined,
                  isIslamic: isIsl,
                  copyrightSafe: true,
                  source: 'Jamendo Music',
                };
              })
              .filter(Boolean) as JamendoTrackItem[];

            setTracks((prev) => {
              if (!append) return normalized;
              const seen = new Set(prev.map((t) => t.id));
              return [...prev, ...normalized.filter((t) => !seen.has(t.id))];
            });
            setHasMore(rawList.length >= PAGE_LIMIT);
            setNextOffset(offset + rawList.length);
            void runSilentTrackProbes(normalized);
            return;
          }
        }

        if (!res.ok || !data?.ok) {
          if (data?.code === 'JAMENDO_NOT_CONFIGURED') {
            setUnavailableMsg(
              'JAMENDO_CLIENT_ID সেট করা নেই। Cloudflare / Server Environment Variables-এ devportal.jamendo.com থেকে পাওয়া Client ID যোগ করুন।'
            );
          } else {
            setUnavailableMsg(data?.error || 'Could not load music from Jamendo.');
          }
          if (!append) setTracks([]);
          setHasMore(false);
          return;
        }

        const incoming: JamendoTrackItem[] = (Array.isArray(data.tracks) ? data.tracks : [])
          .map((t: JamendoTrackItem) => ({
            ...t,
            audioUrl: toSecureAudioUrl(t.audioUrl),
            fallbackAudioUrl: t.fallbackAudioUrl ? toSecureAudioUrl(t.fallbackAudioUrl) : undefined,
          }))
          .filter((t: JamendoTrackItem) => Boolean(t.audioUrl));

        setTracks((prev) => {
          if (!append) return incoming;
          const seen = new Set(prev.map((t) => t.id));
          return [...prev, ...incoming.filter((t) => !seen.has(t.id))];
        });
        setHasMore(Boolean(data.hasMore));
        setNextOffset(Number(data.nextOffset) || offset + incoming.length);
        void runSilentTrackProbes(incoming);
      } catch (err: any) {
        if (seq !== fetchSeqRef.current) return;
        setUnavailableMsg(err?.message || 'Could not load Jamendo Music right now.');
        if (!append) setTracks([]);
        setHasMore(false);
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [runSilentTrackProbes]
  );

  // Fetch when modal opens, category changes, or islamicOnly toggles
  useEffect(() => {
    if (isOpen) {
      void fetchJamendoMusic(latestQueryRef.current, activeCategory, islamicOnly, 0, false);
    }
  }, [isOpen, activeCategory, islamicOnly, fetchJamendoMusic]);

  // Live debounced search as user types any keyword (islamic or any song/artist/mood)
  const isFirstOpenQueryRef = useRef(true);
  useEffect(() => {
    if (!isOpen) {
      isFirstOpenQueryRef.current = true;
      return;
    }
    if (isFirstOpenQueryRef.current) {
      isFirstOpenQueryRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void fetchJamendoMusic(query, activeCategory, islamicOnly, 0, false);
    }, 380);
    return () => window.clearTimeout(timer);
  }, [query, isOpen, activeCategory, islamicOnly, fetchJamendoMusic]);

  if (!isOpen) return null;

  const findNextPlayableTrack = (afterTrackId: string, triedIds: Set<string>): JamendoTrackItem | null => {
    const list = tracksRef.current;
    if (list.length === 0) return null;
    const startIdx = list.findIndex((t) => t.id === afterTrackId);
    for (let offset = 1; offset <= list.length; offset++) {
      const idx = ((startIdx >= 0 ? startIdx : -1) + offset) % list.length;
      const candidate = list[idx];
      if (!candidate) continue;
      if (triedIds.has(candidate.id) || unplayableIdsRef.current.has(candidate.id)) continue;
      return candidate;
    }
    return null;
  };

  const playTrackWithSilentSkip = (
    targetTrack: JamendoTrackItem,
    triedIds: Set<string>,
    sessionSeq: number,
    useFallbackUrl = false
  ) => {
    if (sessionSeq !== playSessionSeqRef.current) return;
    if (triedIds.size > 15) {
      stopPreviewAudio();
      return;
    }

    const srcToPlay =
      useFallbackUrl && targetTrack.fallbackAudioUrl
        ? targetTrack.fallbackAudioUrl
        : targetTrack.audioUrl;

    if (!srcToPlay) {
      triedIds.add(targetTrack.id);
      markTrackUnplayable(targetTrack.id);
      const next = findNextPlayableTrack(targetTrack.id, triedIds);
      if (next) {
        playTrackWithSilentSkip(next, triedIds, sessionSeq, false);
      } else {
        stopPreviewAudio();
      }
      return;
    }

    // Reuse a single unlocked Audio instance across skips so mobile/desktop browsers never block auto-advance
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;
    audio.volume = Math.max(0, Math.min(1, volume / 100));

    const handleFailure = () => {
      if (sessionSeq !== playSessionSeqRef.current) return;
      if (!useFallbackUrl && targetTrack.fallbackAudioUrl) {
        playTrackWithSilentSkip(targetTrack, triedIds, sessionSeq, true);
        return;
      }
      triedIds.add(targetTrack.id);
      markTrackUnplayable(targetTrack.id);
      const next = findNextPlayableTrack(targetTrack.id, triedIds);
      if (next) {
        playTrackWithSilentSkip(next, triedIds, sessionSeq, false);
      } else {
        stopPreviewAudio();
      }
    };

    audio.onended = () => {
      if (sessionSeq === playSessionSeqRef.current) {
        setPlayingTrackId(null);
      }
    };
    audio.onerror = handleFailure;

    setPlayingTrackId(targetTrack.id);
    try {
      audio.src = srcToPlay;
      audio.load();
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: any) => {
          if (err?.name === 'AbortError' || sessionSeq !== playSessionSeqRef.current) return;
          handleFailure();
        });
      }
    } catch {
      handleFailure();
    }
  };

  const handleTogglePlay = (track: JamendoTrackItem) => {
    if (playingTrackId === track.id) {
      stopPreviewAudio();
      return;
    }
    const sessionSeq = ++playSessionSeqRef.current;
    const triedIds = new Set<string>();
    playTrackWithSilentSkip(track, triedIds, sessionSeq, false);
  };

  const handleUseTrack = (track: JamendoTrackItem) => {
    stopPreviewAudio();
    onSelectTrack({
      id: track.id,
      title: track.title,
      artist: track.artist,
      category: track.category,
      tags: track.tags,
      duration: track.duration,
      durationSeconds: track.durationSeconds,
      audioUrl: track.audioUrl,
      volume,
      isIslamic: track.isIslamic ?? islamicOnly,
      copyrightSafe: true,
      source: 'Jamendo Music',
    });
    onClose();
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchJamendoMusic(query, activeCategory, islamicOnly, 0, false);
  };

  const handleQuickKeyword = (kw: string) => {
    setQuery(kw);
    setActiveCategory('All');
    setIslamicOnly(false);
    void fetchJamendoMusic(kw, 'All', false, 0, false);
  };

  const handleLoadMore = () => {
    if (loading || loadingMore || !hasMore) return;
    void fetchJamendoMusic(query, activeCategory, islamicOnly, nextOffset, true);
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl h-[92vh] sm:h-auto sm:max-h-[90vh] bg-[#07110d] text-zinc-100 border border-emerald-500/30 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Jamendo Music Picker"
      >
        {/* Header: All Jamendo Music + Copyright Safe Badge + Islamic Only Toggle */}
        <div className="px-4 sm:px-5 py-4 bg-gradient-to-r from-[#0b1f17] via-[#091812] to-[#0b1f17] border-b border-emerald-500/20 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 flex items-center justify-center shrink-0">
              <Music className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold text-white">Jamendo Music</h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-extrabold">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Copyright Safe - Jamendo Music</span>
                </span>
              </div>
              <p className="text-[11px] text-zinc-300 mt-0.5 truncate">
                {islamicOnly
                  ? 'Islamic Only: ON — Spiritual, Arabic & Ambient tracks'
                  : 'All Songs & Music — যা খুশি লিখে সার্চ দিন ও ব্যাকগ্রাউন্ড মিউজিক হিসেবে ব্যবহার করুন'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={islamicOnly}
              onClick={() => setIslamicOnly((prev) => !prev)}
              className={`h-9 px-3 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                islamicOnly
                  ? 'bg-[#16A34A] border-emerald-300 text-white shadow-sm'
                  : 'bg-[#0f221a] border-emerald-500/30 text-zinc-200 hover:bg-[#152e23]'
              }`}
            >
              <span>Islamic Only</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                  islamicOnly ? 'bg-white text-[#15803D]' : 'bg-zinc-700 text-zinc-200'
                }`}
              >
                {islamicOnly ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Music Picker"
              className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-zinc-200 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search + Quick Keywords + 12 Categories + Volume Slider */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#0a1611] border-b border-emerald-500/15 space-y-2.5 shrink-0">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="flex-1 flex items-center h-11 px-3 rounded-xl bg-[#0f221a] border border-emerald-500/35 focus-within:border-emerald-400">
              <Search className="w-4 h-4 text-emerald-400 shrink-0 mr-2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="যেকোনো গান বা ইসলামিক মিউজিক লিখে সার্চ করুন... (islamic, sad, pop, lofi)"
                className="w-full bg-transparent text-xs sm:text-sm text-white placeholder:text-zinc-400 focus:outline-none"
              />
              {query.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    void fetchJamendoMusic('', activeCategory, islamicOnly, 0, false);
                  }}
                  aria-label="Clear search"
                  className="p-1 text-zinc-400 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={loading}
              className="h-11 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-extrabold shrink-0 cursor-pointer"
            >
              Search
            </button>
          </form>

          {/* Quick Search Keywords (Islamic + All genres) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wide shrink-0 mr-0.5">
              Search:
            </span>
            {QUICK_SEARCH_KEYWORDS.map((kw) => {
              const isMatched = query.trim().toLowerCase() === kw;
              return (
                <button
                  key={kw}
                  type="button"
                  onClick={() => handleQuickKeyword(kw)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isMatched
                      ? 'bg-emerald-500 text-white'
                      : 'bg-white/5 hover:bg-emerald-500/20 text-zinc-300 border border-white/10'
                  }`}
                >
                  {kw}
                </button>
              );
            })}
          </div>

          {/* 12 Categories Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {JAMENDO_CATEGORIES.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`h-9 px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-[#0f221a] hover:bg-[#152e23] text-emerald-200 border border-emerald-500/20'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Background Music Volume Slider (0 - 100) */}
          <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-[#0f221a] border border-emerald-500/20">
            <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-xs font-bold text-zinc-200 whitespace-nowrap">
              Music Volume
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Music volume 0 to 100"
              className="flex-1 accent-[#16A34A] cursor-pointer"
            />
            <span className="text-xs font-extrabold text-emerald-300 tabular-nums w-9 text-right">
              {volume}%
            </span>
          </div>
        </div>

        {/* Music Track List (unplayable tracks are silently hidden; zero red/yellow error boxes) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {loading ? (
            <div className="h-56 flex flex-col items-center justify-center gap-2.5 text-emerald-300">
              <Loader2 className="w-7 h-7 animate-spin" />
              <p className="text-xs font-semibold">Loading playable tracks from Jamendo...</p>
            </div>
          ) : unavailableMsg ? (
            <div className="h-56 flex flex-col items-center justify-center gap-3 text-zinc-300 text-center px-4">
              <Music className="w-8 h-8 text-emerald-400/60" />
              <p className="text-xs leading-relaxed text-zinc-300 max-w-md">{unavailableMsg}</p>
              <button
                type="button"
                onClick={() => void fetchJamendoMusic(query, activeCategory, islamicOnly, 0, false)}
                className="px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
              >
                Try Again
              </button>
            </div>
          ) : visibleTracks.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center gap-3 text-zinc-400 text-center px-4">
              <Music className="w-8 h-8 text-emerald-500/40" />
              <div>
                <p className="text-sm font-bold text-zinc-200">No playable tracks found</p>
                <p className="text-xs text-zinc-400 mt-1">
                  Try another keyword, switch category, or load more Jamendo tracks.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(islamicOnly || activeCategory !== 'All') && (
                  <button
                    type="button"
                    onClick={() => {
                      setIslamicOnly(false);
                      setActiveCategory('All');
                      void fetchJamendoMusic(query, 'All', false, 0, false);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
                  >
                    Search Across ALL Music
                  </button>
                )}
                {hasMore && (
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    className="px-3.5 py-2 rounded-xl bg-[#0f221a] border border-emerald-500/30 text-emerald-300 text-xs font-bold cursor-pointer"
                  >
                    Load More Music
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {visibleTracks.map((track) => {
                const isPlaying = playingTrackId === track.id;
                const isSelected = selectedTrack?.id === track.id;

                return (
                  <div
                    key={track.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-emerald-950/45 border-emerald-400'
                        : 'bg-[#0d1c15] border-emerald-500/20 hover:border-emerald-400/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => handleTogglePlay(track)}
                        aria-label={isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          isPlaying
                            ? 'bg-emerald-500 text-white'
                            : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                        }`}
                      >
                        {isPlaying ? (
                          <Pause className="w-4 h-4 fill-white" />
                        ) : (
                          <Play className="w-4 h-4 fill-white ml-0.5" />
                        )}
                      </button>

                      {track.imageUrl && (
                        <img
                          src={track.imageUrl}
                          alt={track.title}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover border border-emerald-500/20 shrink-0 hidden sm:block"
                          loading="lazy"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                            {track.title}
                          </p>
                          {isSelected && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-emerald-400 shrink-0">
                              <Check className="w-3 h-3" />
                              <span>Selected</span>
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5 tabular-nums">
                          {track.artist || 'Jamendo Artist'} · {track.duration} · {track.category || 'Music'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUseTrack(track)}
                      className="h-10 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] active:scale-95 text-white text-xs font-extrabold shrink-0 cursor-pointer transition-all"
                    >
                      Use
                    </button>
                  </div>
                );
              })}

              {hasMore && (
                <div className="pt-2 pb-1 flex justify-center">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="h-10 px-5 rounded-xl bg-[#0f221a] hover:bg-[#152e23] border border-emerald-500/30 text-emerald-300 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {loadingMore ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Loading more songs...</span>
                      </>
                    ) : (
                      <span>Load More Music</span>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
