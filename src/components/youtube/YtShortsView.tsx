import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Search,
  Heart,
  MessageCircle,
  Bookmark,
  Forward,
  Gift,
  Check,
  Send,
  X,
  Play,
  Pause,
  Flag,
  Film,
  Music,
} from 'lucide-react';
import { PostItem, UserProfile } from '../../types';
import {
  useResolvedMediaUrl,
  useAttachVideoSrc,
  isBunnyEmbedUrl,
} from '../../lib/mediaStorage';
import { isTargetFollowedLocally } from '../../lib/firebase';

interface YtShortsViewProps {
  posts: PostItem[];
  initialShortId?: string | null;
  userProfile: UserProfile;
  blockedCreatorIds: string[];
  followsTick: number;
  onBack: () => void;
  onOpenUploadShort: () => void;
  onToggleSubscribe: (post: PostItem) => void;
  onToggleLike: (postId: string) => void;
  onToggleSave: (postId: string) => void;
  onShare: (post: PostItem) => void;
  onAddComment: (postId: string, text: string) => void;
  onOpenGift: (post: PostItem) => void;
  onOpenReportBlock: (post: PostItem) => void;
}

const MAX_SHORT_DURATION_SEC = 180; // 3 minutes (YouTube Shorts 15s - 3m rule)

function formatCompactCount(num: number): string {
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num >= 1_000_000) {
    const val = (num / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${val}M`;
  }
  if (num >= 1_000) {
    const val = (num / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${val}K`;
  }
  return String(num);
}

function formatTimerSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function formatAuthorHandle(name: string): string {
  const clean = (name || 'peaceverse24').trim();
  if (clean.startsWith('@')) return clean;
  const slug = clean.replace(/\s+/g, '').toLowerCase();
  return `@${slug || 'peaceverse24'}`;
}

function isRealVideoSource(url?: string): boolean {
  if (!url) return false;
  const clean = url.trim().toLowerCase();
  if (!clean) return false;
  if (clean.startsWith('data:image/')) return false;
  if (
    clean.endsWith('.jpg') ||
    clean.endsWith('.jpeg') ||
    clean.endsWith('.png') ||
    clean.endsWith('.webp') ||
    clean.endsWith('.gif')
  ) {
    return false;
  }
  return (
    clean.startsWith('blob:') ||
    clean.startsWith('pv-media://') ||
    clean.startsWith('/api/media/') ||
    clean.startsWith('data:video/') ||
    clean.includes('firebasestorage.googleapis.com') ||
    clean.includes('r2.dev') ||
    clean.includes('mediadelivery.net') ||
    clean.includes('b-cdn.net') ||
    /\.(mp4|webm|mov|m4v|m3u8|ogg)(\?|$)/i.test(clean)
  );
}

function parseDurationSeconds(post: PostItem): number {
  if (typeof post.durationSeconds === 'number' && post.durationSeconds > 0) {
    return Math.min(MAX_SHORT_DURATION_SEC, Math.round(post.durationSeconds));
  }
  const raw = (post.duration || '').trim();
  const parts = raw.split(':').map((n) => Number(n));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return Math.min(MAX_SHORT_DURATION_SEC, Math.max(15, parts[0] * 60 + parts[1]));
  }
  return 45;
}

