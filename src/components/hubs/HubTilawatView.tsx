import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Camera,
  Gift,
  Heart,
  Mic,
  Radio,
  ThumbsUp,
  Trophy,
  Video,
} from 'lucide-react';
import { uploadMediaFile, useResolvedMediaUrl } from '../../lib/mediaStorage';

interface TilawatContestant {
  id: string;
  qariName: string;
  country: string;
  surahName: string;
  mediaUrl: string;
  mediaType: 'video' | 'audio' | 'live_camera';
  votes: number;
  aminHearts: number;
  donatedAmount: number;
  isLive: boolean;
  createdAt: string;
}

interface HubTilawatViewProps {
  currentUserId?: string;
  currentUserName?: string;
  onBack: () => void;
}

const StageVideoPlayer: React.FC<{ contestant: TilawatContestant | null }> = ({ contestant }) => {
  const resolved = useResolvedMediaUrl(contestant?.mediaUrl);
  if (!contestant) return null;

  return (
    <div className="rounded-2xl overflow-hidden border border-amber-400/35 bg-gradient-to-br from-[#062C1E] via-[#041D14] to-black">
      <div className="aspect-video relative flex items-center justify-center">
        {resolved && contestant.mediaType === 'video' ? (
          <video
            key={resolved}
            src={resolved}
            controls
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="p-6 text-center space-y-3">
            <div className="w-20 h-20 mx-auto rounded-full bg-amber-400/15 border-2 border-amber-400 flex items-center justify-center">
              <Mic className="w-9 h-9 text-amber-300 animate-pulse" />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-amber-300">
                <Radio className="w-3.5 h-3.5 text-red-500 animate-pulse" />
                <span>মসজিদ লাইভ তেলাওয়াত মঞ্চ</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-white mt-1">
                {contestant.qariName}
              </h3>
              <p className="text-sm text-emerald-200 font-semibold mt-0.5">
                {contestant.surahName} · {contestant.country}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const HubTilawatView: React.FC<HubTilawatViewProps> = ({
  currentUserId,
  currentUserName,
  onBack,
}) => {
  const [tab, setTab] = useState<'watch' | 'recite'>('watch');
  const [contestants, setContestants] = useState<TilawatContestant[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  // Recite form state
  const [qariName, setQariName] = useState(currentUserName || '');
  const [surahName, setSurahName] = useState('সূরা আর-রহমান');
  const [country, setCountry] = useState('বাংলাদেশ 🇧🇩');
  const [cameraActive, setCameraActive] = useState(false);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Donate modal
  const [donateTarget, setDonateTarget] = useState<TilawatContestant | null>(null);
  const [donateAmount, setDonateAmount] = useState('200');

  const fetchList = () => {
    fetch('/api/hubs/tilawat')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.contestants)) {
          setContestants(data.contestants);
          if (!activeId && data.contestants[0]) {
            setActiveId(data.contestants[0].id);
          }
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchList();
    const id = window.setInterval(fetchList, 6000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const handleGoLive = async () => {
    if (!qariName.trim() || !surahName.trim()) {
      setStatusNotice('লাইভে যাওয়ার আগে আপনার নাম এবং সূরার নাম লিখুন।');
      return;
    }

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        streamRef.current = media;
        setCameraActive(true);
        if (videoRef.current) {
          videoRef.current.srcObject = media;
        }
      } catch {
        setStatusNotice('ক্যামেরা অনুমোদন পাওয়া যায়নি — অডিও/প্রোফাইল লাইভে যুক্ত হচ্ছে।');
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/hubs/tilawat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qariName: qariName.trim(),
          surahName: surahName.trim(),
          country,
          mediaUrl: uploadedVideoUrl,
          mediaType: uploadedVideoUrl ? 'video' : 'live_camera',
        }),
      });
      const data = await res.json();
      if (data?.ok && data.contestant) {
        setContestants((prev) => [data.contestant, ...prev]);
        setActiveId(data.contestant.id);
        setStatusNotice('মাশাআল্লাহ! আপনি লাইভ তেলাওয়াত প্রতিযোগিতায় যুক্ত হয়েছেন।');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadRecitation = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadMediaFile(file, { creatorId: currentUserId });
    setUploadedVideoUrl(url);
    setStatusNotice('তেলাওয়াত ভিডিও আপলোড সম্পন্ন হয়েছে! এখন "লাইভে যাও" চাপুন।');
  };

  const handleVote = async (id: string) => {
    setContestants((prev) =>
      [...prev]
        .map((c) => (c.id === id ? { ...c, votes: c.votes + 1 } : c))
        .sort((a, b) => b.votes - a.votes)
    );
    await fetch(`/api/hubs/tilawat/${encodeURIComponent(id)}/vote`, { method: 'POST' }).catch(() => {});
  };

  const handleAmin = async (id: string) => {
    setContestants((prev) =>
      prev.map((c) => (c.id === id ? { ...c, aminHearts: c.aminHearts + 1 } : c))
    );
    await fetch(`/api/hubs/tilawat/${encodeURIComponent(id)}/amin`, { method: 'POST' }).catch(() => {});
  };

  const handleDonateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!donateTarget) return;
    const amt = Number(donateAmount);
    if (!Number.isFinite(amt) || amt < 10) return;
    const res = await fetch(`/api/hubs/tilawat/${encodeURIComponent(donateTarget.id)}/donate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: amt }),
    });
    const data = await res.json();
    if (data?.ok && data.contestant) {
      setContestants((prev) =>
        prev.map((c) => (c.id === data.contestant.id ? data.contestant : c))
      );
      setDonateTarget(null);
    }
  };

  const sorted = [...contestants].sort((a, b) => b.votes - a.votes);
  const topWinner = sorted[0] || null;
  const activeContestant = sorted.find((c) => c.id === activeId) || topWinner;

  return (
    <div className="min-h-screen bg-[#042419] text-amber-50 pb-24">
      <header className="sticky top-0 z-30 bg-[#042419]/95 backdrop-blur-md border-b border-amber-400/25 px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onBack();
          }}
          className="min-h-[42px] px-3 rounded-xl bg-emerald-900/70 hover:bg-emerald-800 text-amber-100 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোমে ফিরুন</span>
        </button>

        <div className="min-w-0 text-center">
          <h1 className="text-sm sm:text-lg font-extrabold text-amber-300 truncate">
            লাইভ তেলাওয়াত প্রতিযোগিতা
          </h1>
          <p className="text-[11px] text-emerald-200 font-semibold truncate">
            প্রতি শুক্রবার রাত ৯টা · কুরআনের সুমধুর আসর
          </p>
        </div>

        <span className="min-h-[38px] px-3 rounded-xl bg-amber-500 text-zinc-950 text-xs font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0">
          <Trophy className="w-3.5 h-3.5" />
          <span>শুক্রবার ৯টা</span>
        </span>
      </header>

      <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {/* Top Winner Banner */}
        {topWinner && (
          <div className="rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-zinc-950 p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-xl bg-zinc-950 text-amber-300 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </span>
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-zinc-900">
                  সবচেয়ে বেশি ভোট · Winner শীর্ষে
                </div>
                <div className="text-base sm:text-lg font-black">{topWinner.qariName}</div>
                <div className="text-xs font-bold text-zinc-800">
                  {topWinner.surahName} · {topWinner.votes.toLocaleString('bn-BD')} ভোট
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setTab('watch');
                setActiveId(topWinner.id);
              }}
              className="min-h-[40px] px-4 rounded-xl bg-zinc-950 text-amber-300 text-xs font-extrabold whitespace-nowrap cursor-pointer"
            >
              বিজয়ীর তেলাওয়াত শুনুন
            </button>
          </div>
        )}

        {/* 2 Mode Tabs */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTab('watch')}
            className={`min-h-[50px] px-4 rounded-2xl border text-sm font-extrabold cursor-pointer ${
              tab === 'watch'
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-emerald-950/70 border-emerald-800 text-emerald-100 hover:bg-emerald-900/70'
            }`}
          >
            আমি দেখবো ও ভোট দিবো
          </button>
          <button
            type="button"
            onClick={() => setTab('recite')}
            className={`min-h-[50px] px-4 rounded-2xl border text-sm font-extrabold cursor-pointer ${
              tab === 'recite'
                ? 'bg-amber-500 border-amber-300 text-zinc-950'
                : 'bg-emerald-950/70 border-emerald-800 text-emerald-100 hover:bg-emerald-900/70'
            }`}
          >
            আমি তেলাওয়াত করবো
          </button>
        </div>

        {statusNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-800/80 border border-amber-400/40 text-amber-100 text-xs font-bold">
            {statusNotice}
          </div>
        )}

        {tab === 'recite' ? (
          <div className="rounded-2xl border border-emerald-700/70 bg-emerald-950/70 p-4 sm:p-6 space-y-4">
            <h2 className="text-base sm:text-lg font-extrabold text-amber-300">
              প্রতিযোগিতায় তেলাওয়াত করুন
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={qariName}
                onChange={(e) => setQariName(e.target.value)}
                placeholder="আপনার নাম"
                className="h-11 px-3.5 rounded-xl bg-[#031A12] border border-emerald-700 text-white text-sm"
              />
              <input
                type="text"
                value={surahName}
                onChange={(e) => setSurahName(e.target.value)}
                placeholder="কোন সূরা পড়বেন (যেমন: সূরা মুলক)"
                className="h-11 px-3.5 rounded-xl bg-[#031A12] border border-emerald-700 text-white text-sm"
              />
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="দেশ"
                className="h-11 px-3.5 rounded-xl bg-[#031A12] border border-emerald-700 text-white text-sm"
              />
            </div>

            {cameraActive && (
              <div className="rounded-xl overflow-hidden border border-amber-400/40 bg-black aspect-video relative">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={stopCamera}
                  className="absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                >
                  ক্যামেরা বন্ধ করুন
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleGoLive}
                disabled={submitting}
                className="min-h-[46px] px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-black inline-flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>{submitting ? 'যুক্ত হচ্ছে...' : 'লাইভে যাও'}</span>
              </button>

              <label className="min-h-[46px] px-4 rounded-xl bg-emerald-900 hover:bg-emerald-800 border border-emerald-600 text-emerald-100 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer">
                <Video className="w-4 h-4" />
                <span>{uploadedVideoUrl ? 'ভিডিও যুক্ত হয়েছে' : 'রেকর্ডেড ভিডিও দিন (ঐচ্ছিক)'}</span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleUploadRecitation}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <StageVideoPlayer contestant={activeContestant} />

            {/* Live Contestants List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-amber-200">
                  অংশগ্রহণকারী ক্বারীগণ ({sorted.length} জন)
                </h2>
                <span className="text-xs text-emerald-200/80">প্রতি ৬ সেকেন্ডে লাইভ ভোট আপডেট</span>
              </div>

              {sorted.map((item, idx) => (
                <div
                  key={item.id}
                  onClick={() => setActiveId(item.id)}
                  className={`rounded-2xl border p-4 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    activeContestant?.id === item.id
                      ? 'bg-emerald-900/90 border-amber-400'
                      : 'bg-emerald-950/80 border-emerald-800 hover:border-emerald-600'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-amber-300 tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="text-base font-extrabold text-white">{item.qariName}</span>
                      {idx === 0 && (
                        <span className="text-xs font-black text-amber-300">· ★ Winner</span>
                      )}
                    </div>
                    <p className="text-xs text-emerald-200">
                      {item.surahName} · {item.country} · হাদিয়া: ৳
                      {item.donatedAmount.toLocaleString('bn-BD')}
                    </p>
                  </div>

                  <div
                    className="flex flex-wrap items-center gap-2 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleVote(item.id)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer tabular-nums"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>VOTE ({item.votes})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAmin(item.id)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-amber-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer tabular-nums"
                    >
                      <Heart className="w-3.5 h-3.5 text-rose-400" />
                      <span>AMIN ({item.aminHearts})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDonateTarget(item)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white text-emerald-950 hover:bg-amber-100 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Gift className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Donate</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Qari Gift/Donate Modal */}
      {donateTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleDonateSubmit}
            className="w-full max-w-sm rounded-2xl bg-white text-zinc-950 p-5 space-y-4"
          >
            <h3 className="text-base font-extrabold">{donateTarget.qariName}-কে হাদিয়া দিন</h3>
            <div className="grid grid-cols-3 gap-2">
              {['100', '200', '500'].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setDonateAmount(amt)}
                  className={`h-10 rounded-xl border text-xs font-extrabold cursor-pointer ${
                    donateAmount === amt
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-zinc-50 border-zinc-300'
                  }`}
                >
                  ৳{amt}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={10}
              value={donateAmount}
              onChange={(e) => setDonateAmount(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-zinc-300 text-sm font-bold tabular-nums"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDonateTarget(null)}
                className="h-10 px-4 rounded-xl bg-zinc-100 text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="h-10 px-5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
              >
                হাদিয়া পাঠান
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
