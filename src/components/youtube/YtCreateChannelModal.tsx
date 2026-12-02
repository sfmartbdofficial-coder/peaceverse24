import React, { useEffect, useState } from 'react';
import {
  X,
  Tv,
  Camera,
  CheckCircle2,
  Loader2,
  Upload,
  AlertCircle,
  Phone,
  Mail,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';
import { UserProfile } from '../../types';
import { uploadMediaFile } from '../../lib/mediaStorage';
import { sanitizeInput } from '../../utils/security';

interface YtCreateChannelModalProps {
  isOpen: boolean;
  userProfile: UserProfile;
  onClose: () => void;
  onSaveChannel: (updated: UserProfile) => Promise<void> | void;
  onSaveAndUpload?: (updated: UserProfile) => Promise<void> | void;
}

function toSafeHandle(raw: string, fallbackName: string): string {
  const cleaned = (raw || fallbackName || 'peacechannel')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);
  return cleaned || 'peacechannel';
}

async function hashChannelPassword(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(`pv24_channel:${raw}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const YtCreateChannelModal: React.FC<YtCreateChannelModalProps> = ({
  isOpen,
  userProfile,
  onClose,
  onSaveChannel,
  onSaveAndUpload,
}) => {
  const [name, setName] = useState(userProfile.channelName || '');
  const [phone, setPhone] = useState(userProfile.phone || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [handle, setHandle] = useState(
    toSafeHandle(userProfile.channelHandle || userProfile.username || '', userProfile.channelName || userProfile.name)
  );
  const [bio, setBio] = useState(userProfile.bio || '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(userProfile.channelAvatar || userProfile.avatar || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(userProfile.channelName || '');
      setPhone(userProfile.phone || '');
      setPassword('');
      setShowPassword(false);
      setHandle(
        toSafeHandle(
          userProfile.channelHandle || userProfile.username || '',
          userProfile.channelName || userProfile.name
        )
      );
      setBio(userProfile.bio || '');
      setAvatarPreview(userProfile.channelAvatar || userProfile.avatar || '');
      setAvatarFile(null);
      setErrorMsg(null);
    }
  }, [
    isOpen,
    userProfile.channelName,
    userProfile.name,
    userProfile.phone,
    userProfile.channelHandle,
    userProfile.username,
    userProfile.bio,
    userProfile.channelAvatar,
    userProfile.avatar,
  ]);

  if (!isOpen) return null;

  const submitChannel = async (goToUpload: boolean) => {
    setErrorMsg(null);
    const cleanName = sanitizeInput(name.trim(), 60);
    if (cleanName.length < 2) {
      setErrorMsg('চ্যানেলের নাম অন্তত ২ অক্ষরের হতে হবে।');
      return;
    }
    const cleanPhone = sanitizeInput(phone.trim(), 24);
    const digitsOnly = cleanPhone.replace(/\D/g, '');
    if (digitsOnly.length < 7) {
      setErrorMsg('অনুগ্রহ করে চ্যানেলের জন্য সঠিক ফোন নাম্বার লিখুন।');
      return;
    }
    if (!userProfile.channelPasswordSet && password.trim().length < 6) {
      setErrorMsg('চ্যানেলের নিরাপত্তার জন্য কমপক্ষে ৬ অক্ষরের একটি পাসওয়ার্ড দিন।');
      return;
    }

    setSaving(true);
    try {
      let finalAvatar = userProfile.channelAvatar || userProfile.avatar;
      if (avatarFile) {
        finalAvatar = await uploadMediaFile(avatarFile, {
          mimeType: avatarFile.type || 'image/jpeg',
          fileName: `channel-avatar-${Date.now()}`,
        });
      }
      const cleanHandle = toSafeHandle(handle, cleanName);
      const pwHash = password.trim() ? await hashChannelPassword(password.trim()) : undefined;
      const updatedProfile: UserProfile = {
        ...userProfile,
        channelName: cleanName,
        channelHandle: cleanHandle,
        channelAvatar: finalAvatar,
        name: cleanName,
        username: cleanHandle,
        avatar: finalAvatar,
        phone: cleanPhone,
        bio: sanitizeInput(bio.trim(), 220),
        isCreator: true,
        channelPasswordSet: Boolean(pwHash || userProfile.channelPasswordSet),
        ...(pwHash ? { channelPasswordHash: pwHash } : {}),
      };

      if (goToUpload && onSaveAndUpload) {
        await onSaveAndUpload(updatedProfile);
      } else {
        await onSaveChannel(updatedProfile);
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'চ্যানেল তৈরি করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div className="bg-white border border-zinc-200 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl text-zinc-950 max-h-[92vh] overflow-y-auto">
        <div className="p-5 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#16A34A] text-white flex items-center justify-center shadow-xs">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-zinc-950">Create channel</h2>
              <p className="text-[11px] text-zinc-500">
                আপনার মন মতো নাম, পাসওয়ার্ড ও ফোন নাম্বার দিয়ে চ্যানেল খুলুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-zinc-100 text-zinc-500 hover:text-zinc-950 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitChannel(false);
          }}
          className="p-5 space-y-3.5"
        >
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {userProfile.email && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-900">
              <Mail className="w-4 h-4 text-[#16A34A] shrink-0" />
              <div className="min-w-0">
                <span className="font-bold">Main Mail ID: </span>
                <span className="truncate font-semibold">{userProfile.email}</span>
              </div>
            </div>
          )}

          {/* Channel Photo */}
          <div className="flex items-center gap-3.5">
            <img
              src={avatarFile ? URL.createObjectURL(avatarFile) : avatarPreview || userProfile.avatar}
              alt="Channel avatar"
              className="w-16 h-16 rounded-full object-cover border-2 border-[#16A34A] shrink-0"
            />
            <div className="space-y-1 min-w-0">
              <label className="h-9 px-3.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>{avatarFile ? avatarFile.name : 'Channel Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1">
              Channel Name (আপনার মন মতো নাম) *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="যেমন: Sharif's Life Story"
              className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1">
              Phone Number (ফোন নাম্বার) *
            </label>
            <div className="flex items-center h-11 px-3.5 rounded-xl bg-zinc-50 border border-zinc-200 focus-within:border-[#16A34A] focus-within:bg-white">
              <Phone className="w-4 h-4 text-[#16A34A] mr-2 shrink-0" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+880 1XXX-XXXXXX / +91 XXXXX-XXXXX"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1">
              Channel Password (পাসওয়ার্ড) *
            </label>
            <div className="flex items-center h-11 px-3.5 rounded-xl bg-zinc-50 border border-zinc-200 focus-within:border-[#16A34A] focus-within:bg-white">
              <Lock className="w-4 h-4 text-[#16A34A] mr-2 shrink-0" />
              <input
                type={showPassword ? 'text' : 'password'}
                required={!userProfile.channelPasswordSet}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="p-1 text-zinc-500 hover:text-zinc-800 cursor-pointer"
                aria-label="Toggle password"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1">Channel @Handle</label>
            <div className="flex items-center h-11 px-3.5 rounded-xl bg-zinc-50 border border-zinc-200 focus-within:border-[#16A34A] focus-within:bg-white">
              <span className="text-sm font-bold text-zinc-400 mr-1">@</span>
              <input
                type="text"
                value={handle}
                onChange={(e) =>
                  setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                }
                placeholder="shariflifestory"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1">
              Channel Description (Optional)
            </label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="আপনার চ্যানেল সম্পর্কে কিছু লিখুন..."
              className="w-full p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A] focus:bg-white"
            />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitChannel(true)}
              className="w-full h-11 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              <span>Create Channel &amp; Upload Video</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-10 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
              <span>Create Channel Only</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
