import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Bell,
  BellOff,
  BellRing,
  Check,
  Clapperboard,
  Film,
  Info,
  Loader2,
  MapPin,
  Play,
  Share2,
  Tv,
  UserPlus,
  Video,
} from 'lucide-react';
import { PostItem, UserProfile } from '../../types';
import { useResolvedMediaUrl, isBunnyEmbedUrl } from '../../lib/mediaStorage';
import { isDefaultGeneratedAvatar } from '../../lib/firebase';
import {
  BellNotificationPref,
  fetchMySubscribersFromFirestore,
  getChannelBellPref,
  setChannelBellPref,
} from '../../lib/channelExtras';
import { buildChannelShareUrl, normalizeChannelHandle } from '../../utils/channelHandle';

interface YtPublicChannelViewProps {
  handle: string;
  channelProfile: UserProfile | null;
  channelPosts: PostItem[];
  initialSubscribersCount?: number;
  isLoading: boolean;
  notFound: boolean;
  isOwnChannel: boolean;
  isSubscribed: boolean;
  followsTick: number;
  onBackHome: () => void;
  onManageInStudio?: () => void;
  onWatchVideo: (post: PostItem) => void;
  onToggleSubscribe: (post: PostItem) => void;
  onShareChannel: (profile: UserProfile) => void;
}

