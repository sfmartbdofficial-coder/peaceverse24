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
  Briefcase,
  Sparkles,
  UserCircle2,
  BookOpen,
  Newspaper,
  ArrowLeft,
  ChevronRight,
  Globe,
  MessageCircle,
  TrendingUp,
} from 'lucide-react';
import { ChannelTypeId, UserProfile } from '../../types';
import { uploadMediaFile } from '../../lib/mediaStorage';
import { sanitizeInput } from '../../utils/security';
import { CHANNEL_TYPE_OPTIONS, getChannelTypeOption } from '../../utils/channelTypes';

interface YtCreateChannelModalProps {
  isOpen: boolean;
  userProfile: UserProfile;
  onClose: () => void;
  onSaveChannel: (updated: UserProfile) => Promise<void> | void;
  onSaveAndUpload?: (updated: UserProfile) => Promise<void> | void;
  onBoostWithoutChannel?: () => void;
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

function renderChannelTypeIcon(typeId: ChannelTypeId, className = 'w-5 h-5') {
  switch (typeId) {
    case 'business':
      return <Briefcase className={className} />;
    case 'creator':
      return <Sparkles className={className} />;
    case 'personal':
      return <UserCircle2 className={className} />;
    case 'community':
      return <BookOpen className={className} />;
    case 'media':
      return <Newspaper className={className} />;
  }
}

export const YtCreateChannelModal: React.FC<YtCreateChannelModalProps> = ({
  isOpen,
  userProfile,
  onClose,
  onSaveChannel,
  onSaveAndUpload,
  onBoostWithoutChannel,
}) => {
  const [step, setStep] = useState<'select_type' | 'details'>('select_type');
  const [channelType, setChannelType] = useState<ChannelTypeId>(
    userProfile.channelType || 'creator'
  );
  const [channelCategory, setChannelCategory] = useState(
    userProfile.channelCategory || getChannelTypeOption(userProfile.channelType).categories[0]
  );
  const [name, setName] = useState(userProfile.channelName || '');
  const [phone, setPhone] = useState(userProfile.phone || '');
  const [whatsapp, setWhatsapp] = useState(userProfile.whatsapp || '');
  const [website, setWebsite] = useState(userProfile.website || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [handle, setHandle] = useState(
    toSafeHandle(
      userProfile.channelHandle || userProfile.username || '',
      userProfile.channelName || userProfile.name
    )
  );
  const [bio, setBio] = useState(userProfile.bio || '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(
    userProfile.channelAvatar || userProfile.avatar || ''
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const initialType = userProfile.channelType || 'creator';
      const opt = getChannelTypeOption(initialType);
      setStep('select_type');
      setChannelType(initialType);
      setChannelCategory(userProfile.channelCategory || opt.categories[0]);
      setName(userProfile.channelName || '');
      setPhone(userProfile.phone || '');
      setWhatsapp(userProfile.whatsapp || '');
      setWebsite(userProfile.website || '');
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
    userProfile.channelType,
    userProfile.channelCategory,
    userProfile.channelName,
    userProfile.name,
    userProfile.phone,
    userProfile.whatsapp,
    userProfile.website,
    userProfile.channelHandle,
    userProfile.username,
    userProfile.bio,
    userProfile.channelAvatar,
    userProfile.avatar,
  ]);

  if (!isOpen) return null;

  const selectedOption = getChannelTypeOption(channelType);

  const handleChooseChannelType = (chosenId: ChannelTypeId) => {
    const opt = getChannelTypeOption(chosenId);
    setChannelType(chosenId);
    setChannelCategory(opt.categories[0]);
    setErrorMsg(null);
    setStep('details');
  };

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
        channelType,
        channelCategory: sanitizeInput(channelCategory || selectedOption.categories[0], 60),
        profileCategory: sanitizeInput(channelCategory || selectedOption.categories[0], 60),
        channelName: cleanName,
        channelHandle: cleanHandle,
        channelAvatar: finalAvatar,
        name: cleanName,
        username: cleanHandle,
        avatar: finalAvatar,
        phone: cleanPhone,
        whatsapp: sanitizeInput(whatsapp.trim(), 32) || userProfile.whatsapp,
        website: sanitizeInput(website.trim(), 120) || userProfile.website,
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
        <div className="p-4 sm:p-5 border-b border-zinc-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            {step === 'details' ? (
              <button
                type="button"
                onClick={() => setStep('select_type')}
                className="w-10 h-10 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Back to channel type"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-10 h-10 rounded-2xl bg-[#16A34A] text-white flex items-center justify-center shadow-xs shrink-0">
                <Tv className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-zinc-950 truncate">
                {step === 'select_type'
                  ? 'Select Channel Option'
                  : `Create ${selectedOption.titleEn}`}
              </h2>
              <p className="text-[11px] text-zinc-500 truncate">
                {step === 'select_type'
                  ? 'Peaceverse24 — আপনার পছন্দের চ্যানেল ধরন বেছে নিন'
                  : `${selectedOption.titleBn} · নাম, পাসওয়ার্ড ও ফোন নাম্বার দিন`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-zinc-100 text-zinc-500 hover:text-zinc-950 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 'select_type' ? (
          <div className="p-4 sm:p-5 space-y-3">
            {userProfile.email && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-900">
                <Mail className="w-4 h-4 text-[#16A34A] shrink-0" />
                <div className="min-w-0">
                  <span className="font-bold">Main ID: </span>
                  <span className="truncate font-semibold">{userProfile.email}</span>
                </div>
              </div>
            )}

            {onBoostWithoutChannel && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBoostWithoutChannel();
                }}
                className="w-full p-3.5 rounded-2xl border border-[#16A34A]/35 bg-emerald-50/80 hover:bg-emerald-100/70 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                    <TrendingUp className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-zinc-950">
                      চ্যানেল ছাড়াই ছবি / ভিডিও Boost করুন
                    </p>
                    <p className="text-[11px] text-zinc-600 mt-0.5 truncate">
                      চ্যানেল না খুলেও লোকাল কারেন্সিতে সরাসরি পোস্ট প্রমোট করুন
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#16A34A] shrink-0" />
              </button>
            )}

