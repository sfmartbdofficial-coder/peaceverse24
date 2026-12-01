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
  Heart,
  MessageCircle,
  LayoutDashboard,
} from 'lucide-react';
import { BackgroundMusicTrack, PostItem, UserProfile, NidVerificationData } from '../../types';
import { uploadMediaFile } from '../../lib/mediaStorage';
import { submitContentReportToFirestore } from '../../lib/firebase';
import { useLanguage } from '../../context/LanguageContext';
import { sanitizeInput } from '../../utils/security';
import { YtStockLibraryPanel } from './YtStockLibraryPanel';
import { YtJamendoMusicModal } from './YtJamendoMusicModal';

export type StudioTab = 'upload' | 'videos' | 'wallet' | 'nid' | 'safety' | 'settings';

interface YtStudioProfileViewProps {
  userProfile: UserProfile;
  isAuthenticated?: boolean;
  myPosts: PostItem[];
  initialTab?: StudioTab;
  blockedCreatorIds: string[];
  onBack: () => void;
  onWatchVideo: (post: PostItem) => void;
  onOpenWallet: () => void;
  onOpenAuth?: () => void;
  onContinueWithGoogle?: () => void;
  onOpenCreateChannel?: () => void;
  onUpdateChannel?: (updated: UserProfile) => Promise<void> | void;
  onSaveNidVerification: (nid: NidVerificationData) => Promise<void> | void;
  onUnblockCreator: (creatorId: string) => void;
  onOpenLegalTab?: (tab: 'privacy' | 'terms' | 'guidelines') => void;
  onDeleteVideo?: (post: PostItem) => void;
  onPostCreated?: (post: PostItem) => Promise<void> | void;
  onGoLive?: () => void;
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
  initialTab = 'videos',
  blockedCreatorIds,
  onBack,
  onWatchVideo,
  onOpenWallet,
  onOpenAuth,
  onContinueWithGoogle,
  onOpenCreateChannel,
  onUpdateChannel,
  onSaveNidVerification,
  onUnblockCreator,
  onOpenLegalTab,
  onDeleteVideo,
  onPostCreated,
  onGoLive,
  onInstallApp,
  isAppInstalled = false,
  onLogout,
}) => {
  const { currentLang, setLanguage } = useLanguage();
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [showStudioAnalytics, setShowStudioAnalytics] = useState(false);

  // Edit Channel state (YouTube-style: ONLY Email ID + Your Channel, NO Pages)
  const buildSlugHandle = (raw?: string, fallbackName?: string) => {
    const base = (raw || fallbackName || 'channel')
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 24);
    return base || 'peacechannel';
  };
  const [isEditingChannel, setIsEditingChannel] = useState(false);
  const [channelName, setChannelName] = useState(userProfile.name || '');
  const [channelHandle, setChannelHandle] = useState(
    buildSlugHandle(userProfile.username, userProfile.name)
  );
  const [channelBio, setChannelBio] = useState(userProfile.bio || '');
  const [channelAvatar, setChannelAvatar] = useState(userProfile.avatar || '');
  const [channelAvatarFile, setChannelAvatarFile] = useState<File | null>(null);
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

  const isVerified = userProfile.nidVerification?.status === 'verified';
  const hasChannel = isAuthenticated && Boolean(userProfile.isCreator);
  const totalViews = myPosts.reduce((sum, p) => sum + (p.viewsCount || 1), 0);

  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  React.useEffect(() => {
    setChannelName(userProfile.name || '');
    setChannelHandle(buildSlugHandle(userProfile.username, userProfile.name));
    setChannelBio(userProfile.bio || '');
    setChannelAvatar(userProfile.avatar || '');
  }, [userProfile.name, userProfile.username, userProfile.bio, userProfile.avatar]);

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onOpenAuth?.();
      return;
    }
    const cleanName = channelName.trim();
    if (cleanName.length < 2) {
      setChannelMsg({ type: 'err', text: 'Channel name must be at least 2 characters.' });
      return;
    }
    setChannelSaving(true);
    setChannelMsg(null);
    try {
      let nextAvatar = channelAvatar || userProfile.avatar;
      if (channelAvatarFile) {
        nextAvatar = await uploadMediaFile(channelAvatarFile, {
          mimeType: channelAvatarFile.type || 'image/jpeg',
          fileName: `channel-avatar-${Date.now()}`,
        });
      }
      const cleanHandle = buildSlugHandle(channelHandle, cleanName);
      const updatedProfile: UserProfile = {
        ...userProfile,
        name: cleanName,
        username: cleanHandle,
        bio: channelBio.trim(),
        avatar: nextAvatar,
      };
      await onUpdateChannel?.(updatedProfile);
      setChannelAvatarFile(null);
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
      setStudioVideoDuration(0);
      setStudioVideoPreview(URL.createObjectURL(file));
      if (!studioTitle.trim()) {
        setStudioTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 90));
      }
      return;
    }

    const dur = await readStudioVideoDuration(file);
    if (uploadKind === 'short' && dur > 0 && dur < 15) {
      setStudioUploadErr(`Peace Shorts must be 15s - 3m (detected ${Math.round(dur)}s).`);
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
      if (!isAuthenticated) onOpenAuth?.();
      else onOpenCreateChannel?.();
      return;
    }
    if (!studioVideoFile) {
      setStudioUploadErr('Please select a video or photo file to upload.');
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
      const uploadedVideoUrl = await uploadMediaFile(studioVideoFile, {
        mimeType: studioVideoFile.type || 'video/mp4',
        fileName: cleanTitle,
        onProgress: (pct: number) =>
          setStudioProgress(Math.min(90, Math.max(6, Math.round(pct * 0.9)))),
      });

      let uploadedThumbUrl: string | undefined = studioStockThumbUrl || undefined;
      if (studioThumbFile) {
        uploadedThumbUrl = await uploadMediaFile(studioThumbFile, {
          mimeType: studioThumbFile.type || 'image/jpeg',
          fileName: `${cleanTitle}-thumb`,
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

      const newPost: PostItem = {
        id: `pv-vid-${Date.now()}`,
        authorId: userProfile.id,
        author: {
          name: userProfile.name,
          avatar: userProfile.avatar,
          verified: userProfile.verified ?? true,
          subtitle: `${studioCategory} · Peaceverse24`,
        },
        timeAgo: 'Just now',
        isPublic: true,
        privacy: 'public',
        status: 'approved',
        contentBangla: cleanTitle,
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
        viewsCount: 1,
        channelSubscribers: 120,
        reactions: { total: 0, likeCount: 0, loveCount: 0, subhanallahCount: 0, mashaallahCount: 0 },
        comments: [],
        sharesCount: 0,
        createdAtMillis: Date.now(),
      };

      await onPostCreated?.(newPost);
      setStudioProgress(100);
      stopStudioMusicPreview();
      setStudioTitle('');
      setStudioVideoFile(null);
      setStudioMediaKind('video');
      setStudioVideoPreview('');
      setStudioThumbFile(null);
      setStudioThumbPreview('');
      setStudioStockThumbUrl('');
      setStudioStockThumbAuthor('');
      setStudioMusic(null);
      setStudioMusicVolume(70);
      setStudioUploadOk('আপনার ভিডিও/ফটো সফলভাবে আপলোড হয়েছে!');
      setActiveTab('videos');
    } catch (err: any) {
      setStudioUploadErr(err?.message || 'Upload failed. Please try again.');
    } finally {
      setStudioUploading(false);
    }
  };

  const resolvedHandle = buildSlugHandle(userProfile.username, userProfile.name);
  const activeStudioThumbPreview = studioThumbPreview || studioStockThumbUrl;

  return (
    <div className="max-w-4xl mx-auto pb-24 px-3 sm:px-5 pt-4 space-y-5">
      {/* Guest Sign-in Banner */}
      {!isAuthenticated && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-extrabold text-zinc-950">
              Continue with Google (Gmail) to Create Your Channel
            </p>
            <p className="text-xs text-zinc-600 mt-0.5">
              1-tap Gmail account creation using the Gmail already in your phone — or sign in with Email below.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {onContinueWithGoogle && (
              <button
                type="button"
                onClick={onContinueWithGoogle}
                className="h-10 px-4 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Continue with Google (Gmail)</span>
              </button>
            )}
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="h-10 px-4 rounded-full bg-white border border-zinc-300 hover:bg-zinc-50 text-zinc-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Optional Email</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Create Channel Callout for Newly Signed-in Google Users */}
      {isAuthenticated && !userProfile.isCreator && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-extrabold text-zinc-950">
              Your Google account is connected!
            </p>
            <p className="text-xs text-zinc-600 mt-0.5">
              Create your Peaceverse24 Channel to start uploading Videos and Peace Shorts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onOpenCreateChannel) onOpenCreateChannel();
              else setIsEditingChannel(true);
            }}
            className="h-10 px-5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <span>Create Channel</span>
          </button>
        </div>
      )}

      {/* Studio Channel Header */}
      <div className="bg-white border border-zinc-200 rounded-3xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="h-9 px-3 rounded-full bg-zinc-100 hover:bg-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 text-zinc-800 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Feed</span>
          </button>
          <span className="text-xs font-extrabold text-[#16A34A] uppercase tracking-wider">
            {hasChannel ? 'Creator Studio · Your Channel' : 'Your Channel'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={userProfile.avatar}
              alt={userProfile.name}
              className="w-16 h-16 rounded-full object-cover border-2 border-[#16A34A] shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-extrabold text-zinc-950 truncate">{userProfile.name}</h1>
                <span className="text-xs font-bold text-zinc-500">@{resolvedHandle}</span>
                {isVerified && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#16A34A]">
                    <ShieldCheck className="w-4 h-4" />
                    18+ Live
                  </span>
                )}
              </div>

              {/* Email ID Display */}
              <div className="flex items-center gap-1.5 text-xs text-zinc-600 mt-0.5 truncate">
                <Mail className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                <span className="truncate font-semibold">
                  {userProfile.email || (isAuthenticated ? 'Email linked' : 'Guest mode (Not signed in)')}
                </span>
              </div>

              <p className="text-xs text-zinc-500 mt-0.5">
                {myPosts.length} videos · {totalViews.toLocaleString()} views
              </p>
              {userProfile.bio && (
                <p className="text-xs text-zinc-700 mt-1 line-clamp-2">{userProfile.bio}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowStudioAnalytics(false);
                setActiveTab('upload');
              }}
              className="h-10 px-4 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Create Video</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  onOpenAuth?.();
                  return;
                }
                setIsEditingChannel((v) => !v);
                setChannelMsg(null);
              }}
              className="h-10 px-4 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{isEditingChannel ? 'Cancel' : 'Edit Channel'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenWallet}
              className="h-10 px-4 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold cursor-pointer"
            >
              Buy / Withdraw
            </button>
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

        {/* Inline Edit Channel Form */}
        {isEditingChannel && (
          <form
            onSubmit={handleSaveChannel}
            className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3"
          >
            <div className="flex items-center gap-3">
              <div className="relative w-14 h-14 rounded-full overflow-hidden border-2 border-[#16A34A] shrink-0">
                <img
                  src={
                    channelAvatarFile
                      ? URL.createObjectURL(channelAvatarFile)
                      : channelAvatar || userProfile.avatar
                  }
                  alt="Channel photo"
                  className="w-full h-full object-cover"
                />
              </div>
              <label className="h-9 px-3.5 rounded-full bg-white border border-zinc-300 hover:border-[#16A34A] text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>{channelAvatarFile ? channelAvatarFile.name : 'Change Channel Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setChannelAvatarFile(e.target.files?.[0] || null)}
                />
              </label>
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
                <label className="block text-xs font-bold text-zinc-700 mb-1">Channel @Handle</label>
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

            <div>
              <label className="block text-xs font-bold text-zinc-700 mb-1">
                Linked Email ID (Account Login)
              </label>
              <input
                type="email"
                readOnly
                value={userProfile.email || ''}
                className="w-full h-10 px-3 rounded-xl bg-zinc-100 border border-zinc-200 text-xs font-semibold text-zinc-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-700 mb-1">
                Channel Description
              </label>
              <textarea
                rows={2}
                value={channelBio}
                onChange={(e) => setChannelBio(e.target.value)}
                placeholder="Tell viewers what peaceful & halal videos you share..."
                className="w-full p-3 rounded-xl bg-white border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A]"
              />
            </div>

            <button
              type="submit"
              disabled={channelSaving}
              className="h-10 px-5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {channelSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Save Channel</span>
            </button>
          </form>
        )}

        {/* Studio Quick Metrics */}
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
      </div>

      {/* Top Profile Tabs: Creator Studio (Full YouTube Studio Hub) | Report & Block | Settings */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            {
              id: 'videos' as StudioTab,
              label: 'Creator Studio',
              icon: LayoutDashboard,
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

      {/* ALL YOUTUBE STUDIO OPTIONS GRID (Shown whenever Creator Studio is selected) */}
      {activeTab !== 'safety' && activeTab !== 'settings' && (
        <div className="bg-white border border-zinc-200 rounded-3xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
                <LayoutDashboard className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-zinc-950">
                  Peaceverse24 Creator Studio
                </h2>
                <p className="text-[11px] text-zinc-500">
                  All YouTube Studio tools in one place · Upload, Content, Analytics, Earn &amp; Live
                </p>
              </div>
            </div>
            {!hasChannel && (
              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) onOpenAuth?.();
                  else onOpenCreateChannel?.();
                }}
                className="h-9 px-4 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold cursor-pointer"
              >
                {isAuthenticated ? 'Create Channel' : 'Sign In / Create Channel'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowStudioAnalytics(false);
                setActiveTab('upload');
              }}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                activeTab === 'upload'
                  ? 'bg-red-50 border-[#DC2626] ring-1 ring-[#DC2626]'
                  : 'bg-zinc-50 border-zinc-200 hover:border-zinc-300'
              }`}
            >
              <Upload className="w-4 h-4 text-[#DC2626] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Upload Video</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Video &amp; Shorts</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowStudioAnalytics(false);
                setActiveTab('videos');
              }}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                activeTab === 'videos' && !showStudioAnalytics
                  ? 'bg-zinc-950 text-white border-zinc-950'
                  : 'bg-zinc-50 border-zinc-200 hover:border-zinc-300 text-zinc-950'
              }`}
            >
              <Video
                className={`w-4 h-4 mb-1.5 ${
                  activeTab === 'videos' && !showStudioAnalytics ? 'text-white' : 'text-zinc-800'
                }`}
              />
              <p className="text-xs font-extrabold">Content</p>
              <p
                className={`text-[10px] mt-0.5 ${
                  activeTab === 'videos' && !showStudioAnalytics ? 'text-zinc-300' : 'text-zinc-500'
                }`}
              >
                My Videos ({myPosts.length})
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('videos');
                setShowStudioAnalytics(true);
              }}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                activeTab === 'videos' && showStudioAnalytics
                  ? 'bg-emerald-50 border-[#16A34A] ring-1 ring-[#16A34A]'
                  : 'bg-zinc-50 border-zinc-200 hover:border-zinc-300'
              }`}
            >
              <BarChart3 className="w-4 h-4 text-[#16A34A] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Analytics</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">{totalViews.toLocaleString()} Views</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowStudioAnalytics(false);
                setActiveTab('wallet');
              }}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                activeTab === 'wallet'
                  ? 'bg-emerald-50 border-[#16A34A] ring-1 ring-[#16A34A]'
                  : 'bg-zinc-50 border-zinc-200 hover:border-zinc-300'
              }`}
            >
              <Coins className="w-4 h-4 text-[#16A34A] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Monetization</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Coins &amp; 60% Beans</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowStudioAnalytics(false);
                setActiveTab('upload');
                setShowStockLibrary(true);
              }}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-[#16A34A] text-left transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#16A34A] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Stock Library</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Halal Thumbnails</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowStudioAnalytics(false);
                setActiveTab('upload');
                setShowMusicPicker(true);
              }}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-[#16A34A] text-left transition-all cursor-pointer"
            >
              <Music className="w-4 h-4 text-[#16A34A] mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Audio / Music</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Jamendo Library</p>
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
              onClick={() => {
                if (!isAuthenticated) {
                  onOpenAuth?.();
                  return;
                }
                setIsEditingChannel(true);
                setChannelMsg(null);
              }}
              className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50 hover:border-zinc-400 text-left transition-all cursor-pointer"
            >
              <Pencil className="w-4 h-4 text-zinc-700 mb-1.5" />
              <p className="text-xs font-extrabold text-zinc-950">Customization</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Channel &amp; Bio</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowStudioAnalytics(false);
                setActiveTab('nid');
              }}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer col-span-2 sm:col-span-4 flex items-center justify-between ${
                activeTab === 'nid'
                  ? 'bg-emerald-50 border-[#16A34A] ring-1 ring-[#16A34A]'
                  : 'bg-zinc-50 border-zinc-200 hover:border-zinc-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
                <div>
                  <p className="text-xs font-extrabold text-zinc-950">
                    Creator Verification (18+ NID Badge)
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    Optional verification for creator payout &amp; verified badge
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-[#16A34A]">
                {isVerified ? 'Verified' : 'Open'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 0: Creator Studio > Upload / Create Video (with Right Sidebar Stock Library) */}
      {activeTab === 'upload' && (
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
                {studioVideoFile ? (
                  <div className="space-y-2">
                    {studioMediaKind === 'image' ? (
                      <img
                        src={studioVideoPreview}
                        alt="Selected photo preview"
                        className="w-full max-h-52 rounded-xl object-contain bg-zinc-950 mx-auto"
                      />
                    ) : (
                      <video
                        src={studioVideoPreview}
                        controls
                        className="w-full max-h-52 rounded-xl bg-black mx-auto"
                      />
                    )}
                    <p className="text-xs font-bold text-[#16A34A] flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      <span className="truncate max-w-[260px]">{studioVideoFile.name}</span>
                      {studioMediaKind === 'video' && studioVideoDuration > 0 && (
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                Search free Halal backgrounds, mosques, Quran visuals &amp; nature thumbnails for your video creation.
              </p>

              {studioStockThumbUrl && (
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
                <p>• Search: islamic background, mosque, quran, nature</p>
                <p>• Click &quot;Use&quot; to apply directly as thumbnail</p>
              </div>
            </aside>
          </div>
      )}

      {/* TAB 1: My Videos & Analytics */}
      {activeTab === 'videos' && (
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
                        {(post.viewsCount || 1).toLocaleString()} views · {post.reactions.total} likes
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

      {/* TAB 2: Coins & Beans */}
      {activeTab === 'wallet' && (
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

      {/* TAB 3: NID Verification 18+ for Live */}
      {activeTab === 'nid' && (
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
            onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="w-full h-10 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In / Create Channel</span>
              </button>
            )
          )}
        </div>
      )}

      <YtStockLibraryPanel
        isOpen={showStockLibrary}
        selectedImageUrl={studioStockThumbUrl}
        onClose={() => setShowStockLibrary(false)}
        onSelectImage={(img) => {
          setStudioThumbFile(null);
          setStudioThumbPreview('');
          setStudioStockThumbUrl(img.url);
          setStudioStockThumbAuthor(img.author);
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
    </div>
  );
};
