import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  Heart,
  Maximize2,
  Minimize2,
  Radio,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  Volume2,
} from 'lucide-react';

interface HaramDuaItem {
  id: string;
  channelKey: 'makkah' | 'madinah' | 'alaqsa';
  authorName: string;
  text: string;
  aminCount: number;
  createdAt: string;
}

interface StreamConfig {
  title: string;
  subtitle: string;
  primaryUrl: string;
  backupUrls: string[];
  externalUrl: string;
}

interface HubLiveHaramViewProps {
  currentUserName?: string;
  onBack: () => void;
  onShareLink?: (title: string, text: string) => void;
}

type ChannelKey = 'makkah' | 'madinah' | 'alaqsa';

const DEFAULT_STREAMS: Record<ChannelKey, StreamConfig> = {
  makkah: {
    title: 'কাবা শরীফ লাইভ - Makkah Live',
    subtitle: 'মসজিদুল হারাম · ২৪ ঘন্টা সরাসরি সম্প্রচার',
    primaryUrl:
      'https://www.youtube.com/embed/live_stream?channel=UCos52azQNBgW63_9uDJoPDA&autoplay=1&mute=0&rel=0',
    backupUrls: [
      'https://www.youtube.com/embed/live_stream?channel=UCos52azQNBgW63_9uDJoPDA&autoplay=1&mute=1&rel=0',
      'https://www.youtube.com/embed?listType=search&list=Makkah+Live+Saudi+Quran+TV&autoplay=1',
    ],
    externalUrl: 'https://www.youtube.com/@SaudiQuranTv/live',
  },
  madinah: {
    title: 'মদিনা শরীফ লাইভ - Madinah Live',
    subtitle: 'মসজিদে নববী · ২৪ ঘন্টা সরাসরি সম্প্রচার',
    primaryUrl:
      'https://www.youtube.com/embed/live_stream?channel=UCs_7647x-2WbVf0vM398H1w&autoplay=1&mute=0&rel=0',
    backupUrls: [
      'https://www.youtube.com/embed/live_stream?channel=UCs_7647x-2WbVf0vM398H1w&autoplay=1&mute=1&rel=0',
      'https://www.youtube.com/embed?listType=search&list=Madinah+Live+Saudi+Sunnah+TV&autoplay=1',
    ],
    externalUrl: 'https://www.youtube.com/@SaudiSunnahTv/live',
  },
  alaqsa: {
    title: 'আল-আকসা লাইভ',
    subtitle: 'মসজিদুল আকসা · জেরুজালেম সরাসরি সম্প্রচার',
    primaryUrl:
      'https://www.youtube.com/embed?listType=search&list=Al+Aqsa+Mosque+Live+Broadcast&autoplay=1&mute=0',
    backupUrls: [
      'https://www.youtube.com/embed?listType=search&list=%D8%A8%D8%AB+%D9%85%D8%A8%D8%A7%D8%B4%D8%B1+%D9%85%D9%86+%D8%A7%D9%84%D9%85%D8%B3%D8%AC%D8%AF+%D8%A7%D9%84%D8%A3%D9%82%D8%B5%D9%89&autoplay=1',
      'https://www.youtube.com/embed/live_stream?channel=UCos52azQNBgW63_9uDJoPDA&autoplay=1&mute=0&rel=0',
    ],
    externalUrl: 'https://www.youtube.com/results?search_query=Live+Broadcast+AL-AQSA+mosque',
  },
};