            <div className="space-y-2.5">
              {CHANNEL_TYPE_OPTIONS.map((opt) => {
                const isSelected = channelType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChooseChannelType(opt.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer group ${
                      isSelected
                        ? `${opt.accentBg} ${opt.accentBorder} ring-1 ring-[#16A34A]/30`
                        : 'bg-zinc-50 hover:bg-white border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${opt.accentBg} ${opt.accentText} border ${opt.accentBorder}`}
                      >
                        {renderChannelTypeIcon(opt.id, 'w-5 h-5')}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-zinc-950">
                              {opt.titleEn}{' '}
                              <span className="text-xs font-bold text-zinc-600">
                                ({opt.titleBn})
                              </span>
                            </h3>
                          </div>
                          <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-900 shrink-0" />
                        </div>
                        <p className="text-[11px] text-zinc-600 mt-1 leading-snug">
                          {opt.taglineBn}
                        </p>
                        <div className="flex items-center flex-wrap gap-1.5 mt-2">
                          {opt.blendFeatures.map((feat) => (
                            <span
                              key={feat}
                              className="px-2 py-0.5 rounded-md bg-white border border-zinc-200 text-[10px] font-bold text-zinc-700"
                            >
                              {feat}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitChannel(false);
            }}
            className="p-4 sm:p-5 space-y-3.5"
          >
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Selected Channel Type Switcher */}
            <div
              className={`p-3 rounded-2xl border ${selectedOption.accentBg} ${selectedOption.accentBorder} flex items-center justify-between gap-2`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`${selectedOption.accentText} shrink-0`}>
                  {renderChannelTypeIcon(selectedOption.id, 'w-5 h-5')}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-zinc-950 truncate">
                    {selectedOption.titleEn} · {selectedOption.titleBn}
                  </p>
                  <p className="text-[10px] text-zinc-600 truncate">
                    {selectedOption.blendFeatures.join(' · ')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep('select_type')}
                className="h-7 px-2.5 rounded-full bg-white border border-zinc-200 text-[11px] font-extrabold text-zinc-800 hover:border-zinc-400 shrink-0 cursor-pointer"
              >
                Change
              </button>
            </div>

            {userProfile.email && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-900">
                <Mail className="w-4 h-4 text-[#16A34A] shrink-0" />
                <div className="min-w-0">
                  <span className="font-bold">Main ID: </span>
                  <span className="truncate font-semibold">{userProfile.email}</span>
                </div>
              </div>
            )}

            {/* Channel Photo */}
            <div className="flex items-center gap-3.5">
              <img
                src={
                  avatarFile
                    ? URL.createObjectURL(avatarFile)
                    : avatarPreview || userProfile.avatar
                }
                alt="Channel avatar"
                className="w-16 h-16 rounded-full object-cover border-2 border-[#16A34A] shrink-0"
              />
              <div className="space-y-1 min-w-0">
                <label className="h-9 px-3.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span>{avatarFile ? avatarFile.name : 'Channel Photo / Logo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1">
                  {channelType === 'business'
                    ? 'Business / Channel Name *'
                    : 'Channel Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    channelType === 'business'
                      ? 'যেমন: Al-Noor Halal Shop'
                      : "যেমন: Sharif's Studio"
                  }
                  className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-sm focus:outline-none focus:border-[#16A34A] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1">
                  Category (ক্যাটাগরি)
                </label>
                <select
                  value={channelCategory}
                  onChange={(e) => setChannelCategory(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-zinc-50 border border-zinc-200 text-sm font-semibold focus:outline-none focus:border-[#16A34A] focus:bg-white cursor-pointer"
                >
                  {selectedOption.categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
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

            {channelType === 'business' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">
                    WhatsApp Business (Optional)
                  </label>
                  <div className="flex items-center h-10 px-3 rounded-xl bg-zinc-50 border border-zinc-200 focus-within:border-[#16A34A] focus-within:bg-white">
                    <MessageCircle className="w-4 h-4 text-[#16A34A] mr-2 shrink-0" />
                    <input
                      type="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="+880 1XXX-XXXXXX"
                      className="w-full bg-transparent text-xs focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">
                    Shop / Website Link (Optional)
                  </label>
                  <div className="flex items-center h-10 px-3 rounded-xl bg-zinc-50 border border-zinc-200 focus-within:border-[#16A34A] focus-within:bg-white">
                    <Globe className="w-4 h-4 text-[#16A34A] mr-2 shrink-0" />
                    <input
                      type="url"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://yourshop.com"
                      className="w-full bg-transparent text-xs focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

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
                placeholder={
                  channelType === 'business'
                    ? 'আপনার ব্যবসা ও পণ্যের বিবরণ লিখুন...'
                    : 'আপনার চ্যানেল সম্পর্কে কিছু লিখুন...'
                }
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
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>Create {selectedOption.badgeLabel} Channel &amp; Upload</span>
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
        )}
      </div>
    </div>
  );
};
