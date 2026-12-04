import React, { useState } from 'react';
import {
  X,
  Video,
  Film,
  Radio,
  Upload,
  Image as ImageIcon,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Sparkles,
  Music,
  Play,
  Pause,
  Volume2,
  ShieldCheck,
  Users,
  TrendingUp,
} from 'lucide-react';
import { BackgroundMusicTrack, PeaceLiveType, PostItem, UserProfile } from '../../types';
import { uploadMediaFile } from '../../lib/mediaStorage';
import { sanitizeInput } from '../../utils/security';
import { normalizeChannelHandle } from '../../utils/channelHandle';
import { YtStockLibraryPanel } from './YtStockLibraryPanel';
import { YtJamendoMusicModal } from './YtJamendoMusicModal';

interface YtUploadModalProps {
  isOpen: boolean;
  initialMode?: 'choose' | 'video' | 'short';
  userProfile: UserProfile;
  onClose: () => void;
  onPostCreated: (post: PostItem) => Promise<void> | void;
  onSelectGoLive: (mode?: PeaceLiveType) => void;
  onOpenBoost?: () => void;
}

const CATEGORY_MAP: Record<string, PostItem['category']> = {
  Quran: 'Quran',
  Lectures: 'Lecture',
  Nasheed: 'Nasheed',
  Kids: 'Community',
  Hadith: 'Hadith',
  Bangla: 'Community',
};

const CATEGORIES = ['Quran', 'Lectures', 'Nasheed', 'Kids', 'Hadith', 'Bangla'];

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

