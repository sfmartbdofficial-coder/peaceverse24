import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  HeartHandshake,
  IdCard,
  Loader2,
  MapPin,
  Play,
  Send,
  ShieldCheck,
  UserPlus,
  Video,
} from 'lucide-react';
import { uploadMediaFile, useResolvedMediaUrl } from '../../lib/mediaStorage';

interface NikahProfile {
  id: string;
  lookingFor: 'groom' | 'bride';
  candidateName: string;
  age: number;
  education: string;
  profession: string;
  district: string;
  bio: string;
  avatarUrl: string;
  introVideoUrl: string;
  videoDurationSec: number;
  guardianName: string;
  guardianRelation: string;
  guardianAvatarUrl: string;
  verified: boolean;
  proposalsCount: number;
  createdAt: string;
}

interface HubNikahViewProps {
  currentUserId?: string;
  currentUserName?: string;
  onBack: () => void;
}

const NikahMediaImg: React.FC<{ src?: string; alt: string; className?: string }> = ({
  src,
  alt,
  className = '',
}) => {
  const resolved = useResolvedMediaUrl(src);
  const fallback = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
    alt || 'Nikah'
  )}&backgroundColor=be185d`;
  return (
    <img
      src={resolved || fallback}
      alt={alt}
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).src = fallback;
      }}
      className={className}
    />
  );
};

const NikahIntroVideo: React.FC<{ videoUrl?: string; durationSec: number }> = ({
  videoUrl,
  durationSec,
}) => {
  const resolved = useResolvedMediaUrl(videoUrl);
  const [playing, setPlaying] = useState(false);

  if (!resolved) {
    return (
      <div className="rounded-xl bg-rose-50/80 border border-rose-200/70 px-3 py-2.5 text-xs font-semibold text-rose-900 flex items-center gap-2">
        <Video className="w-4 h-4 text-rose-600 shrink-0" />
        <span>পরিবারসহ {durationSec} সেকেন্ডের ভেরিফাইড পরিচয় প্রোফাইল</span>
      </div>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden border border-rose-200 bg-zinc-950 aspect-video">
      {playing ? (
        <video src={resolved} controls autoPlay playsInline className="w-full h-full object-cover" />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-white bg-gradient-to-br from-rose-950 to-zinc-900 cursor-pointer"
        >
          <span className="w-12 h-12 rounded-full bg-rose-600 flex items-center justify-center">
            <Play className="w-5 h-5 fill-white text-white ml-0.5" />
          </span>
          <span className="text-xs font-bold">পরিবারসহ ৩০ সেকেন্ডের পরিচয় ভিডিও দেখুন</span>
        </button>
      )}
    </div>
  );
};

export const HubNikahView: React.FC<HubNikahViewProps> = ({
  currentUserId,
  currentUserName,
  onBack,
}) => {
  const [mode, setMode] = useState<'groom' | 'bride' | 'create'>('bride');
  const [profiles, setProfiles] = useState<NikahProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  // Form fields
  const [lookingFor, setLookingFor] = useState<'groom' | 'bride'>('bride');
  const [candidateName, setCandidateName] = useState(currentUserName || '');
  const [age, setAge] = useState('25');
  const [education, setEducation] = useState('');
  const [profession, setProfession] = useState('');
  const [district, setDistrict] = useState('ঢাকা');
  const [bio, setBio] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianRelation, setGuardianRelation] = useState('বাবা');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [guardianAvatarUrl, setGuardianAvatarUrl] = useState('');
  const [introVideoUrl, setIntroVideoUrl] = useState('');
  const [videoDurationSec, setVideoDurationSec] = useState(25);
  const [nidMediaUrl, setNidMediaUrl] = useState('');
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Proposal modal (strictly guardian-routed)
  const [proposalTarget, setProposalTarget] = useState<NikahProfile | null>(null);
  const [senderName, setSenderName] = useState(currentUserName || '');
  const [senderGuardianName, setSenderGuardianName] = useState('');
  const [senderDistrict, setSenderDistrict] = useState('ঢাকা');
  const [senderPhone, setSenderPhone] = useState('');
  const [proposalMessage, setProposalMessage] = useState('');
  const [sendingProposal, setSendingProposal] = useState(false);

  useEffect(() => {
    fetch('/api/hubs/nikah')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.profiles)) setProfiles(data.profiles);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleFileUpload = async (
    file: File | undefined,
    field: 'avatar' | 'guardian' | 'video' | 'nid'
  ) => {
    if (!file) return;
    setUploadingField(field);
    setNotice('');
    try {
      if (field === 'video') {
        const dur = await new Promise<number>((resolve) => {
          const vid = document.createElement('video');
          vid.preload = 'metadata';
          vid.onloadedmetadata = () => {
            const d = Number.isFinite(vid.duration) ? Math.round(vid.duration) : 25;
            URL.revokeObjectURL(vid.src);
            resolve(d);
          };
          vid.onerror = () => resolve(25);
          vid.src = URL.createObjectURL(file);
        });
        if (dur > 35) {
          setNotice('দয়া করে সর্বোচ্চ ৩০ সেকেন্ডের পরিবারসহ পরিচয় ভিডিও নির্বাচন করুন।');
          setUploadingField(null);
          return;
        }
        setVideoDurationSec(Math.max(1, dur));
      }
      const url = await uploadMediaFile(file, { creatorId: currentUserId });
      if (field === 'avatar') setAvatarUrl(url);
      if (field === 'guardian') setGuardianAvatarUrl(url);
      if (field === 'video') setIntroVideoUrl(url);
      if (field === 'nid') setNidMediaUrl(url);
    } catch {
      setNotice('ফাইল আপলোড করা যায়নি।');
    } finally {
      setUploadingField(null);
    }
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!nidMediaUrl) {
      setNotice('ভেরিফিকেশন সবুজ টিক ও নিরাপদ ম্যাচিংয়ের জন্য NID আপলোড করুন।');
      return;
    }
    setSubmitting(true);
    setNotice('');
    try {
      const res = await fetch('/api/hubs/nikah', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lookingFor,
          candidateName: candidateName.trim(),
          age: Number(age),
          education: education.trim(),
          profession: profession.trim(),
          district: district.trim(),
          bio: bio.trim(),
          avatarUrl,
          introVideoUrl,
          videoDurationSec,
          guardianName: guardianName.trim(),
          guardianRelation: guardianRelation.trim(),
          guardianPhone: guardianPhone.trim(),
          guardianAvatarUrl,
          nidMediaUrl,
        }),
      });
      const data = await res.json();
      if (!data?.ok) {
        setNotice(data?.error || 'প্রোফাইল তৈরি করা যায়নি।');
        return;
      }
      setProfiles((prev) => [data.profile, ...prev]);
      setNotice('মাশাআল্লাহ! আপনার NID ভেরিফাইড ফ্যামিলি প্রোফাইল তৈরি হয়েছে (সবুজ টিক সক্রিয়)।');
      setMode(lookingFor);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proposalTarget || sendingProposal) return;
    setSendingProposal(true);
    try {
      const res = await fetch(`/api/hubs/nikah/${encodeURIComponent(proposalTarget.id)}/propose`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: senderName.trim(),
          senderGuardianName: senderGuardianName.trim(),
          senderDistrict: senderDistrict.trim(),
          senderPhone: senderPhone.trim(),
          message: proposalMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!data?.ok) {
        setNotice(data?.error || 'প্রস্তাব পাঠানো যায়নি।');
        return;
      }
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === proposalTarget.id ? { ...p, proposalsCount: data.proposalsCount } : p
        )
      );
      setNotice(data.confirmationText || 'প্রস্তাবটি সরাসরি অভিভাবকের কাছে পৌঁছেছে।');
      setProposalMessage('');
      setProposalTarget(null);
    } finally {
      setSendingProposal(false);
    }
  };

  const filtered = profiles.filter((p) =>
    mode === 'groom' ? p.lookingFor === 'bride' : mode === 'bride' ? p.lookingFor === 'groom' : true
  );

  return (
    <div className="min-h-screen bg-[#FFF8FA] text-zinc-950 pb-24">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-rose-200 px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[42px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-900 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোমে ফিরুন</span>
        </button>

        <div className="min-w-0 text-center">
          <h1 className="text-sm sm:text-lg font-extrabold text-zinc-950 truncate">
            নিকাহ - ফ্যামিলি সহ পাত্র / পাত্রী খুঁজুন
          </h1>
          <p className="text-[11px] text-rose-700 font-semibold truncate">
            সরাসরি মেসেজ নেই · শুধু অভিভাবকের মাধ্যমে হালাল প্রস্তাব
          </p>
        </div>

        <span className="min-h-[38px] px-3 rounded-xl bg-amber-100/80 border border-amber-300 text-amber-900 text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>NID সেফ</span>
        </span>
      </header>

      <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {/* 3 Mode Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => setMode('groom')}
            className={`min-h-[48px] px-4 rounded-2xl border text-sm font-extrabold cursor-pointer ${
              mode === 'groom'
                ? 'bg-[#BE185D] border-[#9D174D] text-white'
                : 'bg-white border-rose-200 text-zinc-900 hover:bg-rose-50'
            }`}
          >
            পাত্র খুঁজছি (পাত্র তালিকা)
          </button>
          <button
            type="button"
            onClick={() => setMode('bride')}
            className={`min-h-[48px] px-4 rounded-2xl border text-sm font-extrabold cursor-pointer ${
              mode === 'bride'
                ? 'bg-[#BE185D] border-[#9D174D] text-white'
                : 'bg-white border-rose-200 text-zinc-900 hover:bg-rose-50'
            }`}
          >
            পাত্রী খুঁজছি (পাত্রী তালিকা)
          </button>
          <button
            type="button"
            onClick={() => setMode('create')}
            className={`min-h-[48px] px-4 rounded-2xl border text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer ${
              mode === 'create'
                ? 'bg-amber-500 border-amber-600 text-zinc-950'
                : 'bg-white border-amber-300 text-amber-950 hover:bg-amber-50'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>ফ্যামিলি প্রোফাইল তৈরি</span>
          </button>
        </div>

        {notice && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs sm:text-sm font-bold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {mode === 'create' ? (
          <form
            onSubmit={handleCreateProfile}
            className="bg-white border border-rose-200 rounded-2xl p-4 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-zinc-950">
                ভেরিফাইড ফ্যামিলি নিকাহ প্রোফাইল
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                NID কার্ড ও অভিভাবকের তথ্য সুরক্ষিত রাখা হয় — প্রোফাইলে শুধু সবুজ ভেরিফাইড টিক দেখানো হয়।
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'bride', label: 'আমি পাত্র (পাত্রী খুঁজছি)' },
                  { id: 'groom', label: 'আমি পাত্রী (পাত্র খুঁজছি)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLookingFor(opt.id)}
                  className={`h-11 rounded-xl border text-xs sm:text-sm font-extrabold cursor-pointer ${
                    lookingFor === opt.id
                      ? 'bg-[#BE185D] border-[#9D174D] text-white'
                      : 'bg-rose-50/50 border-rose-200 text-zinc-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="পাত্র/পাত্রীর নাম"
                className="h-11 px-3.5 rounded-xl border border-zinc-300 text-sm"
              />
              <input
                type="number"
                required
                min={18}
                max={65}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="বয়স"
                className="h-11 px-3.5 rounded-xl border border-zinc-300 text-sm tabular-nums"
              />
              <input
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="জেলা (যেমন: ঢাকা, সিলেট)"
                className="h-11 px-3.5 rounded-xl border border-zinc-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                placeholder="শিক্ষাগত যোগ্যতা"
                className="h-11 px-3.5 rounded-xl border border-zinc-300 text-sm"
              />
              <input
                type="text"
                required
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
                placeholder="পেশা / চাকরি"
                className="h-11 px-3.5 rounded-xl border border-zinc-300 text-sm"
              />
            </div>

            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="দ্বীনি ও পারিবারিক সংক্ষিপ্ত পরিচয়..."
              className="w-full p-3.5 rounded-xl border border-zinc-300 text-sm"
            />

            {/* Guardian Info */}
            <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-3">
              <h3 className="text-xs font-black text-rose-950">
                বাবা / মা / অভিভাবকের তথ্য (প্রস্তাব শুধু অভিভাবকের কাছেই যাবে)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder="অভিভাবকের নাম"
                  className="h-11 px-3.5 rounded-xl border border-rose-200 bg-white text-sm"
                />
                <input
                  type="text"
                  required
                  value={guardianRelation}
                  onChange={(e) => setGuardianRelation(e.target.value)}
                  placeholder="সম্পর্ক (বাবা / মা / ভাই)"
                  className="h-11 px-3.5 rounded-xl border border-rose-200 bg-white text-sm"
                />
                <input
                  type="tel"
                  required
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  placeholder="অভিভাবকের মোবাইল নাম্বার"
                  className="h-11 px-3.5 rounded-xl border border-rose-200 bg-white text-sm tabular-nums"
                />
              </div>
            </div>

            {/* 4 Clean Upload Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="min-h-[54px] px-3.5 rounded-xl border border-zinc-300 bg-zinc-50 hover:bg-zinc-100 flex items-center gap-2.5 text-xs font-bold cursor-pointer">
                {uploadingField === 'avatar' ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4 text-rose-700" />}
                <span>{avatarUrl ? 'পাত্র/পাত্রীর ছবি যুক্ত হয়েছে' : 'পাত্র/পাত্রীর ছবি আপলোড'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileUpload(e.target.files?.[0], 'avatar')}
                  className="hidden"
                />
              </label>

              <label className="min-h-[54px] px-3.5 rounded-xl border border-zinc-300 bg-zinc-50 hover:bg-zinc-100 flex items-center gap-2.5 text-xs font-bold cursor-pointer">
                {uploadingField === 'guardian' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4 text-emerald-700" />}
                <span>{guardianAvatarUrl ? 'অভিভাবকের ছবি যুক্ত হয়েছে' : 'অভিভাবকের ছবি আপলোড'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileUpload(e.target.files?.[0], 'guardian')}
                  className="hidden"
                />
              </label>

              <label className="min-h-[54px] px-3.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 flex items-center gap-2.5 text-xs font-bold text-rose-950 cursor-pointer">
                {uploadingField === 'video' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4 text-rose-700" />}
                <span>
                  {introVideoUrl
                    ? `৩০ সেকেন্ডের ফ্যামিলি ভিডিও যুক্ত (${videoDurationSec}s)`
                    : '৩০ সেকেন্ডের পরিবারসহ পরিচয় ভিডিও'}
                </span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => handleFileUpload(e.target.files?.[0], 'video')}
                  className="hidden"
                />
              </label>

              <label className="min-h-[54px] px-3.5 rounded-xl border border-emerald-400 bg-emerald-50 hover:bg-emerald-100 flex items-center gap-2.5 text-xs font-extrabold text-emerald-950 cursor-pointer">
                {uploadingField === 'nid' ? <Loader2 className="w-4 h-4 animate-spin" /> : <IdCard className="w-4 h-4 text-emerald-700" />}
                <span>
                  {nidMediaUrl
                    ? 'NID আপলোড সম্পন্ন · সবুজ ভেরিফাইড টিক সক্রিয়'
                    : 'NID কার্ড আপলোড (সবুজ টিক পেতে আবশ্যক)'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileUpload(e.target.files?.[0], 'nid')}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || Boolean(uploadingField)}
              className="w-full min-h-[48px] rounded-xl bg-[#BE185D] hover:bg-[#9D174D] text-white text-sm sm:text-base font-extrabold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'তৈরি হচ্ছে...' : 'NID ভেরিফাইড ফ্যামিলি প্রোফাইল প্রকাশ করুন'}
            </button>
          </form>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {loading ? (
              <div className="col-span-full py-12 text-center text-sm text-zinc-500">লোড হচ্ছে...</div>
            ) : filtered.length === 0 ? (
              <div className="col-span-full py-12 text-center text-sm text-zinc-600 bg-white rounded-2xl border border-rose-200">
                এই বিভাগে এখনো প্রোফাইল নেই। চাইলে আপনার ফ্যামিলি প্রোফাইল তৈরি করুন।
              </div>
            ) : (
              filtered.map((prof) => (
                <article
                  key={prof.id}
                  className="bg-white border border-rose-200 rounded-2xl p-4 space-y-3.5 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <NikahMediaImg
                          src={prof.avatarUrl}
                          alt={prof.candidateName}
                          className="w-14 h-14 rounded-2xl object-cover border border-rose-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-base font-extrabold text-zinc-950 truncate">
                              {prof.candidateName}
                            </h3>
                            {prof.verified && (
                              <BadgeCheck
                                className="w-4 h-4 text-[#16A34A] shrink-0"
                                aria-label="NID ভেরিফাইড"
                              />
                            )}
                          </div>
                          <p className="text-xs font-bold text-rose-700 tabular-nums">
                            বয়স {prof.age} বছর · <MapPin className="w-3 h-3 inline" /> {prof.district}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-zinc-700 space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <GraduationCap className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>{prof.education}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-semibold">
                        <Briefcase className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>{prof.profession}</span>
                      </div>
                    </div>

                    {prof.bio && <p className="text-xs text-zinc-600 leading-relaxed">{prof.bio}</p>}

                    <NikahIntroVideo
                      videoUrl={prof.introVideoUrl}
                      durationSec={prof.videoDurationSec}
                    />

                    <div className="flex items-center gap-2.5 pt-1 text-xs text-zinc-700">
                      <NikahMediaImg
                        src={prof.guardianAvatarUrl}
                        alt={prof.guardianName}
                        className="w-8 h-8 rounded-full object-cover border border-emerald-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold truncate">
                          অভিভাবক: {prof.guardianName} ({prof.guardianRelation})
                        </div>
                        <div className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                          {prof.proposalsCount} টি পারিবারিক প্রস্তাব এসেছে
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setProposalTarget(prof)}
                    className="w-full min-h-[44px] rounded-xl bg-[#BE185D] hover:bg-[#9D174D] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <HeartHandshake className="w-4 h-4" />
                    <span>ফ্যামিলিকে প্রস্তাব পাঠান</span>
                  </button>
                </article>
              ))
            )}
          </div>
        )}
      </div>

      {/* Guardian-Only Proposal Modal */}
      {proposalTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSendProposal}
            className="w-full max-w-md bg-white rounded-2xl border border-rose-200 p-5 space-y-3.5 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-extrabold text-zinc-950">
                অভিভাবকের কাছে প্রস্তাব পাঠান
              </h3>
              <p className="text-xs text-emerald-800 font-bold mt-0.5">
                নিরাপত্তার স্বার্থে এই প্রস্তাব সরাসরি {proposalTarget.guardianName} (
                {proposalTarget.guardianRelation})-এর কাছে যাবে — পাত্র/পাত্রীর সাথে কোনো ডাইরেক্ট চ্যাট নয়।
              </p>
            </div>

            <input
              type="text"
              required
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="প্রস্তাবকারীর নাম"
              className="w-full h-11 px-3 rounded-xl border border-zinc-300 text-sm"
            />
            <input
              type="text"
              required
              value={senderGuardianName}
              onChange={(e) => setSenderGuardianName(e.target.value)}
              placeholder="আপনার বাবা / অভিভাবকের নাম"
              className="w-full h-11 px-3 rounded-xl border border-zinc-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={senderDistrict}
                onChange={(e) => setSenderDistrict(e.target.value)}
                placeholder="আপনার জেলা"
                className="h-11 px-3 rounded-xl border border-zinc-300 text-sm"
              />
              <input
                type="tel"
                required
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                placeholder="অভিভাবকের ফোন"
                className="h-11 px-3 rounded-xl border border-zinc-300 text-sm tabular-nums"
              />
            </div>
            <textarea
              required
              rows={3}
              value={proposalMessage}
              onChange={(e) => setProposalMessage(e.target.value)}
              placeholder="পারিবারিক পরিচিতি ও প্রস্তাবের বিস্তারিত লিখুন..."
              className="w-full p-3 rounded-xl border border-zinc-300 text-sm"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProposalTarget(null)}
                className="h-11 px-4 rounded-xl bg-zinc-100 text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={sendingProposal}
                className="h-11 px-5 rounded-xl bg-[#BE185D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingProposal ? 'পাঠানো হচ্ছে...' : 'অভিভাবককে পাঠান'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
