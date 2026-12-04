import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  HandHeart,
  ImagePlus,
  Loader2,
  Play,
  PlusCircle,
  Smartphone,
  Video,
} from 'lucide-react';
import { uploadMediaFile, useResolvedMediaUrl } from '../../lib/mediaStorage';

interface SadaqahCampaign {
  id: string;
  requesterName: string;
  purpose: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'none';
  targetAmount: number;
  raisedAmount: number;
  donorsCount: number;
  paymentMethod: 'bKash' | 'Nagad';
  paymentNumber: string;
  createdAt: string;
}

interface HubSadaqahViewProps {
  currentUserId?: string;
  currentUserName?: string;
  onBack: () => void;
}

const CampaignMediaPreview: React.FC<{
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'none';
  alt: string;
}> = ({ mediaUrl, mediaType, alt }) => {
  const resolved = useResolvedMediaUrl(mediaUrl);
  const [playingVideo, setPlayingVideo] = useState(false);

  if (!resolved || mediaType === 'none') return null;

  if (mediaType === 'video') {
    return (
      <div className="relative rounded-xl overflow-hidden bg-zinc-950 border border-emerald-100 aspect-video">
        {playingVideo ? (
          <video
            src={resolved}
            controls
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlayingVideo(true)}
            className="w-full h-full flex flex-col items-center justify-center gap-2 text-white bg-gradient-to-br from-emerald-950 to-zinc-900 cursor-pointer"
          >
            <span className="w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center shadow-lg">
              <Play className="w-6 h-6 fill-white text-white ml-0.5" />
            </span>
            <span className="text-xs font-bold text-emerald-100">ভিডিও বার্তাটি দেখুন</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden border border-emerald-100 aspect-video bg-emerald-50">
      <img src={resolved} alt={alt} className="w-full h-full object-cover" />
    </div>
  );
};

export const HubSadaqahView: React.FC<HubSadaqahViewProps> = ({
  currentUserId,
  currentUserName,
  onBack,
}) => {
  const [mode, setMode] = useState<'donate' | 'request'>('donate');
  const [campaigns, setCampaigns] = useState<SadaqahCampaign[]>([]);
  const [loading, setLoading] = useState(true);

  // Form state ("আমি ডোনেট নিবো")
  const [requesterName, setRequesterName] = useState(currentUserName || '');
  const [purpose, setPurpose] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'bKash' | 'Nagad'>('bKash');
  const [paymentNumber, setPaymentNumber] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'none'>('none');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [submittingForm, setSubmittingForm] = useState(false);
  const [formMessage, setFormMessage] = useState('');

  // Donation modal state ("Donate Now")
  const [selectedCampaign, setSelectedCampaign] = useState<SadaqahCampaign | null>(null);
  const [donateAmount, setDonateAmount] = useState('500');
  const [donorMethod, setDonorMethod] = useState<'bKash' | 'Nagad'>('bKash');
  const [donorName, setDonorName] = useState(currentUserName || '');
  const [donating, setDonating] = useState(false);
  const [donationSuccess, setDonationSuccess] = useState('');

  useEffect(() => {
    fetch('/api/hubs/sadaqah')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.campaigns)) setCampaigns(data.campaigns);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMedia(true);
    setFormMessage('');
    try {
      const url = await uploadMediaFile(file, { creatorId: currentUserId });
      setMediaUrl(url);
      setMediaType(file.type.startsWith('video/') ? 'video' : 'image');
    } catch {
      setFormMessage('ছবি বা ভিডিও আপলোড করা যায়নি, আবার চেষ্টা করুন।');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingForm) return;
    setSubmittingForm(true);
    setFormMessage('');
    try {
      const res = await fetch('/api/hubs/sadaqah', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterName: requesterName.trim(),
          purpose: purpose.trim(),
          mediaUrl,
          mediaType,
          targetAmount: Number(targetAmount),
          paymentMethod,
          paymentNumber: paymentNumber.trim(),
        }),
      });
      const data = await res.json();
      if (!data?.ok) {
        setFormMessage(data?.error || 'আবেদন জমা দেওয়া যায়নি।');
        return;
      }
      setCampaigns((prev) => [data.campaign, ...prev]);
      setPurpose('');
      setTargetAmount('');
      setPaymentNumber('');
      setMediaUrl('');
      setMediaType('none');
      setFormMessage('আপনার সাদাকাহ আবেদনটি প্রকাশিত হয়েছে!');
      setMode('donate');
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleConfirmDonate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCampaign || donating) return;
    const amt = Number(donateAmount);
    if (!Number.isFinite(amt) || amt < 10) return;
    setDonating(true);
    try {
      const res = await fetch(`/api/hubs/sadaqah/${encodeURIComponent(selectedCampaign.id)}/donate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amt,
          method: donorMethod,
          donorName: donorName.trim() || 'একজন দানশীল ভাই/বোন',
        }),
      });
      const data = await res.json();
      if (data?.ok && data.campaign) {
        setCampaigns((prev) =>
          prev.map((c) => (c.id === data.campaign.id ? data.campaign : c))
        );
        setDonationSuccess(
          `জাযাকাল্লাহু খাইরান! ${selectedCampaign.requesterName}-এর জন্য ৳${amt.toLocaleString()} (${donorMethod}) সাদাকাহ যুক্ত হয়েছে।`
        );
        setSelectedCampaign(null);
      }
    } finally {
      setDonating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6FBF8] text-zinc-950 pb-24">
      {/* Green + White + Gold Trustworthy Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-emerald-200 px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[42px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোমে ফিরুন</span>
        </button>

        <div className="min-w-0 text-center">
          <h1 className="text-sm sm:text-lg font-extrabold text-emerald-950 truncate">
            Live Sadaqah / Donate
          </h1>
          <p className="text-[11px] text-emerald-700 font-semibold truncate">
            বিকাশ ও নগদের মাধ্যমে বিশ্বস্ত দান-সদকা
          </p>
        </div>

        <span className="min-h-[38px] px-3 rounded-xl bg-amber-100/80 border border-amber-300 text-amber-900 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
          <HandHeart className="w-4 h-4 text-emerald-700" />
          <span>সাদাকাহ</span>
        </span>
      </header>

      <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {/* 2 Primary Options */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setMode('donate')}
            className={`min-h-[54px] px-4 py-3 rounded-2xl border text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mode === 'donate'
                ? 'bg-[#16A34A] border-[#15803D] text-white shadow-md shadow-emerald-600/20'
                : 'bg-white border-emerald-200 text-emerald-950 hover:bg-emerald-50'
            }`}
          >
            <HandHeart className="w-5 h-5" />
            <span>আমি ডোনেট করবো</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('request')}
            className={`min-h-[54px] px-4 py-3 rounded-2xl border text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mode === 'request'
                ? 'bg-gradient-to-r from-amber-500 to-amber-400 border-amber-500 text-zinc-950 shadow-md shadow-amber-500/20'
                : 'bg-white border-emerald-200 text-emerald-950 hover:bg-emerald-50'
            }`}
          >
            <PlusCircle className="w-5 h-5" />
            <span>আমি ডোনেট নিবো</span>
          </button>
        </div>

        {donationSuccess && (
          <div className="p-4 rounded-2xl bg-emerald-600 text-white text-sm font-bold flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{donationSuccess}</span>
            </span>
            <button
              type="button"
              onClick={() => setDonationSuccess('')}
              className="text-xs underline shrink-0 cursor-pointer"
            >
              বন্ধ করুন
            </button>
          </div>
        )}

        {mode === 'request' ? (
          <form
            onSubmit={handleCreateCampaign}
            className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-emerald-950">
                সহায়তার আবেদন ফর্ম (ইমাম সাহেব বা মসজিদ/ব্যক্তিগত প্রয়োজন)
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                মানুষের আস্থার জন্য ছবি বা সংক্ষিপ্ত ভিডিও বার্তা আপলোড করুন।
              </p>
            </div>

            {formMessage && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold">
                {formMessage}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="text-xs font-extrabold text-zinc-800">আপনার / প্রতিষ্ঠানের নাম</label>
                <input
                  type="text"
                  required
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  placeholder="যেমন: হাফেজ মাওলানা আব্দুল করিম"
                  className="w-full h-11 px-3.5 rounded-xl border border-zinc-300 bg-white text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-extrabold text-zinc-800">কত টাকা লাগবে (টার্গেট ৳)</label>
                <input
                  type="number"
                  required
                  min={50}
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  placeholder="যেমন: 25000"
                  className="w-full h-11 px-3.5 rounded-xl border border-zinc-300 bg-white text-sm tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-extrabold text-zinc-800">কিসের জন্য টাকা লাগবে</label>
              <textarea
                required
                rows={3}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="বিস্তারিত লিখুন (এতিমখানা, চিকিৎসা, মসজিদ নির্মাণ বা জরুরি সহায়তা)..."
                className="w-full p-3.5 rounded-xl border border-zinc-300 bg-white text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="text-xs font-extrabold text-zinc-800">পেমেন্ট মাধ্যম</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['bKash', 'Nagad'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`h-11 rounded-xl border text-sm font-extrabold cursor-pointer ${
                        paymentMethod === m
                          ? 'bg-emerald-600 border-emerald-700 text-white'
                          : 'bg-zinc-50 border-zinc-300 text-zinc-800'
                      }`}
                    >
                      {m === 'bKash' ? 'বিকাশ (bKash)' : 'নগদ (Nagad)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-extrabold text-zinc-800">বিকাশ / নগদ নাম্বার</label>
                <input
                  type="tel"
                  required
                  value={paymentNumber}
                  onChange={(e) => setPaymentNumber(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full h-11 px-3.5 rounded-xl border border-zinc-300 bg-white text-sm tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            {/* Photo / Video Upload */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold text-zinc-800">
                ছবি / ভিডিও আপলোড (ইমাম সাহেবের ভিডিওর মতো)
              </label>
              <label className="min-h-[60px] px-4 py-3 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 flex items-center justify-center gap-3 cursor-pointer">
                {uploadingMedia ? (
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
                ) : (
                  <>
                    <ImagePlus className="w-5 h-5 text-emerald-700" />
                    <Video className="w-5 h-5 text-emerald-700" />
                  </>
                )}
                <span className="text-xs sm:text-sm font-bold text-emerald-900">
                  {uploadingMedia
                    ? 'আপলোড হচ্ছে...'
                    : mediaUrl
                    ? `আপলোড সম্পন্ন (${mediaType === 'video' ? 'ভিডিও' : 'ছবি'})`
                    : 'ছবি বা ভিডিও নির্বাচন করুন'}
                </span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleUploadProof}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submittingForm || uploadingMedia}
              className="w-full min-h-[48px] rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm sm:text-base font-extrabold cursor-pointer disabled:opacity-60"
            >
              {submittingForm ? 'জমা হচ্ছে...' : 'আবেদন প্রকাশ করুন'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            {loading ? (
              <div className="py-12 text-center text-sm text-zinc-500">তালিকা লোড হচ্ছে...</div>
            ) : (
              campaigns.map((camp) => {
                const pct = Math.min(
                  100,
                  Math.round((camp.raisedAmount / Math.max(1, camp.targetAmount)) * 100)
                );
                const remaining = Math.max(0, camp.targetAmount - camp.raisedAmount);
                return (
                  <article
                    key={camp.id}
                    className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-extrabold text-zinc-950">
                          {camp.requesterName}
                        </h3>
                        <p className="text-xs font-bold text-emerald-700 mt-0.5 tabular-nums">
                          {camp.paymentMethod === 'bKash' ? 'বিকাশ' : 'নগদ'}: {camp.paymentNumber} ·{' '}
                          {camp.donorsCount} জন দান করেছেন
                        </p>
                      </div>
                      <span className="text-xs font-extrabold text-amber-800 bg-amber-100/80 px-2.5 py-1 rounded-lg tabular-nums">
                        {pct}% সংগৃহীত
                      </span>
                    </div>

                    <p className="text-sm text-zinc-800 leading-relaxed">{camp.purpose}</p>

                    <CampaignMediaPreview
                      mediaUrl={camp.mediaUrl}
                      mediaType={camp.mediaType}
                      alt={camp.requesterName}
                    />

                    {/* Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="w-full h-3 rounded-full bg-emerald-100 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-600 to-amber-500 rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs font-extrabold tabular-nums">
                        <span className="text-emerald-800">
                          জমা হয়েছে: ৳{camp.raisedAmount.toLocaleString('bn-BD')}
                        </span>
                        <span className="text-zinc-600">
                          টার্গেট: ৳{camp.targetAmount.toLocaleString('bn-BD')} (বাকি ৳
                          {remaining.toLocaleString('bn-BD')})
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCampaign(camp);
                        setDonorMethod(camp.paymentMethod);
                      }}
                      className="w-full min-h-[44px] rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <HandHeart className="w-4 h-4" />
                      <span>Donate Now (বিকাশ / নগদ)</span>
                    </button>
                  </article>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Donation Checkout Modal */}
      {selectedCampaign && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleConfirmDonate}
            className="w-full max-w-md bg-white rounded-2xl border border-emerald-200 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-zinc-950">সাদাকাহ পাঠান</h3>
                <p className="text-xs text-emerald-800 font-bold mt-0.5">
                  {selectedCampaign.requesterName} · {selectedCampaign.paymentMethod}:{' '}
                  {selectedCampaign.paymentNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCampaign(null)}
                className="px-2.5 py-1 rounded-lg bg-zinc-100 text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {['100', '300', '500', '1000'].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setDonateAmount(amt)}
                  className={`h-10 rounded-xl border text-xs font-extrabold tabular-nums cursor-pointer ${
                    donateAmount === amt
                      ? 'bg-emerald-600 border-emerald-700 text-white'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  }`}
                >
                  ৳{amt}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['bKash', 'Nagad'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDonorMethod(m)}
                  className={`h-11 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    donorMethod === m
                      ? 'bg-zinc-950 border-zinc-950 text-amber-300'
                      : 'bg-white border-zinc-300 text-zinc-800'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{m === 'bKash' ? 'বিকাশ (bKash)' : 'নগদ (Nagad)'}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="number"
                min={10}
                required
                value={donateAmount}
                onChange={(e) => setDonateAmount(e.target.value)}
                placeholder="টাকার পরিমাণ"
                className="h-11 px-3 rounded-xl border border-zinc-300 text-sm font-bold tabular-nums"
              />
              <input
                type="text"
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="আপনার নাম (ঐচ্ছিক)"
                className="h-11 px-3 rounded-xl border border-zinc-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={donating}
              className="w-full min-h-[46px] rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-extrabold cursor-pointer"
            >
              {donating ? 'পাঠানো হচ্ছে...' : `৳${donateAmount || '0'} সাদাকাহ নিশ্চিত করুন`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
