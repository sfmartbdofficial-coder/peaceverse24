import React, { useState, useRef, useMemo } from 'react';
import {
  X,
  ThumbsUp,
  Share2,
  Bookmark,
  Gift,
  Check,
  Flag,
  Play,
  Pause,
  Trash2,
  Music,
  Volume2,
  VolumeX,
  ShieldCheck,
  Bell,
  BellOff,
  BellRing,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  User,
  ExternalLink,
  TrendingUp,
} from 'lucide-react';
import { BoostCampaignRecord, PostItem, UserProfile } from '../../types';
import { useResolvedMediaUrl, useAttachVideoSrc, isBunnyEmbedUrl } from '../../lib/mediaStorage';
import { isDefaultGeneratedAvatar } from '../../lib/firebase';
import {
  BellNotificationPref,
  fetchMySubscribersFromFirestore,
  getChannelBellPref,
  setChannelBellPref,
} from '../../lib/channelExtras';
import { isLongYouTubeVideoPost } from '../../utils/videoDuration';
import { YtCommentsPanel } from './YtCommentsPanel';
import { PeaceAdSlot } from '../ads/PeaceAdSlot';
import { BoostedFeedCard } from '../boost/BoostedFeedCard';

interface YtVideoWatchModalProps {
  post: PostItem | null;
  relatedPosts?: PostItem[];
  onSelectVideo?: (post: PostItem) => void;
  onClose: () => void;
  userProfile: UserProfile;
  isSubscribed: boolean;
  isOwnVideo?: boolean;
  onToggleSubscribe: (post: PostItem) => void;
  onToggleLike: (postId: string) => void;
  onToggleSave: (postId: string) => void;
  onShare: (post: PostItem) => void;
  onAddComment: (postId: string, text: string) => void;
  onReplyComment?: (postId: string, parentCommentId: string, text: string) => void;
  onLikeComment?: (postId: string, commentId: string) => void;
  onDeleteComment?: (postId: string, commentId: string) => void;
  onOpenGift: (post: PostItem) => void;
  onOpenReportBlock: (post: PostItem) => void;
  onDeleteVideo?: (post: PostItem) => void;
  onOpenPremium?: () => void;
  boostCampaigns?: BoostCampaignRecord[];
  onOpenBoost?: (post?: PostItem | null) => void;
  followsTick?: number;
  onOpenChannel?: (post: PostItem) => void;
}

function formatCompactCount(num?: number): string {
  const n = typeof num === 'number' && Number.isFinite(num) ? num : 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.max(0, n));
}

function getHandleFromAuthor(name?: string): string {
  const clean = (name || 'peaceverse24').trim();
  if (clean.startsWith('@')) return clean;
  const slug = clean.replace(/[^a-zA-Z0-9\u0980-\u09FF_-]/g, '');
  return `@${slug || 'peaceverse24'}`;
}

function getLetterInitial(name?: string, email?: string): string {
  const cleanName = (name || '').trim();
  if (
    cleanName &&
    cleanName.toLowerCase() !== 'member' &&
    cleanName.toLowerCase() !== 'user' &&
    cleanName.toLowerCase() !== 'guest'
  ) {
    const ch = cleanName.replace(/[^a-zA-Z0-9\u0980-\u09FF]/g, '').charAt(0);
    if (ch) return ch.toUpperCase();
  }
  const cleanEmail = (email || '').trim();
  if (cleanEmail) {
    const ch = cleanEmail.replace(/[^a-zA-Z0-9]/g, '').charAt(0);
    if (ch) return ch.toUpperCase();
  }
  return '';
}

const WatchAvatar: React.FC<{
  avatar?: string;
  name?: string;
  email?: string;
  sizeClass?: string;
}> = ({ avatar, name, email, sizeClass = 'w-9 h-9' }) => {
  const hasReal = Boolean(avatar && !isDefaultGeneratedAvatar(avatar));
  const initial = getLetterInitial(name, email);

  if (hasReal) {
    return (
      <img
        src={avatar}
        alt={name || 'Channel'}
        className={`${sizeClass} rounded-full object-cover border border-zinc-200 shrink-0`}
      />
    );
  }
  if (initial) {
    return (
      <span
        className={`${sizeClass} rounded-full bg-[#16A34A] text-white text-xs font-extrabold flex items-center justify-center shrink-0`}
      >
        {initial}
      </span>
    );
  }
  return (
    <span
      className={`${sizeClass} rounded-full bg-zinc-200 text-zinc-700 flex items-center justify-center shrink-0`}
    >
      <User className="w-4 h-4" />
    </span>
  );
};

