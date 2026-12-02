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
} from 'lucide-react';
import { PeaceLiveRoom, PostItem, SearchedUserProfile } from '../../types';
import { YtVideoCard } from './YtVideoCard';
import { isTargetFollowedLocally } from '../../lib/firebase';
import { useResolvedMediaUrl } from '../../lib/mediaStorage';
import { isShortDurationPost } from '../../utils/videoDuration';
import { PeaceAdSlot } from '../ads/PeaceAdSlot';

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
  onOpenEmailAuth?: () => void;
  onOpenLive?: () => void;
  onOpenUserProfile?: (user: SearchedUserProfile) => void;
  onClearSearch?: () => void;
  isPremium?: boolean;
  onOpenPremium?: () => void;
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
          {post.viewsCount ? `${post.viewsCount.toLocaleString()} views` : post.author.name}
        </p>
      </div>
    </button>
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
  onOpenEmailAuth,
  onOpenLive,
  onOpenUserProfile,
  onClearSearch,
  isPremium = false,
  onOpenPremium,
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

  // 3m+ (> 180s) -> YouTube-style Long Video
  const mainVideos = useMemo(() => {
    return unblockedVideoPosts.filter((p) => !isShortDurationPost(p));
  }, [unblockedVideoPosts]);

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
        <div className="sm:px-5 sm:pt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-0 sm:gap-5">
          {mainVideos.map((post, idx) => {
            void followsTick;
            const isSub = isTargetFollowedLocally(post.authorId, post.author.name);
            const isOwn =
              Boolean(currentUserId && post.authorId && post.authorId === currentUserId) ||
              Boolean(
                isAuthenticated &&
                  currentUserName &&
                  post.author?.name?.trim().toLowerCase() === currentUserName.trim().toLowerCase()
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
                  onOpenReportBlock={onOpenReportBlock}
                  onDeleteVideo={onDeleteVideo}
                />
                {idx === 2 && (
                  <PeaceAdSlot
                    placement="feed"
                    isPremium={isPremium}
                    onUpgradePremium={onOpenPremium}
                  />
                )}
              </React.Fragment>
            );
          })}
          {mainVideos.length > 0 && mainVideos.length < 3 && (
            <PeaceAdSlot
              placement="feed"
              isPremium={isPremium}
              onUpgradePremium={onOpenPremium}
            />
          )}
        </div>
      )}

      {/* Optional Email + Password Sign In below feed (for users without Gmail) */}
      {!isAuthenticated && onOpenEmailAuth && (
        <div className="px-4 pt-8 pb-4 text-center">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-600">
            <span>Don&apos;t have Gmail?</span>
            <button
              type="button"
              onClick={onOpenEmailAuth}
              className="font-extrabold text-[#16A34A] hover:underline cursor-pointer"
            >
              Optional Email + Password Sign In
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
