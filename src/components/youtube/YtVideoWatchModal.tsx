import React, { useState, useRef } from 'react';
import {
  X,
  ThumbsUp,
  Share2,
  Bookmark,
  Gift,
  Check,
  UserPlus,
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
} from 'lucide-react';
import { PostItem, UserProfile } from '../../types';
import { useResolvedMediaUrl, useAttachVideoSrc, isBunnyEmbedUrl } from '../../lib/mediaStorage';
import {
  BellNotificationPref,
  getChannelBellPref,
  setChannelBellPref,
} from '../../lib/channelExtras';
import { YtCommentsPanel } from './YtCommentsPanel';

interface YtVideoWatchModalProps {
  post: PostItem | null;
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
}

export const YtVideoWatchModal: React.FC<YtVideoWatchModalProps> = ({
  post,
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
}) => {
  const [bgMusicMuted, setBgMusicMuted] = useState(false);
  const [bgMusicPlaying, setBgMusicPlaying] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const targetChannelKey = post?.authorId || post?.author.name || '';
  const [bellPref, setBellPref] = useState<BellNotificationPref>(() =>
    targetChannelKey ? getChannelBellPref(targetChannelKey) : 'all'
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);

  const resolvedMedia = useResolvedMediaUrl(post?.mediaUrl);
  const resolvedThumb = useResolvedMediaUrl(post?.thumbnailUrl);
  const isBunny = isBunnyEmbedUrl(resolvedMedia || post?.mediaUrl || '');
  const bgAudioUrl = post?.backgroundMusic?.audioUrl;
  const bgVolume = Math.max(0, Math.min(1, (post?.backgroundMusic?.volume ?? 70) / 100));

  useAttachVideoSrc(
    videoRef,
    !isBunny && post?.mediaType === 'video' && !post?.youtubeId ? resolvedMedia : undefined
  );

  React.useEffect(() => {
    setBellOpen(false);
    if (targetChannelKey) {
      setBellPref(getChannelBellPref(targetChannelKey));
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
  const commentsEnabled = isOwnVideo ? userProfile.channelCommentsEnabled !== false : true;

  const handleBellChange = (pref: BellNotificationPref) => {
    setBellPref(pref);
    if (targetChannelKey) {
      setChannelBellPref(targetChannelKey, pref);
    }
    setBellOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-4xl h-full sm:h-auto sm:max-h-[94vh] bg-white sm:rounded-2xl overflow-hidden flex flex-col shadow-2xl">
        {/* Top Bar */}
        <div className="h-12 px-4 border-b border-zinc-200 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-5 rounded-md bg-[#DC2626] text-white flex items-center justify-center shrink-0">
              <Play className="w-3 h-3 fill-white" />
            </span>
            <span className="text-xs font-extrabold text-zinc-900 truncate">
              Peaceverse24 Player
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-700 cursor-pointer"
            aria-label="Close video player"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto">
          {/* Player Stage */}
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
            ) : post.mediaType === 'video' && resolvedMedia ? (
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
              <img
                src={resolvedThumb || resolvedMedia || post.author.avatar}
                alt={post.contentBangla}
                className="w-full h-full object-contain bg-black"
              />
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

          {/* Video Details & Controls */}
          <div className="p-4 sm:p-5 space-y-4">
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-zinc-950 leading-snug">
                {post.contentBangla || 'Peaceverse24 Video'}
              </h1>
              <p className="text-xs text-zinc-500 mt-1">
                {(post.viewsCount || 1).toLocaleString()} views · {post.timeAgo}
                {post.category ? ` · ${post.category}` : ''}
                {post.privacy === 'private' ? ' · Private' : ''}
              </p>
              {post.description && (
                <p className="text-xs text-zinc-700 mt-1.5 leading-relaxed">{post.description}</p>
              )}
              {post.hashtags && post.hashtags.length > 0 && (
                <p className="text-xs font-semibold text-[#16A34A] mt-1">
                  {post.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}
                </p>
              )}

              {(post.backgroundMusic || post.musicTitle) && (
                <div className="mt-3 p-3 rounded-2xl bg-[#07110d] text-zinc-100 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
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
                      className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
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

            {/* Channel Row + Subscribe + Bell Notification Selector */}
            <div className="flex items-center justify-between gap-3 py-2 border-y border-zinc-200">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={post.author.avatar}
                  alt={post.author.name}
                  className="w-11 h-11 rounded-full object-cover border border-zinc-200 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-zinc-950 truncate">
                    {post.author.name}
                  </p>
                  <p className="text-xs text-zinc-500 truncate">
                    {(post.channelSubscribers ?? 1200).toLocaleString()} subscribers
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 relative shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleSubscribe(post)}
                  className={`h-9 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isSubscribed
                      ? 'bg-zinc-200 text-zinc-800 hover:bg-zinc-300'
                      : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                  }`}
                >
                  {isSubscribed ? (
                    <>
                      <Check className="w-4 h-4" />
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

            {/* Action Pills (No condition on Like!) */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => onToggleLike(post.id)}
                className={`h-9 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  isLiked
                    ? 'bg-red-50 text-[#DC2626] border border-red-200'
                    : 'bg-zinc-100 text-zinc-800'
                }`}
              >
                <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-[#DC2626]' : ''}`} />
                <span>Like ({likesCount.toLocaleString()})</span>
              </button>

              <button
                type="button"
                onClick={() => onShare(post)}
                className="h-9 px-4 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleSave(post.id)}
                className={`h-9 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  post.isSaved
                    ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                    : 'bg-zinc-100 text-zinc-800'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${post.isSaved ? 'fill-[#16A34A]' : ''}`} />
                <span>{post.isSaved ? 'Saved' : 'Watch Later'}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenGift(post)}
                className="h-9 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Gift className="w-4 h-4" />
                <span>Gift ({post.goldenGiftsAmount || 0})</span>
              </button>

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

            {/* Full Comments Panel: Comment, Reply, Like Comment, Delete Comment */}
            <YtCommentsPanel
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
        </div>
      </div>
    </div>
  );
};
