import React, { useEffect, useState } from 'react';
import { X, Tv, Camera, CheckCircle2, Loader2, Upload, AlertCircle } from 'lucide-react';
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

export const YtCreateChannelModal: React.FC<YtCreateChannelModalProps> = ({
  isOpen,
  userProfile,
  onClose,
  onSaveChannel,
  onSaveAndUpload,
}) => {
  const [name, setName] = useState(userProfile.name || '');
  const [handle, setHandle] = useState(toSafeHandle(userProfile.username || '', userProfile.name));
  const [bio, setBio] = useState(userProfile.bio || '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(userProfile.avatar || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(userProfile.name || '');
      setHandle(toSafeHandle(userProfile.username || '', userProfile.name));
      setBio(userProfile.bio || '');
      setAvatarPreview(userProfile.avatar || '');
      setAvatarFile(null);
      setErrorMsg(null);
    }
  }, [isOpen, userProfile.name, userProfile.username, userProfile.bio, userProfile.avatar]);

  if (!isOpen) return null;

  const submitChannel = async (goToUpload: boolean) => {
    setErrorMsg(null);
    const cleanName = sanitizeInput(name.trim(), 60);
    if (cleanName.length < 2) {
      setErrorMsg('Please enter a channel name (at least 2 characters).');
      return;
    }

    setSaving(true);
    try {
      let finalAvatar = userProfile.avatar;
      if (avatarFile) {
        finalAvatar = await uploadMediaFile(avatarFile, {
          mimeType: avatarFile.type || 'image/jpeg',
          fileName: `channel-avatar-${Date.now()}`,
        });
      }
      const cleanHandle = toSafeHandle(handle, cleanName);
      const updatedProfile: UserProfile = {
        ...userProfile,
        name: cleanName,
        username: cleanHandle,
        bio: sanitizeInput(bio.trim(), 220),
        avatar: finalAvatar,
        isCreator: true,
      };

      if (goToUpload && onSaveAndUpload) {
        await onSaveAndUpload(updatedProfile);
      } else {
        await onSaveChannel(updatedProfile);
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create your channel. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div className="bg-white border border-zinc-200 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl text-zinc-950">
        <div className="p-5 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#16A34A] text-white flex items-center justify-center shadow-xs">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-zinc-950">Create Your Channel</h2>
              <p className="text-[11px] text-zinc-500">
                Set your channel name &amp; start uploading Halal videos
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
          className="p-5 space-y-4"
        >
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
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
                <span>{avatarFile ? avatarFile.name : 'Change Channel Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                />
              </label>
              {userProfile.email && (
                <p className="text-[11px] text-zinc-500 truncate">Gmail: {userProfile.email}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1">Channel Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Peace Islam Channel"
              className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A] focus:bg-white"
            />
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
                placeholder="peacechannel"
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
              placeholder="Share Quran recitations, reminders, or peaceful videos..."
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
              <span>Save Channel Only</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
