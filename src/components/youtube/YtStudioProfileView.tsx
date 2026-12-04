import React, { useState } from 'react';
import {
  ArrowLeft,
  Video,
  Coins,
  ShieldCheck,
  Ban,
  Settings,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Upload,
  LogOut,
  FileText,
  Sparkles,
  Play,
  Mail,
  Pencil,
  Camera,
  LogIn,
  Trash2,
  Download,
  Image as ImageIcon,
  Radio,
  Music,
  Pause,
  Volume2,
  BarChart3,
  Eye,
  EyeOff,
  Heart,
  MessageCircle,
  LayoutDashboard,
  Phone,
  Tv,
  Share2,
  Bell,
  BellRing,
  BellOff,
  Lock,
  Globe,
  Users,
  Swords,
  UserPlus,
  UserCheck,
  Film,
  Gift,
  Sliders,
  Check,
  X,
  Bookmark,
  User,
  Clapperboard,
  TrendingUp,
  BookOpen,
} from 'lucide-react';
import {
  BackgroundMusicTrack,
  ChannelTypeId,
  PostItem,
  UserProfile,
  NidVerificationData,
  PeaceLiveRoom,
  PeaceLiveType,
} from '../../types';
import { uploadMediaFile } from '../../lib/mediaStorage';
import {
  isDefaultGeneratedAvatar,
  submitContentReportToFirestore,
  toggleFollowUser,
} from '../../lib/firebase';
import {
  BellNotificationPref,
  ChannelGiftRecord,
  ChannelSubscriberEntry,
  LiveHistoryItem,
  SubscribedChannelEntry,
  fetchMySubscribersFromFirestore,
  fetchMySubscriptionsFromFirestore,
  getChannelBellPref,
  getGiftHistoryList,
  getLiveHistoryList,
  recordLocalSubscriptionMeta,
  setChannelBellPref,
  updateLiveHistorySoloState,
} from '../../lib/channelExtras';
import { useLanguage } from '../../context/LanguageContext';
import { sanitizeInput } from '../../utils/security';
import { CHANNEL_TYPE_OPTIONS, getChannelTypeOption } from '../../utils/channelTypes';
import { normalizeChannelHandle } from '../../utils/channelHandle';
import { YtStockLibraryPanel } from './YtStockLibraryPanel';
import { YtJamendoMusicModal } from './YtJamendoMusicModal';
import { PeaceStudioWorkspace, PeaceStudioSection } from './PeaceStudioWorkspace';
import { QuranParentDashboardModal } from '../hubs/QuranParentDashboardModal';
import { loadPeaceSettings } from '../../utils/settingsStorage';
import { setNotificationsMasterEnabled } from '../../lib/oneSignal';

export type StudioTab = 'upload' | 'videos' | 'wallet' | 'nid' | 'safety' | 'settings';

interface YtStudioProfileViewProps {
  userProfile: UserProfile;
  isAuthenticated?: boolean;
  myPosts: PostItem[];
  savedPosts?: PostItem[];
  liveRooms?: PeaceLiveRoom[];
  initialTab?: StudioTab;
  blockedCreatorIds: string[];
  followsTick?: number;
  onBack: () => void;
  onWatchVideo: (post: PostItem) => void;
  onOpenWallet: () => void;
  onOpenAuth?: () => void;
  onContinueWithGoogle?: () => void;
  onOpenCreateChannel?: () => void;
  onUpdateChannel?: (updated: UserProfile) => Promise<void> | void;
  onSaveNidVerification: (nid: NidVerificationData) => Promise<void> | void;
  onUnblockCreator: (creatorId: string) => void;
  onBlockCreator?: (creatorId: string) => void;
  onOpenLegalTab?: (tab: 'privacy' | 'terms' | 'guidelines') => void;
  onDeleteVideo?: (post: PostItem) => void;
  onUpdatePost?: (postId: string, patch: Partial<PostItem>) => void;
  onPostCreated?: (post: PostItem) => Promise<void> | void;
  onOpenUploadModal?: (kind: 'video' | 'short' | 'choose') => void;
  onGoLive?: () => void;
  onGoLiveWithType?: (type: PeaceLiveType) => void;
  onShareChannel?: (profile: UserProfile) => void;
  onPromoteChannel?: () => void;
  onDeleteChannel?: () => Promise<void> | void;
  onUploadSoloLive?: (item: LiveHistoryItem) => void;
  onInstallApp?: () => void;
  isAppInstalled?: boolean;
  onLogout: () => void;
}

const STUDIO_CATEGORY_MAP: Record<string, PostItem['category']> = {
  Quran: 'Quran',
  Lectures: 'Lecture',
  Nasheed: 'Nasheed',
  Kids: 'Community',
  Hadith: 'Hadith',
  Bangla: 'Community',
};
const STUDIO_CATEGORIES = ['Quran', 'Lectures', 'Nasheed', 'Kids', 'Hadith', 'Bangla'];

function getMailInitialLetter(name?: string, email?: string): string {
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

function formatStudioSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

async function readStudioVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const vid = document.createElement('video');
    vid.preload = 'metadata';
    vid.onloadedmetadata = () => {
      const dur = Number.isFinite(vid.duration) ? vid.duration : 0;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    vid.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    vid.src = url;
  });
}

