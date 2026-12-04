import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Video,
  BarChart3,
  MessageSquare,
  Subtitles,
  ShieldCheck,
  Coins,
  Wand2,
  Music,
  Settings,
  ArrowLeft,
  Plus,
  Search,
  Upload,
  Film,
  Radio,
  Play,
  Eye,
  EyeOff,
  Heart,
  MessageCircle,
  Share2,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Camera,
  Image as ImageIcon,
  ListVideo,
  Pin,
  Send,
  Lock,
  Globe,
  UserCheck,
  Users,
  Swords,
  Menu,
  X,
  Check,
  Ban,
  Download,
  FileText,
  Clock,
  TrendingUp,
  ChevronRight,
  ExternalLink,
  Sliders,
  Clapperboard,
  Gift,
  BookOpen,
  Bell,
  BellOff,
} from 'lucide-react';
import {
  BackgroundMusicTrack,
  ChannelTypeId,
  NidVerificationData,
  PeaceLiveType,
  Playlist,
  PostComment,
  PostItem,
  UserProfile,
} from '../../types';
import type {
  CreatorMonetizationApplication,
  PlatformMonetizationPolicy,
} from '../../data/adminIntegrationsCatalog';
import {
  ChannelGiftRecord,
  ChannelSubscriberEntry,
  LiveHistoryItem,
  updateLiveHistorySoloState,
} from '../../lib/channelExtras';
import { uploadMediaFile } from '../../lib/mediaStorage';
import { submitContentReportToFirestore } from '../../lib/firebase';
import { useLanguage } from '../../context/LanguageContext';
import { sanitizeInput } from '../../utils/security';
import { CHANNEL_TYPE_OPTIONS, getChannelTypeOption } from '../../utils/channelTypes';
import { isShortDurationPost } from '../../utils/videoDuration';
import { normalizeChannelHandle } from '../../utils/channelHandle';
import { YtStockLibraryPanel } from './YtStockLibraryPanel';
import { YtJamendoMusicModal } from './YtJamendoMusicModal';
import { QuranParentDashboardModal } from '../hubs/QuranParentDashboardModal';
import { loadPeaceSettings } from '../../utils/settingsStorage';
import { setNotificationsMasterEnabled } from '../../lib/oneSignal';

export type PeaceStudioSection =
  | 'dashboard'
  | 'content'
  | 'analytics'
  | 'comments'
  | 'subtitles'
  | 'copyright'
  | 'earn'
  | 'customization'
  | 'audio'
  | 'settings';

interface PeaceStudioWorkspaceProps {
  userProfile: UserProfile;
  myPosts: PostItem[];
  liveHistory: LiveHistoryItem[];
  mySubscribers: ChannelSubscriberEntry[];
  giftHistory: ChannelGiftRecord[];
  blockedCreatorIds: string[];
  initialSection?: PeaceStudioSection;
  onBackToChannel: () => void;
  onBackToFeed: () => void;
  onWatchVideo: (post: PostItem) => void;
  onOpenUploadModal?: (kind: 'video' | 'short' | 'choose') => void;
  onGoLive?: () => void;
  onGoLiveWithType?: (type: PeaceLiveType) => void;
  onUpdatePost?: (postId: string, patch: Partial<PostItem>) => void;
  onDeleteVideo?: (post: PostItem) => void;
  onUpdateChannel?: (updated: UserProfile) => Promise<void> | void;
  onSaveNidVerification: (nid: NidVerificationData) => Promise<void> | void;
  onOpenWallet: () => void;
  onShareChannel?: (profile: UserProfile) => void;
  onUnblockCreator: (creatorId: string) => void;
  onBlockCreator?: (creatorId: string) => void;
  onUploadSoloLive?: (item: LiveHistoryItem) => void;
  onRefreshLiveHistory?: () => void;
  onDeleteChannel?: () => Promise<void> | void;
  onOpenLegalTab?: (tab: 'privacy' | 'terms' | 'guidelines') => void;
  onInstallApp?: () => void;
  isAppInstalled?: boolean;
}

interface StudioCaptionData {
  banglaSubtitle: string;
  englishTranslation: string;
  arabicScript: string;
  timecodedTranscript: string;
  updatedAt: string;
}

interface FlattenedCommentRow {
  post: PostItem;
  comment: PostComment;
}

const STUDIO_NAV_ITEMS: Array<{
  id: PeaceStudioSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'content', label: 'Content', icon: Video },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'comments', label: 'Comments', icon: MessageSquare },
  { id: 'subtitles', label: 'Subtitles', icon: Subtitles },
  { id: 'copyright', label: 'Copyright', icon: ShieldCheck },
  { id: 'earn', label: 'Earn', icon: Coins },
  { id: 'customization', label: 'Customization', icon: Wand2 },
  { id: 'audio', label: 'Audio library', icon: Music },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const STUDIO_CATEGORIES = ['Quran', 'Lecture', 'Nasheed', 'Hadith', 'Dua', 'Community'];

function formatSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function buildHandle(raw?: string, fallbackName?: string): string {
  return normalizeChannelHandle(raw, fallbackName);
}