const RelatedVideoRowCard: React.FC<{
  video: PostItem;
  onSelect: (video: PostItem) => void;
  onOpenMenu: (video: PostItem) => void;
}> = ({ video, onSelect, onOpenMenu }) => {
  const rawThumb =
    video.thumbnailUrl ||
    (video.mediaType === 'image' ? video.mediaUrl || video.mediaUrls?.[0] : undefined) ||
    (video.youtubeId ? `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg` : undefined);
  const resolvedThumb = useResolvedMediaUrl(rawThumb);
  const resolvedMedia = useResolvedMediaUrl(video.mediaUrl);
  const isBunny = isBunnyEmbedUrl(resolvedMedia || video.mediaUrl || '');
  const isDirectVideo =
    video.mediaType === 'video' &&
    Boolean(resolvedMedia) &&
    !isBunny &&
    !video.youtubeId &&
    !resolvedThumb;

  return (
    <article className="bg-white">
      <button
        type="button"
        onClick={() => onSelect(video)}
        className="relative aspect-video w-full bg-zinc-950 overflow-hidden block cursor-pointer group"
      >
        {resolvedThumb ? (
          <img
            src={resolvedThumb}
            alt={video.contentBangla || 'Peaceverse24 Video'}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            loading="lazy"
          />
        ) : isDirectVideo ? (
          <video
            src={resolvedMedia}
            muted
            playsInline
            preload="metadata"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-zinc-900 via-zinc-800 to-emerald-950 flex flex-col items-center justify-center p-4 text-center">
            <span className="w-12 h-12 rounded-full bg-[#DC2626] text-white flex items-center justify-center shadow-lg">
              <Play className="w-5 h-5 fill-white ml-0.5" />
            </span>
          </div>
        )}
        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/85 text-white text-[11px] font-bold tabular-nums">
          {video.isLive ? 'LIVE' : video.duration || '04:20'}
        </span>
      </button>

      <div className="px-3.5 py-3 flex items-start gap-3">
        <WatchAvatar
          avatar={video.author.avatar}
          name={video.author.name}
          sizeClass="w-9 h-9 mt-0.5"
        />
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(video)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect(video);
            }
          }}
          className="flex-1 min-w-0 cursor-pointer"
        >
          <h4 className="text-[14px] font-bold text-zinc-950 leading-snug line-clamp-2">
            {video.contentBangla || 'Peaceverse24 Video'}
          </h4>
          <p className="text-xs text-zinc-600 mt-0.5 truncate">
            {video.author.name} · {formatCompactCount(video.viewsCount ?? 0)} views ·{' '}
            {video.timeAgo || 'Just now'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenMenu(video)}
          aria-label="More options"
          className="w-8 h-8 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-600 shrink-0 cursor-pointer"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
};