export const YtStudioProfileView: React.FC<YtStudioProfileViewProps> = ({
  userProfile,
  isAuthenticated = false,
  myPosts,
  savedPosts = [],
  initialTab = 'videos',
  blockedCreatorIds,
  followsTick = 0,
  onBack,
  onWatchVideo,
  onOpenWallet,
  onOpenAuth,
  onContinueWithGoogle,
  onOpenCreateChannel,
  onUpdateChannel,
  onSaveNidVerification,
  onUnblockCreator,
  onBlockCreator,
  onOpenLegalTab,
  onDeleteVideo,
  onUpdatePost,
  onPostCreated,
  onOpenUploadModal,
  onGoLive,
  onGoLiveWithType,
  onShareChannel,
  onPromoteChannel,
  onDeleteChannel,
  onUploadSoloLive,
  onInstallApp,
  isAppInstalled = false,
  onLogout,
}) => {
  const { currentLang, setLanguage } = useLanguage();
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [showStudioAnalytics, setShowStudioAnalytics] = useState(false);
  const isVerified = userProfile.nidVerification?.status === 'verified';
  const hasChannel = Boolean(userProfile.isCreator);

  const [channelViewOpen, setChannelViewOpen] = useState<boolean>(
    () => Boolean(userProfile.isCreator && initialTab !== 'settings' && initialTab !== 'nid')
  );
  const [peaceStudioOpen, setPeaceStudioOpen] = useState(false);
  const [peaceStudioSection, setPeaceStudioSection] = useState<PeaceStudioSection>('dashboard');
  const openPeaceStudio = (section: PeaceStudioSection = 'dashboard') => {
    setPeaceStudioSection(section);
    setPeaceStudioOpen(true);
  };
  const [channelSectionTab, setChannelSectionTab] = useState<
    'videos' | 'shorts' | 'lives' | 'uploads' | 'subscribers' | 'gifts' | 'settings'
  >('videos');
  const [uploadsFilter, setUploadsFilter] = useState<'published' | 'private' | 'draft'>('published');
  const [channelSort, setChannelSort] = useState<'latest' | 'popular'>('latest');
  const [channelAnalyticsOpen, setChannelAnalyticsOpen] = useState(false);
  const [showLiveOptionsSheet, setShowLiveOptionsSheet] = useState(false);
  const [showParentDashboard, setShowParentDashboard] = useState(false);
  const [notificationsOn, setNotificationsOn] = useState<boolean>(
    () => loadPeaceSettings().notificationsEnabled !== false
  );
  const [notifToggleBusy, setNotifToggleBusy] = useState(false);

  React.useEffect(() => {
    const sync = () => setNotificationsOn(loadPeaceSettings().notificationsEnabled !== false);
    window.addEventListener('peaceverse:settings-updated', sync);
    return () => window.removeEventListener('peaceverse:settings-updated', sync);
  }, []);

  // Viewer preview Subscribe + Bell Notification state
  const [previewBell, setPreviewBell] = useState<BellNotificationPref>(() =>
    getChannelBellPref(userProfile.id || 'self')
  );
  const [previewBellMenuOpen, setPreviewBellMenuOpen] = useState(false);

  // Inline Edit Post state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingPostTitle, setEditingPostTitle] = useState('');
  const [editingPostDesc, setEditingPostDesc] = useState('');

  // Subscribers, Subscriptions, Gifts, Live History state
  const [mySubscribers, setMySubscribers] = useState<ChannelSubscriberEntry[]>([]);
  const [mySubscriptions, setMySubscriptions] = useState<SubscribedChannelEntry[]>([]);
  const [liveHistory, setLiveHistory] = useState<LiveHistoryItem[]>(() =>
    getLiveHistoryList(userProfile.id)
  );
  const [giftHistory, setGiftHistory] = useState<ChannelGiftRecord[]>(() => getGiftHistoryList());
  const [subsLoading, setSubsLoading] = useState(false);

  // Channel Settings: Block User & Delete Channel confirmation
  const [blockUserInput, setBlockUserInput] = useState('');
  const [showDeleteChannelConfirm, setShowDeleteChannelConfirm] = useState(false);
  const [deletingChannel, setDeletingChannel] = useState(false);

  // Edit Channel state (YouTube-style: Main ID separate from Creator Channel)
  const buildSlugHandle = (raw?: string, fallbackName?: string) =>
    normalizeChannelHandle(raw, fallbackName);
  const resolvedChannelName = userProfile.channelName || userProfile.name || '';
  const resolvedChannelAvatar = userProfile.channelAvatar || userProfile.avatar || '';
  const resolvedChannelBanner = userProfile.channelBanner || '';
  const resolvedChannelHandle = buildSlugHandle(
    userProfile.channelHandle || userProfile.username,
    resolvedChannelName
  );
  const [isEditingChannel, setIsEditingChannel] = useState(false);
  const [channelType, setChannelType] = useState<ChannelTypeId>(
    userProfile.channelType || 'creator'
  );
  const [channelCategory, setChannelCategory] = useState(
    userProfile.channelCategory ||
      getChannelTypeOption(userProfile.channelType).categories[0]
  );
  const [channelName, setChannelName] = useState(resolvedChannelName);
  const [channelPhone, setChannelPhone] = useState(userProfile.phone || '');
  const [channelHandle, setChannelHandle] = useState(resolvedChannelHandle);
  const [channelBio, setChannelBio] = useState(userProfile.bio || '');
  const [channelAvatar, setChannelAvatar] = useState(resolvedChannelAvatar);
  const [channelAvatarFile, setChannelAvatarFile] = useState<File | null>(null);
  const [channelBanner, setChannelBanner] = useState(resolvedChannelBanner);
  const [channelBannerFile, setChannelBannerFile] = useState<File | null>(null);
  const [channelCommentsEnabled, setChannelCommentsEnabled] = useState<boolean>(
    userProfile.channelCommentsEnabled !== false
  );
  const [defaultVideoPrivacy, setDefaultVideoPrivacy] = useState<'public' | 'private'>(
    userProfile.defaultVideoPrivacy || 'public'
  );
  const [channelSaving, setChannelSaving] = useState(false);
  const [channelMsg, setChannelMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // NID 18+ Verification State
  const [fullName, setFullName] = useState(
    userProfile.nidVerification?.fullName || userProfile.name || ''
  );
  const [nidNumber, setNidNumber] = useState(
    userProfile.nidVerification?.nidNumber || ''
  );
  const [dob, setDob] = useState(userProfile.nidVerification?.dateOfBirth || '');
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);
  const [nidSaving, setNidSaving] = useState(false);
  const [nidError, setNidError] = useState<string | null>(null);
  const [nidSuccess, setNidSuccess] = useState<string | null>(null);

  // Safety report form
  const [safetyReportText, setSafetyReportText] = useState('');
  const [safetyReportSent, setSafetyReportSent] = useState(false);

  // Studio Upload / Create Video state
  const [uploadKind, setUploadKind] = useState<'video' | 'short'>('video');
  const [studioTitle, setStudioTitle] = useState('');
  const [studioDescription, setStudioDescription] = useState('');
  const [studioVisibility, setStudioVisibility] = useState<'public' | 'private' | 'draft'>(
    userProfile.defaultVideoPrivacy === 'private' ? 'private' : 'public'
  );
  const [studioHashtags, setStudioHashtags] = useState('#Peaceverse24 #Halal');
  const [studioCategory, setStudioCategory] = useState('Lectures');
  const [studioVideoFile, setStudioVideoFile] = useState<File | null>(null);
  const [studioMediaKind, setStudioMediaKind] = useState<'video' | 'image'>('video');
  const [studioVideoPreview, setStudioVideoPreview] = useState('');
  const [studioVideoDuration, setStudioVideoDuration] = useState(0);
  const [studioThumbFile, setStudioThumbFile] = useState<File | null>(null);
  const [studioThumbPreview, setStudioThumbPreview] = useState('');
  const [studioStockThumbUrl, setStudioStockThumbUrl] = useState('');
  const [studioStockThumbAuthor, setStudioStockThumbAuthor] = useState('');
  const [studioStockVideoUrl, setStudioStockVideoUrl] = useState('');
  const [studioStockVideoAuthor, setStudioStockVideoAuthor] = useState('');
  const [studioStockVideoThumb, setStudioStockVideoThumb] = useState('');
  const [showStockLibrary, setShowStockLibrary] = useState(false);
  const [showMusicPicker, setShowMusicPicker] = useState(false);
  const [studioMusic, setStudioMusic] = useState<BackgroundMusicTrack | null>(null);
  const [studioMusicVolume, setStudioMusicVolume] = useState<number>(70);
  const [studioMusicPlaying, setStudioMusicPlaying] = useState(false);
  const studioMusicAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const [studioUploading, setStudioUploading] = useState(false);
  const [studioProgress, setStudioProgress] = useState(0);
  const [studioUploadErr, setStudioUploadErr] = useState<string | null>(null);
  const [studioUploadOk, setStudioUploadOk] = useState<string | null>(null);

  const stopStudioMusicPreview = React.useCallback(() => {
    if (studioMusicAudioRef.current) {
      studioMusicAudioRef.current.pause();
      studioMusicAudioRef.current.currentTime = 0;
    }
    setStudioMusicPlaying(false);
  }, []);

  React.useEffect(() => {
    if (studioMusicAudioRef.current) {
      studioMusicAudioRef.current.volume = Math.max(0, Math.min(1, studioMusicVolume / 100));
    }
  }, [studioMusicVolume]);

  React.useEffect(() => {
    if (activeTab !== 'upload') {
      stopStudioMusicPreview();
    }
    return () => {
      stopStudioMusicPreview();
    };
  }, [activeTab, stopStudioMusicPreview]);

  const totalViews = myPosts.reduce((sum, p) => sum + Math.max(0, p.viewsCount || 0), 0);

  React.useEffect(() => {
    setActiveTab(initialTab);
    if (!hasChannel) {
      setPeaceStudioOpen(false);
    }
    if (initialTab === 'settings' || initialTab === 'nid' || initialTab === 'upload') {
      setChannelViewOpen(false);
      setPeaceStudioOpen(false);
    } else if (hasChannel) {
      setChannelViewOpen(true);
    } else {
      setChannelViewOpen(false);
    }
  }, [initialTab, hasChannel]);

  // Refresh Subscribers, Subscriptions, Live History, Gifts when inside Channel view
  React.useEffect(() => {
    setLiveHistory(getLiveHistoryList(userProfile.id));
    setGiftHistory(getGiftHistoryList());
    let active = true;
    setSubsLoading(true);
    Promise.all([
      fetchMySubscribersFromFirestore(userProfile.id, userProfile.channelName || userProfile.name),
      fetchMySubscriptionsFromFirestore(userProfile.id),
    ])
      .then(([subs, subsc]) => {
        if (!active) return;
        setMySubscribers(subs);
        setMySubscriptions(subsc);
      })
      .finally(() => {
        if (active) setSubsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userProfile.id, followsTick, channelViewOpen, channelSectionTab]);

  React.useEffect(() => {
    const nextName = userProfile.channelName || userProfile.name || '';
    const nextAvatar = userProfile.channelAvatar || userProfile.avatar || '';
    const nextHandle = buildSlugHandle(
      userProfile.channelHandle || userProfile.username,
      nextName
    );
    setChannelType(userProfile.channelType || 'creator');
    setChannelCategory(
      userProfile.channelCategory ||
        getChannelTypeOption(userProfile.channelType).categories[0]
    );
    setChannelName(nextName);
    setChannelPhone(userProfile.phone || '');
    setChannelHandle(nextHandle);
    setChannelBio(userProfile.bio || '');
    setChannelAvatar(nextAvatar);
    setChannelBanner(userProfile.channelBanner || '');
    setChannelCommentsEnabled(userProfile.channelCommentsEnabled !== false);
    setDefaultVideoPrivacy(userProfile.defaultVideoPrivacy || 'public');
  }, [
    userProfile.channelType,
    userProfile.channelCategory,
    userProfile.channelName,
    userProfile.name,
    userProfile.phone,
    userProfile.channelHandle,
    userProfile.username,
    userProfile.bio,
    userProfile.channelAvatar,
    userProfile.avatar,
    userProfile.channelBanner,
    userProfile.channelCommentsEnabled,
    userProfile.defaultVideoPrivacy,
  ]);

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = channelName.trim();
    if (cleanName.length < 2) {
      setChannelMsg({ type: 'err', text: 'Channel name must be at least 2 characters.' });
      return;
    }
    setChannelSaving(true);
    setChannelMsg(null);
    try {
      let nextAvatar = channelAvatar || resolvedChannelAvatar || userProfile.avatar;
      if (channelAvatarFile) {
        nextAvatar = await uploadMediaFile(channelAvatarFile, {
          mimeType: channelAvatarFile.type || 'image/jpeg',
          fileName: `channel-avatar-${Date.now()}`,
        });
      }
      let nextBanner = channelBanner || resolvedChannelBanner;
      if (channelBannerFile) {
        nextBanner = await uploadMediaFile(channelBannerFile, {
          mimeType: channelBannerFile.type || 'image/jpeg',
          fileName: `channel-banner-${Date.now()}`,
        });
      }
      const cleanHandle = buildSlugHandle(channelHandle, cleanName);
      const updatedProfile: UserProfile = {
        ...userProfile,
        channelType,
        channelCategory:
          channelCategory || getChannelTypeOption(channelType).categories[0],
        profileCategory:
          channelCategory || getChannelTypeOption(channelType).categories[0],
        channelName: cleanName,
        channelHandle: cleanHandle,
        channelAvatar: nextAvatar,
        channelBanner: nextBanner,
        channelCommentsEnabled,
        defaultVideoPrivacy,
        name: cleanName,
        phone: channelPhone.trim(),
        username: cleanHandle,
        bio: channelBio.trim(),
        avatar: nextAvatar,
        isCreator: true,
      };
      await onUpdateChannel?.(updatedProfile);
      setChannelAvatarFile(null);
      setChannelBannerFile(null);
      setIsEditingChannel(false);
      setChannelMsg({ type: 'ok', text: 'Your channel has been updated!' });
      setTimeout(() => setChannelMsg(null), 3500);
    } catch (err: any) {
      setChannelMsg({
        type: 'err',
        text: err?.message || 'Could not update channel. Please try again.',
      });
    } finally {
      setChannelSaving(false);
    }
  };

  const handleSubmitNid = async (e: React.FormEvent) => {
    e.preventDefault();
    setNidError(null);
    setNidSuccess(null);

    if (!fullName.trim() || nidNumber.replace(/\D/g, '').length < 10) {
      setNidError('Please enter your full legal name and a valid 10–17 digit NID number.');
      return;
    }
    if (!dob) {
      setNidError('Please enter your Date of Birth (must be 18+).');
      return;
    }
    const birthYear = new Date(dob).getFullYear();
    const age = new Date().getFullYear() - birthYear;
    if (!Number.isFinite(age) || age < 18) {
      setNidError('You must be 18+ years old to verify NID for Peace Live.');
      return;
    }

    setNidSaving(true);
    try {
      let frontUrl = userProfile.nidVerification?.frontImageUrl;
      let backUrl = userProfile.nidVerification?.backImageUrl;
      if (frontFile) {
        frontUrl = await uploadMediaFile(frontFile, {
          mimeType: frontFile.type || 'image/jpeg',
          fileName: 'nid-front',
        });
      }
      if (backFile) {
        backUrl = await uploadMediaFile(backFile, {
          mimeType: backFile.type || 'image/jpeg',
          fileName: 'nid-back',
        });
      }
      const payload: NidVerificationData = {
        status: 'verified',
        fullName: fullName.trim(),
        nidNumber: nidNumber.trim(),
        dateOfBirth: dob,
        isAdult18Plus: true,
        frontImageUrl: frontUrl,
        backImageUrl: backUrl,
        verifiedAt: new Date().toISOString(),
      };
      await onSaveNidVerification(payload);
      setNidSuccess('18+ NID Verified! You can now host 6-Seat Peace Live rooms.');
    } catch (err: any) {
      setNidError(err?.message || 'Could not save verification. Please try again.');
    } finally {
      setNidSaving(false);
    }
  };

  const handleStudioVideoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setStudioUploadErr(null);
    setStudioUploadOk(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) {
      setStudioUploadErr('Please select a valid Video (MP4, MOV, WebM) or Photo (JPG, PNG, WebP).');
      return;
    }

    if (isImage) {
      if (studioVideoPreview && studioVideoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(studioVideoPreview);
      }
      setStudioMediaKind('image');
      setStudioVideoFile(file);
      setStudioStockVideoUrl('');
      setStudioStockVideoAuthor('');
      setStudioStockVideoThumb('');
      setStudioVideoDuration(0);
      setStudioVideoPreview(URL.createObjectURL(file));
      if (!studioTitle.trim()) {
        setStudioTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 90));
      }
      return;
    }

    const dur = await readStudioVideoDuration(file);
    if (uploadKind === 'short' && dur > 0 && dur < 1) {
      setStudioUploadErr(`Peace Shorts must be 1s - 3m (detected ${Math.round(dur)}s).`);
      return;
    }
    if (uploadKind === 'short' && dur > 180) {
      setUploadKind('video');
      setStudioUploadOk(
        `Video duration is ${formatStudioSeconds(dur)} (over 3 minutes) — switched to Long Video.`
      );
    }
    if (studioVideoPreview && studioVideoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(studioVideoPreview);
    }
    setStudioMediaKind('video');
    setStudioVideoFile(file);
    setStudioStockVideoUrl('');
    setStudioStockVideoAuthor('');
    setStudioStockVideoThumb('');
    setStudioVideoDuration(dur);
    setStudioVideoPreview(URL.createObjectURL(file));
    if (!studioTitle.trim()) {
      setStudioTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 90));
    }
  };

  const handleStudioThumbPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    if (studioThumbPreview && studioThumbPreview.startsWith('blob:')) {
      URL.revokeObjectURL(studioThumbPreview);
    }
    setStudioThumbFile(file);
    setStudioStockThumbUrl('');
    setStudioStockThumbAuthor('');
    setStudioThumbPreview(URL.createObjectURL(file));
  };

  const handleToggleStudioMusicPreview = () => {
    if (!studioMusic?.audioUrl || !studioMusicAudioRef.current) return;
    if (studioMusicPlaying) {
      studioMusicAudioRef.current.pause();
      setStudioMusicPlaying(false);
    } else {
      studioMusicAudioRef.current.volume = Math.max(0, Math.min(1, studioMusicVolume / 100));
      studioMusicAudioRef.current
        .play()
        .then(() => setStudioMusicPlaying(true))
        .catch(() => setStudioMusicPlaying(false));
    }
  };

  const handleStudioPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudioUploadErr(null);
    setStudioUploadOk(null);

    if (!hasChannel) {
      onOpenCreateChannel?.();
      return;
    }
    if (!studioVideoFile && !studioStockVideoUrl) {
      setStudioUploadErr('Please select a video/photo file or pick a Stock Library video.');
      return;
    }
    const cleanTitle = sanitizeInput(studioTitle.trim(), 140);
    if (!cleanTitle) {
      setStudioUploadErr('Please enter a title.');
      return;
    }

    setStudioUploading(true);
    setStudioProgress(6);
    try {
      const activeCreatorId =
        userProfile.id || userProfile.channelHandle || userProfile.channelName || userProfile.name;
      const uploadedVideoUrl = studioVideoFile
        ? await uploadMediaFile(studioVideoFile, {
            mimeType: studioVideoFile.type || 'video/mp4',
            fileName: cleanTitle,
            creatorId: activeCreatorId,
            onProgress: (pct: number) =>
              setStudioProgress(Math.min(90, Math.max(6, Math.round(pct * 0.9)))),
          })
        : studioStockVideoUrl;

      let uploadedThumbUrl: string | undefined =
        studioStockThumbUrl || studioStockVideoThumb || undefined;
      if (studioThumbFile) {
        uploadedThumbUrl = await uploadMediaFile(studioThumbFile, {
          mimeType: studioThumbFile.type || 'image/jpeg',
          fileName: `${cleanTitle}-thumb`,
          creatorId: activeCreatorId,
        });
      }

      setStudioProgress(96);
      const tags = studioHashtags
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`))
        .slice(0, 8);

      const finalIsShort =
        studioMediaKind === 'video' ? uploadKind === 'short' && !(studioVideoDuration > 180) : uploadKind === 'short';
      const attachedMusic: BackgroundMusicTrack | undefined = studioMusic
        ? { ...studioMusic, volume: studioMusicVolume, copyrightSafe: true, source: 'Jamendo Music' }
        : undefined;

      const isDraft = studioVisibility === 'draft';
      const isPriv = studioVisibility === 'private';
      const cleanDesc = sanitizeInput(studioDescription.trim(), 500);

      const newPost: PostItem = {
        id: `pv-vid-${Date.now()}`,
        authorId: userProfile.id,
        author: {
          name: userProfile.channelName || userProfile.name,
          avatar: userProfile.channelAvatar || userProfile.avatar,
          verified: userProfile.verified ?? true,
          subtitle: `${studioCategory} · Peaceverse24`,
        },
        timeAgo: isDraft ? 'Draft' : 'Just now',
        isPublic: studioVisibility === 'public',
        privacy: isPriv ? 'private' : 'public',
        status: isDraft ? 'draft' : 'approved',
        contentBangla: cleanTitle,
        description: cleanDesc || undefined,
        mediaType: studioMediaKind,
        mediaUrl: uploadedVideoUrl,
        thumbnailUrl: uploadedThumbUrl || (studioMediaKind === 'image' ? uploadedVideoUrl : undefined),
        musicTitle: attachedMusic?.title,
        backgroundMusic: attachedMusic,
        duration:
          studioMediaKind === 'image'
            ? attachedMusic?.duration || '0:30'
            : studioVideoDuration > 0
            ? formatStudioSeconds(studioVideoDuration)
            : finalIsShort
            ? '0:45'
            : '03:30',
        durationSeconds:
          studioMediaKind === 'image'
            ? attachedMusic?.durationSeconds || 30
            : studioVideoDuration > 0
            ? Math.round(studioVideoDuration)
            : finalIsShort
            ? 45
            : 210,
        videoKind: finalIsShort ? 'reel' : studioMediaKind === 'video' ? 'long' : undefined,
        isShort: finalIsShort,
        category: STUDIO_CATEGORY_MAP[studioCategory] || 'Community',
        hashtags: tags,
        viewsCount: 0,
        reactions: { total: 0, likeCount: 0, loveCount: 0, subhanallahCount: 0, mashaallahCount: 0 },
        comments: [],
        sharesCount: 0,
        createdAtMillis: Date.now(),
      };

      await onPostCreated?.(newPost);
      setStudioProgress(100);
      stopStudioMusicPreview();
      setStudioTitle('');
      setStudioDescription('');
      setStudioVideoFile(null);
      setStudioStockVideoUrl('');
      setStudioStockVideoAuthor('');
      setStudioStockVideoThumb('');
      setStudioMediaKind('video');
      setStudioVideoPreview('');
      setStudioThumbFile(null);
      setStudioThumbPreview('');
      setStudioStockThumbUrl('');
      setStudioStockThumbAuthor('');
      setStudioMusic(null);
      setStudioMusicVolume(70);
      setStudioUploadOk(
        isDraft
          ? 'Draft হিসেবে সংরক্ষণ করা হয়েছে!'
          : isPriv
          ? 'Private ভিডিও হিসেবে আপলোড হয়েছে!'
          : 'আপনার ভিডিও/ফটো সফলভাবে আপলোড হয়েছে!'
      );
      setActiveTab('videos');
    } catch (err: any) {
      setStudioUploadErr(err?.message || 'Upload failed. Please try again.');
    } finally {
      setStudioUploading(false);
    }
  };

  const resolvedHandle = resolvedChannelHandle;
  const activeStudioThumbPreview = studioThumbPreview || studioStockThumbUrl;
  const totalChannelLikes = myPosts.reduce((sum, p) => sum + (p.reactions?.total || 0), 0);
  const totalChannelComments = myPosts.reduce((sum, p) => sum + (p.comments?.length || 0), 0);
  const subscribersCount = mySubscribers.length;

  const channelVideosList = React.useMemo(() => {
    const list = myPosts.filter((p) => !(p.isShort || p.videoKind === 'reel'));
    return channelSort === 'popular'
      ? [...list].sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
      : [...list].sort((a, b) => (b.createdAtMillis || 0) - (a.createdAtMillis || 0));
  }, [myPosts, channelSort]);

  const channelShortsList = React.useMemo(() => {
    const list = myPosts.filter((p) => Boolean(p.isShort || p.videoKind === 'reel'));
    return channelSort === 'popular'
      ? [...list].sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
      : [...list].sort((a, b) => (b.createdAtMillis || 0) - (a.createdAtMillis || 0));
  }, [myPosts, channelSort]);

  const channelUploadsList = React.useMemo(() => {
    return myPosts
      .filter((p) => {
        if (uploadsFilter === 'draft') return p.status === 'draft';
        if (uploadsFilter === 'private') return p.status !== 'draft' && p.privacy === 'private';
        return p.status !== 'draft' && p.privacy !== 'private';
      })
      .sort((a, b) => (b.createdAtMillis || 0) - (a.createdAtMillis || 0));
  }, [myPosts, uploadsFilter]);

  const receivedGiftsList = React.useMemo(() => {
    return giftHistory.filter(
      (g) => g.recipientId === userProfile.id || g.recipientName === resolvedChannelName
    );
  }, [giftHistory, userProfile.id, resolvedChannelName]);

  const renderEditChannelForm = () => (
    <form
      onSubmit={handleSaveChannel}
      className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-14 h-14 rounded-full overflow-hidden border-2 border-[#16A34A] shrink-0">
          <img
            src={
              channelAvatarFile
                ? URL.createObjectURL(channelAvatarFile)
                : channelAvatar || resolvedChannelAvatar || userProfile.avatar
            }
            alt="Channel photo"
            className="w-full h-full object-cover"
          />
        </div>
        <label className="h-9 px-3.5 rounded-full bg-white border border-zinc-300 hover:border-[#16A34A] text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer">
          <Camera className="w-3.5 h-3.5 text-[#16A34A]" />
          <span>{channelAvatarFile ? channelAvatarFile.name : 'Change Photo'}</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => setChannelAvatarFile(e.target.files?.[0] || null)}
          />
        </label>
        <label className="h-9 px-3.5 rounded-full bg-white border border-zinc-300 hover:border-[#16A34A] text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer">
          <ImageIcon className="w-3.5 h-3.5 text-[#16A34A]" />
          <span>{channelBannerFile ? channelBannerFile.name : 'Change Banner / Cover'}</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => setChannelBannerFile(e.target.files?.[0] || null)}
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-bold text-zinc-700 mb-1">
            Channel Type (চ্যানেলের ধরন)
          </label>
          <select
            value={channelType}
            onChange={(e) => {
              const nextType = e.target.value as ChannelTypeId;
              setChannelType(nextType);
              setChannelCategory(getChannelTypeOption(nextType).categories[0]);
            }}
            className="w-full h-10 px-3 rounded-xl bg-white border border-zinc-200 text-sm font-semibold focus:outline-none focus:border-[#16A34A] cursor-pointer"
          >
            {CHANNEL_TYPE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.titleEn} ({opt.titleBn})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-zinc-700 mb-1">
            Channel Category (ক্যাটাগরি)
          </label>
          <select
            value={channelCategory}
            onChange={(e) => setChannelCategory(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-white border border-zinc-200 text-sm font-semibold focus:outline-none focus:border-[#16A34A] cursor-pointer"
          >
            {getChannelTypeOption(channelType).categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-bold text-zinc-700 mb-1">Channel Name</label>
          <input
            type="text"
            required
            value={channelName}
            onChange={(e) => setChannelName(e.target.value)}
            placeholder="Your channel name"
            className="w-full h-10 px-3 rounded-xl bg-white border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A]"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-zinc-700 mb-1">Channel ID (@username)</label>
          <div className="flex items-center h-10 px-3 rounded-xl bg-white border border-zinc-200 focus-within:border-[#16A34A]">
            <span className="text-sm font-bold text-zinc-400 mr-1">@</span>
            <input
              type="text"
              value={channelHandle}
              onChange={(e) =>
                setChannelHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
              }
              placeholder="channelhandle"
              className="w-full bg-transparent text-sm focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-bold text-zinc-700 mb-1">
            Phone Number (ফোন নাম্বার)
          </label>
          <input
            type="tel"
            value={channelPhone}
            onChange={(e) => setChannelPhone(e.target.value)}
            placeholder="+880 1XXX-XXXXXX / +91 XXXXX-XXXXX"
            className="w-full h-10 px-3 rounded-xl bg-white border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A]"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-zinc-700 mb-1">
            Linked Main ID (Google Login)
          </label>
          <input
            type="email"
            readOnly
            value={userProfile.email || ''}
            className="w-full h-10 px-3 rounded-xl bg-zinc-100 border border-zinc-200 text-xs font-semibold text-zinc-600"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-zinc-700 mb-1">Channel Bio / Description</label>
        <textarea
          rows={2}
          value={channelBio}
          onChange={(e) => setChannelBio(e.target.value)}
          placeholder="Tell viewers what peaceful & halal videos you share..."
          className="w-full p-3 rounded-xl bg-white border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A]"
        />
      </div>

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={channelSaving}
          className="h-10 px-5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {channelSaving && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Save Channel</span>
        </button>
        <button
          type="button"
          onClick={() => setIsEditingChannel(false)}
          className="h-10 px-4 rounded-xl bg-zinc-200 hover:bg-zinc-300 text-zinc-800 text-xs font-bold cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </form>
  );

  const renderChannelVideoRow = (post: PostItem) => {
    const isEditingThis = editingPostId === post.id;
    const isHidden = post.privacy === 'private';
    const isDraft = post.status === 'draft';

    return (
      <div
        key={post.id}
        className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3 space-y-2.5 transition-colors"
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onWatchVideo(post)}
            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
          >
            <div className="w-28 aspect-video rounded-xl bg-zinc-900 overflow-hidden shrink-0 flex items-center justify-center relative">
              {post.thumbnailUrl ? (
                <img src={post.thumbnailUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <Play className="w-5 h-5 text-white fill-white" />
              )}
              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-bold">
                {post.duration || '01:00'}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                {isDraft && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold">
                    DRAFT
                  </span>
                )}
                {!isDraft && isHidden && (
                  <span className="px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-800 text-[9px] font-extrabold">
                    PRIVATE
                  </span>
                )}
                {post.isShort && (
                  <span className="px-1.5 py-0.5 rounded bg-red-100 text-[#DC2626] text-[9px] font-extrabold">
                    SHORT
                  </span>
                )}
              </div>
              <p className="text-xs font-extrabold text-zinc-950 line-clamp-2 mt-0.5">
                {post.contentBangla}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                {Math.max(0, post.viewsCount ?? 0).toLocaleString()} views · {post.reactions.total} likes
              </p>
            </div>
          </button>
        </div>

        {/* Edit / Hide / Publish / Delete controls */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-zinc-200/80">
          {onUpdatePost && (
            <button
              type="button"
              onClick={() => {
                if (isEditingThis) {
                  setEditingPostId(null);
                } else {
                  setEditingPostId(post.id);
                  setEditingPostTitle(post.contentBangla || '');
                  setEditingPostDesc(post.description || '');
                }
              }}
              className="h-8 px-2.5 rounded-lg bg-white border border-zinc-200 hover:border-zinc-400 text-[11px] font-bold text-zinc-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>Edit</span>
            </button>
          )}

          {onUpdatePost && isDraft && (
            <button
              type="button"
              onClick={() =>
                onUpdatePost(post.id, {
                  status: 'approved',
                  privacy: 'public',
                  isPublic: true,
                  timeAgo: 'Just now',
                })
              }
              className="h-8 px-2.5 rounded-lg bg-[#16A34A] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3 h-3" />
              <span>Publish</span>
            </button>
          )}

          {onUpdatePost && !isDraft && (
            <button
              type="button"
              onClick={() =>
                onUpdatePost(post.id, {
                  privacy: isHidden ? 'public' : 'private',
                  isPublic: isHidden,
                })
              }
              className="h-8 px-2.5 rounded-lg bg-white border border-zinc-200 hover:border-zinc-400 text-[11px] font-bold text-zinc-800 inline-flex items-center gap-1 cursor-pointer"
            >
              {isHidden ? <Eye className="w-3 h-3 text-[#16A34A]" /> : <EyeOff className="w-3 h-3" />}
              <span>{isHidden ? 'Make Public' : 'Hide'}</span>
            </button>
          )}

          {onDeleteVideo && (
            <button
              type="button"
              onClick={() => onDeleteVideo(post)}
              className="h-8 px-2.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#DC2626] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ml-auto"
              aria-label="Delete video"
            >
              <Trash2 className="w-3 h-3" />
              <span>Delete</span>
            </button>
          )}
        </div>

        {isEditingThis && onUpdatePost && (
          <div className="p-2.5 rounded-xl bg-white border border-zinc-200 space-y-2">
            <input
              type="text"
              value={editingPostTitle}
              onChange={(e) => setEditingPostTitle(e.target.value)}
              placeholder="Video title..."
              className="w-full h-9 px-2.5 rounded-lg border border-zinc-200 text-xs font-semibold"
            />
            <textarea
              rows={2}
              value={editingPostDesc}
              onChange={(e) => setEditingPostDesc(e.target.value)}
              placeholder="Description..."
              className="w-full p-2 rounded-lg border border-zinc-200 text-xs"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdatePost(post.id, {
                    contentBangla: sanitizeInput(editingPostTitle.trim(), 140) || post.contentBangla,
                    description: sanitizeInput(editingPostDesc.trim(), 500),
                  });
                  setEditingPostId(null);
                }}
                className="h-8 px-3 rounded-lg bg-[#16A34A] text-white text-[11px] font-extrabold cursor-pointer"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditingPostId(null)}
                className="h-8 px-3 rounded-lg bg-zinc-100 text-zinc-700 text-[11px] font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // =========================================================================
  // FULL "PEACE STUDIO" WORKSPACE (Dashboard, Content, Analytics, Comments, Subtitles, Copyright, Earn, Customization, Audio, Settings)
  // =========================================================================
  if (peaceStudioOpen && hasChannel) {
    return (
      <PeaceStudioWorkspace
        userProfile={userProfile}
        myPosts={myPosts}
        liveHistory={liveHistory}
        mySubscribers={mySubscribers}
        giftHistory={giftHistory}
        blockedCreatorIds={blockedCreatorIds}
        initialSection={peaceStudioSection}
        onBackToChannel={() => {
          setPeaceStudioOpen(false);
          setChannelViewOpen(true);
        }}
        onBackToFeed={() => {
          setPeaceStudioOpen(false);
          onBack();
        }}
        onWatchVideo={onWatchVideo}
        onOpenUploadModal={onOpenUploadModal}
        onGoLive={onGoLive}
        onGoLiveWithType={onGoLiveWithType}
        onUpdatePost={onUpdatePost}
        onDeleteVideo={onDeleteVideo}
        onUpdateChannel={onUpdateChannel}
        onSaveNidVerification={onSaveNidVerification}
        onOpenWallet={onOpenWallet}
        onShareChannel={onShareChannel}
        onUnblockCreator={onUnblockCreator}
        onBlockCreator={onBlockCreator}
        onUploadSoloLive={onUploadSoloLive}
        onRefreshLiveHistory={() => setLiveHistory(getLiveHistoryList(userProfile.id))}
        onDeleteChannel={onDeleteChannel}
        onOpenLegalTab={onOpenLegalTab}
        onInstallApp={onInstallApp}
        isAppInstalled={isAppInstalled}
      />
    );
  }

  // =========================================================================
  // FULL CHANNEL A–I VIEW ("My Channel" — Profile, Dashboard, Uploads, Live, Subscribers, Gifts, Settings)
  // =========================================================================
  if (channelViewOpen && hasChannel) {
    const bannerSrc = channelBannerFile
      ? URL.createObjectURL(channelBannerFile)
      : resolvedChannelBanner;

    return (
      <div className="max-w-4xl mx-auto pb-24 px-3 sm:px-5 pt-4 space-y-4">
        <div className="bg-white border border-zinc-200 rounded-3xl overflow-hidden shadow-xs">
          {/* Top Bar: Main ID Switcher + Peace studio + Live + Upload */}
          <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setChannelViewOpen(false);
                setIsEditingChannel(false);
              }}
              className="h-9 px-3 rounded-full bg-zinc-100 hover:bg-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 text-zinc-800 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Main ID</span>
            </button>
            <span className="text-xs font-extrabold text-[#16A34A] uppercase tracking-wider">
              My Channel
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openPeaceStudio('dashboard')}
                className="h-9 px-3.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Clapperboard className="w-3.5 h-3.5" />
                <span>Peace studio</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLiveOptionsSheet((v) => !v)}
                className="h-9 px-3.5 rounded-full bg-gradient-to-r from-[#DC2626] to-[#E11D48] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>LIVE</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onOpenUploadModal) {
                    onOpenUploadModal('video');
                  } else {
                    setChannelViewOpen(false);
                    setActiveTab('upload');
                  }
                }}
                className="h-9 px-3.5 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
              </button>
            </div>
          </div>

          {/* 5 LIVE OPTIONS POPOVER INSIDE CHANNEL */}
          {showLiveOptionsSheet && (
            <div className="p-4 bg-zinc-950 text-white border-b border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold">Choose Live Type (No Conditions)</h3>
                  <p className="text-[11px] text-zinc-400">
                    0 Subscriber হলেও সাথে সাথে Live করতে পারবেন
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLiveOptionsSheet(false)}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  [
                    { id: 'solo' as PeaceLiveType, label: 'Solo Live', sub: 'Private', icon: Lock },
                    { id: 'public' as PeaceLiveType, label: 'Public Live', sub: 'Everyone', icon: Globe },
                    { id: 'private' as PeaceLiveType, label: 'Private Live', sub: 'Subscribers', icon: UserCheck },
                    { id: 'group' as PeaceLiveType, label: 'Group Live', sub: 'Invite 2-6', icon: Users },
                    { id: 'battle' as PeaceLiveType, label: 'Battle Live', sub: 'VS Score', icon: Swords },
                  ]
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setShowLiveOptionsSheet(false);
                        if (onGoLiveWithType) onGoLiveWithType(item.id);
                        else onGoLive?.();
                      }}
                      className="p-2.5 rounded-2xl bg-white/10 hover:bg-emerald-500/25 border border-white/15 text-left cursor-pointer transition-colors"
                    >
                      <Icon className="w-4 h-4 text-emerald-400 mb-1" />
                      <p className="text-xs font-extrabold">{item.label}</p>
                      <p className="text-[10px] text-zinc-400">{item.sub}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* A. Channel Banner / Cover */}
          <div className="h-28 sm:h-36 bg-gradient-to-r from-[#07110d] via-[#123123] to-[#16A34A]/80 relative overflow-hidden flex items-end px-4 pb-3">
            {bannerSrc && (
              <img
                src={bannerSrc}
                alt="Channel Banner"
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
            <div className="relative z-10 flex items-center justify-between w-full gap-2">
              <div className="text-white/95 text-xs font-bold tracking-wide truncate">
                Peaceverse24 · {resolvedChannelName}
              </div>
              <button
                type="button"
                onClick={() => setIsEditingChannel(true)}
                className="h-7 px-2.5 rounded-lg bg-black/55 hover:bg-black/75 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Camera className="w-3 h-3" />
                <span>Edit Banner</span>
              </button>
            </div>
          </div>

          {/* A. Channel Profile Identity + Stats + Actions */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex items-start gap-3.5">
              <img
                src={resolvedChannelAvatar}
                alt={resolvedChannelName}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-[#16A34A] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-extrabold text-zinc-950 truncate">
                    {resolvedChannelName}
                  </h1>
                  {isVerified && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#16A34A]">
                      <ShieldCheck className="w-4 h-4" />
                      18+
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      getChannelTypeOption(userProfile.channelType).accentBg
                    } ${getChannelTypeOption(userProfile.channelType).accentText} ${
                      getChannelTypeOption(userProfile.channelType).accentBorder
                    }`}
                  >
                    {getChannelTypeOption(userProfile.channelType).titleEn}
                  </span>
                </div>
                <p className="text-xs font-bold text-zinc-600 mt-0.5">
                  @{resolvedHandle}
                  {userProfile.channelCategory ? ` · ${userProfile.channelCategory}` : ''}
                </p>
                <p className="text-xs text-zinc-600 mt-1 font-semibold">
                  {subscribersCount.toLocaleString()} Subscribers · {totalChannelLikes.toLocaleString()} Likes · {totalViews.toLocaleString()} Views
                </p>
                {userProfile.bio && (
                  <p className="text-xs text-zinc-700 mt-1.5 line-clamp-2">{userProfile.bio}</p>
                )}
              </div>
            </div>

            {/* Action Buttons: Peace studio | Promote Channel | Edit Channel | Share Channel | Analytics | Bell Preview */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <button
                type="button"
                onClick={() => openPeaceStudio('dashboard')}
                className="h-10 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Clapperboard className="w-3.5 h-3.5" />
                <span>Peace studio</span>
              </button>

              {onPromoteChannel && (
                <button
                  type="button"
                  onClick={onPromoteChannel}
                  className="h-10 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span>Promote Channel</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsEditingChannel((v) => !v);
                  setChannelMsg(null);
                }}
                className={`h-10 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  isEditingChannel
                    ? 'bg-zinc-950 text-white'
                    : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-900'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Channel</span>
              </button>

              <button
                type="button"
                onClick={() => onShareChannel?.(userProfile)}
                className="h-10 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>Share Channel</span>
              </button>

              <button
                type="button"
                onClick={() => openPeaceStudio('analytics')}
                className="h-10 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <BarChart3 className="w-4 h-4 text-[#16A34A]" />
                <span>Analytics</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPreviewBellMenuOpen((v) => !v)}
                  className="w-full h-10 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {previewBell === 'none' ? (
                    <BellOff className="w-3.5 h-3.5 text-zinc-600" />
                  ) : previewBell === 'all' ? (
                    <BellRing className="w-3.5 h-3.5 text-[#16A34A]" />
                  ) : (
                    <Bell className="w-3.5 h-3.5 text-zinc-800" />
                  )}
                  <span className="capitalize">Bell: {previewBell}</span>
                </button>
                {previewBellMenuOpen && (
                  <div className="absolute right-0 top-11 z-30 w-44 rounded-2xl bg-white border border-zinc-200 shadow-xl p-1.5 space-y-0.5">
                    {(['all', 'personalized', 'none'] as BellNotificationPref[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setPreviewBell(opt);
                          setChannelBellPref(userProfile.id || 'self', opt);
                          setPreviewBellMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs font-bold capitalize cursor-pointer ${
                          previewBell === opt ? 'bg-zinc-950 text-white' : 'text-zinc-800 hover:bg-zinc-100'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {channelMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  channelMsg.type === 'ok'
                    ? 'bg-emerald-50 border border-emerald-200 text-[#16A34A]'
                    : 'bg-red-50 border border-red-200 text-[#DC2626]'
                }`}
              >
                {channelMsg.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{channelMsg.text}</span>
              </div>
            )}

            {channelAnalyticsOpen && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200">
                  <p className="text-[11px] font-bold text-zinc-500">Subscribers</p>
                  <p className="text-base font-extrabold text-zinc-950 mt-0.5">
                    {subscribersCount.toLocaleString()}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200">
                  <p className="text-[11px] font-bold text-zinc-500">Total Views</p>
                  <p className="text-base font-extrabold text-zinc-950 mt-0.5">
                    {totalViews.toLocaleString()}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200">
                  <p className="text-[11px] font-bold text-zinc-500">Total Likes</p>
                  <p className="text-base font-extrabold text-zinc-950 mt-0.5">
                    {totalChannelLikes.toLocaleString()}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[11px] font-bold text-[#16A34A]">Beans (60%)</p>
                  <p className="text-base font-extrabold text-zinc-950 mt-0.5">
                    {(userProfile.beansBalance ?? userProfile.earnedCoins ?? 0).toLocaleString()}
                  </p>
                </div>
              </div>
            )}

            {isEditingChannel && renderEditChannelForm()}
          </div>

          {/* B–I Inside Channel Navigation Tabs */}
          <div className="px-4 border-t border-b border-zinc-200 flex items-center gap-4 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'videos', label: `Videos (${channelVideosList.length})` },
                { id: 'shorts', label: `Shorts (${channelShortsList.length})` },
                { id: 'lives', label: `Lives (${liveHistory.length})` },
                { id: 'uploads', label: 'Uploads' },
                { id: 'subscribers', label: 'Subscribers' },
                { id: 'gifts', label: 'Gifts' },
                { id: 'settings', label: 'Settings' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChannelSectionTab(tab.id)}
                className={`py-3 text-xs font-extrabold border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  channelSectionTab === tab.id
                    ? 'border-zinc-950 text-zinc-950'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-4">
            {/* SUB-TAB: MY VIDEOS OR MY SHORTS */}
            {(channelSectionTab === 'videos' || channelSectionTab === 'shorts') && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {(['latest', 'popular'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setChannelSort(s)}
                        className={`h-8 px-3.5 rounded-lg text-xs font-bold cursor-pointer ${
                          channelSort === s
                            ? 'bg-zinc-950 text-white'
                            : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                      >
                        {s === 'latest' ? 'Latest' : 'Popular'}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const kind = channelSectionTab === 'shorts' ? 'short' : 'video';
                      if (onOpenUploadModal) onOpenUploadModal(kind);
                      else {
                        setChannelViewOpen(false);
                        setUploadKind(kind);
                        setActiveTab('upload');
                      }
                    }}
                    className="h-8 px-3.5 rounded-full bg-[#DC2626] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{channelSectionTab === 'shorts' ? 'Upload Short' : 'Upload Video'}</span>
                  </button>
                </div>

                {(channelSectionTab === 'videos' ? channelVideosList : channelShortsList).length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    {channelSectionTab === 'shorts' ? (
                      <Film className="w-8 h-8 text-zinc-400 mx-auto" />
                    ) : (
                      <Video className="w-8 h-8 text-zinc-400 mx-auto" />
                    )}
                    <p className="text-sm font-extrabold text-zinc-900">
                      {channelSectionTab === 'shorts'
                        ? 'এখনো কোনো Short আপলোড করা হয়নি'
                        : 'আপনার চ্যানেলে এখনো কোনো ভিডিও আপলোড করা হয়নি'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(channelSectionTab === 'videos' ? channelVideosList : channelShortsList).map(
                      renderChannelVideoRow
                    )}
                  </div>
                )}
              </>
            )}

            {/* SUB-TAB: MY LIVES HISTORY + 5 LIVE OPTIONS */}
            {channelSectionTab === 'lives' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-zinc-950 text-white space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold">Start a Live (5 Live Options)</h3>
                      <p className="text-[11px] text-zinc-400">
                        Live করার কোনো শর্ত নাই · 0 Subscriber থাকলেও সাথে সাথে Live করুন
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(
                      [
                        { id: 'solo' as PeaceLiveType, label: 'Solo Live', sub: 'Private', icon: Lock },
                        { id: 'public' as PeaceLiveType, label: 'Public Live', sub: 'Public', icon: Globe },
                        { id: 'private' as PeaceLiveType, label: 'Private Live', sub: 'Subscribers', icon: UserCheck },
                        { id: 'group' as PeaceLiveType, label: 'Group Live', sub: 'Invite Friends', icon: Users },
                        { id: 'battle' as PeaceLiveType, label: 'Battle Live', sub: '2 Creators', icon: Swords },
                      ]
                    ).map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (onGoLiveWithType) onGoLiveWithType(opt.id);
                            else onGoLive?.();
                          }}
                          className="p-2.5 rounded-xl bg-white/10 hover:bg-emerald-500/25 border border-white/15 text-left cursor-pointer"
                        >
                          <Icon className="w-4 h-4 text-emerald-400 mb-1" />
                          <p className="text-xs font-extrabold">{opt.label}</p>
                          <p className="text-[10px] text-zinc-400">{opt.sub}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                    My Lives History ({liveHistory.length})
                  </h4>
                  {liveHistory.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-zinc-50 border border-zinc-200 text-center space-y-1">
                      <Radio className="w-7 h-7 text-zinc-400 mx-auto" />
                      <p className="text-xs font-bold text-zinc-700">No past Lives yet</p>
                      <p className="text-[11px] text-zinc-500">
                        Start any Live above — it will automatically appear in My Lives History when ended.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {liveHistory.map((item) => (
                        <div
                          key={item.id}
                          className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-3 flex-wrap"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-zinc-950 text-white text-[10px] font-extrabold uppercase">
                                {item.liveType}
                              </span>
                              <p className="text-xs font-extrabold text-zinc-950 truncate">
                                {item.title}
                              </p>
                            </div>
                            <p className="text-[11px] text-zinc-500 mt-1">
                              {item.viewersCount} viewers · {item.likesCount} likes · {item.totalBeans} Beans ·{' '}
                              {formatStudioSeconds(item.durationSec)}
                            </p>
                          </div>
                          {item.liveType === 'solo' && (
                            <div className="flex items-center gap-1.5">
                              {item.soloState !== 'uploaded' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateLiveHistorySoloState(item.id, 'uploaded');
                                    setLiveHistory(getLiveHistoryList(userProfile.id));
                                    onUploadSoloLive?.(item);
                                  }}
                                  className="h-8 px-3 rounded-lg bg-[#DC2626] text-white text-[11px] font-extrabold cursor-pointer"
                                >
                                  Upload as Video
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  updateLiveHistorySoloState(item.id, 'deleted');
                                  setLiveHistory(getLiveHistoryList(userProfile.id));
                                }}
                                className="h-8 px-2.5 rounded-lg bg-red-50 text-[#DC2626] text-[11px] font-bold cursor-pointer"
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
              </div>
            )}

            {/* SUB-TAB: UPLOADS (Published | Private | Draft + Edit / Hide / Delete) */}
            {channelSectionTab === 'uploads' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'published', label: 'Published' },
                        { id: 'private', label: 'Private' },
                        { id: 'draft', label: 'Draft' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setUploadsFilter(f.id)}
                        className={`h-8 px-3.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                          uploadsFilter === f.id
                            ? 'bg-zinc-950 text-white'
                            : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenUploadModal) onOpenUploadModal('video');
                        else {
                          setChannelViewOpen(false);
                          setUploadKind('video');
                          setActiveTab('upload');
                        }
                      }}
                      className="h-8 px-3 rounded-full bg-[#DC2626] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Upload Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenUploadModal) onOpenUploadModal('short');
                        else {
                          setChannelViewOpen(false);
                          setUploadKind('short');
                          setActiveTab('upload');
                        }
                      }}
                      className="h-8 px-3 rounded-full bg-zinc-950 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>Upload Short</span>
                    </button>
                  </div>
                </div>

                {channelUploadsList.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-zinc-50 border border-zinc-200 text-center text-xs text-zinc-500">
                    No {uploadsFilter} uploads yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {channelUploadsList.map(renderChannelVideoRow)}
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB: SUBSCRIBERS & SUBSCRIPTIONS + BELL PREFS */}
            {channelSectionTab === 'subscribers' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-zinc-950">
                      My Subscribers List ({subscribersCount})
                    </h3>
                    {subsLoading && <Loader2 className="w-4 h-4 animate-spin text-[#16A34A]" />}
                  </div>
                  {mySubscribers.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-500 text-center">
                      No subscribers yet. Share your videos or Go Live anytime (0 subscribers required!).
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {mySubscribers.map((sub) => (
                        <div
                          key={sub.id}
                          className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center gap-3"
                        >
                          <img
                            src={sub.avatar}
                            alt={sub.name}
                            className="w-10 h-10 rounded-full object-cover border border-zinc-200 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-extrabold text-zinc-950 truncate">{sub.name}</p>
                            <p className="text-[10px] text-zinc-500">Subscriber</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-3 border-t border-zinc-200">
                  <h3 className="text-sm font-extrabold text-zinc-950">
                    My Subscriptions List ({mySubscriptions.length})
                  </h3>
                  {mySubscriptions.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-500 text-center">
                      You have not subscribed to any channels yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {mySubscriptions.map((ch) => (
                        <div
                          key={ch.id}
                          className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-2 flex-wrap"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={ch.avatar}
                              alt={ch.name}
                              className="w-10 h-10 rounded-full object-cover border border-zinc-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-zinc-950 truncate">
                                {ch.name}
                              </p>
                              <p className="text-[10px] text-zinc-500">Bell: {ch.bell}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={ch.bell}
                              onChange={(e) => {
                                const nextBell = e.target.value as BellNotificationPref;
                                setChannelBellPref(ch.id, nextBell);
                                setMySubscriptions((prev) =>
                                  prev.map((x) => (x.id === ch.id ? { ...x, bell: nextBell } : x))
                                );
                              }}
                              aria-label="Notification bell preference"
                              className="h-8 px-2 rounded-lg bg-white border border-zinc-200 text-[11px] font-bold"
                            >
                              <option value="all">Bell: All</option>
                              <option value="personalized">Bell: Personalized</option>
                              <option value="none">Bell: None</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                recordLocalSubscriptionMeta(false, ch.id, ch.name, ch.avatar);
                                if (userProfile.id) {
                                  void toggleFollowUser(
                                    userProfile.id,
                                    resolvedChannelName,
                                    resolvedChannelAvatar,
                                    ch.id,
                                    ch.name,
                                    ch.avatar
                                  );
                                }
                                setMySubscriptions((prev) => prev.filter((x) => x.id !== ch.id));
                              }}
                              className="h-8 px-2.5 rounded-lg bg-zinc-200 hover:bg-red-100 text-zinc-800 hover:text-[#DC2626] text-[11px] font-bold cursor-pointer"
                            >
                              Unsubscribe
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SUB-TAB: GIFTS RECEIVED & GIFT HISTORY */}
            {channelSectionTab === 'gifts' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                    <p className="text-xs font-bold text-[#16A34A]">My Gifts Received (Beans)</p>
                    <p className="text-2xl font-extrabold text-zinc-950 mt-1">
                      {(userProfile.beansBalance ?? userProfile.earnedCoins ?? 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200">
                    <p className="text-xs font-bold text-zinc-500">Available Coins</p>
                    <p className="text-2xl font-extrabold text-zinc-950 mt-1">
                      {(userProfile.goldenCoins ?? 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="w-full h-10 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold cursor-pointer"
                >
                  Buy Coins or Withdraw Beans (Wallet)
                </button>

                <div className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                    My Gifts Received ({receivedGiftsList.length})
                  </h3>
                  {receivedGiftsList.length === 0 ? (
                    <p className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-500 text-center">
                      No gifts received yet.
                    </p>
                  ) : (
                    receivedGiftsList.map((g) => (
                      <div
                        key={g.id}
                        className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xl">{g.giftIcon}</span>
                          <div className="min-w-0">
                            <p className="font-extrabold text-zinc-950 truncate">
                              {g.senderName} sent {g.giftName}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate">{g.contextLabel}</p>
                          </div>
                        </div>
                        <span className="font-extrabold text-[#16A34A] shrink-0">
                          +{g.beans} Beans
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2 pt-2 border-t border-zinc-200">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                    All Gift History ({giftHistory.length})
                  </h3>
                  {giftHistory.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-zinc-50 border border-zinc-200 text-center space-y-1">
                      <Gift className="w-6 h-6 text-zinc-400 mx-auto" />
                      <p className="text-xs text-zinc-500">No gift activity recorded yet.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {giftHistory.map((g) => (
                        <div
                          key={g.id}
                          className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xl">{g.giftIcon}</span>
                            <div className="min-w-0">
                              <p className="font-bold text-zinc-950 truncate">
                                {g.senderName} → {g.recipientName} ({g.giftName})
                              </p>
                              <p className="text-[10px] text-zinc-500 truncate">
                                {g.contextLabel || 'Peaceverse24'}
                              </p>
                            </div>
                          </div>
                          <span className="font-extrabold text-zinc-800 shrink-0">
                            {g.coins} Coins
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SUB-TAB: CHANNEL SETTINGS (Profile, Privacy, Comments On/Off, Block User, Delete Channel) */}
            {channelSectionTab === 'settings' && (
              <div className="space-y-5">
                {renderEditChannelForm()}

                {/* Privacy & Comments Controls */}
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#16A34A]" />
                    <h3 className="text-sm font-extrabold text-zinc-950">
                      Privacy &amp; Comment Controls
                    </h3>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-zinc-900">Default Video Privacy</p>
                      <p className="text-[11px] text-zinc-500">Public or Private for new uploads</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(['public', 'private'] as const).map((priv) => (
                        <button
                          key={priv}
                          type="button"
                          onClick={() => {
                            setDefaultVideoPrivacy(priv);
                            void onUpdateChannel?.({
                              ...userProfile,
                              defaultVideoPrivacy: priv,
                            });
                          }}
                          className={`h-8 px-3 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                            defaultVideoPrivacy === priv
                              ? 'bg-zinc-950 text-white'
                              : 'bg-white border border-zinc-200 text-zinc-700'
                          }`}
                        >
                          {priv}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-200">
                    <div>
                      <p className="text-xs font-extrabold text-zinc-900">Channel Comments</p>
                      <p className="text-[11px] text-zinc-500">Turn comments On or Off on your channel</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const nextVal = !channelCommentsEnabled;
                        setChannelCommentsEnabled(nextVal);
                        void onUpdateChannel?.({
                          ...userProfile,
                          channelCommentsEnabled: nextVal,
                        });
                      }}
                      className={`h-8 px-3.5 rounded-full text-xs font-extrabold cursor-pointer ${
                        channelCommentsEnabled
                          ? 'bg-[#16A34A] text-white'
                          : 'bg-zinc-200 text-zinc-800'
                      }`}
                    >
                      {channelCommentsEnabled ? 'Comments: ON' : 'Comments: OFF'}
                    </button>
                  </div>
                </div>

                {/* Block / Hide User */}
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3">
                  <h3 className="text-sm font-extrabold text-zinc-950">Block / Hide User</h3>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = blockUserInput.trim();
                      if (!clean) return;
                      onBlockCreator?.(clean);
                      setBlockUserInput('');
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={blockUserInput}
                      onChange={(e) => setBlockUserInput(e.target.value)}
                      placeholder="Enter @username or user name to block..."
                      className="flex-1 h-9 px-3 rounded-xl bg-white border border-zinc-200 text-xs focus:outline-none focus:border-[#DC2626]"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3.5 rounded-xl bg-zinc-950 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Block
                    </button>
                  </form>
                  {blockedCreatorIds.length === 0 ? (
                    <p className="text-[11px] text-zinc-500">No blocked users.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {blockedCreatorIds.map((id) => (
                        <div
                          key={id}
                          className="p-2.5 rounded-xl bg-white border border-zinc-200 flex items-center justify-between text-xs"
                        >
                          <span className="font-bold text-zinc-900">{id}</span>
                          <button
                            type="button"
                            onClick={() => onUnblockCreator(id)}
                            className="px-2.5 py-1 rounded-full bg-[#16A34A] text-white text-[11px] font-bold cursor-pointer"
                          >
                            Unblock
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Delete Channel */}
                {onDeleteChannel && (
                  <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 space-y-2.5">
                    <h3 className="text-sm font-extrabold text-[#DC2626]">Delete Channel</h3>
                    <p className="text-xs text-zinc-700">
                      চ্যানেল ডিলিট করলে আপনার চ্যানেল প্রোফাইল মুছে যাবে (আপনার Main ID ঠিক থাকবে)।
                    </p>
                    {!showDeleteChannelConfirm ? (
                      <button
                        type="button"
                        onClick={() => setShowDeleteChannelConfirm(true)}
                        className="h-9 px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Channel</span>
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
                              setShowDeleteChannelConfirm(false);
                              setChannelViewOpen(false);
                            } finally {
                              setDeletingChannel(false);
                            }
                          }}
                          className="h-9 px-4 rounded-xl bg-[#DC2626] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                        >
                          {deletingChannel ? 'Deleting...' : 'Confirm Delete Channel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowDeleteChannelConfirm(false)}
                          className="h-9 px-3 rounded-xl bg-white border border-zinc-200 text-xs font-bold text-zinc-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto pb-24 px-3 sm:px-5 pt-4 space-y-5">
      {/* YouTube-Style "You / Main ID" Account Hub */}
      <div className="bg-white border border-zinc-200 rounded-3xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="h-9 px-3 rounded-full bg-zinc-100 hover:bg-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 text-zinc-800 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Feed</span>
          </button>
          <span className="h-8 px-3 rounded-full bg-zinc-100 text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 max-w-[210px] truncate">
            <Mail className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
            <span className="truncate">
              {!isAuthenticated
                ? 'Accounts · Guest'
                : userProfile.email
                ? userProfile.email
                : 'Main ID Active'}
            </span>
          </span>
        </div>

        {/* Account Identity Row: Main ID Logo (Letter 'S', 'M', etc.) vs Channel Photo */}
        <div className="flex items-center gap-3.5 min-w-0">
          {hasChannel ? (
            !isDefaultGeneratedAvatar(resolvedChannelAvatar) ? (
              <img
                src={resolvedChannelAvatar}
                alt={resolvedChannelName}
                className="w-16 h-16 rounded-full object-cover border-2 border-[#16A34A] shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-[#16A34A] text-white text-2xl font-extrabold flex items-center justify-center border-2 border-emerald-200 shrink-0">
                {getMailInitialLetter(resolvedChannelName, userProfile.email) || 'C'}
              </div>
            )
          ) : !isDefaultGeneratedAvatar(userProfile.avatar) ? (
            <img
              src={userProfile.avatar}
              alt={userProfile.name}
              className="w-16 h-16 rounded-full object-cover border-2 border-[#16A34A] shrink-0"
            />
          ) : isAuthenticated ? (
            <div className="w-16 h-16 rounded-full bg-[#16A34A] text-white text-2xl font-extrabold flex items-center justify-center border-2 border-emerald-200 shrink-0">
              {getMailInitialLetter(userProfile.name, userProfile.email) || 'M'}
            </div>
          ) : (
            <div className="w-16 h-16 rounded-full bg-zinc-100 text-zinc-600 flex items-center justify-center border-2 border-zinc-200 shrink-0">
              <User className="w-8 h-8" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-extrabold text-zinc-950 truncate">
                {hasChannel ? resolvedChannelName : isAuthenticated ? userProfile.name : 'Peaceverse24 Account'}
              </h1>
              {hasChannel && (
                <span className="text-xs font-bold text-zinc-500">@{resolvedHandle}</span>
              )}
              {hasChannel && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    getChannelTypeOption(userProfile.channelType).accentBg
                  } ${getChannelTypeOption(userProfile.channelType).accentText} ${
                    getChannelTypeOption(userProfile.channelType).accentBorder
                  }`}
                >
                  {getChannelTypeOption(userProfile.channelType).titleEn}
                </span>
              )}
              {isVerified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#16A34A]">
                  <ShieldCheck className="w-4 h-4" />
                  18+ Live
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-xs text-zinc-700 mt-0.5 truncate">
              <Mail className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
              <span className="truncate font-semibold">
                {userProfile.email
                  ? `Main ID: ${userProfile.email}`
                  : isAuthenticated
                  ? 'Main ID active'
                  : 'Main ID · Create Channel to get started'}
              </span>
            </div>

            {!hasChannel && (
              <p className="text-xs text-zinc-500 mt-1">
                চ্যানেল এখনো খোলা হয়নি — নিচে Create Channel চাপুন
              </p>
            )}
          </div>
        </div>

        {/* Action Buttons: [View channel + Peace studio / Create Channel] + [Coins & Wallet] */}
        <div className={`grid gap-2.5 ${hasChannel ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
          {hasChannel ? (
            <>
              <button
                type="button"
                onClick={() => setChannelViewOpen(true)}
                className="h-11 px-4 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <Tv className="w-4 h-4" />
                <span>View channel</span>
              </button>
              <button
                type="button"
                onClick={() => openPeaceStudio('dashboard')}
                className="h-11 px-4 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <Clapperboard className="w-4 h-4" />
                <span>Peace studio</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (onOpenCreateChannel) onOpenCreateChannel();
                else setIsEditingChannel(true);
              }}
              className="h-11 px-4 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <Tv className="w-4 h-4" />
              <span>Create Channel</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenWallet}
            className={`h-11 px-4 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer ${
              hasChannel ? 'col-span-2 sm:col-span-1' : ''
            }`}
          >
            <Coins className="w-4 h-4 text-[#16A34A]" />
            <span>Coins &amp; Wallet</span>
          </button>
        </div>

        {channelMsg && (
          <div
            className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
              channelMsg.type === 'ok'
                ? 'bg-emerald-50 border border-emerald-200 text-[#16A34A]'
                : 'bg-red-50 border border-red-200 text-[#DC2626]'
            }`}
          >
            {channelMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{channelMsg.text}</span>
          </div>
        )}

        {/* Inline Edit Channel Form */}
        {isEditingChannel && renderEditChannelForm()}

        {/* Studio Quick Metrics: ONLY shown AFTER user creates a Channel */}
        {hasChannel && (
          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200">
              <p className="text-[11px] font-bold text-zinc-500">My Videos</p>
              <p className="text-base font-extrabold text-zinc-950 mt-0.5">{myPosts.length}</p>
            </div>
            <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200">
              <p className="text-[11px] font-bold text-zinc-500">My Coins</p>
              <p className="text-base font-extrabold text-[#DC2626] mt-0.5">
                {(userProfile.goldenCoins ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
              <p className="text-[11px] font-bold text-[#16A34A]">My Beans (60%)</p>
              <p className="text-base font-extrabold text-zinc-950 mt-0.5">
                {(userProfile.beansBalance ?? userProfile.earnedCoins ?? 0).toLocaleString()}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Top Profile Tabs: If no channel yet -> Viewer Tabs (Subscriptions & Saved | Report & Block | Settings). After channel created -> Creator Studio | Report & Block | Settings */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            {
              id: 'videos' as StudioTab,
              label: hasChannel ? 'Peace studio' : 'Subscriptions & Saved',
              icon: hasChannel ? Clapperboard : Bookmark,
              isActive:
                activeTab === 'videos' ||
                activeTab === 'upload' ||
                activeTab === 'wallet' ||
                activeTab === 'nid',
            },
            {
              id: 'safety' as StudioTab,
              label: 'Report & Block',
              icon: Ban,
              isActive: activeTab === 'safety',
            },
            {
              id: 'settings' as StudioTab,
              label: 'Settings',
              icon: Settings,
              isActive: activeTab === 'settings',
            },
          ] as Array<{
            id: StudioTab;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
            isActive: boolean;
          }>
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.label}
              type="button"
              onClick={() => {
                setShowStudioAnalytics(false);
                setActiveTab(t.id);
              }}
              className={`h-10 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                t.isActive
                  ? 'bg-zinc-950 text-white'
                  : 'bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* WHEN NO CHANNEL YET: Show Viewer-only Main ID sections (Create Channel prompt, Subscriptions, Watch Later) */}
      {!hasChannel && activeTab !== 'safety' && activeTab !== 'settings' && (
        <div className="space-y-4">
          {/* Create Channel Prompt Card */}
          <div className="bg-white border border-emerald-200 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Tv className="w-5 h-5 text-[#16A34A]" />
                <h2 className="text-sm sm:text-base font-extrabold text-zinc-950">
                  চ্যানেল তৈরি করুন (Create Your Channel)
                </h2>
              </div>
              <p className="text-xs text-zinc-600">
                চ্যানেল খুললেই ভিডিও আপলোড, শর্টস, ৫ ধরনের লাইভ, অ্যানালিটিক্স ও চ্যানেল স্টুডিওর সব অপশন চালু হবে।
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onOpenCreateChannel) {
                  onOpenCreateChannel();
                } else {
                  setIsEditingChannel(true);
                }
              }}
              className="h-10 px-5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Tv className="w-4 h-4" />
              <span>Create Channel</span>
            </button>
          </div>

          {/* My Subscriptions (Viewer Mode) */}
          <div className="bg-white border border-zinc-200 rounded-3xl p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-zinc-950 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#16A34A]" />
                <span>My Subscriptions ({mySubscriptions.length})</span>
              </h3>
            </div>
            {mySubscriptions.length === 0 ? (
              <p className="text-xs text-zinc-500">
                আপনি এখনো কোনো চ্যানেল সাবস্ক্রাইব করেননি। হোম ফিড থেকে পছন্দের চ্যানেল সাবস্ক্রাইব করুন।
              </p>
            ) : (
              <div className="space-y-2">
                {mySubscriptions.map((ch) => {
                  const bell = getChannelBellPref(ch.id);
                  return (
                    <div
                      key={ch.id}
                      className="p-2.5 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={ch.avatar || '/icon-192.png'}
                          alt={ch.name}
                          className="w-9 h-9 rounded-full object-cover shrink-0"
                        />
                        <span className="text-xs font-extrabold text-zinc-900 truncate">
                          {ch.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          aria-label={`Notification preference for ${ch.name}`}
                          value={bell}
                          onChange={(e) => {
                            setChannelBellPref(ch.id, e.target.value as BellNotificationPref);
                            setMySubscriptions((prev) =>
                              prev.map((item) =>
                                item.id === ch.id
                                  ? { ...item, bell: e.target.value as BellNotificationPref }
                                  : item
                              )
                            );
                          }}
                          className="h-8 px-2 rounded-lg bg-white border border-zinc-200 text-[11px] font-bold text-zinc-800 cursor-pointer"
                        >
                          <option value="all">Bell: All</option>
                          <option value="personalized">Bell: Personalized</option>
                          <option value="none">Bell: None</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            recordLocalSubscriptionMeta(false, ch.id, ch.name, ch.avatar);
                            if (isAuthenticated && userProfile.id) {
                              void toggleFollowUser(
                                userProfile.id,
                                userProfile.name,
                                userProfile.avatar,
                                ch.id,
                                ch.name,
                                ch.avatar
                              );
                            }
                            setMySubscriptions((prev) => prev.filter((x) => x.id !== ch.id));
                          }}
                          className="h-8 px-2.5 rounded-lg bg-zinc-200 hover:bg-red-100 text-zinc-800 hover:text-[#DC2626] text-[11px] font-bold cursor-pointer"
                        >
                          Unsubscribe
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Watch Later / Saved Videos (Viewer Mode) */}
          <div className="bg-white border border-zinc-200 rounded-3xl p-4 sm:p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-extrabold text-zinc-950 flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-[#DC2626]" />
              <span>Watch Later / Saved ({savedPosts.length})</span>
            </h3>
            {savedPosts.length === 0 ? (
              <p className="text-xs text-zinc-500">
                কোনো ভিডিও Watch Later-এ সেভ করলে এখানে দেখা যাবে।
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {savedPosts.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => onWatchVideo(post)}
                    className="p-2.5 rounded-2xl bg-zinc-50 border border-zinc-200 hover:border-[#16A34A] flex items-center gap-3 text-left cursor-pointer"
                  >
                    <div className="w-24 aspect-video rounded-xl bg-zinc-900 overflow-hidden shrink-0 flex items-center justify-center">
                      {post.thumbnailUrl ? (
                        <img src={post.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Play className="w-4 h-4 text-white fill-white" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-zinc-950 line-clamp-2">
                        {post.contentBangla}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
                        {post.author.name}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PEACE STUDIO WORKBENCH SHORTCUTS (Shown ONLY AFTER Channel is created) */}
      {hasChannel && activeTab !== 'safety' && activeTab !== 'settings' && (
        <div className="bg-white border border-zinc-200 rounded-3xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                <Clapperboard className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-zinc-950">
                  Peace studio
                </h2>
                <p className="text-[11px] text-zinc-500">
                  Dashboard · Content · Analytics · Comments · Subtitles · Copyright · Earn · Customization
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openPeaceStudio('dashboard')}
              className="h-9 px-4 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Open Peace studio</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => openPeaceStudio('dashboard')}
              className="p-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 hover:border-[#16A34A] text-left transition-all cursor-pointer"
            >
              <LayoutDashboard className="w-4 h-4 text-[#16A34A] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Dashboard</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Studio overview</p>
            </button>

            <button
              type="button"
              onClick={() => openPeaceStudio('content')}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-zinc-400 text-left transition-all cursor-pointer"
            >
              <Video className="w-4 h-4 text-zinc-800 mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Content</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">
                Videos, Shorts, Playlists ({myPosts.length})
              </p>
            </button>

            <button
              type="button"
              onClick={() => openPeaceStudio('analytics')}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-[#16A34A] text-left transition-all cursor-pointer"
            >
              <BarChart3 className="w-4 h-4 text-[#16A34A] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Analytics</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">{totalViews.toLocaleString()} Views</p>
            </button>

            <button
              type="button"
              onClick={() => openPeaceStudio('comments')}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-zinc-400 text-left transition-all cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-[#16A34A] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Comments</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">{totalChannelComments} Replies &amp; Pin</p>
            </button>

            <button
              type="button"
              onClick={() => openPeaceStudio('subtitles')}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-zinc-400 text-left transition-all cursor-pointer"
            >
              <FileText className="w-4 h-4 text-zinc-800 mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Subtitles</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Captions &amp; Transcript</p>
            </button>

            <button
              type="button"
              onClick={() => openPeaceStudio('earn')}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-[#16A34A] text-left transition-all cursor-pointer"
            >
              <Coins className="w-4 h-4 text-[#16A34A] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Earn</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Coins &amp; 60% Beans</p>
            </button>

            <button
              type="button"
              onClick={() => openPeaceStudio('customization')}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-zinc-400 text-left transition-all cursor-pointer"
            >
              <Pencil className="w-4 h-4 text-zinc-700 mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Customization</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Branding, Layout, Bio</p>
            </button>

            <button
              type="button"
              onClick={() => openPeaceStudio('audio')}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-[#16A34A] text-left transition-all cursor-pointer"
            >
              <Music className="w-4 h-4 text-[#16A34A] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Audio library</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Halal Audio &amp; Stock</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowStudioAnalytics(false);
                setActiveTab('upload');
              }}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                activeTab === 'upload'
                  ? 'bg-red-50 border-[#DC2626] ring-1 ring-[#DC2626]'
                  : 'bg-zinc-50 border-zinc-200 hover:border-[#DC2626]'
              }`}
            >
              <Upload className="w-4 h-4 text-[#DC2626] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Upload Video</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Video &amp; Shorts</p>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onGoLive) onGoLive();
              }}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-[#DC2626] text-left transition-all cursor-pointer"
            >
              <Radio className="w-4 h-4 text-[#DC2626] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Go Live</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Solo &amp; 6-Seat</p>
            </button>

            <button
              type="button"
              onClick={() => openPeaceStudio('copyright')}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-zinc-400 text-left transition-all cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#16A34A] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Copyright</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Rights &amp; Safety</p>
            </button>

            <button
              type="button"
              onClick={() => openPeaceStudio('settings')}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-zinc-400 text-left transition-all cursor-pointer"
            >
              <Settings className="w-4 h-4 text-zinc-700 mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Studio Settings</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Defaults &amp; 18+ NID</p>
            </button>
          </div>
        </div>
      )}

      {/* TAB 0: Creator Studio > Upload / Create Video (ONLY when hasChannel) */}
      {hasChannel && activeTab === 'upload' && (
          <div className="flex flex-col lg:flex-row gap-4 items-start">
            <form
              onSubmit={handleStudioPublish}
              className="w-full flex-1 bg-white border border-zinc-200 rounded-3xl p-4 sm:p-5 space-y-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                <div>
                  <h2 className="text-base font-extrabold text-zinc-950">
                    Creator Studio · Upload / Create Video
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Publish long videos or Peace Shorts directly from your channel studio
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setUploadKind('video')}
                    className={`h-8 px-3 rounded-full text-xs font-extrabold cursor-pointer transition-colors ${
                      uploadKind === 'video'
                        ? 'bg-[#DC2626] text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                    }`}
                  >
                    Video (16:9)
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadKind('short')}
                    className={`h-8 px-3 rounded-full text-xs font-extrabold cursor-pointer transition-colors ${
                      uploadKind === 'short'
                        ? 'bg-zinc-950 text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                    }`}
                  >
                    Peace Short
                  </button>
                  {onGoLive && (
                    <button
                      type="button"
                      onClick={onGoLive}
                      className="h-8 px-3 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#16A34A] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      <span>Go Live</span>
                    </button>
                  )}
                </div>
              </div>

              {studioUploadErr && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{studioUploadErr}</span>
                </div>
              )}
              {studioUploadOk && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#16A34A] text-xs font-bold flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{studioUploadOk}</span>
                </div>
              )}

              <label className="block border-2 border-dashed border-zinc-300 hover:border-[#16A34A] rounded-2xl p-4 text-center cursor-pointer transition-colors bg-zinc-50">
                <input
                  type="file"
                  accept="video/*,image/*"
                  onChange={handleStudioVideoPick}
                  disabled={studioUploading}
                  className="hidden"
                />
                {studioVideoFile || studioStockVideoUrl ? (
                  <div className="space-y-2">
                    {studioMediaKind === 'image' && !studioStockVideoUrl ? (
                      <img
                        src={studioVideoPreview}
                        alt="Selected photo preview"
                        className="w-full max-h-52 rounded-xl object-contain bg-zinc-950 mx-auto"
                      />
                    ) : (
                      <video
                        src={studioVideoPreview || studioStockVideoUrl}
                        controls
                        loop
                        playsInline
                        className="w-full max-h-52 rounded-xl bg-black mx-auto"
                      />
                    )}
                    <p className="text-xs font-bold text-[#16A34A] flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      <span className="truncate max-w-[260px]">
                        {studioVideoFile
                          ? studioVideoFile.name
                          : `Stock Video (${studioStockVideoAuthor || 'Pixabay'})`}
                      </span>
                      {(studioMediaKind === 'video' || studioStockVideoUrl) && studioVideoDuration > 0 && (
                        <span>({formatStudioSeconds(studioVideoDuration)})</span>
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="py-5 space-y-1.5">
                    <Upload className="w-8 h-8 text-[#DC2626] mx-auto" />
                    <p className="text-sm font-extrabold text-zinc-900">
                      Select {uploadKind === 'short' ? 'Peace Short (15s - 3m) or Photo' : 'Video or Photo File'}
                    </p>
                    <p className="text-xs text-zinc-500">MP4, MOV, WebM or JPG, PNG · 100% Halal Content</p>
                  </div>
                )}
              </label>

              {/* Add Music Button & Attached Track Controls */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={studioUploading}
                  onClick={() => setShowMusicPicker(true)}
                  className="w-full h-11 px-4 rounded-xl bg-[#07110d] hover:bg-[#0d1f18] border border-emerald-500/35 text-white text-xs font-extrabold flex items-center justify-between gap-2 shadow-xs cursor-pointer transition-colors disabled:opacity-60"
                >
                  <span className="flex items-center gap-2">
                    <Music className="w-4 h-4 text-emerald-400" />
                    <span>Add Music</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{studioMusic ? 'Change Track' : 'Jamendo Music'}</span>
                  </span>
                </button>

                {studioMusic && (
                  <div className="p-3.5 rounded-2xl bg-[#07110d] text-zinc-100 border border-emerald-500/30 space-y-2.5">
                    <audio
                      ref={studioMusicAudioRef}
                      src={studioMusic.audioUrl}
                      loop
                      onEnded={() => setStudioMusicPlaying(false)}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={handleToggleStudioMusicPreview}
                          aria-label={studioMusicPlaying ? 'Pause background music' : 'Play background music'}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
                            studioMusicPlaying
                              ? 'bg-[#DC2626] text-white'
                              : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                          }`}
                        >
                          {studioMusicPlaying ? (
                            <Pause className="w-3.5 h-3.5 fill-white" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-white truncate">
                            {studioMusic.title}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {studioMusic.artist || 'Jamendo Artist'} · {studioMusic.duration}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          stopStudioMusicPreview();
                          setStudioMusic(null);
                        }}
                        className="text-[11px] font-bold text-zinc-400 hover:text-white px-2 py-1 cursor-pointer shrink-0"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[10px] font-extrabold">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Copyright Safe - Jamendo Music</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 pt-0.5">
                      <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-[11px] font-bold text-zinc-300 whitespace-nowrap">
                        Volume
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={studioMusicVolume}
                        onChange={(e) => setStudioMusicVolume(Number(e.target.value))}
                        aria-label="Background music volume"
                        className="flex-1 accent-[#16A34A] cursor-pointer"
                      />
                      <span className="text-[11px] font-extrabold text-emerald-300 tabular-nums w-8 text-right">
                        {studioMusicVolume}%
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1">Video Title</label>
                <input
                  type="text"
                  required
                  value={studioTitle}
                  onChange={(e) => setStudioTitle(e.target.value)}
                  placeholder="Write a clear, peaceful video title..."
                  maxLength={140}
                  className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-[#16A34A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={studioDescription}
                  onChange={(e) => setStudioDescription(e.target.value)}
                  placeholder="Add description about this video..."
                  maxLength={500}
                  className="w-full p-3 rounded-xl border border-zinc-200 text-xs text-zinc-950 focus:outline-none focus:border-[#16A34A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">Hashtags</label>
                  <input
                    type="text"
                    value={studioHashtags}
                    onChange={(e) => setStudioHashtags(e.target.value)}
                    placeholder="#Quran #Peace #Bangladesh"
                    className="w-full h-10 px-3 rounded-xl border border-zinc-200 text-xs text-zinc-900 focus:outline-none focus:border-[#16A34A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">Category</label>
                  <select
                    value={studioCategory}
                    onChange={(e) => setStudioCategory(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-900 bg-white focus:outline-none focus:border-[#16A34A]"
                  >
                    {STUDIO_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">Visibility</label>
                  <select
                    value={studioVisibility}
                    onChange={(e) =>
                      setStudioVisibility(e.target.value as 'public' | 'private' | 'draft')
                    }
                    className="w-full h-10 px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-900 bg-white focus:outline-none focus:border-[#16A34A]"
                  >
                    <option value="public">Published (Public)</option>
                    <option value="private">Private</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 p-3 rounded-xl border border-zinc-200 bg-zinc-50/70">
                <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleStudioThumbPick}
                    disabled={studioUploading}
                    className="hidden"
                  />
                  <span className="w-16 aspect-video rounded-lg bg-zinc-200 flex items-center justify-center shrink-0 overflow-hidden border border-zinc-300">
                    {activeStudioThumbPreview ? (
                      <img
                        src={activeStudioThumbPreview}
                        alt="Video thumbnail"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-zinc-500" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-zinc-900 truncate">
                      {studioThumbFile
                        ? studioThumbFile.name
                        : studioStockThumbUrl
                        ? `Stock Thumbnail (${studioStockThumbAuthor || 'Pixabay'})`
                        : 'Upload Custom Thumbnail or Pick from Stock Library'}
                    </p>
                    <p className="text-[11px] text-zinc-500">16:9 JPG or PNG recommended</p>
                  </div>
                </label>
                {activeStudioThumbPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setStudioThumbFile(null);
                      setStudioThumbPreview('');
                      setStudioStockThumbUrl('');
                      setStudioStockThumbAuthor('');
                    }}
                    className="text-[11px] font-bold text-zinc-500 hover:text-zinc-900 px-2 py-1 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {studioUploading && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-zinc-800">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#DC2626]" />
                      <span>Publishing from Creator Studio...</span>
                    </span>
                    <span>{studioProgress}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-zinc-200 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#DC2626] to-[#16A34A] transition-all duration-300"
                      style={{ width: `${studioProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={studioUploading}
                className="w-full h-12 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {studioUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Publishing ({studioProgress}%)...</span>
                  </>
                ) : (
                  <span>Publish Video to Channel</span>
                )}
              </button>
            </form>

            {/* Right Sidebar: Dark Islamic Stock Library Panel Trigger */}
            <aside className="w-full lg:w-72 shrink-0 rounded-3xl bg-[#07110d] text-zinc-100 border border-emerald-500/25 p-5 space-y-4 shadow-xl">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-white">Studio Assets</h3>
                  <p className="text-[11px] text-emerald-300/80">Peaceverse24 Dark Islamic</p>
                </div>
              </div>

              <p className="text-xs text-zinc-300 leading-relaxed">
                Search free Halal photos &amp; background videos (mosque, quran, nature, kaaba) from Pixabay for your videos.
              </p>

              {studioStockVideoUrl && (
                <div className="rounded-2xl overflow-hidden border border-emerald-400/40 bg-black/50">
                  <video
                    src={studioStockVideoUrl}
                    poster={studioStockVideoThumb || undefined}
                    controls
                    muted
                    loop
                    playsInline
                    className="w-full aspect-video object-cover"
                  />
                  <div className="px-3 py-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-bold text-emerald-300">✓ Background Video</span>
                    <button
                      type="button"
                      onClick={() => {
                        setStudioStockVideoUrl('');
                        setStudioStockVideoAuthor('');
                        setStudioStockVideoThumb('');
                        if (!studioVideoFile) setStudioVideoPreview('');
                      }}
                      className="text-zinc-400 hover:text-white font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              {studioStockThumbUrl && !studioStockVideoUrl && (
                <div className="rounded-2xl overflow-hidden border border-emerald-400/40 bg-black/50">
                  <img
                    src={studioStockThumbUrl}
                    alt="Selected Stock Thumbnail"
                    className="w-full aspect-video object-cover"
                  />
                  <div className="px-3 py-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-bold text-emerald-300">✓ Active Thumbnail</span>
                    <span className="text-zinc-400 truncate max-w-[110px]">
                      {studioStockThumbAuthor}
                    </span>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={studioUploading}
                onClick={() => setShowStockLibrary(true)}
                className="w-full h-11 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>Stock Library</span>
              </button>

              <div className="pt-2 border-t border-emerald-500/15 text-[11px] text-zinc-400 space-y-1">
                <p>• Photos &amp; Videos: islamic background, mosque, quran, nature, kaaba</p>
                <p>• Click &quot;Use&quot; to attach directly</p>
              </div>
            </aside>
          </div>
      )}

      {/* TAB 1: My Videos & Analytics (ONLY when hasChannel) */}
      {hasChannel && activeTab === 'videos' && (
        <div className="space-y-4">
          {showStudioAnalytics && (
            <div className="bg-white border border-zinc-200 rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#16A34A]" />
                  <h3 className="text-base font-extrabold text-zinc-950">Channel Analytics</h3>
                </div>
                <span className="text-[11px] font-bold text-zinc-500">All-time summary</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3.5 rounded-2xl bg-zinc-50 border border-zinc-200">
                  <div className="flex items-center gap-1.5 text-zinc-500 text-[11px] font-bold">
                    <Eye className="w-3.5 h-3.5" />
                    <span>Total Views</span>
                  </div>
                  <p className="text-lg font-extrabold text-zinc-950 mt-1">
                    {totalViews.toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-zinc-50 border border-zinc-200">
                  <div className="flex items-center gap-1.5 text-zinc-500 text-[11px] font-bold">
                    <Heart className="w-3.5 h-3.5 text-[#DC2626]" />
                    <span>Total Likes</span>
                  </div>
                  <p className="text-lg font-extrabold text-zinc-950 mt-1">
                    {myPosts
                      .reduce((sum, p) => sum + (p.reactions?.total || 0), 0)
                      .toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-zinc-50 border border-zinc-200">
                  <div className="flex items-center gap-1.5 text-zinc-500 text-[11px] font-bold">
                    <MessageCircle className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span>Comments</span>
                  </div>
                  <p className="text-lg font-extrabold text-zinc-950 mt-1">
                    {myPosts
                      .reduce((sum, p) => sum + (p.comments?.length || 0), 0)
                      .toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <div className="flex items-center gap-1.5 text-[#16A34A] text-[11px] font-bold">
                    <Coins className="w-3.5 h-3.5" />
                    <span>Creator Beans</span>
                  </div>
                  <p className="text-lg font-extrabold text-zinc-950 mt-1">
                    {(userProfile.beansBalance ?? userProfile.earnedCoins ?? 0).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          )}

          {myPosts.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-3">
              <Video className="w-8 h-8 text-zinc-400 mx-auto" />
              <p className="text-sm font-extrabold text-zinc-900">No uploaded videos yet</p>
              <p className="text-xs text-zinc-500">
                Use Upload Video above or the center + button at the bottom to publish a Video or Peace Short.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className="h-10 px-5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Video Now</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {myPosts.map((post) => (
                <div
                  key={post.id}
                  className="bg-white border border-zinc-200 hover:border-[#DC2626] rounded-2xl p-3 flex items-center gap-3 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onWatchVideo(post)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="w-28 aspect-video rounded-xl bg-zinc-900 overflow-hidden shrink-0 flex items-center justify-center relative">
                      {post.thumbnailUrl ? (
                        <img src={post.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Play className="w-5 h-5 text-white fill-white" />
                      )}
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-bold">
                        {post.duration || '01:00'}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-zinc-950 line-clamp-2">
                        {post.contentBangla}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-1">
                        {Math.max(0, post.viewsCount ?? 0).toLocaleString()} views · {post.reactions.total} likes
                      </p>
                    </div>
                  </button>
                  {onDeleteVideo && (
                    <button
                      type="button"
                      onClick={() => onDeleteVideo(post)}
                      className="h-9 px-3 rounded-xl bg-red-50 hover:bg-red-100 text-[#DC2626] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      aria-label="Delete video"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Coins & Beans (ONLY when hasChannel) */}
      {hasChannel && activeTab === 'wallet' && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-zinc-950">
                Creator Earnings &amp; Coins
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                1 Coin = ৳2 / $0.015 · Host keeps 60% as Beans · App receives 40%
              </p>
            </div>
            <Sparkles className="w-5 h-5 text-[#16A34A]" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200">
              <p className="text-xs font-bold text-zinc-500">Available Coins</p>
              <p className="text-2xl font-extrabold text-zinc-950 mt-1">
                {(userProfile.goldenCoins ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
              <p className="text-xs font-bold text-[#16A34A]">Withdrawable Beans (60%)</p>
              <p className="text-2xl font-extrabold text-zinc-950 mt-1">
                {(userProfile.beansBalance ?? userProfile.earnedCoins ?? 0).toLocaleString()}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenWallet}
            className="w-full h-11 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm cursor-pointer"
          >
            Open Buy Coins &amp; Withdraw (bKash / Nagad / Visa)
          </button>
        </div>
      )}

      {/* TAB 3: NID Verification 18+ for Live (ONLY when hasChannel) */}
      {hasChannel && activeTab === 'nid' && (
        <form
          onSubmit={handleSubmitNid}
          className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-zinc-950">
                NID Verification (18+ for Peace Live)
              </h3>
              <p className="text-xs text-zinc-500">
                Optional for creator verification badge &amp; Beans cashout. Solo &amp; 6-Seat Live work immediately without NID.
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                isVerified
                  ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                  : 'bg-zinc-100 text-zinc-600'
              }`}
            >
              {isVerified ? 'Verified 18+' : 'Unverified'}
            </span>
          </div>

          {nidError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{nidError}</span>
            </div>
          )}
          {nidSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#16A34A] text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{nidSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-zinc-700 mb-1">Full Legal Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-700 mb-1">NID / Passport Number</label>
              <input
                type="text"
                required
                value={nidNumber}
                onChange={(e) => setNidNumber(e.target.value)}
                placeholder="10–17 digit NID"
                className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1">Date of Birth (18+)</label>
            <input
              type="date"
              required
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="p-3 rounded-xl border border-dashed border-zinc-300 text-xs font-bold text-zinc-700 flex items-center justify-center gap-2 cursor-pointer hover:border-[#16A34A]">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setFrontFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <Upload className="w-4 h-4 text-[#16A34A]" />
              <span className="truncate">{frontFile ? frontFile.name : 'Upload NID Front'}</span>
            </label>
            <label className="p-3 rounded-xl border border-dashed border-zinc-300 text-xs font-bold text-zinc-700 flex items-center justify-center gap-2 cursor-pointer hover:border-[#16A34A]">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setBackFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <Upload className="w-4 h-4 text-[#16A34A]" />
              <span className="truncate">{backFile ? backFile.name : 'Upload NID Back'}</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={nidSaving}
            className="w-full h-11 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {nidSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isVerified ? 'Update 18+ Verification' : 'Verify 18+ NID Now'}</span>
          </button>
        </form>
      )}

      {/* TAB 4: Report & Block */}
      {activeTab === 'safety' && (
        <div className="space-y-4">
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-extrabold text-zinc-950">Blocked Channels</h3>
            {blockedCreatorIds.length === 0 ? (
              <p className="text-xs text-zinc-500">You have not blocked any channels.</p>
            ) : (
              <div className="space-y-2">
                {blockedCreatorIds.map((id) => (
                  <div
                    key={id}
                    className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-zinc-900">{id}</span>
                    <button
                      type="button"
                      onClick={() => onUnblockCreator(id)}
                      className="px-3 py-1 rounded-full bg-[#16A34A] text-white font-bold cursor-pointer"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!safetyReportText.trim()) return;
              await submitContentReportToFirestore({
                reporterId: userProfile.id || 'guest-user',
                targetType: 'channel',
                targetId: 'platform-safety',
                reason: 'User safety / Halal feedback',
                details: safetyReportText.trim(),
              });
              setSafetyReportText('');
              setSafetyReportSent(true);
              setTimeout(() => setSafetyReportSent(false), 3000);
            }}
            className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3"
          >
            <h3 className="text-base font-extrabold text-zinc-950">Report Content or Issue</h3>
            <textarea
              rows={3}
              value={safetyReportText}
              onChange={(e) => setSafetyReportText(e.target.value)}
              placeholder="Describe any non-Halal video, live room, or user..."
              className="w-full rounded-xl border border-zinc-200 p-3 text-xs focus:outline-none focus:border-[#DC2626]"
            />
            {safetyReportSent && (
              <p className="text-xs font-bold text-[#16A34A]">
                Report submitted to Peaceverse24 Halal Safety Team.
              </p>
            )}
            <button
              type="submit"
              className="h-10 px-5 rounded-xl bg-[#DC2626] text-white text-xs font-extrabold cursor-pointer"
            >
              Submit Report
            </button>
          </form>
        </div>
      )}

      {/* TAB 5: Settings */}
      {activeTab === 'settings' && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-extrabold text-zinc-950">App Language</p>
              <p className="text-xs text-zinc-500">Bangladesh + International</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  currentLang === 'en' ? 'bg-zinc-950 text-white' : 'bg-zinc-100 text-zinc-700'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('bn')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  currentLang === 'bn' ? 'bg-[#16A34A] text-white' : 'bg-zinc-100 text-zinc-700'
                }`}
              >
                বাংলা
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  notificationsOn
                    ? 'bg-[#16A34A] text-white'
                    : 'bg-zinc-200 text-zinc-600'
                }`}
              >
                {notificationsOn ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
              </div>
              <div>
                <p className="text-sm font-extrabold text-zinc-950">Notifications ON/OFF</p>
                <p className="text-xs text-zinc-600">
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
                } finally {
                  setNotifToggleBusy(false);
                }
              }}
              className={`h-9 px-3.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors disabled:opacity-60 ${
                notificationsOn
                  ? 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                  : 'bg-zinc-300 hover:bg-zinc-400 text-zinc-900'
              }`}
            >
              {notificationsOn ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              <span>{notificationsOn ? 'Notifications ON' : 'Notifications OFF'}</span>
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0E5A3D]/5 border border-[#0E5A3D]/25 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#0E5A3D] text-[#D4AF37] flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-zinc-950">Parent Dashboard</p>
                <p className="text-xs text-zinc-600">
                  AI Quran Teacher · Today minutes, Surahs, weak words &amp; 9 PM report
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowParentDashboard(true)}
              className="h-9 px-3.5 rounded-full bg-[#0E5A3D] hover:bg-[#09432D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span>Open</span>
            </button>
          </div>

          {!isAppInstalled && onInstallApp && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-extrabold text-zinc-950">Peaceverse24 App</p>
                <p className="text-xs text-zinc-600">
                  ফোনে বা ডেস্কটপে ১ ক্লিকে অ্যাপ হিসেবে ইন্সটল করুন
                </p>
              </div>
              <button
                type="button"
                onClick={onInstallApp}
                className="h-9 px-3.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>অ্যাপ ইন্সটল</span>
              </button>
            </div>
          )}

          {onOpenLegalTab && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-200">
              <button
                type="button"
                onClick={() => onOpenLegalTab('guidelines')}
                className="h-9 px-3.5 rounded-xl bg-zinc-100 text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Halal Guidelines</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLegalTab('privacy')}
                className="h-9 px-3.5 rounded-xl bg-zinc-100 text-xs font-bold text-zinc-800 cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onOpenLegalTab('terms')}
                className="h-9 px-3.5 rounded-xl bg-zinc-100 text-xs font-bold text-zinc-800 cursor-pointer"
              >
                Terms
              </button>
            </div>
          )}



          {isAuthenticated ? (
            <button
              type="button"
              onClick={onLogout}
              className="w-full h-10 rounded-xl bg-red-50 hover:bg-red-100 text-[#DC2626] text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          ) : (
            !hasChannel && (
              <button
                type="button"
                onClick={() => {
                  if (onOpenCreateChannel) onOpenCreateChannel();
                  else setIsEditingChannel(true);
                }}
                className="w-full h-10 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Tv className="w-4 h-4" />
                <span>Create Channel</span>
              </button>
            )
          )}
        </div>
      )}

      <YtStockLibraryPanel
        isOpen={showStockLibrary}
        selectedImageUrl={studioStockThumbUrl}
        selectedVideoUrl={studioStockVideoUrl}
        onClose={() => setShowStockLibrary(false)}
        onSelectImage={(img) => {
          setStudioThumbFile(null);
          setStudioThumbPreview('');
          setStudioStockThumbUrl(img.url);
          setStudioStockThumbAuthor(img.author);
        }}
        onSelectVideo={(vid) => {
          if (studioVideoPreview && studioVideoPreview.startsWith('blob:')) {
            URL.revokeObjectURL(studioVideoPreview);
          }
          setStudioVideoFile(null);
          setStudioMediaKind('video');
          setStudioStockVideoUrl(vid.url);
          setStudioStockVideoAuthor(vid.author);
          setStudioStockVideoThumb(vid.thumbnailUrl || '');
          setStudioVideoPreview(vid.url);
          setStudioVideoDuration(vid.durationSeconds || 15);
          if (!studioThumbFile && !studioStockThumbUrl && vid.thumbnailUrl) {
            setStudioStockThumbUrl(vid.thumbnailUrl);
            setStudioStockThumbAuthor(vid.author);
          }
          if (!studioTitle.trim() && vid.tags) {
            setStudioTitle(vid.tags.slice(0, 90));
          }
          setStudioUploadErr(null);
          setStudioUploadOk('Pixabay থেকে ব্যাকগ্রাউন্ড ভিডিও যুক্ত হয়েছে।');
        }}
      />

      <YtJamendoMusicModal
        isOpen={showMusicPicker}
        selectedTrack={studioMusic}
        volume={studioMusicVolume}
        onVolumeChange={setStudioMusicVolume}
        onClose={() => setShowMusicPicker(false)}
        onSelectTrack={(track) => {
          stopStudioMusicPreview();
          setStudioMusic({ ...track, volume: studioMusicVolume });
        }}
      />

      <QuranParentDashboardModal
        isOpen={showParentDashboard}
        onClose={() => setShowParentDashboard(false)}
      />
    </div>
  );
};