function estimatePostWatchHours(post: PostItem): number {
  const views = Math.max(0, post.viewsCount || 0);
  const sec =
    post.durationSeconds && post.durationSeconds > 0
      ? post.durationSeconds
      : isShortDurationPost(post)
      ? 42
      : 210;
  return (views * sec * 0.62) / 3600;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export const PeaceStudioWorkspace: React.FC<PeaceStudioWorkspaceProps> = ({
  userProfile,
  myPosts,
  liveHistory,
  mySubscribers,
  giftHistory,
  blockedCreatorIds,
  initialSection = 'dashboard',
  onBackToChannel,
  onBackToFeed,
  onWatchVideo,
  onOpenUploadModal,
  onGoLive,
  onGoLiveWithType,
  onUpdatePost,
  onDeleteVideo,
  onUpdateChannel,
  onSaveNidVerification,
  onOpenWallet,
  onShareChannel,
  onUnblockCreator,
  onBlockCreator,
  onUploadSoloLive,
  onRefreshLiveHistory,
  onDeleteChannel,
  onOpenLegalTab,
  onInstallApp,
  isAppInstalled = false,
}) => {
  const { currentLang, setLanguage } = useLanguage();
  const channelIdKey = userProfile.id || 'self';
  const resolvedChannelName = userProfile.channelName || userProfile.name || 'My Channel';
  const resolvedChannelAvatar = userProfile.channelAvatar || userProfile.avatar || '/icon-192.png';
  const resolvedChannelBanner = userProfile.channelBanner || '';
  const resolvedHandle = buildHandle(
    userProfile.channelHandle || userProfile.username,
    resolvedChannelName
  );
  const isVerified = userProfile.nidVerification?.status === 'verified';

  const [section, setSection] = useState<PeaceStudioSection>(initialSection);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [studioToast, setStudioToast] = useState<string | null>(null);
  const [showParentDashboard, setShowParentDashboard] = useState(false);
  const [notificationsOn, setNotificationsOn] = useState<boolean>(
    () => loadPeaceSettings().notificationsEnabled !== false
  );
  const [notifToggleBusy, setNotifToggleBusy] = useState(false);

  useEffect(() => {
    const sync = () => setNotificationsOn(loadPeaceSettings().notificationsEnabled !== false);
    window.addEventListener('peaceverse:settings-updated', sync);
    return () => window.removeEventListener('peaceverse:settings-updated', sync);
  }, []);

  const showToast = (msg: string) => {
    setStudioToast(msg);
    window.setTimeout(() => setStudioToast(null), 3200);
  };

  // ---------------- CONTENT SECTION STATE ----------------
  const [contentSubTab, setContentSubTab] = useState<
    'videos' | 'shorts' | 'live' | 'playlists' | 'drafts'
  >('videos');
  const [contentQuery, setContentQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'private' | 'draft'>('all');
  const [contentSort, setContentSort] = useState<'newest' | 'views' | 'likes'>('newest');

  // Playlists persisted locally per channel
  const playlistStorageKey = `peace_studio_playlists_v1_${channelIdKey}`;
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    readLocalJson<Playlist[]>(playlistStorageKey, [])
  );
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [newPlaylistPrivate, setNewPlaylistPrivate] = useState(false);
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);

  const savePlaylists = (next: Playlist[]) => {
    setPlaylists(next);
    writeLocalJson(playlistStorageKey, next);
  };

  // Video Details Editor Modal State
  const [editingVideoPost, setEditingVideoPost] = useState<PostItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState<PostItem['category']>('Lecture');
  const [editHashtags, setEditHashtags] = useState('');
  const [editVisibility, setEditVisibility] = useState<'public' | 'private' | 'draft'>('public');
  const [editFormat, setEditFormat] = useState<'video' | 'short'>('video');
  const [editThumbUrl, setEditThumbUrl] = useState('');
  const [editThumbFile, setEditThumbFile] = useState<File | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  const openVideoEditor = (post: PostItem) => {
    setEditingVideoPost(post);
    setEditTitle(post.contentBangla || '');
    setEditDesc(post.description || '');
    setEditCategory(post.category || 'Lecture');
    setEditHashtags((post.hashtags || []).join(' '));
    setEditVisibility(
      post.status === 'draft' ? 'draft' : post.privacy === 'private' ? 'private' : 'public'
    );
    setEditFormat(isShortDurationPost(post) ? 'short' : 'video');
    setEditThumbUrl(post.thumbnailUrl || '');
    setEditThumbFile(null);
  };

  // ---------------- ANALYTICS SECTION STATE ----------------
  const [analyticsTab, setAnalyticsTab] = useState<'overview' | 'content' | 'audience' | 'revenue'>(
    'overview'
  );
  const [analyticsPeriod, setAnalyticsPeriod] = useState<'7d' | '28d' | '90d' | 'lifetime'>('28d');
  const [analyticsMetric, setAnalyticsMetric] = useState<
    'views' | 'watchHours' | 'subscribers' | 'beans'
  >('views');
  const [analyticsVideoId, setAnalyticsVideoId] = useState<string>('all');
  const [hoveredChartIdx, setHoveredChartIdx] = useState<number | null>(null);

  // ---------------- COMMENTS SECTION STATE ----------------
  const [commentsFilter, setCommentsFilter] = useState<'all' | 'unanswered' | 'hearted'>('all');
  const [commentsVideoId, setCommentsVideoId] = useState<string>('all');
  const [commentsSearch, setCommentsSearch] = useState('');
  const [replyingKey, setReplyingKey] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const pinnedStorageKey = `peace_studio_pinned_comments_v1_${channelIdKey}`;
  const [pinnedCommentIds, setPinnedCommentIds] = useState<string[]>(() =>
    readLocalJson<string[]>(pinnedStorageKey, [])
  );

  const togglePinComment = (commentId: string) => {
    const next = pinnedCommentIds.includes(commentId)
      ? pinnedCommentIds.filter((id) => id !== commentId)
      : [commentId, ...pinnedCommentIds];
    setPinnedCommentIds(next);
    writeLocalJson(pinnedStorageKey, next);
  };

  // ---------------- SUBTITLES SECTION STATE ----------------
  const captionsStorageKey = `peace_studio_captions_v1_${channelIdKey}`;
  const [captionsMap, setCaptionsMap] = useState<Record<string, StudioCaptionData>>(() =>
    readLocalJson<Record<string, StudioCaptionData>>(captionsStorageKey, {})
  );
  const [editingCaptionPost, setEditingCaptionPost] = useState<PostItem | null>(null);
  const [capBangla, setCapBangla] = useState('');
  const [capEnglish, setCapEnglish] = useState('');
  const [capArabic, setCapArabic] = useState('');
  const [capTranscript, setCapTranscript] = useState('');

  // ---------------- COPYRIGHT & SAFETY STATE ----------------
  const [copyrightTab, setCopyrightTab] = useState<'checks' | 'music' | 'blocked' | 'report'>('checks');
  const [blockInput, setBlockInput] = useState('');
  const [safetyReportText, setSafetyReportText] = useState('');
  const [safetyReportSent, setSafetyReportSent] = useState(false);

  // ---------------- CUSTOMIZATION SECTION STATE ----------------
  const [customTab, setCustomTab] = useState<'layout' | 'branding' | 'basic'>('layout');
  const spotlightStorageKey = `peace_studio_spotlight_v1_${channelIdKey}`;
  const [spotlightVideoId, setSpotlightVideoId] = useState<string>(() =>
    readLocalJson<string>(spotlightStorageKey, '')
  );
  const [shelfPrefs, setShelfPrefs] = useState<{ shorts: boolean; videos: boolean; lives: boolean }>(
    () =>
      readLocalJson(`peace_studio_shelves_v1_${channelIdKey}`, {
        shorts: true,
        videos: true,
        lives: true,
      })
  );
  const [customName, setCustomName] = useState(resolvedChannelName);
  const [customHandle, setCustomHandle] = useState(resolvedHandle);
  const [customType, setCustomType] = useState<ChannelTypeId>(userProfile.channelType || 'creator');
  const [customCategory, setCustomCategory] = useState(
    userProfile.channelCategory || getChannelTypeOption(userProfile.channelType).categories[0]
  );
  const [customPhone, setCustomPhone] = useState(userProfile.phone || '');
  const [customBio, setCustomBio] = useState(userProfile.bio || '');
  const [customAvatarFile, setCustomAvatarFile] = useState<File | null>(null);
  const [customBannerFile, setCustomBannerFile] = useState<File | null>(null);
  const [customSaving, setCustomSaving] = useState(false);

  // ---------------- AUDIO & STOCK PICKERS ----------------
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [musicVolume, setMusicVolume] = useState(70);
  const [pickedAudioTrack, setPickedAudioTrack] = useState<BackgroundMusicTrack | null>(null);
  const [pickedStockVideo, setPickedStockVideo] = useState<{
    url: string;
    thumbnailUrl?: string;
    author: string;
    tags: string;
  } | null>(null);
  const [showStockModal, setShowStockModal] = useState(false);
  const [stockTargetMode, setStockTargetMode] = useState<'audio_tab' | 'video_editor'>('audio_tab');

  // ---------------- SETTINGS & NID STATE ----------------
  const [settingsTab, setSettingsTab] = useState<
    'general' | 'defaults' | 'community' | 'nid' | 'danger'
  >('general');
  const [defaultPrivacy, setDefaultPrivacy] = useState<'public' | 'private'>(
    userProfile.defaultVideoPrivacy || 'public'
  );
  const [commentsEnabled, setCommentsEnabled] = useState<boolean>(
    userProfile.channelCommentsEnabled !== false
  );
  const blockedWordsKey = `peace_studio_blocked_words_v1_${channelIdKey}`;
  const [blockedWords, setBlockedWords] = useState<string[]>(() =>
    readLocalJson<string[]>(blockedWordsKey, [])
  );
  const [newBlockedWord, setNewBlockedWord] = useState('');
  const [nidFullName, setNidFullName] = useState(
    userProfile.nidVerification?.fullName || userProfile.name || ''
  );
  const [nidNumber, setNidNumber] = useState(userProfile.nidVerification?.nidNumber || '');
  const [nidDob, setNidDob] = useState(userProfile.nidVerification?.dateOfBirth || '');
  const [nidFront, setNidFront] = useState<File | null>(null);
  const [nidBack, setNidBack] = useState<File | null>(null);
  const [nidSaving, setNidSaving] = useState(false);
  const [nidMsg, setNidMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDeleteChannel, setConfirmDeleteChannel] = useState(false);
  const [deletingChannel, setDeletingChannel] = useState(false);

  // ---------------- CREATOR MONETIZATION POLICY & APPLICATION ----------------
  const [monetizationPolicy, setMonetizationPolicy] = useState<PlatformMonetizationPolicy>({
    monetizationEnabled: true,
    minSubscribers: 500,
    minWatchHours: 1000,
    creatorVideoSharePct: 55,
    creatorShortsSharePct: 45,
    creatorGiftSharePct: 60,
    minWithdrawalUsd: 10,
    updatedAt: '',
  });
  const [monetizationApp, setMonetizationApp] = useState<CreatorMonetizationApplication | null>(null);
  const [applyingMonetization, setApplyingMonetization] = useState(false);
  const [monetizationNotice, setMonetizationNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const uid = encodeURIComponent(userProfile.id || channelIdKey);
    fetch(`/api/monetization/status?userId=${uid}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: any) => {
        if (!active || !data?.ok) return;
        if (data.policy) setMonetizationPolicy(data.policy);
        if (data.application !== undefined) setMonetizationApp(data.application || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userProfile.id, channelIdKey, section]);

  // ---------------- COMPUTED METRICS ----------------
  const sortedPostsLatest = useMemo(
    () => [...myPosts].sort((a, b) => (b.createdAtMillis || 0) - (a.createdAtMillis || 0)),
    [myPosts]
  );

  const latestPost = sortedPostsLatest[0] || null;

  const totalViews = useMemo(
    () => myPosts.reduce((sum, p) => sum + Math.max(0, p.viewsCount || 0), 0),
    [myPosts]
  );
  const totalLikes = useMemo(
    () => myPosts.reduce((sum, p) => sum + (p.reactions?.total || 0), 0),
    [myPosts]
  );
  const totalCommentsCount = useMemo(
    () => myPosts.reduce((sum, p) => sum + (p.comments?.length || 0), 0),
    [myPosts]
  );
  const totalWatchHours = useMemo(
    () => myPosts.reduce((sum, p) => sum + estimatePostWatchHours(p), 0),
    [myPosts]
  );
  const subscribersCount = mySubscribers.length;
  const beansBalance = userProfile.beansBalance ?? userProfile.earnedCoins ?? 0;
  const coinsBalance = userProfile.goldenCoins ?? 0;

  const receivedGifts = useMemo(
    () =>
      giftHistory.filter(
        (g) => g.recipientId === userProfile.id || g.recipientName === resolvedChannelName
      ),
    [giftHistory, userProfile.id, resolvedChannelName]
  );

  const videosOnly = useMemo(
    () => myPosts.filter((p) => !isShortDurationPost(p) && p.status !== 'draft' && p.privacy !== 'private'),
    [myPosts]
  );
  const shortsOnly = useMemo(
    () => myPosts.filter((p) => isShortDurationPost(p) && p.status !== 'draft' && p.privacy !== 'private'),
    [myPosts]
  );
  const draftsAndPrivateOnly = useMemo(
    () => myPosts.filter((p) => p.status === 'draft' || p.privacy === 'private'),
    [myPosts]
  );

  const filteredContentRows = useMemo(() => {
    let base: PostItem[] = [];
    if (contentSubTab === 'videos') base = myPosts.filter((p) => !isShortDurationPost(p));
    else if (contentSubTab === 'shorts') base = myPosts.filter((p) => isShortDurationPost(p));
    else if (contentSubTab === 'drafts') base = draftsAndPrivateOnly;
    else base = myPosts;

    const q = (contentQuery || globalSearch).trim().toLowerCase();
    const filtered = base.filter((p) => {
      if (visibilityFilter === 'public' && (p.status === 'draft' || p.privacy === 'private')) return false;
      if (visibilityFilter === 'private' && (p.status === 'draft' || p.privacy !== 'private')) return false;
      if (visibilityFilter === 'draft' && p.status !== 'draft') return false;
      if (!q) return true;
      const hay = `${p.contentBangla || ''} ${p.description || ''} ${p.category || ''} ${(p.hashtags || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });

    return [...filtered].sort((a, b) => {
      if (contentSort === 'views') return (b.viewsCount || 0) - (a.viewsCount || 0);
      if (contentSort === 'likes') return (b.reactions?.total || 0) - (a.reactions?.total || 0);
      return (b.createdAtMillis || 0) - (a.createdAtMillis || 0);
    });
  }, [myPosts, contentSubTab, draftsAndPrivateOnly, contentQuery, globalSearch, visibilityFilter, contentSort]);

  const flattenedComments = useMemo<FlattenedCommentRow[]>(() => {
    const rows: FlattenedCommentRow[] = [];
    myPosts.forEach((post) => {
      (post.comments || []).forEach((comment) => {
        rows.push({ post, comment });
      });
    });
    return rows.sort((a, b) => {
      const aPinned = pinnedCommentIds.includes(a.comment.id) ? 1 : 0;
      const bPinned = pinnedCommentIds.includes(b.comment.id) ? 1 : 0;
      return bPinned - aPinned;
    });
  }, [myPosts, pinnedCommentIds]);

  const visibleComments = useMemo(() => {
    const q = commentsSearch.trim().toLowerCase();
    return flattenedComments.filter(({ post, comment }) => {
      if (commentsVideoId !== 'all' && post.id !== commentsVideoId) return false;
      if (commentsFilter === 'unanswered' && (comment.replies?.length || 0) > 0) return false;
      if (commentsFilter === 'hearted' && !comment.isLiked) return false;
      if (!q) return true;
      return `${comment.author} ${comment.text} ${post.contentBangla}`.toLowerCase().includes(q);
    });
  }, [flattenedComments, commentsVideoId, commentsFilter, commentsSearch]);

  const unansweredCount = useMemo(
    () => flattenedComments.filter((r) => (r.comment.replies?.length || 0) === 0).length,
    [flattenedComments]
  );

  // Analytics scoped posts & deterministic time series
  const scopedAnalyticsPosts = useMemo(() => {
    if (analyticsVideoId === 'all') return myPosts;
    const found = myPosts.find((p) => p.id === analyticsVideoId);
    return found ? [found] : myPosts;
  }, [myPosts, analyticsVideoId]);

  const analyticsStats = useMemo(() => {
    const periodFactor =
      analyticsPeriod === '7d'
        ? 0.35
        : analyticsPeriod === '28d'
        ? 0.72
        : analyticsPeriod === '90d'
        ? 0.9
        : 1;
    const rawViews = scopedAnalyticsPosts.reduce((s, p) => s + Math.max(0, p.viewsCount || 0), 0);
    const rawWatch = scopedAnalyticsPosts.reduce((s, p) => s + estimatePostWatchHours(p), 0);
    const views = scopedAnalyticsPosts.length === 0 ? 0 : Math.round(rawViews * periodFactor);
    const watchHours = scopedAnalyticsPosts.length === 0 ? 0 : Number((rawWatch * periodFactor).toFixed(1));
    const subs = analyticsVideoId === 'all' ? subscribersCount : Math.round(subscribersCount * 0.25);
    const beans =
      analyticsVideoId === 'all'
        ? beansBalance
        : scopedAnalyticsPosts.reduce((s, p) => s + Math.round((p.goldenGiftsAmount || 0) * 0.6), 0);

    const pointsCount = analyticsPeriod === '7d' ? 7 : analyticsPeriod === '28d' ? 14 : 12;
    const totalTarget =
      analyticsMetric === 'views'
        ? views
        : analyticsMetric === 'watchHours'
        ? watchHours
        : analyticsMetric === 'subscribers'
        ? subs
        : beans;

    const now = Date.now();
    const daySpan = analyticsPeriod === '7d' ? 7 : analyticsPeriod === '28d' ? 28 : analyticsPeriod === '90d' ? 90 : 180;
    const series = Array.from({ length: pointsCount }, (_, idx) => {
      const ratio = (idx + 1) / pointsCount;
      const wave = 0.65 + 0.35 * Math.sin((idx + 1) * 0.9 + scopedAnalyticsPosts.length);
      const val =
        totalTarget === 0
          ? 0
          : Number(((totalTarget / pointsCount) * wave * (0.7 + ratio * 0.5)).toFixed(analyticsMetric === 'watchHours' ? 1 : 0));
      const d = new Date(now - Math.round((1 - ratio) * daySpan) * 86400000);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return { label, value: val };
    });

    return { views, watchHours, subs, beans, series };
  }, [scopedAnalyticsPosts, analyticsPeriod, analyticsMetric, analyticsVideoId, subscribersCount, beansBalance]);

  const flaggedPosts = useMemo(
    () => myPosts.filter((p) => p.status === 'blocked' || p.status === 'rejected'),
    [myPosts]
  );

  const musicTaggedPosts = useMemo(
    () => myPosts.filter((p) => Boolean(p.backgroundMusic || p.musicTitle)),
    [myPosts]
  );

  // ---------------- HANDLERS ----------------
  const handleSaveVideoDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVideoPost || !onUpdatePost) return;
    setEditSaving(true);
    try {
      let nextThumb = editThumbUrl;
      if (editThumbFile) {
        nextThumb = await uploadMediaFile(editThumbFile, {
          mimeType: editThumbFile.type || 'image/jpeg',
          fileName: `${editTitle || 'video'}-thumb-${Date.now()}`,
        });
      }
      const tags = editHashtags
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`))
        .slice(0, 10);

      const isDraft = editVisibility === 'draft';
      const isPriv = editVisibility === 'private';
      const isShort = editFormat === 'short';

      onUpdatePost(editingVideoPost.id, {
        contentBangla: sanitizeInput(editTitle.trim(), 140) || editingVideoPost.contentBangla,
        description: sanitizeInput(editDesc.trim(), 500),
        category: editCategory,
        hashtags: tags,
        thumbnailUrl: nextThumb || editingVideoPost.thumbnailUrl,
        status: isDraft ? 'draft' : 'approved',
        privacy: isPriv ? 'private' : 'public',
        isPublic: editVisibility === 'public',
        isShort,
        videoKind: editingVideoPost.mediaType === 'video' ? (isShort ? 'reel' : 'long') : editingVideoPost.videoKind,
        timeAgo: isDraft ? 'Draft' : editingVideoPost.timeAgo === 'Draft' ? 'Just now' : editingVideoPost.timeAgo,
      });
      setEditingVideoPost(null);
      showToast('ভিডিওর তথ্য আপডেট করা হয়েছে!');
    } finally {
      setEditSaving(false);
    }
  };

  const handleToggleCommentLike = (post: PostItem, commentId: string) => {
    if (!onUpdatePost) return;
    const updated = (post.comments || []).map((c) => {
      if (c.id !== commentId) return c;
      const liked = !c.isLiked;
      return {
        ...c,
        isLiked: liked,
        likes: Math.max(0, (c.likes || 0) + (liked ? 1 : -1)),
      };
    });
    onUpdatePost(post.id, { comments: updated });
  };

  const handleCreatorReplyComment = (post: PostItem, commentId: string) => {
    const clean = sanitizeInput(replyDraft.trim(), 500);
    if (!clean || !onUpdatePost) return;
    const reply: PostComment = {
      id: `cr-${Date.now()}`,
      authorId: userProfile.id || 'creator',
      author: resolvedChannelName,
      avatar: resolvedChannelAvatar,
      text: clean,
      timeAgo: 'Just now',
      likes: 0,
    };
    const updated = (post.comments || []).map((c) =>
      c.id === commentId ? { ...c, replies: [...(c.replies || []), reply] } : c
    );
    onUpdatePost(post.id, { comments: updated });
    setReplyingKey(null);
    setReplyDraft('');
    showToast('কমেন্টে রিপ্লাই দেওয়া হয়েছে!');
  };

  const handleDeleteCommentRow = (post: PostItem, commentId: string) => {
    if (!onUpdatePost) return;
    const updated = (post.comments || []).filter((c) => c.id !== commentId);
    onUpdatePost(post.id, { comments: updated, commentsCount: updated.length });
    showToast('কমেন্ট ডিলিট করা হয়েছে।');
  };

  const openCaptionEditor = (post: PostItem) => {
    const existing = captionsMap[post.id];
    setEditingCaptionPost(post);
    setCapBangla(existing?.banglaSubtitle || post.contentBangla || '');
    setCapEnglish(existing?.englishTranslation || post.translation || '');
    setCapArabic(existing?.arabicScript || post.arabicVerse || '');
    setCapTranscript(
      existing?.timecodedTranscript ||
        `00:00 ${post.contentBangla || 'Opening'}\n00:15 ${post.description || 'Main message'}`
    );
  };

  const handleSaveCaptions = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCaptionPost) return;
    const entry: StudioCaptionData = {
      banglaSubtitle: capBangla.trim(),
      englishTranslation: capEnglish.trim(),
      arabicScript: capArabic.trim(),
      timecodedTranscript: capTranscript.trim(),
      updatedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    };
    const next = { ...captionsMap, [editingCaptionPost.id]: entry };
    setCaptionsMap(next);
    writeLocalJson(captionsStorageKey, next);
    onUpdatePost?.(editingCaptionPost.id, {
      translation: entry.englishTranslation || editingCaptionPost.translation,
      arabicVerse: entry.arabicScript || editingCaptionPost.arabicVerse,
    });
    setEditingCaptionPost(null);
    showToast('সাবটাইটেল ও ক্যাপশন সেভ হয়েছে!');
  };

  const handleSaveCustomization = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = customName.trim();
    if (cleanName.length < 2) {
      showToast('চ্যানেলের নাম অন্তত ২ অক্ষরের হতে হবে।');
      return;
    }
    setCustomSaving(true);
    try {
      let nextAvatar = resolvedChannelAvatar;
      if (customAvatarFile) {
        nextAvatar = await uploadMediaFile(customAvatarFile, {
          mimeType: customAvatarFile.type || 'image/jpeg',
          fileName: `studio-avatar-${Date.now()}`,
        });
      }
      let nextBanner = resolvedChannelBanner;
      if (customBannerFile) {
        nextBanner = await uploadMediaFile(customBannerFile, {
          mimeType: customBannerFile.type || 'image/jpeg',
          fileName: `studio-banner-${Date.now()}`,
        });
      }
      const cleanHandle = buildHandle(customHandle, cleanName);
      await onUpdateChannel?.({
        ...userProfile,
        channelType: customType,
        channelCategory: customCategory,
        profileCategory: customCategory,
        channelName: cleanName,
        channelHandle: cleanHandle,
        channelAvatar: nextAvatar,
        channelBanner: nextBanner,
        channelCommentsEnabled: commentsEnabled,
        defaultVideoPrivacy: defaultPrivacy,
        name: cleanName,
        username: cleanHandle,
        phone: customPhone.trim(),
        bio: customBio.trim(),
        avatar: nextAvatar,
        isCreator: true,
      });
      setCustomAvatarFile(null);
      setCustomBannerFile(null);
      showToast('Peace studio কাস্টমাইজেশন সেভ হয়েছে!');
    } finally {
      setCustomSaving(false);
    }
  };

  const handleSubmitNidForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setNidMsg(null);
    if (!nidFullName.trim() || nidNumber.replace(/\D/g, '').length < 10) {
      setNidMsg({ ok: false, text: 'সঠিক পূর্ণ নাম এবং ১০–১৭ সংখ্যার NID নাম্বার দিন।' });
      return;
    }
    if (!nidDob) {
      setNidMsg({ ok: false, text: 'জন্মতারিখ লিখুন (১৮+ হতে হবে)।' });
      return;
    }
    const age = new Date().getFullYear() - new Date(nidDob).getFullYear();
    if (!Number.isFinite(age) || age < 18) {
      setNidMsg({ ok: false, text: 'ভেরিফিকেশনের জন্য বয়স অন্তত ১৮+ হতে হবে।' });
      return;
    }
    setNidSaving(true);
    try {
      let frontUrl = userProfile.nidVerification?.frontImageUrl;
      let backUrl = userProfile.nidVerification?.backImageUrl;
      if (nidFront) {
        frontUrl = await uploadMediaFile(nidFront, {
          mimeType: nidFront.type || 'image/jpeg',
          fileName: 'nid-front',
        });
      }
      if (nidBack) {
        backUrl = await uploadMediaFile(nidBack, {
          mimeType: nidBack.type || 'image/jpeg',
          fileName: 'nid-back',
        });
      }
      await onSaveNidVerification({
        status: 'verified',
        fullName: nidFullName.trim(),
        nidNumber: nidNumber.trim(),
        dateOfBirth: nidDob,
        isAdult18Plus: true,
        frontImageUrl: frontUrl,
        backImageUrl: backUrl,
        verifiedAt: new Date().toISOString(),
      });
      setNidMsg({ ok: true, text: '১৮+ NID ভেরিফাই সম্পন্ন হয়েছে!' });
    } catch (err: any) {
      setNidMsg({ ok: false, text: err?.message || 'ভেরিফিকেশন সেভ করা যায়নি।' });
    } finally {
      setNidSaving(false);
    }
  };

  const launchUpload = (kind: 'video' | 'short' | 'choose') => {
    setCreateMenuOpen(false);
    onOpenUploadModal?.(kind);
  };

  // ---------------- RENDER SVG ANALYTICS CHART ----------------
  const renderTrendChart = () => {
    const pts = analyticsStats.series;
    const width = 680;
    const height = 210;
    const padX = 28;
    const padY = 20;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;
    const maxVal = Math.max(1, ...pts.map((p) => p.value));

    const coords = pts.map((p, i) => {
      const x = pts.length <= 1 ? padX + innerW / 2 : padX + (i / (pts.length - 1)) * innerW;
      const y = padY + innerH - (p.value / maxVal) * innerH;
      return { ...p, x, y };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
        : '';

    const accentColor =
      analyticsMetric === 'views'
        ? '#16A34A'
        : analyticsMetric === 'watchHours'
        ? '#0EA5E9'
        : analyticsMetric === 'subscribers'
        ? '#DC2626'
        : '#D97706';

    return (
      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-52 sm:h-60 overflow-visible"
          role="img"
          aria-label="Channel analytics trend chart"
        >
          <defs>
            <linearGradient id="peaceStudioAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentColor} stopOpacity="0.24" />
              <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((step) => {
            const y = padY + innerH * (1 - step);
            return (
              <g key={step}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-neutral-200"
                  strokeDasharray={step === 0 ? undefined : '3 3'}
                />
                <text
                  x={padX - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-neutral-400 text-[10px] font-mono"
                >
                  {Math.round(maxVal * step)}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#peaceStudioAreaGrad)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={accentColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c, i) => {
            const active = hoveredChartIdx === i;
            return (
              <g
                key={c.label + i}
                onMouseEnter={() => setHoveredChartIdx(i)}
                onMouseLeave={() => setHoveredChartIdx(null)}
                onClick={() => setHoveredChartIdx(i)}
                className="cursor-pointer"
              >
                <circle cx={c.x} cy={c.y} r={14} fill="transparent" />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={active ? 5 : 3}
                  fill={active ? '#FFFFFF' : accentColor}
                  stroke={accentColor}
                  strokeWidth={active ? 2.5 : 0}
                />
                {(i === 0 || i === coords.length - 1 || i % Math.max(2, Math.floor(coords.length / 4)) === 0) && (
                  <text
                    x={c.x}
                    y={height - 2}
                    textAnchor="middle"
                    className="fill-neutral-500 text-[10px]"
                  >
                    {c.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {hoveredChartIdx !== null && coords[hoveredChartIdx] && (
          <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-semibold tabular-nums">
            <span>{coords[hoveredChartIdx].label}</span>
            <span aria-hidden="true">·</span>
            <span>
              {coords[hoveredChartIdx].value.toLocaleString()}{' '}
              {analyticsMetric === 'watchHours'
                ? 'hrs'
                : analyticsMetric === 'beans'
                ? 'Beans'
                : analyticsMetric === 'subscribers'
                ? 'subs'
                : 'views'}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 flex flex-col">
      {/* STUDIO TOP HEADER */}
      <header className="sticky top-0 z-40 h-14 bg-white border-b border-neutral-200 px-3 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            className="lg:hidden w-9 h-9 rounded-lg hover:bg-neutral-100 flex items-center justify-center text-neutral-700 cursor-pointer shrink-0"
            aria-label="Toggle studio menu"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => setSection('dashboard')}
            className="flex items-center gap-2 cursor-pointer shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-[#DC2626] text-white flex items-center justify-center shrink-0">
              <Clapperboard className="w-4 h-4" />
            </span>
            <span className="text-base sm:text-lg font-extrabold tracking-tight text-neutral-950 whitespace-nowrap">
              Peace studio
            </span>
          </button>
        </div>

        {/* Center Desktop Search */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSection('content');
          }}
          className="hidden md:flex flex-1 max-w-md items-center h-9 px-3 rounded-lg bg-neutral-100 border border-neutral-200 focus-within:bg-white focus-within:border-neutral-400"
        >
          <Search className="w-4 h-4 text-neutral-500 mr-2 shrink-0" />
          <input
            type="search"
            value={globalSearch}
            onChange={(e) => {
              setGlobalSearch(e.target.value);
              if (e.target.value.trim() && section !== 'content') {
                setSection('content');
              }
            }}
            placeholder="Search across your channel..."
            className="w-full bg-transparent text-xs text-neutral-900 placeholder:text-neutral-500 focus:outline-none"
          />
        </form>

        {/* Right Actions: Create + Back to Channel */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => setCreateMenuOpen((v) => !v)}
              className="h-9 px-3.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create</span>
            </button>

            {createMenuOpen && (
              <div className="absolute right-0 top-11 z-50 w-48 rounded-xl bg-white border border-neutral-200 shadow-xl p-1.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => launchUpload('video')}
                  className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-neutral-800 hover:bg-neutral-100 flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[#DC2626]" />
                  <span>Upload videos</span>
                </button>
                <button
                  type="button"
                  onClick={() => launchUpload('short')}
                  className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-neutral-800 hover:bg-neutral-100 flex items-center gap-2 cursor-pointer"
                >
                  <Film className="w-4 h-4 text-[#16A34A]" />
                  <span>Create Short (1s–3m)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    onGoLive?.();
                  }}
                  className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-neutral-800 hover:bg-neutral-100 flex items-center gap-2 cursor-pointer"
                >
                  <Radio className="w-4 h-4 text-[#DC2626]" />
                  <span>Go live (5 modes)</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onBackToChannel}
            className="h-9 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">My Channel</span>
            <span className="sm:hidden">Channel</span>
          </button>
        </div>
      </header>

      {/* MOBILE SECTION STRIP */}
      <div className="lg:hidden bg-white border-b border-neutral-200 px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {STUDIO_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-neutral-950 text-white'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* MOBILE DRAWER */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 lg:hidden flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-64 h-full bg-white border-r border-neutral-200 flex flex-col overflow-y-auto p-3 space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={resolvedChannelAvatar}
                  alt={resolvedChannelName}
                  className="w-10 h-10 rounded-full object-cover border border-neutral-200 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-neutral-500">Your channel</p>
                  <p className="text-xs font-extrabold text-neutral-950 truncate">
                    {resolvedChannelName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="space-y-0.5 flex-1">
              {STUDIO_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full h-10 px-3 rounded-lg text-xs font-bold flex items-center justify-between cursor-pointer ${
                      active
                        ? 'bg-neutral-100 text-[#DC2626]'
                        : 'text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'comments' && unansweredCount > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-neutral-500">
                        {unansweredCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="pt-2 border-t border-neutral-200 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onBackToChannel();
                }}
                className="w-full h-9 px-3 rounded-lg text-xs font-bold text-neutral-700 hover:bg-neutral-100 flex items-center gap-2 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>View channel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onBackToFeed();
                }}
                className="w-full h-9 px-3 rounded-lg text-xs font-bold text-neutral-700 hover:bg-neutral-100 flex items-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Peaceverse24 Home</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* BODY: DESKTOP SIDEBAR + MAIN WORKSPACE */}
      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-60 shrink-0 bg-white border-r border-neutral-200 flex-col justify-between p-4 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto">
          <div className="space-y-4">
            <div className="flex flex-col items-center text-center pt-1 pb-3 border-b border-neutral-200">
              <img
                src={resolvedChannelAvatar}
                alt={resolvedChannelName}
                className="w-20 h-20 rounded-full object-cover border border-neutral-200"
              />
              <p className="text-xs font-semibold text-neutral-500 mt-2.5">Your channel</p>
              <p className="text-sm font-extrabold text-neutral-950 truncate max-w-full mt-0.5">
                {resolvedChannelName}
              </p>
              <p className="text-[11px] text-neutral-500 truncate max-w-full">
                @{resolvedHandle}
              </p>
            </div>

            <nav className="space-y-1">
              {STUDIO_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`w-full h-10 px-3 rounded-lg text-xs font-bold flex items-center justify-between cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-neutral-100 text-[#DC2626]'
                        : 'text-neutral-700 hover:bg-neutral-50 hover:text-neutral-950'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'comments' && unansweredCount > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-neutral-500">
                        {unansweredCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="pt-3 border-t border-neutral-200 space-y-1">
            <button
              type="button"
              onClick={onBackToChannel}
              className="w-full h-9 px-3 rounded-lg text-xs font-bold text-neutral-700 hover:bg-neutral-100 flex items-center gap-2 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View channel</span>
            </button>
            <button
              type="button"
              onClick={onBackToFeed}
              className="w-full h-9 px-3 rounded-lg text-xs font-bold text-neutral-700 hover:bg-neutral-100 flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home Feed</span>
            </button>
          </div>
        </aside>

        {/* MAIN VIEWPORT */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 pb-24 space-y-6">
          {studioToast && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#16A34A] text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{studioToast}</span>
            </div>
          )}

          {/* ==================== 1. DASHBOARD ==================== */}
          {section === 'dashboard' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950 tracking-tight">
                    Channel dashboard
                  </h1>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {resolvedChannelName} · @{resolvedHandle}
                    {userProfile.channelCategory ? ` · ${userProfile.channelCategory}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => launchUpload('video')}
                    className="h-9 px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload videos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onGoLive?.()}
                    className="h-9 px-4 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-100 text-neutral-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Radio className="w-3.5 h-3.5 text-[#DC2626]" />
                    <span>Go live</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
                {/* Col 1: Latest Video Performance */}
                <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                  <h2 className="text-sm font-extrabold text-neutral-950">
                    Latest video performance
                  </h2>

                  {!latestPost ? (
                    <div className="py-8 text-center space-y-3 border border-dashed border-neutral-200 rounded-lg px-4">
                      <Upload className="w-8 h-8 text-neutral-400 mx-auto" />
                      <p className="text-xs font-bold text-neutral-800">
                        Want to see metrics on your recent video?
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        Upload and publish a video or Short to get started.
                      </p>
                      <button
                        type="button"
                        onClick={() => launchUpload('choose')}
                        className="h-9 px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
                      >
                        Upload videos
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onWatchVideo(latestPost)}
                        className="w-full relative aspect-video rounded-lg overflow-hidden bg-neutral-900 group text-left cursor-pointer"
                      >
                        {latestPost.thumbnailUrl ? (
                          <img
                            src={latestPost.thumbnailUrl}
                            alt={latestPost.contentBangla}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Play className="w-8 h-8 text-white fill-white" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                        <div className="absolute bottom-2.5 inset-x-3 text-white">
                          <p className="text-xs font-bold line-clamp-2">{latestPost.contentBangla}</p>
                        </div>
                      </button>

                      <div className="divide-y divide-neutral-200 text-xs">
                        <div className="py-2.5 flex items-center justify-between">
                          <span className="text-neutral-600">Views</span>
                          <span className="font-bold text-neutral-950 tabular-nums">
                            {Math.max(0, latestPost.viewsCount ?? 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between">
                          <span className="text-neutral-600">Likes</span>
                          <span className="font-bold text-neutral-950 tabular-nums">
                            {(latestPost.reactions?.total || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between">
                          <span className="text-neutral-600">Comments</span>
                          <span className="font-bold text-neutral-950 tabular-nums">
                            {(latestPost.comments?.length || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between">
                          <span className="text-neutral-600">Engagement rate</span>
                          <span className="font-bold text-[#16A34A] tabular-nums">
                            {(latestPost.viewsCount || 0) > 0
                              ? (
                                  (((latestPost.reactions?.total || 0) +
                                    (latestPost.comments?.length || 0) +
                                    (latestPost.sharesCount || 0)) /
                                    Math.max(1, latestPost.viewsCount || 0)) *
                                  100
                                ).toFixed(1)
                              : '0.0'}
                            %
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 pt-1 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => {
                            setAnalyticsVideoId(latestPost.id);
                            setSection('analytics');
                          }}
                          className="text-[#16A34A] hover:underline cursor-pointer"
                        >
                          Go to video analytics
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCommentsVideoId(latestPost.id);
                            setSection('comments');
                          }}
                          className="text-neutral-700 hover:underline cursor-pointer"
                        >
                          See comments ({latestPost.comments?.length || 0})
                        </button>
                      </div>
                    </>
                  )}
                </section>

                {/* Col 2: Channel Analytics */}
                <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                  <h2 className="text-sm font-extrabold text-neutral-950">Channel analytics</h2>

                  <div className="pb-3 border-b border-neutral-200">
                    <p className="text-xs text-neutral-500">Current subscribers</p>
                    <p className="text-3xl font-extrabold text-neutral-950 tabular-nums mt-1">
                      {subscribersCount.toLocaleString()}
                    </p>
                  </div>

                  <div className="space-y-2 text-xs">
                    <p className="font-bold text-neutral-800">Summary · All-time</p>
                    <div className="flex items-center justify-between py-1">
                      <span className="text-neutral-600">Views</span>
                      <span className="font-bold text-neutral-950 tabular-nums">
                        {totalViews.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className="text-neutral-600">Watch time (hours)</span>
                      <span className="font-bold text-neutral-950 tabular-nums">
                        {totalWatchHours.toFixed(1)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className="text-neutral-600">Estimated Beans (60%)</span>
                      <span className="font-bold text-[#16A34A] tabular-nums">
                        {beansBalance.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-neutral-200 space-y-2">
                    <p className="text-xs font-bold text-neutral-800">Top videos</p>
                    {myPosts.length === 0 ? (
                      <p className="text-xs text-neutral-500">No published videos yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {[...myPosts]
                          .sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
                          .slice(0, 3)
                          .map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setAnalyticsVideoId(p.id);
                                setSection('analytics');
                              }}
                              className="w-full flex items-center justify-between gap-2 text-left text-xs hover:bg-neutral-50 p-1.5 rounded-lg cursor-pointer"
                            >
                              <span className="truncate font-semibold text-neutral-800">
                                {p.contentBangla}
                              </span>
                              <span className="text-neutral-500 tabular-nums shrink-0">
                                {Math.max(0, p.viewsCount ?? 0).toLocaleString()}
                              </span>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setAnalyticsVideoId('all');
                      setSection('analytics');
                    }}
                    className="text-xs font-bold text-[#16A34A] hover:underline cursor-pointer"
                  >
                    Go to channel analytics
                  </button>
                </section>

                {/* Col 3: Recent Comments, Subscribers & Channel Status */}
                <div className="space-y-5">
                  <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-extrabold text-neutral-950">Latest comments</h2>
                      <button
                        type="button"
                        onClick={() => setSection('comments')}
                        className="text-xs font-bold text-[#16A34A] hover:underline cursor-pointer"
                      >
                        View all
                      </button>
                    </div>
                    {flattenedComments.length === 0 ? (
                      <p className="text-xs text-neutral-500">
                        No comments yet on your videos.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {flattenedComments.slice(0, 3).map(({ post, comment }) => (
                          <div
                            key={comment.id}
                            className="flex items-start gap-2.5 pb-2.5 border-b border-neutral-100 last:border-b-0 last:pb-0"
                          >
                            <img
                              src={comment.avatar || '/icon-192.png'}
                              alt={comment.author}
                              className="w-7 h-7 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-bold text-neutral-800 truncate">
                                {comment.author} · {comment.timeAgo}
                              </p>
                              <p className="text-xs text-neutral-700 line-clamp-2 mt-0.5">
                                {comment.text}
                              </p>
                              <p className="text-[10px] text-neutral-500 truncate mt-0.5">
                                on {post.contentBangla}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-extrabold text-neutral-950">Recent subscribers</h2>
                      <span className="text-xs font-mono tabular-nums text-neutral-500">
                        {subscribersCount} total
                      </span>
                    </div>
                    {mySubscribers.length === 0 ? (
                      <p className="text-xs text-neutral-500">
                        0 subscriber limit — you can upload Videos, Shorts &amp; Go Live anytime.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {mySubscribers.slice(0, 3).map((sub) => (
                          <div key={sub.id} className="flex items-center gap-2.5">
                            <img
                              src={sub.avatar || '/icon-192.png'}
                              alt={sub.name}
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                            />
                            <span className="text-xs font-bold text-neutral-900 truncate">
                              {sub.name}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="bg-white border border-neutral-200 rounded-xl p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-neutral-950">
                        18+ Creator Verification
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        {isVerified ? 'Verified 18+ Badge Active' : 'Verify NID for payout & badge'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsTab('nid');
                        setSection('settings');
                      }}
                      className={`h-8 px-3 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
                        isVerified
                          ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                          : 'bg-neutral-950 text-white'
                      }`}
                    >
                      {isVerified ? 'Verified' : 'Verify'}
                    </button>
                  </section>
                </div>
              </div>
            </div>
          )}

          {/* ==================== 2. CONTENT ==================== */}
          {section === 'content' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950">
                  Channel content
                </h1>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => launchUpload('video')}
                    className="h-9 px-3.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => launchUpload('short')}
                    className="h-9 px-3.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Upload Short</span>
                  </button>
                </div>
              </div>

              {/* Sub-tabs */}
              <div className="flex items-center gap-5 border-b border-neutral-200 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'videos', label: `Videos (${myPosts.filter((p) => !isShortDurationPost(p)).length})` },
                    { id: 'shorts', label: `Shorts (${myPosts.filter((p) => isShortDurationPost(p)).length})` },
                    { id: 'live', label: `Live (${liveHistory.length})` },
                    { id: 'playlists', label: `Playlists (${playlists.length})` },
                    { id: 'drafts', label: `Drafts & Private (${draftsAndPrivateOnly.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setContentSubTab(t.id)}
                    className={`py-2.5 text-xs font-extrabold border-b-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      contentSubTab === t.id
                        ? 'border-[#DC2626] text-[#DC2626]'
                        : 'border-transparent text-neutral-500 hover:text-neutral-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* LIVE SUB-TAB */}
              {contentSubTab === 'live' && (
                <div className="space-y-4">
                  <div className="bg-neutral-950 text-white rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-extrabold">Start a Live Stream</h2>
                        <p className="text-[11px] text-neutral-400">
                          0 subscribers required · Choose from 5 Peaceverse24 Live formats
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {(
                        [
                          { id: 'solo' as PeaceLiveType, label: 'Solo Live', sub: 'Private', icon: Lock },
                          { id: 'public' as PeaceLiveType, label: 'Public Live', sub: 'Everyone', icon: Globe },
                          { id: 'private' as PeaceLiveType, label: 'Private Live', sub: 'Subscribers', icon: UserCheck },
                          { id: 'group' as PeaceLiveType, label: 'Group Live', sub: '2–6 Seats', icon: Users },
                          { id: 'battle' as PeaceLiveType, label: 'Battle Live', sub: 'VS Score', icon: Swords },
                        ]
                      ).map((opt) => {
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => (onGoLiveWithType ? onGoLiveWithType(opt.id) : onGoLive?.())}
                            className="p-2.5 rounded-lg bg-white/10 hover:bg-emerald-500/25 border border-white/15 text-left cursor-pointer"
                          >
                            <Icon className="w-4 h-4 text-emerald-400 mb-1" />
                            <p className="text-xs font-bold">{opt.label}</p>
                            <p className="text-[10px] text-neutral-400">{opt.sub}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {liveHistory.length === 0 ? (
                    <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center space-y-2">
                      <Radio className="w-8 h-8 text-neutral-400 mx-auto" />
                      <p className="text-sm font-bold text-neutral-900">No live streams yet</p>
                      <p className="text-xs text-neutral-500">
                        Start any live stream above — past live stats and Solo recordings will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-white border border-neutral-200 rounded-xl divide-y divide-neutral-200">
                      {liveHistory.map((item) => (
                        <div
                          key={item.id}
                          className="p-3.5 flex items-center justify-between gap-3 flex-wrap"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-extrabold text-neutral-950 truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
                              {item.liveType.toUpperCase()} · {formatSec(item.durationSec)} ·{' '}
                              {item.viewersCount} viewers · {item.likesCount} likes · {item.totalBeans} Beans
                            </p>
                          </div>
                          {item.liveType === 'solo' && (
                            <div className="flex items-center gap-2">
                              {item.soloState !== 'uploaded' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateLiveHistorySoloState(item.id, 'uploaded');
                                    onRefreshLiveHistory?.();
                                    onUploadSoloLive?.(item);
                                  }}
                                  className="h-8 px-3 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                                >
                                  Publish as Video
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  updateLiveHistorySoloState(item.id, 'deleted');
                                  onRefreshLiveHistory?.();
                                  showToast('লাইভ হিস্ট্রি ডিলিট করা হয়েছে।');
                                }}
                                className="h-8 px-2.5 rounded-lg bg-red-50 text-[#DC2626] text-xs font-bold cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* PLAYLISTS SUB-TAB */}
              {contentSubTab === 'playlists' && (
                <div className="space-y-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const title = newPlaylistTitle.trim();
                      if (!title) return;
                      const created: Playlist = {
                        id: `pl-${Date.now()}`,
                        title,
                        description: newPlaylistDesc.trim(),
                        videoIds: [],
                        updatedAt: new Date().toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        }),
                        isPrivate: newPlaylistPrivate,
                      };
                      savePlaylists([created, ...playlists]);
                      setNewPlaylistTitle('');
                      setNewPlaylistDesc('');
                      setNewPlaylistPrivate(false);
                      showToast('নতুন প্লেলিস্ট তৈরি হয়েছে!');
                    }}
                    className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3"
                  >
                    <h2 className="text-sm font-extrabold text-neutral-950">Create new playlist</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        required
                        value={newPlaylistTitle}
                        onChange={(e) => setNewPlaylistTitle(e.target.value)}
                        placeholder="Playlist title (e.g. Quran Tafsir Series)"
                        className="h-9 px-3 rounded-lg border border-neutral-200 text-xs focus:outline-none focus:border-[#16A34A]"
                      />
                      <input
                        type="text"
                        value={newPlaylistDesc}
                        onChange={(e) => setNewPlaylistDesc(e.target.value)}
                        placeholder="Short description..."
                        className="h-9 px-3 rounded-lg border border-neutral-200 text-xs focus:outline-none focus:border-[#16A34A]"
                      />
                      <div className="flex items-center gap-2">
                        <select
                          value={newPlaylistPrivate ? 'private' : 'public'}
                          onChange={(e) => setNewPlaylistPrivate(e.target.value === 'private')}
                          className="h-9 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs font-bold"
                        >
                          <option value="public">Public</option>
                          <option value="private">Private</option>
                        </select>
                        <button
                          type="submit"
                          className="h-9 px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer shrink-0"
                        >
                          Create
                        </button>
                      </div>
                    </div>
                  </form>

                  {playlists.length === 0 ? (
                    <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center space-y-2">
                      <ListVideo className="w-8 h-8 text-neutral-400 mx-auto" />
                      <p className="text-sm font-bold text-neutral-900">No playlists yet</p>
                      <p className="text-xs text-neutral-500">
                        Organize your videos into playlists above.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {playlists.map((pl) => {
                        const isManaging = editingPlaylistId === pl.id;
                        const plVideos = myPosts.filter((p) => pl.videoIds.includes(p.id));
                        return (
                          <div
                            key={pl.id}
                            className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3"
                          >
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                              <div>
                                <p className="text-sm font-extrabold text-neutral-950">{pl.title}</p>
                                <p className="text-xs text-neutral-500 tabular-nums">
                                  {pl.isPrivate ? 'Private' : 'Public'} · {plVideos.length} videos · Updated{' '}
                                  {pl.updatedAt}
                                </p>
                                {pl.description && (
                                  <p className="text-xs text-neutral-600 mt-1">{pl.description}</p>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingPlaylistId(isManaging ? null : pl.id)}
                                  className="h-8 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-bold cursor-pointer"
                                >
                                  {isManaging ? 'Done' : 'Manage videos'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => savePlaylists(playlists.filter((x) => x.id !== pl.id))}
                                  className="h-8 px-2.5 rounded-lg bg-red-50 text-[#DC2626] text-xs font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>

                            {isManaging && (
                              <div className="pt-2 border-t border-neutral-200 space-y-1.5 max-h-56 overflow-y-auto">
                                {myPosts.length === 0 ? (
                                  <p className="text-xs text-neutral-500">Upload videos first to add them here.</p>
                                ) : (
                                  myPosts.map((p) => {
                                    const checked = pl.videoIds.includes(p.id);
                                    return (
                                      <label
                                        key={p.id}
                                        className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-neutral-50 cursor-pointer text-xs"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => {
                                            const nextIds = checked
                                              ? pl.videoIds.filter((id) => id !== p.id)
                                              : [...pl.videoIds, p.id];
                                            savePlaylists(
                                              playlists.map((item) =>
                                                item.id === pl.id ? { ...item, videoIds: nextIds } : item
                                              )
                                            );
                                          }}
                                          className="accent-[#16A34A]"
                                        />
                                        <span className="truncate font-semibold text-neutral-800">
                                          {p.contentBangla}
                                        </span>
                                      </label>
                                    );
                                  })
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* VIDEOS / SHORTS / DRAFTS TABLE */}
              {(contentSubTab === 'videos' || contentSubTab === 'shorts' || contentSubTab === 'drafts') && (
                <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="p-3.5 border-b border-neutral-200 flex flex-wrap items-center gap-2.5">
                    <div className="flex-1 min-w-[180px] flex items-center h-9 px-3 rounded-lg bg-neutral-50 border border-neutral-200">
                      <Search className="w-3.5 h-3.5 text-neutral-500 mr-2 shrink-0" />
                      <input
                        type="search"
                        value={contentQuery}
                        onChange={(e) => setContentQuery(e.target.value)}
                        placeholder="Filter by title or hashtag..."
                        className="w-full bg-transparent text-xs focus:outline-none"
                      />
                    </div>
                    <select
                      value={visibilityFilter}
                      onChange={(e) => setVisibilityFilter(e.target.value as any)}
                      className="h-9 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs font-bold cursor-pointer"
                    >
                      <option value="all">Visibility: All</option>
                      <option value="public">Public</option>
                      <option value="private">Private</option>
                      <option value="draft">Draft</option>
                    </select>
                    <select
                      value={contentSort}
                      onChange={(e) => setContentSort(e.target.value as any)}
                      className="h-9 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs font-bold cursor-pointer"
                    >
                      <option value="newest">Sort: Newest</option>
                      <option value="views">Sort: Most viewed</option>
                      <option value="likes">Sort: Most liked</option>
                    </select>
                  </div>

                  {filteredContentRows.length === 0 ? (
                    <div className="p-10 text-center space-y-2">
                      <Video className="w-8 h-8 text-neutral-400 mx-auto" />
                      <p className="text-sm font-bold text-neutral-900">No matching content</p>
                      <p className="text-xs text-neutral-500">
                        Upload a new Video or Short to manage it right here in Peace studio.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-neutral-200 text-[11px] font-bold text-neutral-500 bg-neutral-50">
                            <th className="py-2.5 px-4">Video</th>
                            <th className="py-2.5 px-3">Visibility</th>
                            <th className="py-2.5 px-3 hidden md:table-cell">Restrictions</th>
                            <th className="py-2.5 px-3 hidden sm:table-cell">Date</th>
                            <th className="py-2.5 px-3 text-right">Views</th>
                            <th className="py-2.5 px-3 text-right hidden sm:table-cell">Comments</th>
                            <th className="py-2.5 px-3 text-right hidden md:table-cell">Likes</th>
                            <th className="py-2.5 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 text-xs">
                          {filteredContentRows.map((post) => {
                            const vis =
                              post.status === 'draft'
                                ? 'draft'
                                : post.privacy === 'private'
                                ? 'private'
                                : 'public';
                            const isFlagged = post.status === 'blocked' || post.status === 'rejected';
                            return (
                              <tr key={post.id} className="hover:bg-neutral-50 transition-colors">
                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-3 min-w-[200px] max-w-xs">
                                    <button
                                      type="button"
                                      onClick={() => onWatchVideo(post)}
                                      className="w-24 aspect-video rounded-lg bg-neutral-900 overflow-hidden shrink-0 relative cursor-pointer"
                                    >
                                      {post.thumbnailUrl ? (
                                        <img
                                          src={post.thumbnailUrl}
                                          alt={post.contentBangla}
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <Play className="w-4 h-4 text-white fill-white m-auto" />
                                      )}
                                      <span className="absolute bottom-1 right-1 px-1 rounded bg-black/80 text-white text-[10px] font-mono tabular-nums">
                                        {post.duration || '0:45'}
                                      </span>
                                    </button>
                                    <div className="min-w-0">
                                      <p className="font-bold text-neutral-950 line-clamp-1">
                                        {post.contentBangla}
                                      </p>
                                      <p className="text-[11px] text-neutral-500 line-clamp-1 mt-0.5">
                                        {post.category} · {isShortDurationPost(post) ? 'Short' : 'Video'}
                                      </p>
                                    </div>
                                  </div>
                                </td>

                                <td className="py-3 px-3">
                                  <select
                                    value={vis}
                                    onChange={(e) => {
                                      const next = e.target.value as 'public' | 'private' | 'draft';
                                      onUpdatePost?.(post.id, {
                                        status: next === 'draft' ? 'draft' : 'approved',
                                        privacy: next === 'private' ? 'private' : 'public',
                                        isPublic: next === 'public',
                                        timeAgo: next === 'draft' ? 'Draft' : post.timeAgo === 'Draft' ? 'Just now' : post.timeAgo,
                                      });
                                      showToast(`Visibility changed to ${next}`);
                                    }}
                                    aria-label="Change video visibility"
                                    className="h-8 px-2 rounded-lg border border-neutral-200 bg-white text-xs font-semibold cursor-pointer"
                                  >
                                    <option value="public">Public</option>
                                    <option value="private">Private</option>
                                    <option value="draft">Draft</option>
                                  </select>
                                </td>

                                <td className="py-3 px-3 hidden md:table-cell whitespace-nowrap">
                                  {isFlagged ? (
                                    <span className="text-[#DC2626] font-bold inline-flex items-center gap-1">
                                      <AlertCircle className="w-3.5 h-3.5" />
                                      <span>{post.status}</span>
                                    </span>
                                  ) : (
                                    <span className="text-[#16A34A] font-semibold inline-flex items-center gap-1">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>None</span>
                                    </span>
                                  )}
                                </td>

                                <td className="py-3 px-3 hidden sm:table-cell text-neutral-500 whitespace-nowrap">
                                  {post.timeAgo}
                                </td>

                                <td className="py-3 px-3 text-right font-mono tabular-nums font-bold">
                                  {Math.max(0, post.viewsCount ?? 0).toLocaleString()}
                                </td>

                                <td className="py-3 px-3 text-right font-mono tabular-nums hidden sm:table-cell">
                                  {(post.comments?.length || 0).toLocaleString()}
                                </td>

                                <td className="py-3 px-3 text-right font-mono tabular-nums hidden md:table-cell">
                                  {(post.reactions?.total || 0).toLocaleString()}
                                </td>

                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => openVideoEditor(post)}
                                      className="p-2 rounded-lg hover:bg-neutral-200 text-neutral-700 cursor-pointer"
                                      title="Edit details"
                                      aria-label="Edit details"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAnalyticsVideoId(post.id);
                                        setSection('analytics');
                                      }}
                                      className="p-2 rounded-lg hover:bg-neutral-200 text-neutral-700 cursor-pointer"
                                      title="Video analytics"
                                      aria-label="Video analytics"
                                    >
                                      <BarChart3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onDeleteVideo?.(post)}
                                      className="p-2 rounded-lg hover:bg-red-100 text-[#DC2626] cursor-pointer"
                                      title="Delete video"
                                      aria-label="Delete video"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ==================== 3. ANALYTICS ==================== */}
          {section === 'analytics' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950">
                  Channel analytics
                </h1>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={analyticsVideoId}
                    onChange={(e) => setAnalyticsVideoId(e.target.value)}
                    aria-label="Filter analytics by video"
                    className="h-9 px-3 rounded-lg border border-neutral-200 bg-white text-xs font-bold max-w-[200px] cursor-pointer"
                  >
                    <option value="all">All channel content</option>
                    {myPosts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.contentBangla}
                      </option>
                    ))}
                  </select>
                  <select
                    value={analyticsPeriod}
                    onChange={(e) => setAnalyticsPeriod(e.target.value as any)}
                    aria-label="Select date range"
                    className="h-9 px-3 rounded-lg border border-neutral-200 bg-white text-xs font-bold cursor-pointer"
                  >
                    <option value="7d">Last 7 days</option>
                    <option value="28d">Last 28 days</option>
                    <option value="90d">Last 90 days</option>
                    <option value="lifetime">Lifetime</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-5 border-b border-neutral-200 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'overview', label: 'Overview' },
                    { id: 'content', label: 'Content' },
                    { id: 'audience', label: 'Audience' },
                    { id: 'revenue', label: 'Revenue' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAnalyticsTab(t.id)}
                    className={`py-2.5 text-xs font-extrabold border-b-2 whitespace-nowrap cursor-pointer ${
                      analyticsTab === t.id
                        ? 'border-[#DC2626] text-[#DC2626]'
                        : 'border-transparent text-neutral-500 hover:text-neutral-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {analyticsTab === 'overview' && (
                <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200 border-b border-neutral-200">
                    {(
                      [
                        { id: 'views', label: 'Views', value: analyticsStats.views.toLocaleString() },
                        {
                          id: 'watchHours',
                          label: 'Watch time (hours)',
                          value: analyticsStats.watchHours.toFixed(1),
                        },
                        {
                          id: 'subscribers',
                          label: 'Subscribers',
                          value: analyticsStats.subs.toLocaleString(),
                        },
                        {
                          id: 'beans',
                          label: 'Estimated Beans',
                          value: analyticsStats.beans.toLocaleString(),
                        },
                      ] as const
                    ).map((kpi) => {
                      const active = analyticsMetric === kpi.id;
                      return (
                        <button
                          key={kpi.id}
                          type="button"
                          onClick={() => setAnalyticsMetric(kpi.id)}
                          className={`p-4 text-left cursor-pointer transition-colors ${
                            active ? 'bg-neutral-50' : 'bg-white hover:bg-neutral-50/60'
                          }`}
                        >
                          <p
                            className={`text-xs font-bold ${
                              active ? 'text-[#16A34A]' : 'text-neutral-500'
                            }`}
                          >
                            {kpi.label}
                          </p>
                          <p className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                            {kpi.value}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-5">{renderTrendChart()}</div>
                </div>
              )}

              {analyticsTab === 'content' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white border border-neutral-200 rounded-xl p-4">
                      <p className="text-xs font-bold text-neutral-500">Long Videos (3m+)</p>
                      <p className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                        {videosOnly.length}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
                        {videosOnly.reduce((s, p) => s + Math.max(0, p.viewsCount || 0), 0).toLocaleString()} views
                      </p>
                    </div>
                    <div className="bg-white border border-neutral-200 rounded-xl p-4">
                      <p className="text-xs font-bold text-neutral-500">Shorts (1s–3m)</p>
                      <p className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                        {shortsOnly.length}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
                        {shortsOnly.reduce((s, p) => s + Math.max(0, p.viewsCount || 0), 0).toLocaleString()} views
                      </p>
                    </div>
                    <div className="bg-white border border-neutral-200 rounded-xl p-4">
                      <p className="text-xs font-bold text-neutral-500">Live Streams</p>
                      <p className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                        {liveHistory.length}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
                        {liveHistory.reduce((s, l) => s + l.viewersCount, 0).toLocaleString()} live viewers
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-500 font-bold">
                          <th className="py-2.5 px-4">Top Content</th>
                          <th className="py-2.5 px-3 text-right">Views</th>
                          <th className="py-2.5 px-3 text-right">Watch hrs</th>
                          <th className="py-2.5 px-3 text-right">Likes</th>
                          <th className="py-2.5 px-3 text-right">Shares</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {[...myPosts]
                          .sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
                          .map((p) => (
                            <tr key={p.id}>
                              <td className="py-3 px-4 font-bold text-neutral-900 max-w-xs truncate">
                                {p.contentBangla}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums">
                                {Math.max(0, p.viewsCount ?? 0).toLocaleString()}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums">
                                {estimatePostWatchHours(p).toFixed(1)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums">
                                {(p.reactions?.total || 0).toLocaleString()}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums">
                                {(p.sharesCount || 0).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {analyticsTab === 'audience' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-extrabold text-neutral-950">Subscriber Base</h3>
                    <p className="text-3xl font-extrabold text-neutral-950 tabular-nums">
                      {subscribersCount.toLocaleString()}
                    </p>
                    <p className="text-xs text-neutral-500">
                      Total likes across your channel: {totalLikes.toLocaleString()} · Total comments:{' '}
                      {totalCommentsCount.toLocaleString()}
                    </p>
                  </div>
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-extrabold text-neutral-950">Category Performance</h3>
                    <div className="space-y-2 text-xs">
                      {STUDIO_CATEGORIES.map((cat) => {
                        const catPosts = myPosts.filter((p) => p.category === cat);
                        if (catPosts.length === 0) return null;
                        const catViews = catPosts.reduce((s, p) => s + Math.max(0, p.viewsCount || 0), 0);
                        return (
                          <div key={cat} className="flex items-center justify-between">
                            <span className="font-bold text-neutral-800">{cat}</span>
                            <span className="font-mono tabular-nums text-neutral-600">
                              {catPosts.length} videos · {catViews.toLocaleString()} views
                            </span>
                          </div>
                        );
                      })}
                      {myPosts.length === 0 && (
                        <p className="text-neutral-500">Upload videos to view category reach.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {analyticsTab === 'revenue' && (
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                      <p className="text-xs font-bold text-[#16A34A]">Estimated Beans (60%)</p>
                      <p className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                        {beansBalance.toLocaleString()}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200">
                      <p className="text-xs font-bold text-neutral-500">Gifts Received</p>
                      <p className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                        {receivedGifts.length.toLocaleString()}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200">
                      <p className="text-xs font-bold text-neutral-500">Live Beans</p>
                      <p className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                        {liveHistory.reduce((s, l) => s + (l.totalBeans || 0), 0).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenWallet}
                    className="h-10 px-5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
                  >
                    Open Earnings Wallet &amp; Withdraw
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ==================== 4. COMMENTS ==================== */}
          {section === 'comments' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950">
                  Channel comments
                </h1>
                <span className="text-xs font-mono tabular-nums text-neutral-500">
                  {flattenedComments.length} total · {unansweredCount} unanswered
                </span>
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl p-3.5 flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'unanswered', label: "Haven't responded" },
                      { id: 'hearted', label: 'Liked' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCommentsFilter(f.id)}
                      className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                        commentsFilter === f.id
                          ? 'bg-white text-neutral-950 shadow-2xs'
                          : 'text-neutral-600'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <select
                  value={commentsVideoId}
                  onChange={(e) => setCommentsVideoId(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs font-bold max-w-[200px]"
                >
                  <option value="all">All videos</option>
                  {myPosts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.contentBangla}
                    </option>
                  ))}
                </select>

                <div className="flex-1 min-w-[160px] flex items-center h-9 px-3 rounded-lg bg-neutral-50 border border-neutral-200">
                  <Search className="w-3.5 h-3.5 text-neutral-500 mr-2 shrink-0" />
                  <input
                    type="search"
                    value={commentsSearch}
                    onChange={(e) => setCommentsSearch(e.target.value)}
                    placeholder="Search comments or author..."
                    className="w-full bg-transparent text-xs focus:outline-none"
                  />
                </div>
              </div>

              {visibleComments.length === 0 ? (
                <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center space-y-2">
                  <MessageSquare className="w-8 h-8 text-neutral-400 mx-auto" />
                  <p className="text-sm font-bold text-neutral-900">No comments match your filter</p>
                  <p className="text-xs text-neutral-500">
                    When viewers comment on your videos or Shorts, you can reply, heart, pin, or delete them here.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-neutral-200 rounded-xl divide-y divide-neutral-200">
                  {visibleComments.map(({ post, comment }) => {
                    const rowKey = `${post.id}:${comment.id}`;
                    const isPinned = pinnedCommentIds.includes(comment.id);
                    const isReplying = replyingKey === rowKey;
                    return (
                      <div key={rowKey} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <img
                              src={comment.avatar || '/icon-192.png'}
                              alt={comment.author}
                              className="w-9 h-9 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 text-xs text-neutral-500 flex-wrap">
                                <span className="font-bold text-neutral-950">{comment.author}</span>
                                <span aria-hidden="true">·</span>
                                <span>{comment.timeAgo}</span>
                                {isPinned && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-bold text-[#16A34A] inline-flex items-center gap-1">
                                      <Pin className="w-3 h-3" />
                                      Pinned
                                    </span>
                                  </>
                                )}
                              </div>
                              <p className="text-xs sm:text-sm text-neutral-900">{comment.text}</p>

                              {comment.replies && comment.replies.length > 0 && (
                                <div className="mt-2 pl-3 border-l border-neutral-200 space-y-1.5">
                                  {comment.replies.map((r) => (
                                    <div key={r.id} className="text-xs">
                                      <span className="font-bold text-neutral-900">{r.author}: </span>
                                      <span className="text-neutral-700">{r.text}</span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="flex items-center gap-3 pt-1 text-xs">
                                <button
                                  type="button"
                                  onClick={() => handleToggleCommentLike(post, comment.id)}
                                  className={`inline-flex items-center gap-1 font-bold cursor-pointer ${
                                    comment.isLiked ? 'text-[#DC2626]' : 'text-neutral-600 hover:text-neutral-950'
                                  }`}
                                >
                                  <Heart className={`w-3.5 h-3.5 ${comment.isLiked ? 'fill-[#DC2626]' : ''}`} />
                                  <span className="tabular-nums">{comment.likes || 0}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingKey(isReplying ? null : rowKey);
                                    setReplyDraft('');
                                  }}
                                  className="font-bold text-neutral-700 hover:text-neutral-950 cursor-pointer"
                                >
                                  Reply
                                </button>
                                <button
                                  type="button"
                                  onClick={() => togglePinComment(comment.id)}
                                  className="font-bold text-neutral-600 hover:text-neutral-950 cursor-pointer"
                                >
                                  {isPinned ? 'Unpin' : 'Pin'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCommentRow(post, comment.id)}
                                  className="font-bold text-[#DC2626] hover:underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onWatchVideo(post)}
                            className="hidden sm:flex items-center gap-2 max-w-[180px] text-left cursor-pointer shrink-0 hover:opacity-80"
                          >
                            <div className="w-16 aspect-video rounded bg-neutral-900 overflow-hidden shrink-0">
                              {post.thumbnailUrl ? (
                                <img src={post.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <Play className="w-3.5 h-3.5 text-white m-auto" />
                              )}
                            </div>
                            <span className="text-[11px] font-bold text-neutral-700 line-clamp-2">
                              {post.contentBangla}
                            </span>
                          </button>
                        </div>

                        {isReplying && (
                          <div className="flex items-center gap-2 pl-12">
                            <input
                              type="text"
                              value={replyDraft}
                              onChange={(e) => setReplyDraft(e.target.value)}
                              placeholder={`Reply as ${resolvedChannelName}...`}
                              className="flex-1 h-9 px-3 rounded-lg border border-neutral-200 text-xs focus:outline-none focus:border-[#16A34A]"
                            />
                            <button
                              type="button"
                              onClick={() => handleCreatorReplyComment(post, comment.id)}
                              className="h-9 px-3.5 rounded-lg bg-[#16A34A] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Reply</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==================== 5. SUBTITLES ==================== */}
          {section === 'subtitles' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950">
                  Channel subtitles &amp; captions
                </h1>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Add Bangla, English, and Arabic transcripts or translations to your channel videos.
                </p>
              </div>

              {myPosts.length === 0 ? (
                <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center space-y-2">
                  <Subtitles className="w-8 h-8 text-neutral-400 mx-auto" />
                  <p className="text-sm font-bold text-neutral-900">No videos available</p>
                  <p className="text-xs text-neutral-500">
                    Upload a video first to manage multilingual captions and transcripts.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-500 font-bold">
                        <th className="py-2.5 px-4">Video</th>
                        <th className="py-2.5 px-3">Languages</th>
                        <th className="py-2.5 px-3 hidden sm:table-cell">Modified</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {myPosts.map((post) => {
                        const cap = captionsMap[post.id];
                        const langs: string[] = ['Bangla'];
                        if (cap?.englishTranslation || post.translation) langs.push('English');
                        if (cap?.arabicScript || post.arabicVerse) langs.push('Arabic');
                        return (
                          <tr key={post.id} className="hover:bg-neutral-50">
                            <td className="py-3 px-4 font-bold text-neutral-900 max-w-xs truncate">
                              {post.contentBangla}
                            </td>
                            <td className="py-3 px-3 text-neutral-600">{langs.join(' · ')}</td>
                            <td className="py-3 px-3 hidden sm:table-cell text-neutral-500">
                              {cap?.updatedAt || post.timeAgo}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openCaptionEditor(post)}
                                className="h-8 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-bold cursor-pointer"
                              >
                                Edit captions
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ==================== 6. COPYRIGHT & SAFETY ==================== */}
          {section === 'copyright' && (
            <div className="space-y-4">
              <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950">
                Copyright &amp; Halal Safety
              </h1>

              <div className="flex items-center gap-5 border-b border-neutral-200 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'checks', label: `Content checks (${flaggedPosts.length} flagged)` },
                    { id: 'music', label: `Music rights (${musicTaggedPosts.length})` },
                    { id: 'blocked', label: `Blocked users (${blockedCreatorIds.length})` },
                    { id: 'report', label: 'Submit report' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCopyrightTab(t.id)}
                    className={`py-2.5 text-xs font-extrabold border-b-2 whitespace-nowrap cursor-pointer ${
                      copyrightTab === t.id
                        ? 'border-[#DC2626] text-[#DC2626]'
                        : 'border-transparent text-neutral-500 hover:text-neutral-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {copyrightTab === 'checks' && (
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                  {flaggedPosts.length === 0 ? (
                    <div className="py-6 text-center space-y-2">
                      <ShieldCheck className="w-8 h-8 text-[#16A34A] mx-auto" />
                      <p className="text-sm font-bold text-neutral-950">Nothing to see here</p>
                      <p className="text-xs text-neutral-500">
                        You haven&apos;t received any copyright or Halal safety strikes on your channel.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {flaggedPosts.map((p) => (
                        <div
                          key={p.id}
                          className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-3 flex-wrap"
                        >
                          <div>
                            <p className="text-xs font-extrabold text-neutral-950">{p.contentBangla}</p>
                            <p className="text-[11px] text-[#DC2626] mt-0.5">
                              Status: {p.status} {p.moderationReason ? `· ${p.moderationReason}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdatePost?.(p.id, { appealStatus: 'pending' });
                              showToast('রিভিউ আপিল পাঠানো হয়েছে!');
                            }}
                            className="h-8 px-3 rounded-lg bg-neutral-950 text-white text-xs font-bold cursor-pointer"
                          >
                            {p.appealStatus === 'pending' ? 'Appeal Pending' : 'Request Review'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {copyrightTab === 'music' && (
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                  {musicTaggedPosts.length === 0 ? (
                    <p className="text-xs text-neutral-500">
                      No videos with background music attached yet. Browse Audio library to attach Jamendo copyright-safe tracks.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-200">
                      {musicTaggedPosts.map((p) => (
                        <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div>
                            <p className="font-bold text-neutral-950">{p.contentBangla}</p>
                            <p className="text-neutral-500">
                              Track: {p.backgroundMusic?.title || p.musicTitle}
                            </p>
                          </div>
                          <span className="text-[#16A34A] font-bold">Copyright Safe · Jamendo</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {copyrightTab === 'blocked' && (
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = blockInput.trim();
                      if (!clean) return;
                      onBlockCreator?.(clean);
                      setBlockInput('');
                      showToast(`${clean} ব্লক করা হয়েছে।`);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={blockInput}
                      onChange={(e) => setBlockInput(e.target.value)}
                      placeholder="Enter @handle or name to hide from your channel..."
                      className="flex-1 h-9 px-3 rounded-lg border border-neutral-200 text-xs focus:outline-none focus:border-[#DC2626]"
                    />
                    <button
                      type="submit"
                      className="h-9 px-4 rounded-lg bg-neutral-950 text-white text-xs font-bold cursor-pointer"
                    >
                      Block user
                    </button>
                  </form>

                  {blockedCreatorIds.length === 0 ? (
                    <p className="text-xs text-neutral-500">No blocked users.</p>
                  ) : (
                    <div className="divide-y divide-neutral-200">
                      {blockedCreatorIds.map((id) => (
                        <div key={id} className="py-2.5 flex items-center justify-between text-xs">
                          <span className="font-bold text-neutral-900">{id}</span>
                          <button
                            type="button"
                            onClick={() => onUnblockCreator(id)}
                            className="h-7 px-3 rounded-lg bg-[#16A34A] text-white text-xs font-bold cursor-pointer"
                          >
                            Unblock
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {copyrightTab === 'report' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!safetyReportText.trim()) return;
                    await submitContentReportToFirestore({
                      reporterId: channelIdKey,
                      targetType: 'channel',
                      targetId: 'studio-copyright-report',
                      reason: 'Copyright / Safety Appeal',
                      details: safetyReportText.trim(),
                    });
                    setSafetyReportText('');
                    setSafetyReportSent(true);
                    setTimeout(() => setSafetyReportSent(false), 3500);
                  }}
                  className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3"
                >
                  <h2 className="text-sm font-extrabold text-neutral-950">
                    Submit Copyright or Halal Safety Notice
                  </h2>
                  <textarea
                    rows={3}
                    value={safetyReportText}
                    onChange={(e) => setSafetyReportText(e.target.value)}
                    placeholder="Describe a copyright issue, content strike appeal, or community safety concern..."
                    className="w-full p-3 rounded-lg border border-neutral-200 text-xs focus:outline-none focus:border-[#DC2626]"
                  />
                  {safetyReportSent && (
                    <p className="text-xs font-bold text-[#16A34A]">
                      Submitted to Peaceverse24 Safety &amp; Copyright Review Team.
                    </p>
                  )}
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                  >
                    Submit Report
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ==================== 7. EARN ==================== */}
          {section === 'earn' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950">
                    Earn on Peaceverse24
                  </h1>
                  <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                    Videos: {monetizationPolicy.creatorVideoSharePct}% · Shorts:{' '}
                    {monetizationPolicy.creatorShortsSharePct}% · Live Gifts:{' '}
                    {monetizationPolicy.creatorGiftSharePct}% Creator Share (Min Payout $
                    {monetizationPolicy.minWithdrawalUsd})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="min-h-[44px] px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
                >
                  Open Wallet &amp; Cashout
                </button>
              </div>

              {/* Revenue Split Breakdown Across All 3 Streams */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-[#16A34A] tabular-nums">
                    Live Gifts &amp; Coins ({monetizationPolicy.creatorGiftSharePct}% Share)
                  </p>
                  <p className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                    {beansBalance.toLocaleString()} Beans
                  </p>
                  <p className="text-[11px] text-emerald-900 mt-1">
                    Active at 0 subscribers · Platform {100 - monetizationPolicy.creatorGiftSharePct}%
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-neutral-500 tabular-nums">
                    Long Video Ads ({monetizationPolicy.creatorVideoSharePct}% Share)
                  </p>
                  <p className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                    {monetizationPolicy.creatorVideoSharePct}% Creator
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
                    Platform fee {100 - monetizationPolicy.creatorVideoSharePct}% · Needs{' '}
                    {monetizationPolicy.minSubscribers.toLocaleString()} subs
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-neutral-500 tabular-nums">
                    Shorts Ad Pool ({monetizationPolicy.creatorShortsSharePct}% Share)
                  </p>
                  <p className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                    {monetizationPolicy.creatorShortsSharePct}% Creator
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
                    Available Coins: {coinsBalance.toLocaleString()} · Gifts: {receivedGifts.length}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold text-neutral-950">
                    Channel Partner &amp; Ad Monetization Eligibility
                  </h2>
                  {monetizationApp && (
                    <span
                      className={`text-xs font-extrabold px-2.5 py-1 rounded-full uppercase ${
                        monetizationApp.status === 'approved'
                          ? 'bg-emerald-50 text-[#16A34A]'
                          : monetizationApp.status === 'rejected'
                          ? 'bg-red-50 text-[#DC2626]'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {monetizationApp.status === 'approved'
                        ? 'Partner Approved'
                        : monetizationApp.status === 'rejected'
                        ? 'Needs Update'
                        : 'Pending Review'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between font-bold">
                      <span>Subscribers milestone</span>
                      <span className="tabular-nums">
                        {subscribersCount.toLocaleString()} /{' '}
                        {monetizationPolicy.minSubscribers.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full bg-[#16A34A]"
                        style={{
                          width: `${Math.min(
                            100,
                            monetizationPolicy.minSubscribers > 0
                              ? (subscribersCount / monetizationPolicy.minSubscribers) * 100
                              : 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between font-bold">
                      <span>Public watch hours</span>
                      <span className="tabular-nums">
                        {totalWatchHours.toFixed(1)} /{' '}
                        {monetizationPolicy.minWatchHours.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full bg-[#16A34A]"
                        style={{
                          width: `${Math.min(
                            100,
                            monetizationPolicy.minWatchHours > 0
                              ? (totalWatchHours / monetizationPolicy.minWatchHours) * 100
                              : 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {monetizationNotice && (
                  <p className="text-xs font-bold text-[#16A34A]">{monetizationNotice}</p>
                )}

                <div className="pt-2 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <p className="font-bold text-neutral-900">
                      Live Gifting &amp; Beans Earning: Active at 0 subscribers (
                      {monetizationPolicy.creatorGiftSharePct}% Creator)
                    </p>
                    <p className="text-neutral-500">
                      18+ NID Verification: {isVerified ? 'Verified' : 'Optional for payout badge'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        applyingMonetization ||
                        !monetizationPolicy.monetizationEnabled ||
                        monetizationApp?.status === 'approved' ||
                        subscribersCount < monetizationPolicy.minSubscribers ||
                        totalWatchHours < monetizationPolicy.minWatchHours
                      }
                      onClick={async () => {
                        setApplyingMonetization(true);
                        setMonetizationNotice(null);
                        try {
                          const res = await fetch('/api/monetization/apply', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              userId: userProfile.id || channelIdKey,
                              channelName: resolvedChannelName,
                              channelHandle: resolvedHandle,
                              subscribersCount,
                              watchHours: totalWatchHours,
                            }),
                          });
                          const data: any = await res.json().catch(() => null);
                          if (res.ok && data?.ok && data?.application) {
                            setMonetizationApp(data.application);
                            setMonetizationNotice(
                              'মনিটাইজেশন আবেদন সফলভাবে জমা হয়েছে! অ্যাডমিন রিভিউয়ের পর চালু হবে।'
                            );
                          } else {
                            setMonetizationNotice(
                              data?.error || 'আবেদন জমা দেওয়া যায়নি।'
                            );
                          }
                        } catch {
                          setMonetizationNotice('নেটওয়ার্ক সমস্যার কারণে আবেদন যায়নি।');
                        } finally {
                          setApplyingMonetization(false);
                        }
                      }}
                      className="min-h-[44px] px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                    >
                      {monetizationApp?.status === 'approved'
                        ? 'Ad Monetization Active'
                        : monetizationApp?.status === 'pending'
                        ? 'Application Under Review'
                        : subscribersCount >= monetizationPolicy.minSubscribers &&
                          totalWatchHours >= monetizationPolicy.minWatchHours
                        ? 'Apply for Ad Monetization'
                        : `Unlock at ${monetizationPolicy.minSubscribers.toLocaleString()} Subs`}
                    </button>
                    {!isVerified && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsTab('nid');
                          setSection('settings');
                        }}
                        className="min-h-[44px] px-3 rounded-lg bg-neutral-950 text-white text-xs font-bold cursor-pointer"
                      >
                        Verify 18+ NID
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-extrabold text-neutral-950">
                  Recent Gifts Received ({receivedGifts.length})
                </h2>
                {receivedGifts.length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    No gifts received yet. Viewers can send Peace Gifts on your videos and Live rooms.
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-200">
                    {receivedGifts.map((g) => (
                      <div key={g.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-lg">{g.giftIcon}</span>
                          <div className="min-w-0">
                            <p className="font-bold text-neutral-950 truncate">
                              {g.senderName} sent {g.giftName}
                            </p>
                            <p className="text-[11px] text-neutral-500 truncate">{g.contextLabel}</p>
                          </div>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-[#16A34A] shrink-0">
                          +{g.beans} Beans
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== 8. CUSTOMIZATION ==================== */}
          {section === 'customization' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950">
                  Channel customization
                </h1>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onBackToChannel}
                    className="h-9 px-3.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-bold cursor-pointer"
                  >
                    View channel
                  </button>
                  <button
                    type="button"
                    disabled={customSaving}
                    onClick={() => void handleSaveCustomization()}
                    className="h-9 px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {customSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Publish</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-5 border-b border-neutral-200">
                {(
                  [
                    { id: 'layout', label: 'Layout' },
                    { id: 'branding', label: 'Branding' },
                    { id: 'basic', label: 'Basic info' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCustomTab(t.id)}
                    className={`py-2.5 text-xs font-extrabold border-b-2 cursor-pointer ${
                      customTab === t.id
                        ? 'border-[#DC2626] text-[#DC2626]'
                        : 'border-transparent text-neutral-500 hover:text-neutral-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {customTab === 'layout' && (
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-5">
                  <div className="space-y-2">
                    <h2 className="text-sm font-extrabold text-neutral-950">
                      Video spotlight (Channel trailer)
                    </h2>
                    <p className="text-xs text-neutral-500">
                      Highlight one featured video at the top of your channel page.
                    </p>
                    <select
                      value={spotlightVideoId}
                      onChange={(e) => {
                        setSpotlightVideoId(e.target.value);
                        writeLocalJson(spotlightStorageKey, e.target.value);
                        showToast('Spotlight video updated!');
                      }}
                      className="w-full max-w-md h-10 px-3 rounded-lg border border-neutral-200 bg-white text-xs font-bold"
                    >
                      <option value="">None selected (Use latest video)</option>
                      {myPosts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.contentBangla}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="pt-4 border-t border-neutral-200 space-y-3">
                    <h2 className="text-sm font-extrabold text-neutral-950">Featured sections</h2>
                    {(
                      [
                        { key: 'videos', label: 'Long Videos (3m+)' },
                        { key: 'shorts', label: 'Shorts shelf (1s–3m)' },
                        { key: 'lives', label: 'Past Live streams' },
                      ] as const
                    ).map((s) => (
                      <label key={s.key} className="flex items-center justify-between max-w-md text-xs font-bold cursor-pointer">
                        <span>{s.label}</span>
                        <input
                          type="checkbox"
                          checked={shelfPrefs[s.key]}
                          onChange={() => {
                            const next = { ...shelfPrefs, [s.key]: !shelfPrefs[s.key] };
                            setShelfPrefs(next);
                            writeLocalJson(`peace_studio_shelves_v1_${channelIdKey}`, next);
                          }}
                          className="accent-[#16A34A] w-4 h-4"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {customTab === 'branding' && (
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-5">
                  <div className="flex items-center gap-4 flex-wrap">
                    <img
                      src={
                        customAvatarFile
                          ? URL.createObjectURL(customAvatarFile)
                          : resolvedChannelAvatar
                      }
                      alt="Profile picture"
                      className="w-20 h-20 rounded-full object-cover border-2 border-[#16A34A]"
                    />
                    <div className="space-y-1.5">
                      <p className="text-sm font-extrabold text-neutral-950">Picture</p>
                      <p className="text-xs text-neutral-500">
                        Your channel profile picture appears next to your videos and comments.
                      </p>
                      <label className="h-9 px-3.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                        <Camera className="w-3.5 h-3.5 text-[#16A34A]" />
                        <span>{customAvatarFile ? customAvatarFile.name : 'Change picture'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => setCustomAvatarFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-neutral-200 space-y-2.5">
                    <p className="text-sm font-extrabold text-neutral-950">Banner image</p>
                    <div className="h-32 max-w-xl rounded-xl overflow-hidden bg-gradient-to-r from-[#07110d] via-[#123123] to-[#16A34A]/80 relative border border-neutral-200">
                      {(customBannerFile || resolvedChannelBanner) && (
                        <img
                          src={
                            customBannerFile
                              ? URL.createObjectURL(customBannerFile)
                              : resolvedChannelBanner
                          }
                          alt="Channel banner"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <label className="h-9 px-3.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5 text-[#16A34A]" />
                      <span>{customBannerFile ? customBannerFile.name : 'Upload banner'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => setCustomBannerFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </div>
              )}

              {customTab === 'basic' && (
                <form
                  onSubmit={(e) => void handleSaveCustomization(e)}
                  className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-neutral-700 mb-1">Name</label>
                      <input
                        type="text"
                        required
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-neutral-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-neutral-700 mb-1">Handle (@)</label>
                      <input
                        type="text"
                        value={customHandle}
                        onChange={(e) =>
                          setCustomHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                        }
                        className="w-full h-10 px-3 rounded-lg border border-neutral-200 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-neutral-700 mb-1">Channel Type</label>
                      <select
                        value={customType}
                        onChange={(e) => {
                          const next = e.target.value as ChannelTypeId;
                          setCustomType(next);
                          setCustomCategory(getChannelTypeOption(next).categories[0]);
                        }}
                        className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-xs font-bold"
                      >
                        {CHANNEL_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.titleEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-neutral-700 mb-1">Category</label>
                      <select
                        value={customCategory}
                        onChange={(e) => setCustomCategory(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-xs font-bold"
                      >
                        {getChannelTypeOption(customType).categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-neutral-700 mb-1">Contact Phone</label>
                      <input
                        type="tel"
                        value={customPhone}
                        onChange={(e) => setCustomPhone(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-neutral-200 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1">Description</label>
                    <textarea
                      rows={3}
                      value={customBio}
                      onChange={(e) => setCustomBio(e.target.value)}
                      className="w-full p-3 rounded-lg border border-neutral-200 text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-200 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onShareChannel?.(userProfile)}
                      className="h-9 px-3.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#16A34A]" />
                      <span>Share channel link</span>
                    </button>
                    <button
                      type="submit"
                      disabled={customSaving}
                      className="h-9 px-5 rounded-lg bg-[#16A34A] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {customSaving ? 'Saving...' : 'Save basic info'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* ==================== 9. AUDIO & STOCK LIBRARY ==================== */}
          {section === 'audio' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950">
                  Audio &amp; Thumbnail Library
                </h1>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Browse copyright-safe Jamendo tracks and Halal Pixabay stock visuals for your videos.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-lg bg-emerald-50 text-[#16A34A] flex items-center justify-center">
                      <Music className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="text-sm font-extrabold text-neutral-950">
                        Copyright-Safe Music (Jamendo)
                      </h2>
                      <p className="text-xs text-neutral-500">
                        Islamic, Nasheed, ambient, and safe background audio
                      </p>
                    </div>
                  </div>
                  {pickedAudioTrack && (
                    <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-200 text-xs">
                      <p className="font-bold text-neutral-900">Selected: {pickedAudioTrack.title}</p>
                      <p className="text-neutral-500">{pickedAudioTrack.artist}</p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowMusicModal(true)}
                    className="h-9 px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
                  >
                    Browse Audio Tracks
                  </button>
                </div>

                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-lg bg-red-50 text-[#DC2626] flex items-center justify-center">
                      <Sparkles className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="text-sm font-extrabold text-neutral-950">
                        Halal Stock Photos &amp; Videos
                      </h2>
                      <p className="text-xs text-neutral-500">
                        Islamic background, mosque, quran, nature &amp; kaaba visuals via Pixabay
                      </p>
                    </div>
                  </div>
                  {pickedStockVideo && (
                    <div className="rounded-lg overflow-hidden border border-neutral-200 bg-black">
                      <video
                        src={pickedStockVideo.url}
                        poster={pickedStockVideo.thumbnailUrl}
                        controls
                        muted
                        loop
                        playsInline
                        className="w-full max-h-40 object-cover"
                      />
                      <p className="px-2.5 py-1.5 bg-neutral-50 text-[11px] font-bold text-neutral-800 truncate">
                        Selected Video: {pickedStockVideo.tags} · {pickedStockVideo.author}
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setStockTargetMode('audio_tab');
                      setShowStockModal(true);
                    }}
                    className="h-9 px-4 rounded-lg bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold cursor-pointer"
                  >
                    Open Stock Library
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ==================== 10. SETTINGS ==================== */}
          {section === 'settings' && (
            <div className="space-y-4">
              <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950">
                Studio Settings
              </h1>

              <div className="flex items-center gap-5 border-b border-neutral-200 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'general', label: 'General' },
                    { id: 'defaults', label: 'Upload defaults' },
                    { id: 'community', label: 'Community' },
                    { id: 'nid', label: '18+ Verification' },
                    { id: 'danger', label: 'Delete channel' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSettingsTab(t.id)}
                    className={`py-2.5 text-xs font-extrabold border-b-2 whitespace-nowrap cursor-pointer ${
                      settingsTab === t.id
                        ? 'border-[#DC2626] text-[#DC2626]'
                        : 'border-transparent text-neutral-500 hover:text-neutral-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {settingsTab === 'general' && (
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold text-neutral-950">Language</p>
                      <p className="text-neutral-500">Switch studio &amp; app interface language</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setLanguage('en')}
                        className={`h-8 px-3 rounded-lg font-bold cursor-pointer ${
                          currentLang === 'en' ? 'bg-neutral-950 text-white' : 'bg-neutral-100 text-neutral-700'
                        }`}
                      >
                        English
                      </button>
                      <button
                        type="button"
                        onClick={() => setLanguage('bn')}
                        className={`h-8 px-3 rounded-lg font-bold cursor-pointer ${
                          currentLang === 'bn' ? 'bg-[#16A34A] text-white' : 'bg-neutral-100 text-neutral-700'
                        }`}
                      >
                        বাংলা
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-neutral-200 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          notificationsOn
                            ? 'bg-[#16A34A] text-white'
                            : 'bg-neutral-200 text-neutral-600'
                        }`}
                      >
                        {notificationsOn ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                      </div>
                      <div>
                        <p className="font-extrabold text-neutral-950">Notifications ON/OFF</p>
                        <p className="text-neutral-500">
                          Dhaka Prayer (5m before) • 7 AM Daily Ayat • New Videos
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={notifToggleBusy}
                      onClick={async () => {
                        setNotifToggleBusy(true);
                        try {
                          const res = await setNotificationsMasterEnabled(!notificationsOn, userProfile.id);
                          setNotificationsOn(res.enabled);
                          showToast(res.enabled ? 'Notifications turned ON' : 'Notifications turned OFF');
                        } finally {
                          setNotifToggleBusy(false);
                        }
                      }}
                      className={`h-9 px-3.5 rounded-lg font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 ${
                        notificationsOn
                          ? 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                          : 'bg-neutral-300 hover:bg-neutral-400 text-neutral-900'
                      }`}
                    >
                      {notificationsOn ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                      <span>{notificationsOn ? 'Notifications ON' : 'Notifications OFF'}</span>
                    </button>
                  </div>

                  <div className="pt-3 border-t border-neutral-200 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#0E5A3D] text-[#D4AF37] flex items-center justify-center shrink-0">
                        <BookOpen className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-extrabold text-neutral-950">Parent Dashboard (AI Quran Teacher)</p>
                        <p className="text-neutral-500">Today minutes, weekly chart, mistaken words &amp; 9 PM report</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowParentDashboard(true)}
                      className="h-9 px-3.5 rounded-lg bg-[#0E5A3D] hover:bg-[#09432D] text-white font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <span>Open</span>
                    </button>
                  </div>

                  {!isAppInstalled && onInstallApp && (
                    <div className="pt-3 border-t border-neutral-200 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-extrabold text-neutral-950">Install Peaceverse24 App</p>
                        <p className="text-neutral-500">Quick access from your home screen</p>
                      </div>
                      <button
                        type="button"
                        onClick={onInstallApp}
                        className="h-9 px-3.5 rounded-lg bg-[#16A34A] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Install</span>
                      </button>
                    </div>
                  )}

                  {onOpenLegalTab && (
                    <div className="pt-3 border-t border-neutral-200 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenLegalTab('guidelines')}
                        className="h-8 px-3 rounded-lg bg-neutral-100 font-bold text-neutral-800 cursor-pointer"
                      >
                        Halal Guidelines
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenLegalTab('privacy')}
                        className="h-8 px-3 rounded-lg bg-neutral-100 font-bold text-neutral-800 cursor-pointer"
                      >
                        Privacy Policy
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenLegalTab('terms')}
                        className="h-8 px-3 rounded-lg bg-neutral-100 font-bold text-neutral-800 cursor-pointer"
                      >
                        Terms
                      </button>
                    </div>
                  )}
                </div>
              )}

              {settingsTab === 'defaults' && (
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold text-neutral-950">Default visibility</p>
                      <p className="text-neutral-500">Applied automatically to new video uploads</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {(['public', 'private'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setDefaultPrivacy(p);
                            void onUpdateChannel?.({ ...userProfile, defaultVideoPrivacy: p });
                            showToast(`Default privacy set to ${p}`);
                          }}
                          className={`h-8 px-3.5 rounded-lg font-bold capitalize cursor-pointer ${
                            defaultPrivacy === p
                              ? 'bg-neutral-950 text-white'
                              : 'bg-neutral-100 text-neutral-700'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {settingsTab === 'community' && (
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold text-neutral-950">Channel Comments</p>
                      <p className="text-neutral-500">Allow viewers to comment on your uploads</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !commentsEnabled;
                        setCommentsEnabled(next);
                        void onUpdateChannel?.({ ...userProfile, channelCommentsEnabled: next });
                        showToast(`Comments ${next ? 'enabled' : 'disabled'}`);
                      }}
                      className={`h-8 px-3.5 rounded-lg font-bold cursor-pointer ${
                        commentsEnabled ? 'bg-[#16A34A] text-white' : 'bg-neutral-200 text-neutral-800'
                      }`}
                    >
                      {commentsEnabled ? 'Comments: ON' : 'Comments: OFF'}
                    </button>
                  </div>

                  <div className="pt-3 border-t border-neutral-200 space-y-2">
                    <p className="font-bold text-neutral-900">Blocked words filter</p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const w = newBlockedWord.trim().toLowerCase();
                        if (!w || blockedWords.includes(w)) return;
                        const next = [...blockedWords, w];
                        setBlockedWords(next);
                        writeLocalJson(blockedWordsKey, next);
                        setNewBlockedWord('');
                      }}
                      className="flex items-center gap-2 max-w-md"
                    >
                      <input
                        type="text"
                        value={newBlockedWord}
                        onChange={(e) => setNewBlockedWord(e.target.value)}
                        placeholder="Add word to hold/hide in comments..."
                        className="flex-1 h-9 px-3 rounded-lg border border-neutral-200 text-xs"
                      />
                      <button
                        type="submit"
                        className="h-9 px-3 rounded-lg bg-neutral-950 text-white font-bold cursor-pointer"
                      >
                        Add
                      </button>
                    </form>
                    {blockedWords.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {blockedWords.map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => {
                              const next = blockedWords.filter((x) => x !== w);
                              setBlockedWords(next);
                              writeLocalJson(blockedWordsKey, next);
                            }}
                            className="px-2.5 py-1 rounded-md bg-neutral-100 hover:bg-red-50 text-neutral-800 hover:text-[#DC2626] font-semibold cursor-pointer"
                          >
                            {w} ×
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {settingsTab === 'nid' && (
                <form
                  onSubmit={handleSubmitNidForm}
                  className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-extrabold text-neutral-950">
                        Creator 18+ NID Verification
                      </h2>
                      <p className="text-neutral-500">
                        Verify for creator badge and faster Beans withdrawals.
                      </p>
                    </div>
                    <span className={`font-bold ${isVerified ? 'text-[#16A34A]' : 'text-neutral-500'}`}>
                      {isVerified ? 'Verified 18+' : 'Unverified'}
                    </span>
                  </div>

                  {nidMsg && (
                    <p className={`font-bold ${nidMsg.ok ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {nidMsg.text}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={nidFullName}
                      onChange={(e) => setNidFullName(e.target.value)}
                      placeholder="Full legal name"
                      className="h-10 px-3 rounded-lg border border-neutral-200"
                    />
                    <input
                      type="text"
                      required
                      value={nidNumber}
                      onChange={(e) => setNidNumber(e.target.value)}
                      placeholder="NID / Passport number"
                      className="h-10 px-3 rounded-lg border border-neutral-200"
                    />
                  </div>

                  <input
                    type="date"
                    required
                    value={nidDob}
                    onChange={(e) => setNidDob(e.target.value)}
                    className="w-full max-w-xs h-10 px-3 rounded-lg border border-neutral-200"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="p-3 rounded-lg border border-dashed border-neutral-300 flex items-center justify-center gap-2 cursor-pointer">
                      <Upload className="w-4 h-4 text-[#16A34A]" />
                      <span className="truncate">{nidFront ? nidFront.name : 'Upload NID Front'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => setNidFront(e.target.files?.[0] || null)}
                      />
                    </label>
                    <label className="p-3 rounded-lg border border-dashed border-neutral-300 flex items-center justify-center gap-2 cursor-pointer">
                      <Upload className="w-4 h-4 text-[#16A34A]" />
                      <span className="truncate">{nidBack ? nidBack.name : 'Upload NID Back'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => setNidBack(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={nidSaving}
                    className="h-10 px-5 rounded-lg bg-[#16A34A] text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    {nidSaving ? 'Saving...' : isVerified ? 'Update Verification' : 'Verify 18+ NID'}
                  </button>
                </form>
              )}

              {settingsTab === 'danger' && onDeleteChannel && (
                <div className="bg-red-50/60 border border-red-200 rounded-xl p-5 space-y-3 text-xs">
                  <h2 className="text-sm font-extrabold text-[#DC2626]">Delete Channel</h2>
                  <p className="text-neutral-700">
                    চ্যানেল ডিলিট করলে আপনার চ্যানেল প্রোফাইল মুছে যাবে (আপনার Main ID ঠিক থাকবে)।
                  </p>
                  {!confirmDeleteChannel ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteChannel(true)}
                      className="h-9 px-4 rounded-lg bg-[#DC2626] text-white font-bold cursor-pointer"
                    >
                      Delete Channel
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deletingChannel}
                        onClick={async () => {
                          setDeletingChannel(true);
                          try {
                            await onDeleteChannel();
                          } finally {
                            setDeletingChannel(false);
                          }
                        }}
                        className="h-9 px-4 rounded-lg bg-[#DC2626] text-white font-bold cursor-pointer"
                      >
                        {deletingChannel ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteChannel(false)}
                        className="h-9 px-3 rounded-lg bg-white border border-neutral-200 font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* ==================== VIDEO DETAILS EDITOR MODAL ==================== */}
      {editingVideoPost && (
        <div
          className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setEditingVideoPost(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSaveVideoDetails(e)}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-neutral-200 shadow-2xl p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h2 className="text-base font-extrabold text-neutral-950">Video details</h2>
              <button
                type="button"
                onClick={() => setEditingVideoPost(null)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-neutral-700 mb-1">Title</label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 text-sm"
              />
            </div>

            <div>
              <label className="block font-bold text-neutral-700 mb-1">Description</label>
              <textarea
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full p-3 rounded-lg border border-neutral-200 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-bold text-neutral-700 mb-1">Visibility</label>
                <select
                  value={editVisibility}
                  onChange={(e) => setEditVisibility(e.target.value as any)}
                  className="w-full h-9 px-2.5 rounded-lg border border-neutral-200 bg-white font-bold"
                >
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-neutral-700 mb-1">Category</label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as PostItem['category'])}
                  className="w-full h-9 px-2.5 rounded-lg border border-neutral-200 bg-white font-bold"
                >
                  {STUDIO_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-neutral-700 mb-1">Format</label>
                <select
                  value={editFormat}
                  onChange={(e) => setEditFormat(e.target.value as 'video' | 'short')}
                  className="w-full h-9 px-2.5 rounded-lg border border-neutral-200 bg-white font-bold"
                >
                  <option value="video">Long Video (3m+)</option>
                  <option value="short">Short (1s–3m)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-neutral-700 mb-1">Hashtags</label>
              <input
                type="text"
                value={editHashtags}
                onChange={(e) => setEditHashtags(e.target.value)}
                placeholder="#Quran #Peaceverse24"
                className="w-full h-9 px-3 rounded-lg border border-neutral-200"
              />
            </div>

            <div className="space-y-2">
              <label className="block font-bold text-neutral-700">Thumbnail</label>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="w-28 aspect-video rounded-lg bg-neutral-100 border border-neutral-200 overflow-hidden flex items-center justify-center">
                  {editThumbFile || editThumbUrl ? (
                    <img
                      src={editThumbFile ? URL.createObjectURL(editThumbFile) : editThumbUrl}
                      alt="Thumbnail"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-neutral-400" />
                  )}
                </div>
                <label className="h-9 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload thumbnail</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setEditThumbFile(e.target.files?.[0] || null)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setStockTargetMode('video_editor');
                    setShowStockModal(true);
                  }}
                  className="h-9 px-3 rounded-lg bg-emerald-50 text-[#16A34A] font-bold cursor-pointer"
                >
                  Pick from Stock Library
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setEditingVideoPost(null)}
                className="h-9 px-4 rounded-lg bg-neutral-100 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="h-9 px-5 rounded-lg bg-[#16A34A] text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {editSaving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== CAPTION / SUBTITLE EDITOR MODAL ==================== */}
      {editingCaptionPost && (
        <div
          className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setEditingCaptionPost(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveCaptions}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-neutral-200 shadow-2xl p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-2.5">
              <h2 className="text-sm font-extrabold text-neutral-950 truncate">
                Captions · {editingCaptionPost.contentBangla}
              </h2>
              <button
                type="button"
                onClick={() => setEditingCaptionPost(null)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-neutral-700 mb-1">Bangla Subtitle</label>
              <input
                type="text"
                value={capBangla}
                onChange={(e) => setCapBangla(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-neutral-200"
              />
            </div>

            <div>
              <label className="block font-bold text-neutral-700 mb-1">English Translation</label>
              <input
                type="text"
                value={capEnglish}
                onChange={(e) => setCapEnglish(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-neutral-200"
              />
            </div>

            <div>
              <label className="block font-bold text-neutral-700 mb-1">Arabic Text / Verse</label>
              <input
                type="text"
                value={capArabic}
                onChange={(e) => setCapArabic(e.target.value)}
                dir="rtl"
                className="w-full h-9 px-3 rounded-lg border border-neutral-200 font-arabic"
              />
            </div>

            <div>
              <label className="block font-bold text-neutral-700 mb-1">Timecoded Transcript</label>
              <textarea
                rows={4}
                value={capTranscript}
                onChange={(e) => setCapTranscript(e.target.value)}
                className="w-full p-3 rounded-lg border border-neutral-200 font-mono text-[11px]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCaptionPost(null)}
                className="h-9 px-4 rounded-lg bg-neutral-100 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-lg bg-[#16A34A] text-white font-bold cursor-pointer"
              >
                Publish captions
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MUSIC & STOCK LIBRARY MODALS */}
      <YtJamendoMusicModal
        isOpen={showMusicModal}
        selectedTrack={pickedAudioTrack}
        volume={musicVolume}
        onVolumeChange={setMusicVolume}
        onClose={() => setShowMusicModal(false)}
        onSelectTrack={(track) => {
          setPickedAudioTrack(track);
          showToast(`Selected "${track.title}"`);
        }}
      />

      <YtStockLibraryPanel
        isOpen={showStockModal}
        selectedImageUrl={editThumbUrl}
        selectedVideoUrl={pickedStockVideo?.url}
        onClose={() => setShowStockModal(false)}
        onSelectImage={(img) => {
          if (stockTargetMode === 'video_editor') {
            setEditThumbFile(null);
            setEditThumbUrl(img.url);
          } else {
            showToast(`Stock image selected (${img.author})`);
          }
        }}
        onSelectVideo={(vid) => {
          setPickedStockVideo({
            url: vid.url,
            thumbnailUrl: vid.thumbnailUrl,
            author: vid.author,
            tags: vid.tags,
          });
          if (stockTargetMode === 'video_editor' && vid.thumbnailUrl) {
            setEditThumbFile(null);
            setEditThumbUrl(vid.thumbnailUrl);
          }
          showToast(`Background video selected (${vid.author})`);
        }}
      />

      <QuranParentDashboardModal
        isOpen={showParentDashboard}
        onClose={() => setShowParentDashboard(false)}
      />
    </div>
  );
};