function formatCompactViews(views?: number): string {
  const n = typeof views === 'number' && Number.isFinite(views) ? views : 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K views`;
  return `${Math.max(0, n)} views`;
}

const PublicChannelVideoTile: React.FC<{
  post: PostItem;
  isShort?: boolean;
  onWatch: (post: PostItem) => void;
}> = ({ post, isShort = false, onWatch }) => {
  const rawThumb =
    post.thumbnailUrl ||
    (post.mediaType === 'image' ? post.mediaUrl || post.mediaUrls?.[0] : undefined) ||
    (post.youtubeId ? `https://i.ytimg.com/vi/${post.youtubeId}/hqdefault.jpg` : undefined);
  const resolvedThumb = useResolvedMediaUrl(rawThumb);
  const resolvedMedia = useResolvedMediaUrl(post.mediaUrl);
  const isBunny = isBunnyEmbedUrl(resolvedMedia || post.mediaUrl || '');
  const isDirectVideo =
    post.mediaType === 'video' && Boolean(resolvedMedia) && !isBunny && !post.youtubeId && !resolvedThumb;

  return (
    <button
      type="button"
      onClick={() => onWatch(post)}
      className="group text-left bg-white border border-zinc-200 rounded-2xl overflow-hidden hover:border-zinc-300 hover:shadow-sm transition-all cursor-pointer flex flex-col"
    >
      <div
        className={`relative w-full bg-zinc-950 overflow-hidden ${
          isShort ? 'aspect-[9/16]' : 'aspect-video'
        }`}
      >
        {resolvedThumb ? (
          <img
            src={resolvedThumb}
            alt={post.contentBangla || 'Peaceverse24 Video'}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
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
          <div className="w-full h-full bg-gradient-to-br from-zinc-900 via-zinc-800 to-emerald-950 flex items-center justify-center p-3">
            <span className="w-12 h-12 rounded-full bg-[#DC2626] text-white flex items-center justify-center shadow-lg">
              <Play className="w-5 h-5 fill-white ml-0.5" />
            </span>
          </div>
        )}

        <span
          className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-md text-[11px] font-bold text-white tabular-nums ${
            post.isLive ? 'bg-[#DC2626]' : 'bg-black/80'
          }`}
        >
          {post.isLive ? 'LIVE' : post.duration || (isShort ? 'Short' : post.mediaType === 'image' ? 'Photo' : 'Video')}
        </span>
      </div>

      <div className="p-3 flex-1 flex flex-col justify-between gap-1">
        <h3 className="text-sm font-bold text-zinc-950 leading-snug line-clamp-2 group-hover:text-[#DC2626] transition-colors">
          {post.contentBangla || 'Peaceverse24 Video'}
        </h3>
        <p className="text-xs text-zinc-500 tabular-nums truncate">
          {formatCompactViews(post.viewsCount)} · {post.timeAgo || 'Recently'}
        </p>
      </div>
    </button>
  );
};

export const YtPublicChannelView: React.FC<YtPublicChannelViewProps> = ({
  handle,
  channelProfile,
  channelPosts,
  initialSubscribersCount = 0,
  isLoading,
  notFound,
  isOwnChannel,
  isSubscribed,
  followsTick,
  onBackHome,
  onManageInStudio,
  onWatchVideo,
  onToggleSubscribe,
  onShareChannel,
}) => {
  const [activeSection, setActiveSection] = useState<'videos' | 'shorts' | 'about'>('videos');
  const [liveSubscribersCount, setLiveSubscribersCount] = useState<number>(initialSubscribersCount);
  const [bellOpen, setBellOpen] = useState(false);
  const [bellPref, setBellPref] = useState<BellNotificationPref>('personalized');

  const resolvedBannerUrl = useResolvedMediaUrl(
    channelProfile?.channelBanner || channelProfile?.coverPhoto || ''
  );
  const resolvedAvatarUrl = useResolvedMediaUrl(
    channelProfile?.channelAvatar || channelProfile?.avatar || ''
  );

  const displayName = channelProfile?.channelName || channelProfile?.name || `@${handle}`;
  const cleanHandle = normalizeChannelHandle(
    channelProfile?.channelHandle || channelProfile?.username || handle,
    displayName
  );
  const targetChannelId = channelProfile?.id || cleanHandle;

  useEffect(() => {
    setLiveSubscribersCount(Math.max(0, initialSubscribersCount));
  }, [initialSubscribersCount, targetChannelId]);

  useEffect(() => {
    setBellPref(getChannelBellPref(targetChannelId));
    setBellOpen(false);
  }, [targetChannelId]);

  useEffect(() => {
    if (!channelProfile?.id) return;
    let cancelled = false;
    fetchMySubscribersFromFirestore(channelProfile.id, displayName)
      .then((list) => {
        if (!cancelled) {
          setLiveSubscribersCount(list.length);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [channelProfile?.id, displayName, followsTick]);

  const longVideos = useMemo(
    () =>
      channelPosts.filter(
        (p) => p.status !== 'draft' && p.status !== 'rejected' && !(p.isShort || p.videoKind === 'reel')
      ),
    [channelPosts]
  );

  const shortVideos = useMemo(
    () =>
      channelPosts.filter(
        (p) => p.status !== 'draft' && p.status !== 'rejected' && Boolean(p.isShort || p.videoKind === 'reel')
      ),
    [channelPosts]
  );

  const totalViews = useMemo(
    () => channelPosts.reduce((sum, p) => sum + (Number(p.viewsCount) || 0), 0),
    [channelPosts]
  );

  useEffect(() => {
    if (longVideos.length === 0 && shortVideos.length > 0) {
      setActiveSection('shorts');
    } else {
      setActiveSection('videos');
    }
  }, [cleanHandle, longVideos.length, shortVideos.length]);

  const shareUrl = useMemo(() => {
    if (channelProfile) return buildChannelShareUrl(channelProfile);
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://peaceverse24.com';
    return `${origin.replace(/\/+$/, '')}/@${encodeURIComponent(cleanHandle)}`;
  }, [channelProfile, cleanHandle]);

  const handleSubscribePress = () => {
    if (!channelProfile) return;
    const nextSubscribed = !isSubscribed;
    setLiveSubscribersCount((prev) => Math.max(0, prev + (nextSubscribed ? 1 : -1)));
    const syntheticPost: PostItem = {
      id: `channel-sub-${targetChannelId}`,
      authorId: channelProfile.id,
      author: {
        name: displayName,
        avatar: resolvedAvatarUrl || channelProfile.avatar || '/icon-192.png',
        verified: Boolean(channelProfile.verified),
      },
      timeAgo: 'Now',
      isPublic: true,
      contentBangla: displayName,
      mediaType: 'none',
      category: 'Community',
      reactions: {
        total: 0,
        likeCount: 0,
        loveCount: 0,
        subhanallahCount: 0,
        mashaallahCount: 0,
      },
      comments: [],
      sharesCount: 0,
      isSaved: false,
    };
    onToggleSubscribe(syntheticPost);
  };

  if (isLoading && !channelProfile) {
    return (
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 pb-28">
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[44px] px-3.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>হোম</span>
          </button>
          <span className="text-xs font-bold text-zinc-500">@{cleanHandle}</span>
        </div>

        <div className="rounded-3xl border border-zinc-200 bg-white overflow-hidden">
          <div className="h-36 sm:h-48 bg-zinc-100 animate-pulse" />
          <div className="p-5 flex flex-col items-center sm:items-start gap-3">
            <div className="w-20 h-20 rounded-full bg-zinc-200 animate-pulse" />
            <div className="h-6 w-48 bg-zinc-200 rounded-lg animate-pulse" />
            <div className="h-4 w-64 bg-zinc-100 rounded-lg animate-pulse" />
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-500 pt-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#16A34A]" />
              <span>@{cleanHandle} চ্যানেল লোড হচ্ছে...</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !channelProfile) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 pb-28">
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 sm:p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-zinc-100 text-zinc-700 mx-auto flex items-center justify-center">
            <Tv className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-extrabold text-zinc-950">@{cleanHandle}</h1>
            <p className="text-sm text-zinc-600">
              এই চ্যানেলটি এখনো তৈরি হয়নি অথবা লিংকটি পাওয়া যায়নি।
            </p>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[46px] px-6 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>হোম পেজে যান</span>
          </button>
        </div>
      </div>
    );
  }

  const avatarSrc =
    resolvedAvatarUrl && !isDefaultGeneratedAvatar(resolvedAvatarUrl)
      ? resolvedAvatarUrl
      : channelProfile.avatar ||
        `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=16a34a,1877f2,0ea5e9`;

  const displaySubs = Math.max(0, liveSubscribersCount);
  const totalMediaCount = longVideos.length + shortVideos.length;

  return (
    <div className="max-w-5xl mx-auto pb-28">
      {/* Sticky Channel Top Navigation Bar */}
      <div className="sticky top-14 z-20 bg-white/95 backdrop-blur-sm border-b border-zinc-200 px-3 sm:px-5 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackHome}
          className="min-h-[44px] px-3 rounded-full hover:bg-zinc-100 text-zinc-900 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোম</span>
        </button>

        <span className="text-xs sm:text-sm font-bold text-zinc-700 truncate">
          @{cleanHandle}
        </span>

        <div className="flex items-center gap-1.5">
          {isOwnChannel && onManageInStudio && (
            <button
              type="button"
              onClick={onManageInStudio}
              className="min-h-[40px] px-3 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Clapperboard className="w-3.5 h-3.5 text-[#16A34A]" />
              <span className="hidden sm:inline">My Studio</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onShareChannel(channelProfile)}
            className="min-h-[40px] px-3.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 text-[#16A34A]" />
            <span>Share</span>
          </button>
        </div>
      </div>

      {/* Channel Banner */}
      <div className="relative h-32 sm:h-48 w-full bg-gradient-to-br from-zinc-900 via-zinc-900 to-emerald-950 overflow-hidden sm:rounded-b-3xl">
        {resolvedBannerUrl ? (
          <img
            src={resolvedBannerUrl}
            alt={`${displayName} banner`}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-between px-5 sm:px-8">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Peaceverse24 Channel
              </p>
              <p className="text-lg sm:text-2xl font-extrabold text-white truncate mt-0.5">
                {displayName}
              </p>
            </div>
            <Tv className="w-12 h-12 text-white/15 shrink-0" />
          </div>
        )}
      </div>

      {/* YouTube-Style Channel Header + Large Prominent Subscribe Button */}
      <section className="px-4 sm:px-6 pt-4 pb-4 bg-white border-b border-zinc-200">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <img
            src={avatarSrc}
            alt={displayName}
            className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-4 border-white shadow-md -mt-12 sm:-mt-14 relative z-10 bg-zinc-100 shrink-0"
          />

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950 tracking-tight truncate">
                {displayName}
              </h1>
              {channelProfile.verified && (
                <BadgeCheck className="w-5 h-5 text-[#16A34A] shrink-0" />
              )}
            </div>

            <p className="text-xs sm:text-sm text-zinc-600 font-semibold mt-0.5 tabular-nums">
              @{cleanHandle} · {displaySubs.toLocaleString()} {displaySubs === 1 ? 'subscriber' : 'subscribers'} ·{' '}
              {totalMediaCount.toLocaleString()} {totalMediaCount === 1 ? 'video' : 'videos'}
            </p>

            {channelProfile.bio && (
              <p className="text-xs sm:text-sm text-zinc-700 mt-1.5 line-clamp-2 max-w-2xl">
                {channelProfile.bio}
              </p>
            )}
          </div>
        </div>

        {/* Big YouTube-Style Subscribe Action Bar Right at Top */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5 relative">
          <button
            type="button"
            onClick={handleSubscribePress}
            className={`min-h-[48px] flex-1 sm:flex-none sm:min-w-[210px] px-7 rounded-full text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] shadow-xs ${
              isSubscribed
                ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-950 border border-zinc-300'
                : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
            }`}
          >
            {isSubscribed ? (
              <>
                <Check className="w-4 h-4 text-[#16A34A]" />
                <span>Subscribed</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Subscribe</span>
              </>
            )}
          </button>

          {isSubscribed && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((v) => !v)}
                aria-label="Notification preference"
                className="min-h-[48px] min-w-[48px] px-3.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 inline-flex items-center justify-center gap-1.5 text-xs font-extrabold cursor-pointer"
              >
                {bellPref === 'none' ? (
                  <BellOff className="w-4 h-4 text-zinc-600" />
                ) : bellPref === 'all' ? (
                  <BellRing className="w-4 h-4 text-[#16A34A]" />
                ) : (
                  <Bell className="w-4 h-4 text-zinc-800" />
                )}
              </button>

              {bellOpen && (
                <div className="absolute left-0 sm:right-0 sm:left-auto top-13 z-30 w-48 bg-white border border-zinc-200 rounded-2xl shadow-xl py-1 text-xs">
                  {(
                    [
                      { id: 'all', label: 'All Notifications' },
                      { id: 'personalized', label: 'Personalized' },
                      { id: 'none', label: 'Muted' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setChannelBellPref(targetChannelId, opt.id);
                        setBellPref(opt.id);
                        setBellOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left font-bold flex items-center justify-between cursor-pointer ${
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
          )}

          <button
            type="button"
            onClick={() => onShareChannel(channelProfile)}
            className="min-h-[48px] px-5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-4 h-4 text-[#16A34A]" />
            <span>Share Channel</span>
          </button>
        </div>
      </section>

      {/* Channel Tabs: Videos | Shorts | About */}
      <div className="bg-white border-b border-zinc-200 px-3 sm:px-6 flex items-center gap-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveSection('videos')}
          className={`min-h-[44px] px-4 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeSection === 'videos'
              ? 'border-zinc-950 text-zinc-950'
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Video className="w-4 h-4" />
          <span>Videos ({longVideos.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('shorts')}
          className={`min-h-[44px] px-4 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeSection === 'shorts'
              ? 'border-zinc-950 text-zinc-950'
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>Shorts ({shortVideos.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('about')}
          className={`min-h-[44px] px-4 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeSection === 'about'
              ? 'border-zinc-950 text-zinc-950'
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Info className="w-4 h-4" />
          <span>About</span>
        </button>
      </div>

      {/* Tab Content */}
      <div className="px-3 sm:px-6 py-4">
        {activeSection === 'videos' && (
          longVideos.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {longVideos.map((post) => (
                <PublicChannelVideoTile
                  key={post.id}
                  post={post}
                  onWatch={onWatchVideo}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
              এই চ্যানেলে এখনো কোনো ভিডিও আপলোড করা হয়নি।
            </div>
          )
        )}

        {activeSection === 'shorts' && (
          shortVideos.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-3.5">
              {shortVideos.map((post) => (
                <PublicChannelVideoTile
                  key={post.id}
                  post={post}
                  isShort
                  onWatch={onWatchVideo}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
              এই চ্যানেলে এখনো কোনো Shorts নেই।
            </div>
          )
        )}

        {activeSection === 'about' && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 text-sm text-zinc-700">
            <h2 className="text-base font-extrabold text-zinc-950">চ্যানেল পরিচিতি</h2>
            <p className="leading-relaxed">
              {channelProfile.bio || `${displayName} (@${cleanHandle}) — Peaceverse24 Creator Channel`}
            </p>
            <div className="pt-2 border-t border-zinc-100 space-y-2 text-xs text-zinc-600 tabular-nums">
              <p>
                <span className="font-bold text-zinc-900">চ্যানেল লিংক:</span>{' '}
                <span className="text-[#16A34A] font-semibold break-all">{shareUrl}</span>
              </p>
              {channelProfile.channelCategory && (
                <p>
                  <span className="font-bold text-zinc-900">ক্যাটাগরি:</span>{' '}
                  {channelProfile.channelCategory}
                </p>
              )}
              {channelProfile.location && (
                <p className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{channelProfile.location}</span>
                </p>
              )}
              <p>
                <span className="font-bold text-zinc-900">মোট সাবস্ক্রাইবার:</span>{' '}
                {displaySubs.toLocaleString()}
              </p>
              <p>
                <span className="font-bold text-zinc-900">মোট ভিউ:</span>{' '}
                {totalViews.toLocaleString()}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