export const YtVideoWatchModal: React.FC<YtVideoWatchModalProps> = ({
  post,
  relatedPosts = [],
  onSelectVideo,
  onClose,
  userProfile,
  isSubscribed,
  isOwnVideo = false,
  onToggleSubscribe,
  onToggleLike,
  onToggleSave,
  onShare,
  onAddComment,
  onReplyComment,
  onLikeComment,
  onDeleteComment,
  onOpenGift,
  onOpenReportBlock,
  onDeleteVideo,
  onOpenPremium,
  boostCampaigns = [],
  onOpenBoost,
  followsTick = 0,
  onOpenChannel,
}) => {
  const [bgMusicMuted, setBgMusicMuted] = useState(false);
  const [bgMusicPlaying, setBgMusicPlaying] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [commentsExpanded, setCommentsExpanded] = useState(false);
  const targetChannelKey = post?.authorId || post?.author.name || '';
  const [bellPref, setBellPref] = useState<BellNotificationPref>(() =>
    targetChannelKey ? getChannelBellPref(targetChannelKey) : 'all'
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const resolvedMedia = useResolvedMediaUrl(post?.mediaUrl);
  const resolvedThumb = useResolvedMediaUrl(post?.thumbnailUrl);
  const isBunny = isBunnyEmbedUrl(resolvedMedia || post?.mediaUrl || '');
  const isPlayableVideo = Boolean(
    !isBunny &&
      post?.mediaType === 'video' &&
      !post?.youtubeId &&
      resolvedMedia &&
      !/\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(resolvedMedia) &&
      !resolvedMedia.startsWith('data:image/')
  );
  const bgAudioUrl = post?.backgroundMusic?.audioUrl;
  const bgVolume = Math.max(0, Math.min(1, (post?.backgroundMusic?.volume ?? 70) / 100));

  useAttachVideoSrc(videoRef, isPlayableVideo ? resolvedMedia : undefined);

  const [liveSubscribersCount, setLiveSubscribersCount] = useState<number>(() =>
    post?.id?.startsWith('pv-yt-') ? Math.max(0, post.channelSubscribers ?? 0) : 0
  );

  React.useEffect(() => {
    if (!post) {
      setLiveSubscribersCount(0);
      return;
    }
    if (post.id.startsWith('pv-yt-')) {
      setLiveSubscribersCount(Math.max(0, post.channelSubscribers ?? 0) + (isSubscribed ? 1 : 0));
      return;
    }
    let active = true;
    const baseSub =
      typeof post.channelSubscribers === 'number' && post.channelSubscribers !== 120
        ? Math.max(0, post.channelSubscribers)
        : 0;
    setLiveSubscribersCount(baseSub);
    fetchMySubscribersFromFirestore(post.authorId, post.author.name)
      .then((subs) => {
        if (!active) return;
        const realCount = subs.length;
        setLiveSubscribersCount(Math.max(realCount, isSubscribed ? 1 : 0));
      })
      .catch(() => {
        if (active) setLiveSubscribersCount(isSubscribed ? 1 : baseSub);
      });
    return () => {
      active = false;
    };
  }, [post?.id, post?.authorId, post?.author?.name, post?.channelSubscribers, isSubscribed, followsTick]);

  React.useEffect(() => {
    setBellOpen(false);
    setShowMoreDetails(false);
    setCommentsExpanded(false);
    if (targetChannelKey) {
      setBellPref(getChannelBellPref(targetChannelKey));
    }
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0 });
    }
  }, [post?.id, targetChannelKey]);

  React.useEffect(() => {
    setBgMusicMuted(false);
    setBgMusicPlaying(false);
    const audio = bgAudioRef.current;
    if (!audio || !post || !bgAudioUrl) return;
    audio.volume = bgVolume;
    audio.currentTime = 0;
    audio
      .play()
      .then(() => setBgMusicPlaying(true))
      .catch(() => setBgMusicPlaying(false));
    return () => {
      audio.pause();
    };
  }, [post?.id, bgAudioUrl]);

  React.useEffect(() => {
    if (bgAudioRef.current) {
      bgAudioRef.current.volume = bgMusicMuted ? 0 : bgVolume;
    }
  }, [bgVolume, bgMusicMuted]);

  const upNextLongVideos = useMemo(() => {
    if (!post) return [];
    return relatedPosts
      .filter((p) => {
        if (p.id === post.id) return false;
        if (p.status === 'blocked' || p.status === 'rejected' || p.status === 'draft') return false;
        return isLongYouTubeVideoPost(p);
      })
      .slice(0, 12);
  }, [relatedPosts, post]);

  if (!post) return null;

  const toggleBgMusicPlay = () => {
    const audio = bgAudioRef.current;
    if (!audio) return;
    if (bgMusicPlaying) {
      audio.pause();
      setBgMusicPlaying(false);
    } else {
      audio.volume = bgMusicMuted ? 0 : bgVolume;
      audio
        .play()
        .then(() => setBgMusicPlaying(true))
        .catch(() => setBgMusicPlaying(false));
    }
  };

  const isLiked = Boolean(post.userReaction);
  const likesCount = post.reactions?.total ?? 0;
  const commentsCount = post.comments?.length ?? 0;
  const latestComment = commentsCount > 0 ? post.comments[commentsCount - 1] : null;
  const commentsEnabled = isOwnVideo ? userProfile.channelCommentsEnabled !== false : true;
  const hashtagsLine = (post.hashtags || [])
    .map((h) => (h.startsWith('#') ? h : `#${h}`))
    .slice(0, 3)
    .join(' ');

  const handleBellChange = (pref: BellNotificationPref) => {
    setBellPref(pref);
    if (targetChannelKey) {
      setChannelBellPref(targetChannelKey, pref);
    }
    setBellOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-4xl h-full sm:h-auto sm:max-h-[95vh] bg-white sm:rounded-2xl overflow-hidden flex flex-col shadow-2xl">
        {/* Sticky Top 16:9 YouTube Player (with compact Back/Close control) */}
        <div className="bg-black shrink-0 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Feed"
            className="absolute top-2.5 left-2.5 z-20 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 sm:hidden" />
            <X className="w-5 h-5 hidden sm:block" />
          </button>

          <div className="aspect-video w-full bg-black relative">
            {isBunny ? (
              <iframe
                src={resolvedMedia || post.mediaUrl}
                title={post.contentBangla || 'Peaceverse24 Video'}
                className="w-full h-full border-0"
                allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            ) : post.youtubeId ? (
              <iframe
                src={`https://www.youtube.com/embed/${post.youtubeId}?autoplay=1&rel=0`}
                title={post.contentBangla || 'Peaceverse24 Video'}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : isPlayableVideo ? (
              <video
                ref={videoRef}
                poster={resolvedThumb || undefined}
                controls
                autoPlay
                playsInline
                onPlay={() => {
                  if (bgAudioRef.current && bgAudioUrl) {
                    bgAudioRef.current.volume = bgMusicMuted ? 0 : bgVolume;
                    bgAudioRef.current
                      .play()
                      .then(() => setBgMusicPlaying(true))
                      .catch(() => {});
                  }
                }}
                onPause={() => {
                  if (bgAudioRef.current) {
                    bgAudioRef.current.pause();
                    setBgMusicPlaying(false);
                  }
                }}
                onEnded={() => {
                  if (bgAudioRef.current) {
                    bgAudioRef.current.pause();
                    setBgMusicPlaying(false);
                  }
                }}
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <div className="relative w-full h-full bg-black">
                <img
                  src={resolvedThumb || resolvedMedia || post.author.avatar}
                  alt={post.contentBangla}
                  className="w-full h-full object-cover"
                />
                {post.duration && (
                  <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/80 text-white text-xs font-bold tabular-nums">
                    {post.duration}
                  </span>
                )}
              </div>
            )}

            {bgAudioUrl && (
              <audio
                ref={bgAudioRef}
                src={bgAudioUrl}
                loop
                playsInline
                onEnded={() => setBgMusicPlaying(false)}
              />
            )}
          </div>
        </div>

        {/* Scrollable YouTube Watch Body */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto bg-white">
          <div className="px-3.5 sm:px-5 pt-3 pb-4 space-y-3">
            {/* 1. Title + Compact Single Metadata Line + "...more" */}
            <div>
              <h1 className="text-[17px] sm:text-xl font-extrabold text-zinc-950 leading-snug">
                {post.contentBangla || 'Peaceverse24 Video'}
              </h1>
              <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs text-zinc-600 mt-1">
                <span className="font-semibold text-zinc-900">
                  {getHandleFromAuthor(post.author.name)}
                </span>
                <span>{formatCompactCount(likesCount)} likes</span>
                <span>{formatCompactCount(post.viewsCount ?? 0)} views</span>
                <span>{post.timeAgo}</span>
                {hashtagsLine && (
                  <span className="text-zinc-700 font-medium truncate max-w-[160px]">
                    {hashtagsLine}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowMoreDetails((v) => !v)}
                  className="font-bold text-zinc-950 hover:underline inline-flex items-center gap-0.5 cursor-pointer ml-0.5"
                >
                  <span>{showMoreDetails ? 'less' : '...more'}</span>
                  {showMoreDetails ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {showMoreDetails && (
                <div className="mt-2.5 p-3 rounded-2xl bg-zinc-100 text-xs text-zinc-800 space-y-2">
                  {post.description && <p className="leading-relaxed">{post.description}</p>}
                  <p className="text-zinc-600 font-medium">
                    Category: <span className="text-zinc-900 font-bold">{post.category}</span>
                    {post.privacy === 'private' ? ' · Private' : ' · Public'}
                  </p>
                  {post.hashtags && post.hashtags.length > 0 && (
                    <p className="font-semibold text-[#16A34A]">
                      {post.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}
                    </p>
                  )}
                  {post.youtubeId && (
                    <a
                      href={`https://www.youtube.com/watch?v=${encodeURIComponent(post.youtubeId)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[#0866FF] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open original video link</span>
                    </a>
                  )}
                </div>
              )}

              {(post.backgroundMusic || post.musicTitle) && (
                <div className="mt-2.5 p-2.5 rounded-2xl bg-[#07110d] text-zinc-100 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {bgAudioUrl ? (
                      <button
                        type="button"
                        onClick={toggleBgMusicPlay}
                        aria-label={bgMusicPlaying ? 'Pause background music' : 'Play background music'}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                          bgMusicPlaying
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                        }`}
                      >
                        {bgMusicPlaying ? (
                          <Pause className="w-3.5 h-3.5 fill-white" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                        )}
                      </button>
                    ) : (
                      <span className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                        <Music className="w-4 h-4" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white truncate">
                        {post.backgroundMusic?.title || post.musicTitle}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Copyright Safe - Jamendo Music</span>
                      </span>
                    </div>
                  </div>

                  {bgAudioUrl && (
                    <button
                      type="button"
                      onClick={() => setBgMusicMuted((m) => !m)}
                      className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {bgMusicMuted ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5 text-red-400" />
                          <span>Muted</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Music {post.backgroundMusic?.volume ?? 70}%</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 2. Channel Row (YouTube Exact Layout: Avatar + Channel Name + Black Subscribe Pill) */}
            <div className="flex items-center justify-between gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenChannel?.(post);
                }}
                className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
              >
                <WatchAvatar
                  avatar={post.author.avatar}
                  name={post.author.name}
                  sizeClass="w-9 h-9"
                />
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-zinc-950 truncate group-hover:text-[#16A34A] group-hover:underline">
                    {post.author.name}
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate">
                    {formatCompactCount(liveSubscribersCount)} subscribers
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1.5 relative shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleSubscribe(post)}
                  className={`h-9 px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isSubscribed
                      ? 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                      : 'bg-zinc-950 hover:bg-zinc-800 text-white'
                  }`}
                >
                  {isSubscribed && <Check className="w-3.5 h-3.5" />}
                  <span>{isSubscribed ? 'Subscribed' : 'Subscribe'}</span>
                </button>

                {isSubscribed && (
                  <button
                    type="button"
                    onClick={() => setBellOpen((v) => !v)}
                    aria-label="Notification preference"
                    className="w-9 h-9 rounded-full bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center text-zinc-800 cursor-pointer"
                  >
                    {bellPref === 'none' ? (
                      <BellOff className="w-4 h-4 text-zinc-500" />
                    ) : bellPref === 'all' ? (
                      <BellRing className="w-4 h-4 text-[#16A34A]" />
                    ) : (
                      <Bell className="w-4 h-4 text-zinc-800" />
                    )}
                  </button>
                )}

                {isSubscribed && bellOpen && (
                  <div className="absolute right-0 top-11 z-30 w-44 bg-white border border-zinc-200 rounded-2xl shadow-xl py-1 text-xs">
                    {(
                      [
                        { id: 'all', label: 'All Notifications' },
                        { id: 'personalized', label: 'Personalized' },
                        { id: 'none', label: 'None (Muted)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleBellChange(opt.id)}
                        className={`w-full px-3.5 py-2 text-left font-bold flex items-center justify-between cursor-pointer ${
                          bellPref === opt.id
                            ? 'bg-emerald-50 text-[#16A34A]'
                            : 'text-zinc-800 hover:bg-zinc-50'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {bellPref === opt.id && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 3. Compact YouTube Horizontal Action Row */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
              <button
                type="button"
                onClick={() => onToggleLike(post.id)}
                className={`h-9 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                  isLiked
                    ? 'bg-red-50 text-[#DC2626] border border-red-200'
                    : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-900'
                }`}
              >
                <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-[#DC2626]' : ''}`} />
                <span>{likesCount > 0 ? formatCompactCount(likesCount) : 'Like'}</span>
              </button>

              <button
                type="button"
                onClick={() => onShare(post)}
                className="h-9 px-3.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleSave(post.id)}
                className={`h-9 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  post.isSaved
                    ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                    : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-900'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${post.isSaved ? 'fill-[#16A34A]' : ''}`} />
                <span>{post.isSaved ? 'Saved' : 'Save'}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenGift(post)}
                className="h-9 px-3.5 rounded-full bg-zinc-100 hover:bg-emerald-50 text-zinc-900 hover:text-[#16A34A] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Gift className="w-4 h-4 text-[#16A34A]" />
                <span>Gift ({post.goldenGiftsAmount || 0})</span>
              </button>

              {onOpenBoost && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBoost(post);
                  }}
                  className="h-9 px-3.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-[#16A34A]/30 text-[#15803D] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <TrendingUp className="w-4 h-4 text-[#16A34A]" />
                  <span>Boost</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenReportBlock(post)}
                className="h-9 px-3.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5 text-[#DC2626]" />
                <span>Report</span>
              </button>

              {isOwnVideo && onDeleteVideo && (
                <button
                  type="button"
                  onClick={() => onDeleteVideo(post)}
                  className="h-9 px-3.5 rounded-full bg-red-50 hover:bg-red-100 text-[#DC2626] border border-red-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>

            {/* 4. YouTube-Style Compact Comments Preview Card (Tap to expand full comments) */}
            {!commentsExpanded ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => setCommentsExpanded(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setCommentsExpanded(true);
                  }
                }}
                className="rounded-2xl bg-zinc-100 hover:bg-zinc-200/70 p-3 space-y-2 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-zinc-950">
                    <span>Comments</span>
                    <span className="font-semibold text-zinc-600">{commentsCount}</span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-zinc-600" />
                </div>

                <div className="flex items-center gap-2.5">
                  <WatchAvatar
                    avatar={
                      latestComment
                        ? latestComment.avatar
                        : userProfile.channelAvatar || userProfile.avatar
                    }
                    name={
                      latestComment
                        ? latestComment.author
                        : userProfile.channelName || userProfile.name
                    }
                    email={latestComment ? undefined : userProfile.email}
                    sizeClass="w-7 h-7"
                  />
                  {latestComment ? (
                    <p className="flex-1 text-xs text-zinc-800 truncate">
                      <span className="font-bold mr-1">{latestComment.author}:</span>
                      <span>{latestComment.text}</span>
                    </p>
                  ) : (
                    <span className="flex-1 h-8 px-3 rounded-full bg-white/80 text-xs text-zinc-500 flex items-center">
                      Comment...
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-zinc-50 border border-zinc-200 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-zinc-950">
                    Comments ({commentsCount})
                  </span>
                  <button
                    type="button"
                    onClick={() => setCommentsExpanded(false)}
                    className="h-7 px-2.5 rounded-full bg-zinc-200 hover:bg-zinc-300 text-zinc-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Close</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <YtCommentsPanel
                  compact
                  comments={post.comments || []}
                  userProfile={userProfile}
                  commentsEnabled={commentsEnabled}
                  isContentOwner={isOwnVideo}
                  onAddComment={(text) => onAddComment(post.id, text)}
                  onReplyComment={
                    onReplyComment
                      ? (parentId, text) => onReplyComment(post.id, parentId, text)
                      : undefined
                  }
                  onLikeComment={
                    onLikeComment ? (commentId) => onLikeComment(post.id, commentId) : undefined
                  }
                  onDeleteComment={
                    onDeleteComment ? (commentId) => onDeleteComment(post.id, commentId) : undefined
                  }
                />
              </div>
            )}
          </div>

          {/* 4.5 Native Sponsored / Active User Boosted Post directly below Comments */}
          <div className="border-t border-zinc-200">
            {boostCampaigns[0] ? (
              <BoostedFeedCard
                campaign={boostCampaigns[0]}
                variant="watch"
                onOpenPost={(pid) => {
                  const found = relatedPosts.find((r) => r.id === pid);
                  if (found && onSelectVideo) onSelectVideo(found);
                }}
                onOpenBoostModal={
                  onOpenBoost
                    ? () => {
                        onClose();
                        onOpenBoost(null);
                      }
                    : undefined
                }
              />
            ) : (
              <PeaceAdSlot
                placement="watch_top"
                isPremium={Boolean(
                  userProfile.isPremium &&
                    (!userProfile.premiumExpiresAt ||
                      Date.parse(userProfile.premiumExpiresAt) > Date.now())
                )}
                onUpgradePremium={() => {
                  onClose();
                  onOpenPremium?.();
                }}
              />
            )}
          </div>

          {/* 5. Recommended / Up Next 3m+ Videos Feed Directly Underneath with Native In-Feed Ad */}
          {upNextLongVideos.length > 0 && (
            <div className="border-t border-zinc-200 pt-2 pb-8 space-y-2">
              {upNextLongVideos.map((vid, idx) => (
                <React.Fragment key={vid.id}>
                  <RelatedVideoRowCard
                    video={vid}
                    onSelect={(selected) => {
                      if (onSelectVideo) {
                        onSelectVideo(selected);
                      }
                    }}
                    onOpenMenu={(selected) => onOpenReportBlock(selected)}
                  />
                  {idx === 0 && (
                    <div className="border-t border-zinc-200 pt-1">
                      <PeaceAdSlot
                        placement="watch_related"
                        isPremium={Boolean(
                          userProfile.isPremium &&
                            (!userProfile.premiumExpiresAt ||
                              Date.parse(userProfile.premiumExpiresAt) > Date.now())
                        )}
                        onUpgradePremium={() => {
                          onClose();
                          onOpenPremium?.();
                        }}
                      />
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