async function readVideoDuration(file: File): Promise<number> {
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

export const YtUploadModal: React.FC<YtUploadModalProps> = ({
  isOpen,
  initialMode = 'choose',
  userProfile,
  onClose,
  onPostCreated,
  onSelectGoLive,
  onOpenBoost,
}) => {
  const [step, setStep] = useState<'choose' | 'video' | 'short'>(initialMode);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private' | 'draft'>(
    userProfile.defaultVideoPrivacy === 'private' ? 'private' : 'public'
  );
  const [hashtagsText, setHashtagsText] = useState('#Peaceverse24 #Halal');
  const [category, setCategory] = useState('Lectures');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [mediaKind, setMediaKind] = useState<'video' | 'image'>('video');
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string>('');
  const [videoDurationSec, setVideoDurationSec] = useState<number>(0);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState<string>('');
  const [stockThumbUrl, setStockThumbUrl] = useState<string>('');
  const [stockThumbMeta, setStockThumbMeta] = useState<{ author: string; tags: string } | null>(null);
  const [stockVideoUrl, setStockVideoUrl] = useState<string>('');
  const [stockVideoMeta, setStockVideoMeta] = useState<{ author: string; tags: string; thumbnailUrl?: string } | null>(null);
  const [showStockLibrary, setShowStockLibrary] = useState(false);
  const [showMusicPicker, setShowMusicPicker] = useState(false);
  const [selectedMusic, setSelectedMusic] = useState<BackgroundMusicTrack | null>(null);
  const [musicVolume, setMusicVolume] = useState<number>(70);
  const [isMusicPreviewPlaying, setIsMusicPreviewPlaying] = useState(false);
  const musicAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const stopMusicPreview = React.useCallback(() => {
    if (musicAudioRef.current) {
      musicAudioRef.current.pause();
      musicAudioRef.current.currentTime = 0;
    }
    setIsMusicPreviewPlaying(false);
  }, []);

  React.useEffect(() => {
    if (isOpen) {
      setStep(initialMode);
      setErrorMsg(null);
      setInfoMsg(null);
    } else {
      stopMusicPreview();
    }
    return () => {
      stopMusicPreview();
    };
  }, [isOpen, initialMode, stopMusicPreview]);

  React.useEffect(() => {
    if (musicAudioRef.current) {
      musicAudioRef.current.volume = Math.max(0, Math.min(1, musicVolume / 100));
    }
  }, [musicVolume]);

  if (!isOpen) return null;

  const isShortMode = step === 'short';

  const handleVideoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setInfoMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) {
      setErrorMsg('Please select a valid Video (MP4, MOV, WebM) or Photo (JPG, PNG, WebP).');
      return;
    }

    if (isImage) {
      if (videoPreviewUrl && videoPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(videoPreviewUrl);
      setMediaKind('image');
      setVideoFile(file);
      setStockVideoUrl('');
      setStockVideoMeta(null);
      setVideoDurationSec(0);
      setVideoPreviewUrl(URL.createObjectURL(file));
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 90));
      }
      return;
    }

    const dur = await readVideoDuration(file);
    if (dur > 0 && dur <= 180) {
      if (!isShortMode) {
        setStep('short');
        setInfoMsg(
          `ভিডিওটি ${formatSeconds(dur)} (1s–3m) — স্বয়ংক্রিয়ভাবে ফুল-স্ক্রিন Peace Short হিসেবে সেট করা হয়েছে।`
        );
      }
    } else if (dur > 180 && isShortMode) {
      setStep('video');
      setInfoMsg(
        `ভিডিওটি ${formatSeconds(dur)} (3m+) — স্বয়ংক্রিয়ভাবে Long Video হিসেবে সেট করা হয়েছে।`
      );
    }
    if (videoPreviewUrl && videoPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(videoPreviewUrl);
    setMediaKind('video');
    setVideoFile(file);
    setStockVideoUrl('');
    setStockVideoMeta(null);
    setVideoDurationSec(dur);
    setVideoPreviewUrl(URL.createObjectURL(file));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 90));
    }
  };

  const handleThumbPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    if (thumbPreviewUrl && thumbPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(thumbPreviewUrl);
    }
    setThumbFile(file);
    setStockThumbUrl('');
    setStockThumbMeta(null);
    setThumbPreviewUrl(URL.createObjectURL(file));
  };

  const handleToggleMusicPreview = () => {
    if (!selectedMusic?.audioUrl || !musicAudioRef.current) return;
    if (isMusicPreviewPlaying) {
      musicAudioRef.current.pause();
      setIsMusicPreviewPlaying(false);
    } else {
      musicAudioRef.current.volume = Math.max(0, Math.min(1, musicVolume / 100));
      musicAudioRef.current
        .play()
        .then(() => setIsMusicPreviewPlaying(true))
        .catch(() => setIsMusicPreviewPlaying(false));
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!videoFile && !stockVideoUrl) {
      setErrorMsg('Please select a video/photo or pick a Stock Library video.');
      return;
    }
    const cleanTitle = sanitizeInput(title.trim(), 140);
    if (!cleanTitle) {
      setErrorMsg('Please enter a title.');
      return;
    }

    setUploading(true);
    setProgress(5);
    const activeCreatorId =
      userProfile.id || userProfile.channelHandle || userProfile.channelName || userProfile.name;
    try {
      const uploadedVideoUrl = videoFile
        ? await uploadMediaFile(videoFile, {
            mimeType: videoFile.type || 'video/mp4',
            fileName: cleanTitle,
            creatorId: activeCreatorId,
            onProgress: (pct: number) =>
              setProgress(Math.min(90, Math.max(5, Math.round(pct * 0.9)))),
          })
        : stockVideoUrl;

      let uploadedThumbUrl: string | undefined =
        stockThumbUrl || stockVideoMeta?.thumbnailUrl || undefined;
      if (thumbFile) {
        uploadedThumbUrl = await uploadMediaFile(thumbFile, {
          mimeType: thumbFile.type || 'image/jpeg',
          fileName: `${cleanTitle}-thumb`,
          creatorId: activeCreatorId,
        });
      }

      setProgress(96);
      const tags = hashtagsText
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`))
        .slice(0, 8);

      const finalIsShort =
        stockVideoUrl
          ? isShortMode
          : mediaKind === 'video'
          ? videoDurationSec > 0
            ? videoDurationSec <= 180
            : isShortMode
          : isShortMode;
      const attachedMusic: BackgroundMusicTrack | undefined = selectedMusic
        ? { ...selectedMusic, volume: musicVolume, copyrightSafe: true, source: 'Jamendo Music' }
        : undefined;

      const isDraft = visibility === 'draft';
      const postPrivacy: 'public' | 'private' = visibility === 'private' ? 'private' : 'public';

      const newPost: PostItem = {
        id: `pv-vid-${Date.now()}`,
        authorId: userProfile.id,
        author: {
          name: userProfile.channelName || userProfile.name,
          avatar: userProfile.channelAvatar || userProfile.avatar,
          verified: userProfile.verified ?? true,
          subtitle: `${category} · Peaceverse24`,
        },
        timeAgo: isDraft ? 'Draft' : 'Just now',
        isPublic: !isDraft && postPrivacy === 'public',
        privacy: postPrivacy,
        status: isDraft ? 'draft' : 'approved',
        contentBangla: cleanTitle,
        description: description.trim() ? sanitizeInput(description.trim(), 600) : undefined,
        mediaType: mediaKind,
        mediaUrl: uploadedVideoUrl,
        thumbnailUrl: uploadedThumbUrl || (mediaKind === 'image' ? uploadedVideoUrl : undefined),
        musicTitle: attachedMusic?.title,
        backgroundMusic: attachedMusic,
        duration:
          mediaKind === 'image'
            ? attachedMusic?.duration || '0:30'
            : videoDurationSec > 0
            ? formatSeconds(videoDurationSec)
            : finalIsShort
            ? '0:45'
            : '03:30',
        durationSeconds:
          mediaKind === 'image'
            ? attachedMusic?.durationSeconds || 30
            : videoDurationSec > 0
            ? Math.round(videoDurationSec)
            : finalIsShort
            ? 45
            : 210,
        videoKind: finalIsShort ? 'reel' : mediaKind === 'video' ? 'long' : undefined,
        isShort: finalIsShort,
        category: CATEGORY_MAP[category] || 'Community',
        hashtags: tags,
        viewsCount: 0,
        reactions: { total: 0, likeCount: 0, loveCount: 0, subhanallahCount: 0, mashaallahCount: 0 },
        comments: [],
        sharesCount: 0,
        createdAtMillis: Date.now(),
      };

      await onPostCreated(newPost);
      setProgress(100);
      stopMusicPreview();
      setTitle('');
      setDescription('');
      setVisibility(userProfile.defaultVideoPrivacy === 'private' ? 'private' : 'public');
      setVideoFile(null);
      setStockVideoUrl('');
      setStockVideoMeta(null);
      setMediaKind('video');
      setVideoPreviewUrl('');
      setThumbFile(null);
      setStockThumbUrl('');
      setStockThumbMeta(null);
      setThumbPreviewUrl('');
      setSelectedMusic(null);
      setMusicVolume(70);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Upload failed. Please check your connection and try again.');
    } finally {
      setUploading(false);
    }
  };

  const activeThumbPreview = thumbPreviewUrl || stockThumbUrl;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className={`w-full ${
          step === 'choose' ? 'max-w-lg' : 'max-w-3xl'
        } bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[92vh] transition-all`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {step !== 'choose' && (
              <button
                type="button"
                onClick={() => {
                  if (!uploading) setStep('choose');
                }}
                className="w-8 h-8 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-700 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h3 className="text-base font-extrabold text-zinc-950">
              {step === 'choose'
                ? 'Create on Peaceverse24'
                : isShortMode
                ? 'Upload Peace Short (1s - 3m)'
                : 'Upload Peace Video (3m+)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!uploading) onClose();
            }}
            className="w-9 h-9 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step 1: Easy Chooser (Upload Video / Peace Short / Go Live) */}
        {step === 'choose' ? (
          <div className="p-5 space-y-3">
            <button
              type="button"
              onClick={() => setStep('video')}
              className="w-full p-4 rounded-2xl border border-zinc-200 hover:border-[#DC2626] hover:bg-red-50/40 flex items-center gap-4 text-left transition-all cursor-pointer"
            >
              <span className="w-12 h-12 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
                <Video className="w-6 h-6" />
              </span>
              <div>
                <p className="text-sm font-extrabold text-zinc-950">Upload Video or Photo</p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  ভিডিও বা ছবি আপলোড করুন · পাবলিশের সাথে সাথেই Boost অপশন পাবেন
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStep('short')}
              className="w-full p-4 rounded-2xl border border-zinc-200 hover:border-[#DC2626] hover:bg-red-50/40 flex items-center gap-4 text-left transition-all cursor-pointer"
            >
              <span className="w-12 h-12 rounded-2xl bg-zinc-900 text-white flex items-center justify-center shrink-0">
                <Film className="w-6 h-6" />
              </span>
              <div>
                <p className="text-sm font-extrabold text-zinc-950">Upload Peace Short (1s - 3m)</p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  1s থেকে 3m পর্যন্ত শর্ট ভিডিও ভার্টিকাল ফিডে চলবে · 3m+ হলে Long Video হবে
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectGoLive('public');
              }}
              className="w-full p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 flex items-center gap-4 text-left transition-all cursor-pointer"
            >
              <span className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#DC2626] to-[#16A34A] text-white flex items-center justify-center shrink-0">
                <Radio className="w-6 h-6" />
              </span>
              <div>
                <p className="text-sm font-extrabold text-zinc-950">Go Live (5 Live Options)</p>
                <p className="text-xs text-zinc-600 mt-0.5">
                  Solo Live · Public Live · Private Live · Group Live · Battle Live
                </p>
              </div>
            </button>

            {onOpenBoost && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBoost();
                }}
                className="w-full p-4 rounded-2xl border border-[#16A34A]/35 bg-white hover:bg-emerald-50/60 flex items-center gap-4 text-left transition-all cursor-pointer"
              >
                <span className="w-12 h-12 rounded-2xl bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                  <TrendingUp className="w-6 h-6" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-zinc-950">
                    Boost Photo or Video (No Channel Needed)
                  </p>
                  <p className="text-xs text-zinc-600 mt-0.5">
                    সরাসরি ছবি/ভিডিও প্রমোট করুন · দেশ অনুযায়ী লোকাল কারেন্সি সাপোর্ট
                  </p>
                </div>
              </button>
            )}
          </div>
        ) : (
          /* Step 2: Easy Upload Form + Right-Side Stock Library Sidebar */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            <div className="flex flex-col md:flex-row gap-4 sm:gap-5 items-start">
              <form onSubmit={handlePublish} className="w-full flex-1 space-y-4">
                {/* Active Logged-In Channel Destination */}
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5">
                  <img
                    src={userProfile.channelAvatar || userProfile.avatar || '/icon-192.png'}
                    alt={userProfile.channelName || userProfile.name}
                    className="w-8 h-8 rounded-full object-cover border border-emerald-300 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-zinc-950 truncate">
                      {userProfile.channelName || userProfile.name}
                      <span className="ml-1.5 text-[11px] font-bold text-[#16A34A]">
                        @{normalizeChannelHandle(userProfile.channelHandle || userProfile.username, userProfile.channelName || userProfile.name)}
                      </span>
                    </p>
                    <p className="text-[11px] text-zinc-600 truncate">
                      আপলোড করলে অটোমেটিক আপনার এই চ্যানেলেই পাবলিশ হবে
                    </p>
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}
                {infoMsg && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#16A34A] text-xs font-bold flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                {/* Video or Photo Picker */}
                <label className="block border-2 border-dashed border-zinc-300 hover:border-[#16A34A] rounded-2xl p-4 text-center cursor-pointer transition-colors bg-zinc-50">
                  <input
                    type="file"
                    accept="video/*,image/*"
                    onChange={handleVideoPick}
                    disabled={uploading}
                    className="hidden"
                  />
                  {videoFile || stockVideoUrl ? (
                    <div className="space-y-2">
                      {mediaKind === 'image' && !stockVideoUrl ? (
                        <img
                          src={videoPreviewUrl}
                          alt="Selected photo preview"
                          className="w-full max-h-48 rounded-xl object-contain bg-zinc-950 mx-auto"
                        />
                      ) : (
                        <video
                          src={videoPreviewUrl || stockVideoUrl}
                          controls
                          loop
                          playsInline
                          className="w-full max-h-44 rounded-xl bg-black mx-auto"
                        />
                      )}
                      <p className="text-xs font-bold text-[#16A34A] flex items-center justify-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        <span className="truncate max-w-[260px]">
                          {videoFile
                            ? videoFile.name
                            : `Stock Video (${stockVideoMeta?.author || 'Pixabay'})`}
                        </span>
                        {(mediaKind === 'video' || stockVideoUrl) && videoDurationSec > 0 && (
                          <span>({formatSeconds(videoDurationSec)})</span>
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="py-4 space-y-1.5">
                      <Upload className="w-7 h-7 text-[#DC2626] mx-auto" />
                      <p className="text-sm font-extrabold text-zinc-900">
                        Choose {isShortMode ? 'Short Video (1s - 3m) or Photo' : 'Video (3m+) or Photo'}
                      </p>
                      <p className="text-xs text-zinc-500">
                        MP4, MOV, WebM or JPG, PNG · Halal &amp; Peaceful only
                      </p>
                    </div>
                  )}
                </label>

                {/* Add Music Button & Attached Track Controls */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => setShowMusicPicker(true)}
                    className="w-full h-11 px-4 rounded-xl bg-[#07110d] hover:bg-[#0d1f18] border border-emerald-500/35 text-white text-xs font-extrabold flex items-center justify-between gap-2 shadow-xs cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <span className="flex items-center gap-2">
                      <Music className="w-4 h-4 text-emerald-400" />
                      <span>Add Music</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{selectedMusic ? 'Change Track' : 'Jamendo Music'}</span>
                    </span>
                  </button>

                  {selectedMusic && (
                    <div className="p-3.5 rounded-2xl bg-[#07110d] text-zinc-100 border border-emerald-500/30 space-y-2.5">
                      <audio
                        ref={musicAudioRef}
                        src={selectedMusic.audioUrl}
                        loop
                        onEnded={() => setIsMusicPreviewPlaying(false)}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={handleToggleMusicPreview}
                            aria-label={isMusicPreviewPlaying ? 'Pause background music' : 'Play background music'}
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
                              isMusicPreviewPlaying
                                ? 'bg-[#DC2626] text-white'
                                : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                            }`}
                          >
                            {isMusicPreviewPlaying ? (
                              <Pause className="w-3.5 h-3.5 fill-white" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-white truncate">
                              {selectedMusic.title}
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate">
                              {selectedMusic.artist || 'Jamendo Artist'} · {selectedMusic.duration}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            stopMusicPreview();
                            setSelectedMusic(null);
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
                          value={musicVolume}
                          onChange={(e) => setMusicVolume(Number(e.target.value))}
                          aria-label="Background music volume"
                          className="flex-1 accent-[#16A34A] cursor-pointer"
                        />
                        <span className="text-[11px] font-extrabold text-emerald-300 tabular-nums w-8 text-right">
                          {musicVolume}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Title */}
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Write a clear, peaceful video title..."
                    maxLength={140}
                    className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-[#16A34A]"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">
                    Description (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Add details about your video or short..."
                    maxLength={600}
                    className="w-full p-3 rounded-xl border border-zinc-200 text-xs text-zinc-950 focus:outline-none focus:border-[#16A34A]"
                  />
                </div>

                {/* Hashtags, Category & Visibility */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">Hashtags</label>
                    <input
                      type="text"
                      value={hashtagsText}
                      onChange={(e) => setHashtagsText(e.target.value)}
                      placeholder="#Quran #Peace #Bangladesh"
                      className="w-full h-10 px-3 rounded-xl border border-zinc-200 text-xs text-zinc-900 focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">Category</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-900 bg-white focus:outline-none focus:border-[#16A34A]"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">Visibility</label>
                    <select
                      value={visibility}
                      onChange={(e) =>
                        setVisibility(e.target.value as 'public' | 'private' | 'draft')
                      }
                      className="w-full h-10 px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-900 bg-white focus:outline-none focus:border-[#16A34A]"
                    >
                      <option value="public">Public (Everyone)</option>
                      <option value="private">Private (Only Me)</option>
                      <option value="draft">Save as Draft</option>
                    </select>
                  </div>
                </div>

                {/* Thumbnail Picker */}
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl border border-zinc-200 bg-zinc-50/70">
                  <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleThumbPick}
                      disabled={uploading}
                      className="hidden"
                    />
                    <span className="w-14 aspect-video rounded-lg bg-zinc-200 flex items-center justify-center shrink-0 overflow-hidden border border-zinc-300">
                      {activeThumbPreview ? (
                        <img src={activeThumbPreview} alt="Thumbnail" className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon className="w-5 h-5 text-zinc-500" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-zinc-900 truncate">
                        {thumbFile
                          ? thumbFile.name
                          : stockThumbUrl
                          ? `Stock Image Selected (${stockThumbMeta?.author || 'Pixabay'})`
                          : 'Add Custom Thumbnail (Optional)'}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        Upload JPG/PNG or pick from Stock Library
                      </p>
                    </div>
                  </label>
                  {activeThumbPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setThumbFile(null);
                        setThumbPreviewUrl('');
                        setStockThumbUrl('');
                        setStockThumbMeta(null);
                      }}
                      className="text-[11px] font-bold text-zinc-500 hover:text-zinc-900 px-2 py-1 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Upload Progress Bar */}
                {uploading && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-zinc-800">
                      <span className="flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#DC2626]" />
                        <span>Uploading to Peaceverse24...</span>
                      </span>
                      <span>{progress}%</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-zinc-200 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#DC2626] to-[#16A34A] transition-all duration-300"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={uploading}
                  className="w-full h-12 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Publishing ({progress}%)...</span>
                    </>
                  ) : (
                    <span>Publish Now — Done!</span>
                  )}
                </button>
              </form>

              {/* Right Sidebar: Dark Islamic Stock Library Card */}
              <aside className="w-full md:w-60 shrink-0 rounded-2xl bg-[#07110d] text-zinc-100 border border-emerald-500/25 p-4 space-y-3 shadow-lg">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-white">Creator Assets</p>
                    <p className="text-[10px] text-emerald-300/80">Peaceverse24 Studio</p>
                  </div>
                </div>

                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  Browse free Halal Islamic photos &amp; background videos (mosque, quran, nature, kaaba) from Pixabay.
                </p>

                {stockVideoUrl && (
                  <div className="rounded-xl overflow-hidden border border-emerald-400/40 bg-black/50">
                    <video
                      src={stockVideoUrl}
                      poster={stockVideoMeta?.thumbnailUrl || undefined}
                      controls
                      muted
                      loop
                      playsInline
                      className="w-full aspect-video object-cover"
                    />
                    <div className="px-2 py-1 flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold text-emerald-300 truncate">
                        ✓ Background Video Ready
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setStockVideoUrl('');
                          setStockVideoMeta(null);
                          if (!videoFile) setVideoPreviewUrl('');
                        }}
                        className="text-zinc-400 hover:text-white font-bold cursor-pointer shrink-0"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

                {stockThumbUrl && !stockVideoUrl && (
                  <div className="rounded-xl overflow-hidden border border-emerald-400/40 bg-black/40">
                    <img
                      src={stockThumbUrl}
                      alt="Selected stock thumbnail"
                      className="w-full aspect-video object-cover"
                    />
                    <p className="px-2 py-1 text-[10px] font-bold text-emerald-300 truncate">
                      ✓ Added to Thumbnail
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setShowStockLibrary(true)}
                  className="w-full h-10 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Stock Library</span>
                </button>
              </aside>
            </div>
          </div>
        )}
      </div>

      <YtStockLibraryPanel
        isOpen={showStockLibrary}
        selectedImageUrl={stockThumbUrl}
        selectedVideoUrl={stockVideoUrl}
        onClose={() => setShowStockLibrary(false)}
        onSelectImage={(img) => {
          setThumbFile(null);
          setThumbPreviewUrl('');
          setStockThumbUrl(img.url);
          setStockThumbMeta({ author: img.author, tags: img.tags });
        }}
        onSelectVideo={(vid) => {
          if (videoPreviewUrl && videoPreviewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(videoPreviewUrl);
          }
          setVideoFile(null);
          setMediaKind('video');
          setStockVideoUrl(vid.url);
          setStockVideoMeta({
            author: vid.author,
            tags: vid.tags,
            thumbnailUrl: vid.thumbnailUrl,
          });
          setVideoPreviewUrl(vid.url);
          setVideoDurationSec(vid.durationSeconds || 15);
          if (!thumbFile && !stockThumbUrl && vid.thumbnailUrl) {
            setStockThumbUrl(vid.thumbnailUrl);
            setStockThumbMeta({ author: vid.author, tags: vid.tags });
          }
          if (!title.trim() && vid.tags) {
            setTitle(vid.tags.slice(0, 90));
          }
          setErrorMsg(null);
          setInfoMsg('Pixabay থেকে ব্যাকগ্রাউন্ড ভিডিও যুক্ত হয়েছে। এখন মিউজিক বা টাইটেল দিয়ে পাবলিশ করতে পারেন।');
        }}
      />

      <YtJamendoMusicModal
        isOpen={showMusicPicker}
        selectedTrack={selectedMusic}
        volume={musicVolume}
        onVolumeChange={setMusicVolume}
        onClose={() => setShowMusicPicker(false)}
        onSelectTrack={(track) => {
          stopMusicPreview();
          setSelectedMusic({ ...track, volume: musicVolume });
        }}
      />
    </div>
  );
};