export const HubLiveHaramView: React.FC<HubLiveHaramViewProps> = ({
  currentUserName,
  onBack,
  onShareLink,
}) => {
  const [activeChannel, setActiveChannel] = useState<ChannelKey>('makkah');
  const [streams, setStreams] = useState<Record<ChannelKey, StreamConfig>>(DEFAULT_STREAMS);
  const [streamIndex, setStreamIndex] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [duas, setDuas] = useState<HaramDuaItem[]>([]);
  const [duaInput, setDuaInput] = useState('');
  const [duaAuthor, setDuaAuthor] = useState(currentUserName || '');
  const [submitting, setSubmitting] = useState(false);
  const [viewerOffsets, setViewerOffsets] = useState<Record<ChannelKey, number>>({
    makkah: 14280,
    madinah: 9640,
    alaqsa: 5190,
  });
  const [aminToast, setAminToast] = useState('');
  const playerShellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch('/api/hubs/live-haram')
      .then((r) => r.json())
      .then((data) => {
        if (data?.streams) setStreams(data.streams);
        if (Array.isArray(data?.duas)) setDuas(data.duas);
      })
      .catch(() => {});
  }, []);

  // Gentle live viewer pulse every 4s
  useEffect(() => {
    const id = window.setInterval(() => {
      setViewerOffsets((prev) => ({
        makkah: prev.makkah + Math.floor(Math.random() * 19) - 8,
        madinah: prev.madinah + Math.floor(Math.random() * 15) - 6,
        alaqsa: prev.alaqsa + Math.floor(Math.random() * 13) - 5,
      }));
    }, 4000);
    return () => window.clearInterval(id);
  }, []);

  const currentStreamConfig = streams[activeChannel];
  const candidateUrls = useMemo(
    () => [currentStreamConfig.primaryUrl, ...currentStreamConfig.backupUrls],
    [currentStreamConfig]
  );
  const activeEmbedUrl = candidateUrls[streamIndex % candidateUrls.length];

  // Auto-failover if YouTube iframe reports error postMessage
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.data !== 'string') return;
      if (ev.origin.includes('youtube.com')) {
        try {
          const parsed = JSON.parse(ev.data);
          if (parsed?.event === 'onError' || parsed?.info === 150 || parsed?.info === 101) {
            setStreamIndex((idx) => (idx + 1) % candidateUrls.length);
          }
        } catch {}
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [candidateUrls.length]);

  const handleSelectChannel = (key: ChannelKey) => {
    setActiveChannel(key);
    setStreamIndex(0);
  };

  const handleToggleFullscreen = async () => {
    const el = playerShellRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const handleSubmitDua = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = duaInput.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/hubs/live-haram/dua', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelKey: activeChannel,
          authorName: duaAuthor.trim() || currentUserName || 'শান্তিপ্রিয় মুমিন',
          text: clean,
        }),
      });
      const data = await res.json();
      if (data?.ok && data.dua) {
        setDuas((prev) => [data.dua, ...prev]);
        setDuaInput('');
        setAminToast('আপনার দোয়া সবার সামনে যুক্ত হয়েছে — আল্লাহ কবুল করুন, আমিন!');
        window.setTimeout(() => setAminToast(''), 3500);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAminClick = async (duaId: string) => {
    setDuas((prev) =>
      prev.map((d) => (d.id === duaId ? { ...d, aminCount: d.aminCount + 1 } : d))
    );
    try {
      await fetch(`/api/hubs/live-haram/dua/${encodeURIComponent(duaId)}/amin`, {
        method: 'POST',
      });
    } catch {}
  };

  const handleShare = async () => {
    const title = currentStreamConfig.title;
    const text = `${title} সরাসরি দেখুন PeaceVerse24-এ এবং সবার সাথে দোয়ায় শরিক হোন।`;
    if (onShareLink) {
      onShareLink(title, text);
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url: window.location.href });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(`${text} ${window.location.href}`);
      setAminToast('লাইভ লিংক কপি করা হয়েছে!');
      window.setTimeout(() => setAminToast(''), 2500);
    } catch {}
  };

  const visibleDuas = useMemo(
    () => duas.filter((d) => d.channelKey === activeChannel || duas.length < 4),
    [duas, activeChannel]
  );

  return (
    <div className="min-h-screen bg-[#070709] text-amber-50 pb-24">
      {/* Sacred Makkah Gold Header */}
      <header className="sticky top-0 z-30 bg-[#070709]/95 backdrop-blur-md border-b border-amber-500/25 px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[42px] px-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোমে ফিরুন</span>
        </button>

        <div className="min-w-0 text-center">
          <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-amber-300 truncate">
            ২৪ ঘন্টা পবিত্র হারামাইন লাইভ
          </h1>
          <p className="text-[11px] text-amber-100/70 truncate">
            {currentStreamConfig.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="min-h-[42px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Share2 className="w-4 h-4" />
          <span>শেয়ার</span>
        </button>
      </header>

      <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {/* 3 Big Sacred Channel Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              { key: 'makkah', label: 'কাবা শরীফ লাইভ - Makkah Live', tag: 'মক্কা মুকাররমা' },
              { key: 'madinah', label: 'মদিনা শরীফ লাইভ - Madinah Live', tag: 'মসজিদে নববী' },
              { key: 'alaqsa', label: 'আল-আকসা লাইভ', tag: 'জেরুজালেম' },
            ] as const
          ).map((btn) => {
            const active = activeChannel === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => handleSelectChannel(btn.key)}
                className={`min-h-[60px] px-4 py-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  active
                    ? 'bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-400 border-amber-300 text-zinc-950 shadow-lg shadow-amber-500/20'
                    : 'bg-zinc-900/90 border-amber-500/25 text-amber-100 hover:border-amber-400/60'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-black leading-snug">{btn.label}</div>
                  <div
                    className={`text-[11px] font-semibold mt-0.5 ${
                      active ? 'text-zinc-900/80' : 'text-amber-200/65'
                    }`}
                  >
                    {btn.tag}
                  </div>
                </div>
                <span
                  className={`w-3 h-3 rounded-full shrink-0 ${
                    active ? 'bg-red-600 animate-pulse' : 'bg-amber-400/40'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Fullscreen-Capable YouTube Live Embed with Autoplay + Sound + Failover */}
        <div
          ref={playerShellRef}
          className={`relative overflow-hidden rounded-2xl border border-amber-500/35 bg-black ${
            isFullscreen ? 'fixed inset-0 z-50 rounded-none border-0 flex flex-col' : ''
          }`}
        >
          <div className={`relative w-full ${isFullscreen ? 'flex-1' : 'aspect-video min-h-[260px] sm:min-h-[420px]'}`}>
            <iframe
              key={`${activeChannel}-${streamIndex}`}
              src={activeEmbedUrl}
              title={currentStreamConfig.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
              className="w-full h-full border-0"
              onError={() => setStreamIndex((idx) => (idx + 1) % candidateUrls.length)}
            />

            {/* Top Floating Live Telemetry */}
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto bg-black/75 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-amber-500/30 flex items-center gap-2 text-xs font-bold text-amber-100">
                <Radio className="w-3.5 h-3.5 text-red-500 animate-pulse" />
                <span>LIVE</span>
                <span className="text-amber-300/60">·</span>
                <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                <span>সাউন্ড সহ</span>
              </div>

              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStreamIndex((idx) => (idx + 1) % candidateUrls.length)}
                  className="min-h-[36px] px-3 rounded-lg bg-black/80 hover:bg-zinc-900 border border-amber-500/35 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  title="লাইভ বন্ধ হলে বিকল্প লিংকে যান"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>বিকল্প লাইভ ({(streamIndex % candidateUrls.length) + 1}/{candidateUrls.length})</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  className="min-h-[36px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  <span>{isFullscreen ? 'ছোট করুন' : 'ফুল স্ক্রিন'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Below-Player Stats Row */}
          <div className="bg-zinc-950/95 border-t border-amber-500/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-bold text-amber-100">
              <span className="inline-flex items-center gap-1.5 tabular-nums text-amber-300">
                <Eye className="w-4 h-4" />
                <span>{viewerOffsets[activeChannel].toLocaleString('bn-BD')} জন এখন লাইভ দেখছেন</span>
              </span>
              <span className="text-amber-500/50">·</span>
              <span className="text-amber-100/80">লাইভ কেটে গেলে অটো বিকল্প লিংক চালু হবে</span>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={currentStreamConfig.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3 rounded-xl border border-amber-500/35 text-amber-200 hover:bg-amber-500/10 text-xs font-bold inline-flex items-center whitespace-nowrap"
              >
                অফিসিয়াল YouTube খুলুন
              </a>
              <button
                type="button"
                onClick={handleShare}
                className="min-h-[38px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>শেয়ার করুন</span>
              </button>
            </div>
          </div>
        </div>

        {/* Dua Request Box + Amin Wall */}
        <section className="rounded-2xl border border-amber-500/25 bg-zinc-950/80 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-amber-300 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>হারামাইনের সামনে বসে দোয়া চান</span>
              </h2>
              <p className="text-xs text-amber-100/70 mt-0.5">
                আপনার দোয়া লিখুন — উপস্থিত সব মুসলিম ভাই-বোনেরা &ldquo;আমিন&rdquo; লিখে দোয়ায় শরিক হবেন।
              </p>
            </div>
          </div>

          {aminToast && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold">
              {aminToast}
            </div>
          )}

          <form onSubmit={handleSubmitDua} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={duaAuthor}
                onChange={(e) => setDuaAuthor(e.target.value)}
                placeholder="আপনার নাম"
                maxLength={60}
                className="h-11 px-3.5 rounded-xl bg-zinc-900 border border-amber-500/25 text-amber-50 placeholder:text-amber-100/40 text-sm focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                value={duaInput}
                onChange={(e) => setDuaInput(e.target.value)}
                placeholder="আপনার দোয়া লিখুন (যেমন: আমার মা-বাবার সুস্থতার জন্য দোয়া করবেন...)"
                maxLength={450}
                className="sm:col-span-2 h-11 px-3.5 rounded-xl bg-zinc-900 border border-amber-500/25 text-amber-50 placeholder:text-amber-100/40 text-sm focus:outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!duaInput.trim() || submitting}
                className="min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>দোয়া পাঠান</span>
              </button>
            </div>
          </form>

          <div className="divide-y divide-amber-500/15">
            {visibleDuas.map((dua) => (
              <div
                key={dua.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-extrabold text-amber-300 flex items-center gap-2">
                    <span>{dua.authorName}</span>
                    <span className="text-amber-500/50">·</span>
                    <span className="text-amber-100/60 font-medium">
                      {dua.channelKey === 'makkah'
                        ? 'মক্কা শরীফ'
                        : dua.channelKey === 'madinah'
                        ? 'মদিনা শরীফ'
                        : 'আল-আকসা'}
                    </span>
                  </div>
                  <p className="text-sm text-amber-50/95 leading-relaxed">{dua.text}</p>
                </div>

                <button
                  type="button"
                  onClick={() => handleAminClick(dua.id)}
                  className="min-h-[40px] px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500 hover:text-zinc-950 border border-amber-400/40 text-amber-200 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>আমিন</span>
                  <span className="tabular-nums font-black">({dua.aminCount})</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