const ShortSlide: React.FC<{
  post: PostItem;
  isActive: boolean;
  isSubscribed: boolean;
  onToggleSubscribe: () => void;
  onToggleLike: () => void;
  onToggleSave: () => void;
  onShare: () => void;
  onOpenComments: () => void;
  onOpenGift: () => void;
}> = ({
  post,
  isActive,
  isSubscribed,
  onToggleSubscribe,
  onToggleLike,
  onToggleSave,
  onShare,
  onOpenComments,
  onOpenGift,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const resolvedMedia = useResolvedMediaUrl(post.mediaUrl);
  const resolvedThumb = useResolvedMediaUrl(post.thumbnailUrl);
  const isBunny = isBunnyEmbedUrl(resolvedMedia || post.mediaUrl || '');
  const bgAudioUrl = post.backgroundMusic?.audioUrl;
  const bgVolume = Math.max(0, Math.min(1, (post.backgroundMusic?.volume ?? 70) / 100));
  const hasRealVideo =
    !isBunny &&
    post.mediaType === 'video' &&
    isRealVideoSource(resolvedMedia);

  const [videoFailed, setVideoFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showTapBadge, setShowTapBadge] = useState<'play' | 'pause' | null>(null);
  const [totalSec, setTotalSec] = useState<number>(() => parseDurationSeconds(post));
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  useEffect(() => {
    setVideoFailed(false);
    setTotalSec(parseDurationSeconds(post));
  }, [post.id, resolvedMedia]);

  useAttachVideoSrc(
    videoRef,
    hasRealVideo && !videoFailed ? resolvedMedia : undefined
  );

  // Autoplay cleanly when slide becomes active (with muted fallback if browser blocks unmuted autoplay)
  useEffect(() => {
    const vid = videoRef.current;
    const audio = bgAudioRef.current;
    if (isActive) {
      setIsPlaying(true);
      setElapsedSec(0);
      if (vid && hasRealVideo && !videoFailed) {
        vid.currentTime = 0;
        vid.play().catch(() => {
          vid.muted = true;
          vid.play().catch(() => {});
        });
      }
      if (audio && bgAudioUrl) {
        audio.volume = bgVolume;
        audio.currentTime = 0;
        audio.play().catch(() => {});
      }
    } else {
      setIsPlaying(false);
      if (vid) {
        vid.pause();
      }
      if (audio) {
        audio.pause();
      }
    }
  }, [isActive, hasRealVideo, videoFailed, bgAudioUrl, bgVolume]);

  // Smooth playback clock for showcase visuals (or when video element has no native clock ticks)
  useEffect(() => {
    if (!isActive || !isPlaying) return;
    if (hasRealVideo && !videoFailed) return;

    const timer = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 0.25;
        return next >= totalSec ? 0 : next;
      });
    }, 250);

    return () => window.clearInterval(timer);
  }, [isActive, isPlaying, hasRealVideo, videoFailed, totalSec]);

  const handleTogglePlayPause = () => {
    const nextPlaying = !isPlaying;
    setIsPlaying(nextPlaying);
    setShowTapBadge(nextPlaying ? 'play' : 'pause');
    window.setTimeout(() => setShowTapBadge(null), 650);

    const vid = videoRef.current;
    if (vid && hasRealVideo && !videoFailed) {
      if (nextPlaying) {
        vid.play().catch(() => {
          vid.muted = true;
          vid.play().catch(() => {});
        });
      } else {
        vid.pause();
      }
    }
    const audio = bgAudioRef.current;
    if (audio && bgAudioUrl) {
      if (nextPlaying) {
        audio.volume = bgVolume;
        audio.play().catch(() => {});
      } else {
        audio.pause();
      }
    }
  };

  const isLiked = Boolean(post.userReaction);
  const baseLikes = post.reactions?.total ?? 0;
  const likesCount = baseLikes;
  const commentsCount = Math.max(post.commentsCount ?? 0, post.comments?.length ?? 0);
  const progressPct = totalSec > 0 ? Math.min(100, (elapsedSec / totalSec) * 100) : 0;

  const fallbackPoster =
    resolvedThumb ||
    (!isRealVideoSource(resolvedMedia) ? resolvedMedia : undefined) ||
    post.author.avatar ||
    '/icon-192.png';

  const hashtagsText = (
    post.hashtags && post.hashtags.length > 0
      ? post.hashtags
      : ['#Shorts', '#Peaceverse24', '#Quran']
  )
    .slice(0, 3)
    .map((t) => (t.startsWith('#') ? t : `#${t}`))
    .join(' ');

  return (
    <div className="relative w-full h-dvh snap-start snap-always flex items-center justify-center bg-black overflow-hidden shrink-0">
      <div className="relative w-full max-w-[460px] h-full bg-zinc-950 overflow-hidden">
        {/* Full-Screen Vertical Media Stage */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleTogglePlayPause}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              handleTogglePlayPause();
            }
          }}
          aria-label={isPlaying ? 'Pause Short' : 'Play Short'}
          className="relative w-full h-full cursor-pointer"
        >
          {isBunny ? (
            <iframe
              src={resolvedMedia || post.mediaUrl}
              title={post.contentBangla || 'Peace Short'}
              className="w-full h-full border-0"
              allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : hasRealVideo && !videoFailed ? (
            <video
              ref={videoRef}
              poster={fallbackPoster}
              loop
              playsInline
              preload="auto"
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) {
                  setTotalSec(Math.min(MAX_SHORT_DURATION_SEC, Math.round(dur)));
                }
              }}
              onTimeUpdate={(e) => {
                setElapsedSec(e.currentTarget.currentTime || 0);
              }}
              onError={() => setVideoFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              src={fallbackPoster}
              alt={post.contentBangla || 'Peace Short'}
              className={`w-full h-full object-cover ${
                isActive && isPlaying ? 'animate-short-kenburns' : ''
              }`}
            />
          )}

          {bgAudioUrl && (
            <audio ref={bgAudioRef} src={bgAudioUrl} loop playsInline />
          )}

          {/* Subtle Top & Bottom Gradient Scrims (keeps video bright, text legible) */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/50 via-black/15 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

          {/* Tap Play/Pause Center Indicator */}
          {(showTapBadge || !isPlaying) && !isBunny && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
              <div className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center text-white shadow-xl">
                {showTapBadge === 'play' ? (
                  <Play className="w-7 h-7 fill-white translate-x-0.5" />
                ) : !isPlaying || showTapBadge === 'pause' ? (
                  <Pause className="w-7 h-7 fill-white" />
                ) : null}
              </div>
            </div>
          )}
        </div>

        {/* Right Side YouTube Shorts Action Buttons */}
        <div className="absolute right-3 bottom-6 z-20 flex flex-col items-center gap-4 text-white">
          {/* 1. Like (Heart + count e.g. 38K) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike();
            }}
            className="flex flex-col items-center gap-1 cursor-pointer active:scale-90 transition-transform"
            aria-label="Like Short"
          >
            <Heart
              className={`w-7 h-7 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] transition-colors ${
                isLiked ? 'text-[#16A34A] fill-[#16A34A]' : 'text-white'
              }`}
              strokeWidth={2.2}
            />
            <span className="text-[12px] font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
              {formatCompactCount(likesCount)}
            </span>
          </button>

          {/* 2. Comment (count e.g. 522) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenComments();
            }}
            className="flex flex-col items-center gap-1 cursor-pointer active:scale-90 transition-transform"
            aria-label="Open Comments"
          >
            <MessageCircle
              className="w-7 h-7 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
              strokeWidth={2.2}
            />
            <span className="text-[12px] font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
              {formatCompactCount(commentsCount)}
            </span>
          </button>

          {/* 3. Save */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave();
            }}
            className="flex flex-col items-center gap-1 cursor-pointer active:scale-90 transition-transform"
            aria-label="Save Short"
          >
            <Bookmark
              className={`w-7 h-7 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] transition-colors ${
                post.isSaved ? 'text-[#16A34A] fill-[#16A34A]' : 'text-white'
              }`}
              strokeWidth={2.2}
            />
            <span className="text-[12px] font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
              Save
            </span>
          </button>

          {/* 4. Share */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onShare();
            }}
            className="flex flex-col items-center gap-1 cursor-pointer active:scale-90 transition-transform"
            aria-label="Share Short"
          >
            <Forward
              className="w-7 h-7 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
              strokeWidth={2.2}
            />
            <span className="text-[12px] font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
              Share
            </span>
          </button>

          {/* 5. Gift (Peace Green #16A34A at bottom right) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenGift();
            }}
            className="flex flex-col items-center gap-1 cursor-pointer active:scale-90 transition-transform"
            aria-label="Send Gift"
          >
            <span className="w-11 h-11 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white flex items-center justify-center shadow-lg">
              <Gift className="w-5 h-5" />
            </span>
            <span className="text-[12px] font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
              Gift
            </span>
          </button>
        </div>

        {/* Bottom-Left YouTube Shorts Channel + Single-Line Title + Hashtags & Timer */}
        <div className="pointer-events-none absolute left-3.5 right-20 bottom-4 z-20 text-white space-y-2">
          {/* Line 1: Profile photo + @username + Subscribe button in ONE line */}
          <div className="pointer-events-auto flex items-center gap-2.5 min-w-0">
            <img
              src={post.author.avatar || '/icon-192.png'}
              alt={post.author.name}
              className="w-9 h-9 rounded-full object-cover border border-white/60 shrink-0 bg-white"
            />
            <span className="text-[13px] font-bold truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
              {formatAuthorHandle(post.author.name)}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSubscribe();
              }}
              className={`h-8 px-3.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                isSubscribed
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-white text-zinc-950 hover:bg-zinc-100'
              }`}
            >
              {isSubscribed && <Check className="w-3.5 h-3.5" />}
              <span>{isSubscribed ? 'Subscribed' : 'Subscribe'}</span>
            </button>
          </div>

          {/* Line 2: Title in ONE clean line */}
          <p className="text-[14px] font-semibold leading-snug truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            {post.contentBangla || 'রাসূল ﷺ-এর দাওয়াত সর্বপ্রথম কে গ্রহণ করেছিলেন'}
          </p>

          {(post.backgroundMusic?.title || post.musicTitle) && (
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-200 truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
              <Music className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">
                {post.backgroundMusic?.title || post.musicTitle} · Copyright Safe - Jamendo Music
              </span>
            </div>
          )}

          {/* Line 3: Hashtags + Duration Timer (e.g. 0:45 / 3:00) */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-emerald-300 truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
              {hashtagsText}
            </span>
            <span className="text-[11px] font-bold text-white/95 tabular-nums shrink-0 bg-black/40 px-2 py-0.5 rounded-full">
              {formatTimerSec(elapsedSec)} / {formatTimerSec(totalSec)}
            </span>
          </div>
        </div>

        {/* Bottom Progress Track (Peace Green #16A34A) */}
        <div className="pointer-events-none absolute bottom-0 inset-x-0 z-30 h-[3px] bg-white/25">
          <div
            className="h-full bg-[#16A34A] transition-[width] duration-200 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};

export const YtShortsView: React.FC<YtShortsViewProps> = ({
  posts,
  initialShortId,
  userProfile,
  blockedCreatorIds,
  followsTick,
  onBack,
  onOpenUploadShort,
  onToggleSubscribe,
  onToggleLike,
  onToggleSave,
  onShare,
  onAddComment,
  onOpenGift,
  onOpenReportBlock,
}) => {
  const blockedSet = useMemo(() => new Set(blockedCreatorIds), [blockedCreatorIds]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Rule: Shorts = 15 seconds to 3 minutes (180s) max; anything > 3m is Long Video, not Shorts
  const shorts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = posts.filter((p) => {
      if (p.status === 'blocked' || p.status === 'rejected') return false;
      if (blockedSet.has(p.authorId || p.author.name) || blockedSet.has(p.author.name)) {
        return false;
      }
      const dur = typeof p.durationSeconds === 'number' ? p.durationSeconds : 0;
      if (dur > MAX_SHORT_DURATION_SEC) return false;

      const isShortCandidate =
        p.isShort ||
        p.videoKind === 'reel' ||
        (dur >= 15 && dur <= MAX_SHORT_DURATION_SEC);
      if (!isShortCandidate) return false;

      if (q) {
        const hay = `${p.contentBangla || ''} ${p.author.name} ${(p.hashtags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (initialShortId && !q) {
      const idx = list.findIndex((s) => s.id === initialShortId);
      if (idx > 0) {
        const picked = list[idx];
        return [picked, ...list.slice(0, idx), ...list.slice(idx + 1)];
      }
    }
    return list;
  }, [posts, initialShortId, blockedSet, searchTerm]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [commentDrawerPost, setCommentDrawerPost] = useState<PostItem | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveIndex(0);
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0 });
    }
  }, [initialShortId, searchTerm]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    const bounded = Math.max(0, Math.min(shorts.length - 1, idx));
    if (bounded !== activeIndex) setActiveIndex(bounded);
  };

  // Keyboard swipe support (ArrowDown = next Shorts, ArrowUp = previous Shorts)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (commentDrawerPost || searchOpen) return;
      const el = scrollRef.current;
      if (!el || el.clientHeight === 0) return;
      if (e.key === 'ArrowDown' && activeIndex < shorts.length - 1) {
        e.preventDefault();
        el.scrollTo({
          top: (activeIndex + 1) * el.clientHeight,
          behavior: 'smooth',
        });
      } else if (e.key === 'ArrowUp' && activeIndex > 0) {
        e.preventDefault();
        el.scrollTo({
          top: (activeIndex - 1) * el.clientHeight,
          behavior: 'smooth',
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, shorts.length, commentDrawerPost, searchOpen]);

  const activeDrawerPost = commentDrawerPost
    ? posts.find((p) => p.id === commentDrawerPost.id) || commentDrawerPost
    : null;

  return (
    <div className="relative bg-black h-dvh w-full text-white overflow-hidden select-none">
      {/* Top Bar: ONLY Back Arrow on Left + Search Icon on Right */}
      <div className="fixed top-3 inset-x-0 z-30 max-w-[460px] mx-auto px-3.5 flex items-center justify-between gap-2 pointer-events-none">
        {searchOpen ? (
          <div className="pointer-events-auto w-full h-10 px-3 rounded-full bg-white text-zinc-950 shadow-lg flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSearchTerm('');
              }}
              aria-label="Close Search"
              className="w-7 h-7 rounded-full hover:bg-zinc-100 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <input
              type="text"
              autoFocus
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Peace Shorts (15s - 3m)..."
              className="flex-1 bg-transparent text-xs font-medium text-zinc-950 focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
                className="w-6 h-6 rounded-full hover:bg-zinc-100 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Home"
              className="pointer-events-auto w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-black/35 transition-colors cursor-pointer drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
            >
              <ArrowLeft className="w-6 h-6" strokeWidth={2.4} />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search Peace Shorts"
              className="pointer-events-auto w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-black/35 transition-colors cursor-pointer drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
            >
              <Search className="w-6 h-6" strokeWidth={2.3} />
            </button>
          </>
        )}
      </div>

      {/* Full-Screen Vertical Swipe Feed */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="h-dvh w-full overflow-y-scroll snap-y snap-mandatory overscroll-y-contain no-scrollbar"
      >
        {shorts.length === 0 ? (
          <div className="h-full max-w-[460px] mx-auto bg-white text-zinc-950 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <span className="w-14 h-14 rounded-2xl bg-emerald-50 text-[#16A34A] flex items-center justify-center">
              <Film className="w-7 h-7" />
            </span>
            <p className="text-base font-extrabold">No Peace Shorts found</p>
            <p className="text-xs text-zinc-600">
              Peace Shorts (15s - 3m) · Videos over 3 minutes become Long Videos automatically.
            </p>
            <button
              type="button"
              onClick={onOpenUploadShort}
              className="px-5 py-2.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
            >
              Upload Peace Short
            </button>
          </div>
        ) : (
          shorts.map((shortPost, idx) => {
            void followsTick;
            return (
              <ShortSlide
                key={shortPost.id}
                post={shortPost}
                isActive={idx === activeIndex}
                isSubscribed={isTargetFollowedLocally(
                  shortPost.authorId,
                  shortPost.author.name
                )}
                onToggleSubscribe={() => onToggleSubscribe(shortPost)}
                onToggleLike={() => onToggleLike(shortPost.id)}
                onToggleSave={() => onToggleSave(shortPost.id)}
                onShare={() => onShare(shortPost)}
                onOpenComments={() => setCommentDrawerPost(shortPost)}
                onOpenGift={() => onOpenGift(shortPost)}
              />
            );
          })
        )}
      </div>

      {/* White + #16A34A Comments Drawer */}
      {activeDrawerPost && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-end justify-center"
          onClick={() => setCommentDrawerPost(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] bg-white text-zinc-950 rounded-t-3xl max-h-[72vh] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between">
              <span className="text-sm font-extrabold">
                Comments (
                {formatCompactCount(
                  Math.max(
                    activeDrawerPost.commentsCount ?? 0,
                    activeDrawerPost.comments?.length ?? 0
                  )
                )}
                )
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const target = activeDrawerPost;
                    setCommentDrawerPost(null);
                    onOpenReportBlock(target);
                  }}
                  aria-label="Report or Block"
                  className="px-2.5 h-8 rounded-full hover:bg-zinc-100 text-zinc-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCommentDrawerPost(null)}
                  aria-label="Close comments"
                  className="w-8 h-8 rounded-full hover:bg-zinc-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {(activeDrawerPost.comments || []).length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">
                  Be the first to share a peaceful comment.
                </p>
              ) : (
                (activeDrawerPost.comments || []).map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5">
                    <img
                      src={c.avatar || '/icon-192.png'}
                      alt={c.author}
                      className="w-8 h-8 rounded-full object-cover bg-zinc-100 shrink-0"
                    />
                    <div className="bg-zinc-100 rounded-2xl px-3 py-2 flex-1">
                      <p className="text-xs font-bold text-zinc-950">{c.author}</p>
                      <p className="text-xs text-zinc-800 mt-0.5">{c.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!commentInput.trim()) return;
                onAddComment(activeDrawerPost.id, commentInput.trim());
                setCommentInput('');
              }}
              className="p-3 border-t border-zinc-200 flex items-center gap-2 bg-white"
            >
              <img
                src={userProfile.avatar || '/icon-192.png'}
                alt=""
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="Write a peaceful comment..."
                className="flex-1 h-10 px-3.5 rounded-full bg-zinc-100 text-xs text-zinc-950 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send comment"
                className="w-10 h-10 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
