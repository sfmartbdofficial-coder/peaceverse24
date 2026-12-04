import React, { useMemo, useState } from 'react';
import {
  Film,
  Play,
  Plus,
  SearchX,
  ChevronRight,
  Radio,
  Users,
  BadgeCheck,
  Loader2,
  X,
  TrendingUp,
  MoreVertical,
  BookOpen,
  Sparkles,
} from 'lucide-react';
import { BoostCampaignRecord, PeaceLiveRoom, PostItem, SearchedUserProfile } from '../../types';
import { YtVideoCard } from './YtVideoCard';
import { isTargetFollowedLocally } from '../../lib/firebase';
import { useResolvedMediaUrl } from '../../lib/mediaStorage';
import { isShortDurationPost } from '../../utils/videoDuration';
import { PeaceAdSlot } from '../ads/PeaceAdSlot';
import { BoostedFeedCard } from '../boost/BoostedFeedCard';
import { HUB_CARDS, HubPageId } from '../hubs/hubCatalog';

interface YtHomeFeedProps {
  posts: PostItem[];
  liveRooms?: PeaceLiveRoom[];
  isAuthenticated?: boolean;
  currentUserId?: string;
  currentUserName?: string;
  searchQuery: string;
  searchedUsers?: SearchedUserProfile[];
  searchedPosts?: PostItem[];
  isSearching?: boolean;
  blockedCreatorIds: string[];
  followsTick: number;
  onToggleSubscribe: (post: PostItem) => void;
  onWatchVideo: (post: PostItem) => void;
  onOpenShortsAt: (postId?: string) => void;
  onOpenLiveRoom?: (roomId: string) => void;
  onToggleLike: (postId: string) => void;
  onOpenComments: (post: PostItem) => void;
  onShare: (post: PostItem) => void;
  onToggleSave: (postId: string) => void;
  onOpenGift: (post: PostItem) => void;
  onOpenReportBlock: (post: PostItem) => void;
  onDeleteVideo?: (post: PostItem) => void;
  onOpenUpload: () => void;
  onOpenLive?: () => void;
  onOpenUserProfile?: (user: SearchedUserProfile) => void;
  onClearSearch?: () => void;
  isPremium?: boolean;
  onOpenPremium?: () => void;
  boostCampaigns?: BoostCampaignRecord[];
  onOpenBoost?: (post?: PostItem | null) => void;
  onOpenChannel?: (post: PostItem) => void;
  onOpenHubPage?: (hubId: HubPageId) => void;
}

const CATEGORIES = [
  'All',
  'Quran',
  'Lectures',
  'Nasheed',
  'Kids',
  'Hadith',
  'Bangla',
];

const ShortShelfCard: React.FC<{
  post: PostItem;
  onClick: () => void;
}> = ({ post, onClick }) => {
  const thumb = useResolvedMediaUrl(
    post.thumbnailUrl || (post.mediaType === 'image' ? post.mediaUrl : undefined)
  );
  const media = useResolvedMediaUrl(post.mediaUrl);

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative w-[136px] sm:w-[152px] aspect-[9/16] rounded-2xl overflow-hidden bg-zinc-900 shrink-0 group text-left cursor-pointer border border-zinc-200 shadow-xs"
    >
      {thumb ? (
        <img
          src={thumb}
          alt={post.contentBangla}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
      ) : media && !media.includes('iframe.mediadelivery.net') ? (
        <video
          src={media}
          muted
          playsInline
          preload="metadata"
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-b from-emerald-900 via-zinc-900 to-black flex items-center justify-center">
          <Play className="w-8 h-8 text-white fill-white opacity-90" />
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#DC2626] text-white text-[10px] font-extrabold">
        {post.duration || '0:45'}
      </span>
      <div className="absolute bottom-2.5 inset-x-2.5">
        <p className="text-xs font-bold text-white line-clamp-2 leading-snug">
          {post.contentBangla || 'Peace Short'}
        </p>
        <p className="text-[10px] text-white/75 mt-0.5 truncate">
          {Math.max(0, post.viewsCount ?? 0).toLocaleString()} views · {post.author.name}
        </p>
      </div>
    </button>
  );
};

const ShortGridTileCard: React.FC<{
  post: PostItem;
  onClick: () => void;
  onMore?: (post: PostItem) => void;
}> = ({ post, onClick, onMore }) => {
  const thumb = useResolvedMediaUrl(
    post.thumbnailUrl || (post.mediaType === 'image' ? post.mediaUrl : undefined)
  );
  const media = useResolvedMediaUrl(post.mediaUrl);

  return (
    <div className="relative aspect-[9/14] rounded-xl overflow-hidden bg-zinc-900 group border border-zinc-200/70">
      <button
        type="button"
        onClick={onClick}
        className="w-full h-full block text-left cursor-pointer"
      >
        {thumb ? (
          <img
            src={thumb}
            alt={post.contentBangla}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : media && !media.includes('iframe.mediadelivery.net') ? (
          <video
            src={media}
            muted
            playsInline
            preload="metadata"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-b from-emerald-900 via-zinc-900 to-black flex items-center justify-center">
            <Play className="w-8 h-8 text-white fill-white opacity-90" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
        <div className="absolute bottom-2.5 inset-x-2.5">
          <p className="text-[13px] font-bold text-white line-clamp-2 leading-snug drop-shadow-sm">
            {post.contentBangla || 'Peace Short'}
          </p>
        </div>
      </button>

      {onMore && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onMore(post);
          }}
          aria-label="Short options"
          className="absolute top-1.5 right-1.5 w-8 h-8 rounded-full bg-black/35 hover:bg-black/65 text-white flex items-center justify-center cursor-pointer transition-colors"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

export const YtHomeFeed: React.FC<YtHomeFeedProps> = ({
  posts,
  liveRooms = [],
  isAuthenticated = false,
  currentUserId,
  currentUserName,
  searchQuery,
  searchedUsers = [],
  searchedPosts = [],
  isSearching = false,
  blockedCreatorIds,
  followsTick,
  onToggleSubscribe,
  onWatchVideo,
  onOpenShortsAt,
  onOpenLiveRoom,
  onToggleLike,
  onOpenComments,
  onShare,
  onToggleSave,
  onOpenGift,
  onOpenReportBlock,
  onDeleteVideo,
  onOpenUpload,
  onOpenLive,
  onOpenUserProfile,
  onClearSearch,
  isPremium = false,
  onOpenPremium,
  boostCampaigns = [],
  onOpenBoost,
  onOpenChannel,
  onOpenHubPage,
}) => {
  const [selectedCategory, setSelectedCategory] = useState('All');

  const blockedSet = useMemo(() => new Set(blockedCreatorIds), [blockedCreatorIds]);
  const isSearchActive = searchQuery.trim().length > 0;

  const visibleLiveRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveRooms.filter((r) => {
      if (r.isPrivateSolo || r.liveType === 'solo') return false;
      if (blockedSet.has(r.hostId) || blockedSet.has(r.hostName)) return false;
      if (selectedCategory !== 'All') {
        const key = selectedCategory.toLowerCase();
        const hay = `${r.category || ''} ${r.title || ''}`.toLowerCase();
        if (!hay.includes(key)) return false;
      }
      if (q) {
        const hay = `${r.title || ''} ${r.hostName || ''} ${r.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [liveRooms, blockedSet, selectedCategory, searchQuery]);

  const unblockedVideoPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matchesFilters = (p: PostItem, checkText: boolean) => {
      if (p.status === 'blocked' || p.status === 'rejected' || p.status === 'draft') return false;
      const isOwnPost =
        Boolean(currentUserId && p.authorId && p.authorId === currentUserId) ||
        Boolean(
          isAuthenticated &&
            currentUserName &&
            p.author?.name?.trim().toLowerCase() === currentUserName.trim().toLowerCase()
        );
      if ((p.privacy === 'private' || p.isPublic === false) && !isOwnPost) return false;
      const authorKey = p.authorId || p.author.name;
      if (blockedSet.has(authorKey) || blockedSet.has(p.author.name)) return false;

      if (selectedCategory !== 'All') {
        const cat = (p.category || '').toLowerCase();
        const text = `${p.contentBangla || ''} ${(p.hashtags || []).join(' ')}`.toLowerCase();
        const key = selectedCategory.toLowerCase();
        if (!cat.includes(key) && !text.includes(key)) return false;
      }

      if (checkText && q) {
        const hay = `${p.contentBangla || ''} ${p.description || ''} ${p.author.name} ${p.category || ''} ${(p.hashtags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    };

    if (!q) {
      return posts.filter((p) => matchesFilters(p, false));
    }

    // Merge remote Meilisearch/Supabase post hits first, then matching local feed posts
    const byId = new Map<string, PostItem>();
    for (const remotePost of searchedPosts) {
      if (matchesFilters(remotePost, false) && !byId.has(remotePost.id)) {
        byId.set(remotePost.id, remotePost);
      }
    }
    for (const localPost of posts) {
      if (matchesFilters(localPost, true) && !byId.has(localPost.id)) {
        byId.set(localPost.id, localPost);
      }
    }
    return Array.from(byId.values());
  }, [posts, searchedPosts, blockedSet, selectedCategory, searchQuery]);

  const visibleSearchedUsers = useMemo(() => {
    if (!isSearchActive) return [];
    return searchedUsers.filter(
      (u) => !blockedSet.has(u.id) && !blockedSet.has(u.displayName)
    );
  }, [isSearchActive, searchedUsers, blockedSet]);

  // 1s to 3m (<= 180s) -> TikTok-style Short
  const shortsList = useMemo(() => {
    return unblockedVideoPosts.filter((p) => isShortDurationPost(p));
  }, [unblockedVideoPosts]);

  // 3m+ (> 180s) -> YouTube-style Long Video ranked by Native Peaceverse Smart Feed Algorithm
  // (Engagement + Watch Views + Creator Follow Affinity + Time-Decay Freshness — 0 external servers required)
  const mainVideos = useMemo(() => {
    void followsTick;
    const filtered = unblockedVideoPosts.filter((p) => !isShortDurationPost(p));
    if (isSearchActive) return filtered;

    const nowMs = Date.now();
    const scoreVideo = (p: PostItem, originalIdx: number): number => {
      const reactionsScore = (p.reactions?.total || 0) * 2.5;
      const commentsScore = (p.comments?.length || 0) * 4;
      const sharesScore = (p.sharesCount || 0) * 5;
      const viewsScore = Math.log10(Math.max(10, p.viewsCount || 10)) * 6;
      const isFollowed = isTargetFollowedLocally(p.authorId, p.author.name);
      const followAffinity = isFollowed ? 18 : 0;
      const createdMs = p.createdAtMillis || 0;
      const ageHours = createdMs > 0 ? Math.max(0.2, (nowMs - createdMs) / 3600000) : 24 + originalIdx * 6;
      const freshnessBoost = 25 / (1 + ageHours / 18);
      return reactionsScore + commentsScore + sharesScore + viewsScore + followAffinity + freshnessBoost;
    };

    return filtered
      .map((post, idx) => ({ post, score: scoreVideo(post, idx) }))
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.post);
  }, [unblockedVideoPosts, isSearchActive, followsTick]);

  // Split long videos into chunks of 4 so a 2x2 Shorts Grid appears after every 4 videos
  const videoChunks = useMemo(() => {
    const chunks: PostItem[][] = [];
    const CHUNK_SIZE = 4;
    for (let i = 0; i < mainVideos.length; i += CHUNK_SIZE) {
      chunks.push(mainVideos.slice(i, i + CHUNK_SIZE));
    }
    return chunks;
  }, [mainVideos]);

  const getShortsBlockForChunk = (chunkIdx: number): PostItem[] => {
    if (shortsList.length === 0) return [];
    const count = Math.min(4, shortsList.length);
    const offset = shortsList.length > 4 ? (chunkIdx * 4 + 4) % shortsList.length : 0;
    const picked: PostItem[] = [];
    for (let i = 0; i < count; i++) {
      picked.push(shortsList[(offset + i) % shortsList.length]);
    }
    return picked;
  };

  return (
    <div className="max-w-7xl mx-auto pb-24">
      {/* Category Chip Strip + Live Rooms Button */}
      <div className="sticky top-14 z-30 bg-white/95 backdrop-blur-sm border-b border-zinc-200 px-3 sm:px-5 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {onOpenLive && (
          <button
            type="button"
            onClick={onOpenLive}
            className="h-9 px-3.5 rounded-lg bg-gradient-to-r from-[#DC2626] to-[#E11D48] hover:brightness-110 text-white text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 shadow-sm shadow-red-500/25 cursor-pointer transition-all active:scale-95"
          >
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>Live</span>
          </button>
        )}
        {onOpenBoost && (
          <button
            type="button"
            onClick={() => onOpenBoost(null)}
            className="h-9 px-3.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-all active:scale-95"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Boost</span>
          </button>
        )}
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`h-9 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              selectedCategory === cat
                ? 'bg-zinc-950 text-white'
                : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* People / Users Results ON TOP when searching (Meilisearch users index + Supabase fallback) */}
      {isSearchActive && (visibleSearchedUsers.length > 0 || isSearching) && (
        <section className="px-3 sm:px-5 pt-4 pb-2 border-b border-zinc-200/80">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-[#16A34A]/10 text-[#16A34A] flex items-center justify-center">
                <Users className="w-4 h-4" />
              </span>
              <h2 className="text-sm sm:text-base font-extrabold text-zinc-950 tracking-tight">
                People &amp; Channels
              </h2>
              {visibleSearchedUsers.length > 0 && (
                <span className="text-xs font-semibold text-zinc-500">
                  ({visibleSearchedUsers.length})
                </span>
              )}
              {isSearching && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#16A34A]" />
              )}
            </div>
            {onClearSearch && (
              <button
                type="button"
                onClick={onClearSearch}
                className="text-xs font-bold text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {visibleSearchedUsers.length > 0 && (
            <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-2">
              {visibleSearchedUsers.map((person) => {
                void followsTick;
                const isSub = isTargetFollowedLocally(person.id, person.displayName);
                const fallbackAvatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                  person.displayName || 'User'
                )}&backgroundColor=16a34a,0866ff`;

                return (
                  <div
                    key={person.id}
                    className="min-w-[235px] max-w-[260px] p-3 rounded-2xl bg-white border border-zinc-200 shadow-2xs flex items-center justify-between gap-2.5 shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile?.(person)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <img
                        src={person.avatar || fallbackAvatar}
                        alt={person.displayName}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = fallbackAvatar;
                        }}
                        className="w-11 h-11 rounded-full object-cover border border-zinc-200 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="text-xs sm:text-sm font-extrabold text-zinc-950 group-hover:underline truncate">
                            {person.displayName}
                          </span>
                          {person.verified && (
                            <BadgeCheck className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {person.username ? `@${person.username}` : person.bio || person.location || 'Peaceverse Member'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onToggleSubscribe({
                          id: `user-${person.id}`,
                          authorId: person.id,
                          author: {
                            name: person.displayName,
                            avatar: person.avatar || fallbackAvatar,
                            verified: Boolean(person.verified),
                          },
                          timeAgo: 'Now',
                          isPublic: true,
                          contentBangla: '',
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
                        })
                      }
                      className={`h-8 px-2.5 rounded-full text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                        isSub
                          ? 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                          : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                      }`}
                    >
                      {isSub ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Big Home Page Top Banner: AI Quran Teacher - Learn with AI */}
      {!isSearchActive && (
        <section className="px-3 sm:px-5 pt-4">
          <div className="rounded-2xl bg-gradient-to-r from-[#0E5A3D] via-[#0B4D34] to-[#083B27] border-2 border-[#D4AF37] p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#D4AF37] text-[#0E5A3D] flex items-center justify-center shrink-0 shadow">
                <BookOpen className="w-7 h-7" />
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#D4AF37] uppercase tracking-wide">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Peaceverse24 Academy · No Ads</span>
                </div>
                <h2 className="text-base sm:text-xl font-black text-white leading-tight mt-0.5">
                  AI Quran Teacher - Learn with AI
                </h2>
                <p className="text-xs text-emerald-100 mt-0.5 truncate">
                  Qaida · Ampara · 114 Surahs · মাখরাজ, মাদ্দ ও সার্টিফিকেট
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenHubPage?.('quran_teacher')}
              className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] hover:brightness-105 text-zinc-950 text-xs sm:text-sm font-black whitespace-nowrap shrink-0 cursor-pointer transition-transform active:scale-95 shadow"
            >
              Start Learning
            </button>
          </div>
        </section>
      )}

      {/* 8-Card Horizontal Feature Shelf (Top of Home Feed, above Shorts) */}
      {!isSearchActive && (
        <section className="px-3 sm:px-5 pt-4 pb-2 border-b border-zinc-200/80">
          <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-2">
            {HUB_CARDS.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => onOpenHubPage?.(card.id)}
                className={`group w-[166px] sm:w-[196px] shrink-0 rounded-2xl overflow-hidden border text-left flex flex-col cursor-pointer transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98] shadow-xs ${card.accentClass}`}
              >
                <div className="relative w-full h-[138px] sm:h-[158px] overflow-hidden shrink-0 bg-zinc-950">
                  {card.customVisual === 'global_azan_map' ? (
                    <div className="w-full h-full bg-gradient-to-br from-[#061224] via-[#0B2242] to-[#040B16] flex items-center justify-center p-2">
                      <svg
                        viewBox="0 0 240 150"
                        className="w-full h-full"
                        aria-hidden="true"
                      >
                        <rect width="240" height="150" fill="none" />
                        <g fill="#123159" stroke="#D4AF37" strokeOpacity="0.45" strokeWidth="0.9">
                          <path d="M20,30 L52,22 L75,35 L60,65 L40,72 L24,48 Z" />
                          <path d="M56,78 L78,84 L85,112 L68,136 L55,118 Z" />
                          <path d="M108,28 L142,24 L148,46 L112,50 Z" />
                          <path d="M108,56 L138,54 L152,78 L140,115 L118,108 L106,76 Z" />
                          <path d="M138,32 L195,24 L218,52 L200,82 L168,86 L146,66 Z" />
                          <path d="M188,96 L218,94 L224,118 L196,124 Z" />
                        </g>
                        {[
                          { x: 132, y: 66 },
                          { x: 174, y: 64 },
                          { x: 126, y: 42 },
                          { x: 158, y: 54 },
                          { x: 52, y: 46 },
                        ].map((pt, idx) => (
                          <g key={idx}>
                            <circle cx={pt.x} cy={pt.y} r="7" fill="#10B981" fillOpacity="0.3" />
                            <circle cx={pt.x} cy={pt.y} r="3.2" fill="#34D399" stroke="#FEF3C7" strokeWidth="0.8" />
                          </g>
                        ))}
                      </svg>
                    </div>
                  ) : card.customVisual === 'quran_teacher_card' ? (
                    <div className="w-full h-full bg-gradient-to-br from-[#0E5A3D] via-[#13724D] to-[#083A26] flex items-center justify-center p-3">
                      <svg viewBox="0 0 220 150" className="w-full h-full" aria-hidden="true">
                        {/* Islamic Arch Frame */}
                        <path
                          d="M40,140 L40,68 Q40,20 110,12 Q180,20 180,68 L180,140 Z"
                          fill="#0A452E"
                          stroke="#D4AF37"
                          strokeWidth="2.2"
                        />
                        {/* Open Quran Pages */}
                        <path
                          d="M52,76 Q82,66 110,80 Q138,66 168,76 L168,124 Q138,114 110,126 Q82,114 52,124 Z"
                          fill="#FFFFFF"
                          stroke="#D4AF37"
                          strokeWidth="2"
                        />
                        <line x1="110" y1="80" x2="110" y2="126" stroke="#D4AF37" strokeWidth="1.8" />
                        {/* Quran Script Lines */}
                        <g stroke="#0E5A3D" strokeOpacity="0.55" strokeWidth="2.2" strokeLinecap="round">
                          <line x1="64" y1="90" x2="98" y2="88" />
                          <line x1="64" y1="100" x2="98" y2="98" />
                          <line x1="64" y1="110" x2="95" y2="108" />
                          <line x1="122" y1="88" x2="156" y2="90" />
                          <line x1="122" y1="98" x2="156" y2="100" />
                          <line x1="125" y1="108" x2="156" y2="110" />
                        </g>
                        {/* Golden AI Sparkles + Mic Halo */}
                        <circle cx="110" cy="44" r="14" fill="#D4AF37" fillOpacity="0.22" stroke="#D4AF37" strokeWidth="1.5" />
                        <text x="110" y="49" textAnchor="middle" fontSize="14" fill="#D4AF37" fontWeight="900">
                          AI
                        </text>
                        <circle cx="62" cy="36" r="2.6" fill="#FDE68A" />
                        <circle cx="158" cy="34" r="2.6" fill="#FDE68A" />
                      </svg>
                    </div>
                  ) : (
                    <img
                      src={card.image}
                      alt={card.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}
                </div>

                <div className={`p-3 flex-1 flex flex-col justify-between gap-1 ${card.titleBgClass}`}>
                  <h3 className="text-[13px] sm:text-sm font-extrabold leading-snug line-clamp-2">
                    {card.title}
                  </h3>
                  <p className="text-[11px] opacity-75 font-semibold truncate">
                    {card.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Peace Shorts Shelf (also shown during search if matching shorts/reels exist) */}
      {shortsList.length > 0 && (
        <section className="px-3 sm:px-5 pt-4 pb-2 border-b border-zinc-200/80">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-[#DC2626] text-white flex items-center justify-center">
                <Film className="w-4 h-4" />
              </span>
              <h2 className="text-base font-extrabold text-zinc-950 tracking-tight">
                Shorts
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenShortsAt(shortsList[0]?.id)}
              className="text-xs font-bold text-[#16A34A] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Watch all</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-2">
            {shortsList.slice(0, 10).map((shortPost) => (
              <ShortShelfCard
                key={shortPost.id}
                post={shortPost}
                onClick={() => onOpenShortsAt(shortPost.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Live Now Strip (Mixed into Home Feed & Search Results) */}
      {visibleLiveRooms.length > 0 && (
        <section className="px-3 sm:px-5 pt-4 pb-2 border-b border-zinc-200/80">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-[#DC2626] text-white flex items-center justify-center">
                <Radio className="w-4 h-4 animate-pulse" />
              </span>
              <h2 className="text-base font-extrabold text-zinc-950 tracking-tight">
                Live Now
              </h2>
            </div>
            {onOpenLive && (
              <button
                type="button"
                onClick={onOpenLive}
                className="text-xs font-bold text-[#DC2626] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span>All Lives</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-2">
            {visibleLiveRooms.slice(0, 8).map((room) => (
              <button
                key={room.id}
                type="button"
                onClick={() => (onOpenLiveRoom ? onOpenLiveRoom(room.id) : onOpenLive?.())}
                className="w-[240px] sm:w-[270px] rounded-2xl overflow-hidden bg-zinc-950 text-white border border-zinc-200 shrink-0 text-left group cursor-pointer shadow-xs"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-zinc-900">
                  <img
                    src={room.coverImage || room.hostAvatar || '/icon-192.png'}
                    alt={room.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#DC2626] text-white text-[10px] font-extrabold inline-flex items-center gap-1">
                    <Radio className="w-3 h-3 animate-pulse" />
                    <span>LIVE</span>
                  </span>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-bold">
                    {room.viewersCount.toLocaleString()} watching
                  </span>
                  <div className="absolute bottom-2 inset-x-2.5">
                    <p className="text-xs font-extrabold text-white line-clamp-1">{room.title}</p>
                    <p className="text-[10px] text-zinc-300 truncate">{room.hostName}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Main Vertical YouTube Video & Posts Feed (3m+ YouTube Style) */}
      {mainVideos.length === 0 ? (
        (isSearchActive && (visibleSearchedUsers.length > 0 || visibleLiveRooms.length > 0 || shortsList.length > 0)) ||
        (!isSearchActive && (shortsList.length > 0 || visibleLiveRooms.length > 0)) ? null : (
          <div className="px-4 py-16 text-center max-w-md mx-auto space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-zinc-100 text-zinc-500 flex items-center justify-center mx-auto">
              <SearchX className="w-7 h-7" />
            </div>
            <h3 className="text-base font-extrabold text-zinc-950">No matching videos found</h3>
            <p className="text-xs text-zinc-500">
              Try another keyword, switch category, or upload your own peaceful Halal video.
            </p>
            <button
              type="button"
              onClick={onOpenUpload}
              className="h-10 px-5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Upload Video</span>
            </button>
          </div>
        )
      ) : (
        <div className="space-y-2 sm:space-y-6">
          {videoChunks.map((chunk, chunkIdx) => {
            const blockShorts = getShortsBlockForChunk(chunkIdx);
            const showShortsAfterChunk =
              !isSearchActive &&
              blockShorts.length > 0 &&
              (chunk.length >= 4 || chunkIdx < videoChunks.length - 1);

            const renderBoostOrAd = (slotIdx: 0 | 1) => {
              const camp = boostCampaigns[slotIdx];
              if (camp) {
                return (
                  <BoostedFeedCard
                    campaign={camp}
                    variant="feed"
                    isChannelFollowed={isTargetFollowedLocally(camp.userId, camp.advertiserName)}
                    onOpenPost={(pid) => {
                      const found = posts.find((p) => p.id === pid);
                      if (found) onWatchVideo(found);
                    }}
                    onOpenChannel={(c) =>
                      onOpenUserProfile?.({
                        id: c.userId,
                        uid: c.userId,
                        displayName: c.advertiserName,
                        username: c.channelHandle,
                        avatar: c.advertiserAvatar || '/icon-192.png',
                        bio: c.title,
                        verified: false,
                        allowFriendRequests: false,
                      })
                    }
                    onFollowChannel={(c) => {
                      const wasFollowed = isTargetFollowedLocally(c.userId, c.advertiserName);
                      onToggleSubscribe({
                        id: `boost-chan-${c.id}`,
                        authorId: c.userId,
                        author: {
                          name: c.advertiserName,
                          avatar: c.advertiserAvatar || '/icon-192.png',
                          verified: false,
                        },
                        timeAgo: 'Now',
                        isPublic: true,
                        contentBangla: c.title,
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
                      });
                      if (!wasFollowed) {
                        fetch('/api/boosts/track-engagement', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ campaignId: c.id, event: 'follow' }),
                        }).catch(() => {});
                      }
                    }}
                    onWatchCampaign={(c) =>
                      onWatchVideo({
                        id: c.id,
                        authorId: c.userId,
                        author: {
                          name: c.advertiserName,
                          avatar: c.advertiserAvatar || '/icon-192.png',
                          verified: false,
                          subtitle: `Sponsored · ${c.targetRegion}`,
                        },
                        timeAgo: 'Sponsored',
                        isPublic: true,
                        contentBangla: c.title,
                        mediaType: c.mediaType,
                        mediaUrl: c.mediaUrl,
                        thumbnailUrl: c.thumbnailUrl,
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
                        viewsCount: c.impressions,
                      })
                    }
                    onOpenBoostModal={onOpenBoost ? () => onOpenBoost(null) : undefined}
                  />
                );
              }
              return (
                <PeaceAdSlot
                  placement="feed"
                  isPremium={isPremium}
                  onUpgradePremium={onOpenPremium}
                />
              );
            };

            return (
              <React.Fragment key={`video-chunk-${chunkIdx}`}>
                <div className="sm:px-5 sm:pt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-0 sm:gap-5">
                  {chunkIdx === 0 && !isSearchActive && renderBoostOrAd(0)}
                  {chunk.map((post, idxInChunk) => {
                    void followsTick;
                    const isSub = isTargetFollowedLocally(post.authorId, post.author.name);
                    const isOwn =
                      Boolean(currentUserId && post.authorId && post.authorId === currentUserId) ||
                      Boolean(
                        isAuthenticated &&
                          currentUserName &&
                          post.author?.name?.trim().toLowerCase() ===
                            currentUserName.trim().toLowerCase()
                      );
                    return (
                      <React.Fragment key={post.id}>
                        <YtVideoCard
                          post={post}
                          isSubscribed={isSub}
                          isOwnVideo={isOwn}
                          onToggleSubscribe={onToggleSubscribe}
                          onWatchVideo={onWatchVideo}
                          onToggleLike={onToggleLike}
                          onOpenComments={onOpenComments}
                          onShare={onShare}
                          onToggleSave={onToggleSave}
                          onOpenGift={onOpenGift}
                          onBoostPost={onOpenBoost ? (p) => onOpenBoost(p) : undefined}
                          onOpenReportBlock={onOpenReportBlock}
                          onDeleteVideo={onDeleteVideo}
                          onOpenChannel={onOpenChannel}
                        />
                        {chunkIdx === 0 &&
                          idxInChunk === chunk.length - 1 &&
                          !isSearchActive &&
                          renderBoostOrAd(1)}
                      </React.Fragment>
                    );
                  })}
                </div>

                {/* Interleaved YouTube-style 2x2 Shorts Grid Block after every 4 long videos */}
                {showShortsAfterChunk && (
                  <section className="px-2.5 sm:px-5 py-3.5 border-y border-zinc-200/80 bg-white">
                    <div className="flex items-center justify-between mb-3 px-0.5">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg bg-[#DC2626] text-white flex items-center justify-center">
                          <Film className="w-4 h-4" />
                        </span>
                        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 tracking-tight">
                          Shorts
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenShortsAt(blockShorts[0]?.id)}
                        className="text-xs font-bold text-[#16A34A] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <span>Watch all</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-3">
                      {blockShorts.map((shortPost) => (
                        <ShortGridTileCard
                          key={`grid-chunk-${chunkIdx}-${shortPost.id}`}
                          post={shortPost}
                          onClick={() => onOpenShortsAt(shortPost.id)}
                          onMore={(sp) => onShare(sp)}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
};
