import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Heart,
  HelpCircle,
  Lock,
  Pause,
  Play,
  Settings,
  Sparkles,
  Star,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface HubKidsZoneViewProps {
  currentUserName?: string;
  onBack: () => void;
}

interface ProphetStory {
  id: 'adam' | 'nuh' | 'ibrahim' | 'yusuf';
  title: string;
  durationLabel: string;
  themeGradient: string;
  emojiScene: string;
  chapters: { heading: string; line: string; visualEmoji: string }[];
}

const PROPHET_STORIES: ProphetStory[] = [
  {
    id: 'adam',
    title: 'হযরত আদম (আ)-এর গল্প',
    durationLabel: '৫ মিনিট · সৃষ্টি ও শিক্ষা',
    themeGradient: 'from-sky-400 via-cyan-300 to-emerald-300',
    emojiScene: '🌳✨🕊️',
    chapters: [
      {
        heading: '১. প্রথম মানুষ ও নবী',
        line: 'আল্লাহ তাআলা নিজ কুদরতে মাটি থেকে হযরত আদম (আ)-কে সৃষ্টি করেন এবং তাঁকে সব কিছুর নাম শিক্ষা দেন।',
        visualEmoji: '🌍✨',
      },
      {
        heading: '২. ফেরেশতাদের সম্মান',
        line: 'তাঁর জ্ঞানের মর্যাদা দেখে সব ফেরেশতা আল্লাহ তাআলার আদেশে আদম (আ)-কে সিজদা করে সম্মান জানান।',
        visualEmoji: '🕊️💫',
      },
      {
        heading: '৩. ভুল হলেই তওবা',
        line: 'ভুল হয়ে গেলে আদম (আ) ও হাওয়া (আ) আল্লাহর কাছে ক্ষমা চাইলেন — আল্লাহ সাথে সাথে ক্ষমা করে দিলেন।',
        visualEmoji: '🤲💚',
      },
      {
        heading: '৪. ছোট্ট বন্ধুদের শিক্ষা',
        line: 'আমরাও কখনো ভুল করলে তাড়াতাড়ি "আস্তাগফিরুল্লাহ" বলবো এবং সত্যের পথে থাকবো।',
        visualEmoji: '🌟😊',
      },
    ],
  },
  {
    id: 'nuh',
    title: 'হযরত নূহ (আ) ও বিশাল নৌকা',
    durationLabel: '৫ মিনিট · ধৈর্য ও বিশ্বাস',
    themeGradient: 'from-blue-500 via-sky-400 to-teal-300',
    emojiScene: '⛵🌊🌈',
    chapters: [
      {
        heading: '১. দীর্ঘদিনের দাওয়াত',
        line: 'হযরত নূহ (আ) শত শত বছর মানুষকে ভালো কথা ও এক আল্লাহর ইবাদতের দিকে ডেকেছিলেন।',
        visualEmoji: '🗣️✨',
      },
      {
        heading: '২. বিশাল কাঠের নৌকা',
        line: 'আল্লাহর আদেশে মরুভূমির মাঝে নূহ (আ) এক বিশাল মজবুত নৌকা তৈরি করলেন।',
        visualEmoji: '🔨⛵',
      },
      {
        heading: '৩. মহাপ্লাবন ও জোড়ায় জোড়ায় প্রাণী',
        line: 'নৌকায় উঠলেন ঈমানদার মানুষ এবং সব প্রাণীর জোড়া — আল্লাহ সবার হেফাজত করলেন।',
        visualEmoji: '🐘🕊️⛵',
      },
      {
        heading: '৪. ছোট্ট বন্ধুদের শিক্ষা',
        line: 'সবসময় ধৈর্য ধরতে হয় এবং আল্লাহর ওপর ভরসা রাখলে সবচেয়ে কঠিন সময়েও সাহায্য আসে।',
        visualEmoji: '🌈💛',
      },
    ],
  },
  {
    id: 'ibrahim',
    title: 'হযরত ইব্রাহিম (আ) ও ফুলের বাগান',
    durationLabel: '৫ মিনিট · সাহস ও কাবা নির্মাণ',
    themeGradient: 'from-amber-400 via-yellow-300 to-pink-300',
    emojiScene: '🌺🔥🕋',
    chapters: [
      {
        heading: '১. সত্যের সন্ধানী ইব্রাহিম',
        line: 'ছোটবেলা থেকেই হযরত ইব্রাহিম (আ) চাঁদ-সূর্য-তারা দেখে বুঝলেন — আসল সৃষ্টিকর্তা একমাত্র আল্লাহ।',
        visualEmoji: '🌙☀️⭐',
      },
      {
        heading: '২. আগুন হয়ে গেল ফুলের বাগান',
        line: 'আল্লাহ আগুনকে বললেন, "হে আগুন! ইব্রাহিমের জন্য শীতল ও নিরাপদ হয়ে যাও!" — আগুন ফুলবাগান হয়ে গেল।',
        visualEmoji: '🌺🌸✨',
      },
      {
        heading: '৩. পবিত্র কাবা ঘর নির্মাণ',
        line: 'পুত্র ইসমাইল (আ)-কে সাথে নিয়ে তিনি মক্কায় পবিত্র কাবা শরীফ নির্মাণ করেছিলেন।',
        visualEmoji: '🕋🤲',
      },
      {
        heading: '৪. ছোট্ট বন্ধুদের শিক্ষা',
        line: 'সত্য কথা বলতে কখনো ভয় পেতে নেই — আল্লাহ সত্যবাদীকে ভালোবাসেন ও রক্ষা করেন।',
        visualEmoji: '🦁💛',
      },
    ],
  },
  {
    id: 'yusuf',
    title: 'হযরত ইউসুফ (আ)-এর স্বপ্ন',
    durationLabel: '৫ মিনিট · ক্ষমা ও উদারতা',
    themeGradient: 'from-pink-400 via-rose-300 to-amber-300',
    emojiScene: '🌟🌙👑',
    chapters: [
      {
        heading: '১. এগারো তারার স্বপ্ন',
        line: 'ছোট্ট ইউসুফ (আ) স্বপ্নে দেখলেন এগারোটি তারা, চাঁদ ও সূর্য তাঁকে সিজদা করছে!',
        visualEmoji: '✨🌙⭐',
      },
      {
        heading: '২. ধৈর্য ও চরিত্রের আলো',
        line: 'অনেক কষ্ট ও বিপদের মধ্যেও ইউসুফ (আ) কখনো সত্য ও সততা ছেড়ে দেননি।',
        visualEmoji: '💎🤍',
      },
      {
        heading: '৩. মিশরের প্রিয় শাসক',
        line: 'আল্লাহ তাঁকে মিশরের মর্যাদাবান দায়িত্ব দিলেন এবং দূর্ভিক্ষের সময় তিনি সবার খাদ্য রক্ষা করলেন।',
        visualEmoji: '🌾👑',
      },
      {
        heading: '৪. সবাইকে ক্ষমা করে দিলেন',
        line: 'ভুল করা ভাইদেরও তিনি হাসিমুখে ক্ষমা করে দিলেন — ক্ষমা করাই সবচেয়ে বড় বীরত্ব!',
        visualEmoji: '🤗💖',
      },
    ],
  },
];

interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const KIDS_QUIZ: QuizQuestion[] = [
  {
    id: 'q1',
    question: 'আমাদের শেষ নবী কে?',
    options: [
      'হযরত মুহাম্মদ (সা.)',
      'হযরত ইব্রাহিম (আ.)',
      'হযরত মূসা (আ.)',
      'হযরত ঈসা (আ.)',
    ],
    correctIndex: 0,
    explanation: 'হযরত মুহাম্মদ (সা.) আমাদের প্রিয় ও সর্বশেষ নবী ও রাসূল।',
  },
  {
    id: 'q2',
    question: 'কোন নবী (আ.) আল্লাহর আদেশে বিশাল নৌকা বানিয়েছিলেন?',
    options: ['হযরত আদম (আ.)', 'হযরত নূহ (আ.)', 'হযরত ইউসুফ (আ.)', 'হযরত দাউদ (আ.)'],
    correctIndex: 1,
    explanation: 'হযরত নূহ (আ.) মহাপ্লাবনের সময় বিশাল নৌকা তৈরি করেছিলেন।',
  },
  {
    id: 'q3',
    question: 'কার জন্য আগুন ফুলের বাগানের মতো ঠান্ডা ও আরামদায়ক হয়ে গিয়েছিল?',
    options: ['হযরত ইব্রাহিম (আ.)', 'হযরত ইউনুস (আ.)', 'হযরত সুলাইমান (আ.)', 'হযরত ইসমাইল (আ.)'],
    correctIndex: 0,
    explanation: 'আল্লাহ হযরত ইব্রাহিম (আ.)-এর জন্য আগুনকে শীতল ও শান্তিময় করে দিয়েছিলেন।',
  },
  {
    id: 'q4',
    question: 'কোন নবী স্বপ্নে ১১টি তারা, চাঁদ ও সূর্য দেখেছিলেন?',
    options: ['হযরত হারুন (আ.)', 'হযরত আদম (আ.)', 'হযরত ইউসুফ (আ.)', 'হযরত ইয়াহিয়া (আ.)'],
    correctIndex: 2,
    explanation: 'ছোটবেলায় হযরত ইউসুফ (আ.) এই সুন্দর স্বপ্ন দেখেছিলেন।',
  },
];

const KIDS_STORAGE_KEY = 'peaceverse_kids_zone_state_v1';

interface LocalKidsState {
  kidName: string;
  avatarEmoji: string;
  stars: number;
  dailyLimitMinutes: number;
  secondsRemaining: number;
  lastDateStr: string;
}

function loadKidsLocalState(defaultName?: string): LocalKidsState {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const raw = localStorage.getItem(KIDS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const limitMin = Number(parsed.dailyLimitMinutes) || 20;
      const isNewDay = parsed.lastDateStr !== today;
      return {
        kidName: parsed.kidName || defaultName || 'ছোট্ট বন্ধু',
        avatarEmoji: parsed.avatarEmoji || '🦁',
        stars: Number(parsed.stars) || 20,
        dailyLimitMinutes: limitMin,
        secondsRemaining: isNewDay ? limitMin * 60 : Math.max(0, Number(parsed.secondsRemaining ?? limitMin * 60)),
        lastDateStr: today,
      };
    }
  } catch {}
  return {
    kidName: defaultName || 'ছোট্ট বন্ধু',
    avatarEmoji: '🦁',
    stars: 20,
    dailyLimitMinutes: 20,
    secondsRemaining: 20 * 60,
    lastDateStr: today,
  };
}

export const HubKidsZoneView: React.FC<HubKidsZoneViewProps> = ({
  currentUserName,
  onBack,
}) => {
  const [kidsState, setKidsState] = useState<LocalKidsState>(() => loadKidsLocalState(currentUserName));
  const [tab, setTab] = useState<'cartoon' | 'quiz' | 'stars'>('cartoon');
  const [storyLikes, setStoryLikes] = useState<Record<string, number>>({
    adam: 124,
    nuh: 98,
    ibrahim: 156,
    yusuf: 189,
  });

  // Animated Storybook player
  const [activeStoryId, setActiveStoryId] = useState<ProphetStory['id']>('adam');
  const [chapterIdx, setChapterIdx] = useState(0);
  const [storyPlaying, setStoryPlaying] = useState(true);
  const [speechEnabled, setSpeechEnabled] = useState(false);

  // Quiz state
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [confettiActive, setConfettiActive] = useState(false);

  // Parental settings modal
  const [showParentModal, setShowParentModal] = useState(false);
  const [parentAnswer, setParentAnswer] = useState('');
  const [parentUnlocked, setParentUnlocked] = useState(false);
  const [newLimitMin, setNewLimitMin] = useState(() => String(kidsState.dailyLimitMinutes));

  useEffect(() => {
    try {
      localStorage.setItem(KIDS_STORAGE_KEY, JSON.stringify(kidsState));
    } catch {}
  }, [kidsState]);

  useEffect(() => {
    fetch('/api/hubs/kids')
      .then((r) => r.json())
      .then((data) => {
        if (data?.storyLikes) setStoryLikes(data.storyLikes);
      })
      .catch(() => {});
  }, []);

  // Live daily screen-time countdown
  useEffect(() => {
    const id = window.setInterval(() => {
      setKidsState((prev) =>
        prev.secondsRemaining > 0
          ? { ...prev, secondsRemaining: prev.secondsRemaining - 1 }
          : prev
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const activeStory = useMemo(
    () => PROPHET_STORIES.find((s) => s.id === activeStoryId) || PROPHET_STORIES[0],
    [activeStoryId]
  );

  // Story chapter animation advancement
  useEffect(() => {
    if (!storyPlaying || tab !== 'cartoon' || kidsState.secondsRemaining <= 0) return;
    const id = window.setInterval(() => {
      setChapterIdx((idx) => (idx + 1) % activeStory.chapters.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [storyPlaying, tab, activeStory.chapters.length, kidsState.secondsRemaining]);

  // Optional gentle speech synthesis
  useEffect(() => {
    if (!speechEnabled || tab !== 'cartoon' || !('speechSynthesis' in window)) return;
    const ch = activeStory.chapters[chapterIdx];
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(`${ch.heading}. ${ch.line}`);
      utter.lang = 'bn-BD';
      utter.rate = 0.92;
      window.speechSynthesis.speak(utter);
    } catch {}
    return () => {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    };
  }, [speechEnabled, tab, activeStory, chapterIdx]);

  const handleLikeStory = async (storyId: ProphetStory['id']) => {
    setStoryLikes((prev) => ({ ...prev, [storyId]: (prev[storyId] || 0) + 1 }));
    await fetch(`/api/hubs/kids/story/${encodeURIComponent(storyId)}/like`, {
      method: 'POST',
    }).catch(() => {});
  };

  const currentQuestion = KIDS_QUIZ[quizIdx % KIDS_QUIZ.length];

  const handlePickOption = (optIdx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(optIdx);
    if (optIdx === currentQuestion.correctIndex) {
      setConfettiActive(true);
      setKidsState((prev) => ({ ...prev, stars: prev.stars + 10 }));
      window.setTimeout(() => setConfettiActive(false), 2600);
    }
  };

  const handleNextQuestion = () => {
    setSelectedOption(null);
    setQuizIdx((i) => (i + 1) % KIDS_QUIZ.length);
  };

  const handleUnlockParent = (e: React.FormEvent) => {
    e.preventDefault();
    if (Number(parentAnswer.trim()) === 13) {
      setParentUnlocked(true);
    }
  };

  const handleApplyParentLimit = (minutes: number) => {
    setKidsState((prev) => ({
      ...prev,
      dailyLimitMinutes: minutes,
      secondsRemaining: minutes * 60,
    }));
    setNewLimitMin(String(minutes));
    setShowParentModal(false);
    setParentUnlocked(false);
    setParentAnswer('');
  };

  const isLockedOut = kidsState.secondsRemaining <= 0;
  const starProgressPct = Math.min(100, Math.round((kidsState.stars / 100) * 100));
  const isLittleHero = kidsState.stars >= 100;

  const remMin = Math.floor(kidsState.secondsRemaining / 60);
  const remSec = kidsState.secondsRemaining % 60;

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-100 via-yellow-50 to-pink-50 text-zinc-950 pb-24">
      {/* Playful Cheerful Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b-2 border-sky-300 px-3 sm:px-6 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[42px] px-3 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white text-xs sm:text-sm font-black inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোম</span>
        </button>

        <div className="min-w-0 text-center">
          <h1 className="text-base sm:text-xl font-black text-sky-900 truncate">
            🌈 বাচ্চাদের জগৎ
          </h1>
          <p className="text-[11px] font-extrabold text-pink-600 tabular-nums truncate">
            ⭐ {kidsState.stars} স্টার · সময় বাকি: {remMin}:
            {remSec < 10 ? `0${remSec}` : remSec}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowParentModal(true)}
          className="min-h-[40px] px-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings className="w-4 h-4" />
          <span className="hidden sm:inline">মা-বাবার জন্য Settings</span>
          <span className="sm:hidden">Settings</span>
        </button>
      </header>

      <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {isLockedOut ? (
          <div className="rounded-3xl bg-white border-4 border-sky-300 p-8 text-center space-y-4 shadow-xl">
            <div className="w-20 h-20 mx-auto rounded-full bg-sky-100 flex items-center justify-center">
              <Lock className="w-10 h-10 text-sky-600" />
            </div>
            <h2 className="text-2xl font-black text-sky-950">আজকের স্ক্রিন টাইম শেষ হয়েছে! 🌙</h2>
            <p className="text-sm text-zinc-700 max-w-md mx-auto">
              এখন একটু খেলাধুলা, পড়াশোনা অথবা মা-বাবাকে সাহায্য করো। মা-বাবা চাইলে Settings থেকে সময় বাড়াতে পারবেন।
            </p>
            <button
              type="button"
              onClick={() => setShowParentModal(true)}
              className="min-h-[46px] px-6 rounded-2xl bg-sky-500 text-white text-sm font-black cursor-pointer"
            >
              মা-বাবার জন্য Settings খুলুন
            </button>
          </div>
        ) : (
          <>
            {/* 3 Fun Kid Tabs */}
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setTab('cartoon')}
                className={`min-h-[54px] px-3 rounded-2xl border-2 text-xs sm:text-base font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95 ${
                  tab === 'cartoon'
                    ? 'bg-sky-500 border-sky-600 text-white shadow-md'
                    : 'bg-white border-sky-200 text-sky-900'
                }`}
              >
                <Tv className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>কার্টুন দেখি</span>
              </button>

              <button
                type="button"
                onClick={() => setTab('quiz')}
                className={`min-h-[54px] px-3 rounded-2xl border-2 text-xs sm:text-base font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95 ${
                  tab === 'quiz'
                    ? 'bg-pink-500 border-pink-600 text-white shadow-md'
                    : 'bg-white border-pink-200 text-pink-900'
                }`}
              >
                <HelpCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>কুইজ খেলি</span>
              </button>

              <button
                type="button"
                onClick={() => setTab('stars')}
                className={`min-h-[54px] px-3 rounded-2xl border-2 text-xs sm:text-base font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95 ${
                  tab === 'stars'
                    ? 'bg-amber-400 border-amber-500 text-zinc-950 shadow-md'
                    : 'bg-white border-amber-200 text-amber-900'
                }`}
              >
                <Star className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>আমার স্টার ({kidsState.stars})</span>
              </button>
            </div>

            {tab === 'cartoon' && (
              <div className="space-y-4">
                {/* Interactive Animated Prophet Cartoon Stage */}
                <div className="rounded-3xl bg-white border-4 border-sky-300 overflow-hidden shadow-lg">
                  <div
                    className={`bg-gradient-to-br ${activeStory.themeGradient} p-6 sm:p-8 min-h-[260px] flex flex-col justify-between relative`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-black text-zinc-950 bg-white/80 px-3 py-1 rounded-xl">
                        {activeStory.title} · {activeStory.durationLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSpeechEnabled((v) => !v)}
                        className="h-9 px-3 rounded-xl bg-white/85 text-zinc-950 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        {speechEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                        <span>{speechEnabled ? 'ভয়েস চালু' : 'ভয়েস শুনুন'}</span>
                      </button>
                    </div>

                    <div className="my-5 text-center space-y-3">
                      <div className="text-5xl sm:text-6xl animate-bounce">
                        {activeStory.chapters[chapterIdx].visualEmoji}
                      </div>
                      <h2 className="text-lg sm:text-2xl font-black text-zinc-950">
                        {activeStory.chapters[chapterIdx].heading}
                      </h2>
                      <p className="text-sm sm:text-base font-bold text-zinc-900 max-w-xl mx-auto bg-white/75 rounded-2xl p-3.5">
                        {activeStory.chapters[chapterIdx].line}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {activeStory.chapters.map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setChapterIdx(idx)}
                            className={`h-2.5 rounded-full transition-all cursor-pointer ${
                              idx === chapterIdx ? 'w-8 bg-zinc-950' : 'w-2.5 bg-white/80'
                            }`}
                            aria-label={`দৃশ্য ${idx + 1}`}
                          />
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setStoryPlaying((p) => !p)}
                          className="h-10 px-4 rounded-xl bg-zinc-950 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {storyPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                          <span>{storyPlaying ? 'বিরতি' : 'চালাও'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLikeStory(activeStory.id)}
                          className="h-10 px-4 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer tabular-nums"
                        >
                          <Heart className="w-4 h-4 fill-white" />
                          <span>ভালো লেগেছে ({storyLikes[activeStory.id] || 0})</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4 Prophet Cartoon Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {PROPHET_STORIES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setActiveStoryId(st.id);
                        setChapterIdx(0);
                        setStoryPlaying(true);
                      }}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                        activeStoryId === st.id
                          ? 'bg-amber-300 border-amber-500 shadow-md scale-[1.02]'
                          : 'bg-white border-sky-200 hover:border-sky-400'
                      }`}
                    >
                      <div className="text-2xl mb-1">{st.emojiScene}</div>
                      <div className="text-xs sm:text-sm font-black text-zinc-950 leading-snug">
                        {st.title}
                      </div>
                      <div className="text-[11px] font-bold text-pink-700 mt-1 tabular-nums">
                        ❤️ {storyLikes[st.id] || 0} লাইক
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'quiz' && (
              <div className="relative rounded-3xl bg-white border-4 border-pink-300 p-5 sm:p-7 space-y-5 shadow-lg overflow-hidden">
                {/* Confetti Overlay on Right Answer */}
                {confettiActive && (
                  <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
                    <div className="bg-amber-400 text-zinc-950 px-6 py-4 rounded-3xl border-4 border-white shadow-2xl text-xl sm:text-2xl font-black animate-bounce">
                      🎉 সাবাশ! +১০ স্টার পেয়েছ! ⭐
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-pink-600 uppercase tabular-nums">
                    প্রশ্ন {(quizIdx % KIDS_QUIZ.length) + 1} / {KIDS_QUIZ.length}
                  </span>
                  <span className="text-xs font-black text-amber-700">
                    সঠিক উত্তরে +১০ স্টার ⭐
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-sky-950">
                  {currentQuestion.question}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentQuestion.options.map((opt, idx) => {
                    const isPicked = selectedOption === idx;
                    const isCorrect = idx === currentQuestion.correctIndex;
                    let cls = 'bg-sky-50 border-sky-200 text-zinc-950 hover:bg-sky-100';
                    if (selectedOption !== null) {
                      if (isCorrect) {
                        cls = 'bg-emerald-500 border-emerald-600 text-white';
                      } else if (isPicked) {
                        cls = 'bg-rose-100 border-rose-400 text-rose-900';
                      }
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handlePickOption(idx)}
                        className={`min-h-[54px] px-4 rounded-2xl border-2 text-sm sm:text-base font-black text-left transition-all cursor-pointer ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {selectedOption !== null && (
                  <div className="p-4 rounded-2xl bg-amber-100 border-2 border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                      <span>{currentQuestion.explanation}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="h-11 px-5 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-xs sm:text-sm font-black shrink-0 cursor-pointer"
                    >
                      পরের প্রশ্ন →
                    </button>
                  </div>
                )}
              </div>
            )}

            {tab === 'stars' && (
              <div className="rounded-3xl bg-white border-4 border-amber-300 p-5 sm:p-7 space-y-5 shadow-lg">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-16 h-16 rounded-3xl bg-sky-200 border-2 border-sky-400 text-4xl flex items-center justify-center shrink-0">
                      {kidsState.avatarEmoji}
                    </div>
                    <div>
                      <input
                        type="text"
                        value={kidsState.kidName}
                        onChange={(e) =>
                          setKidsState((prev) => ({ ...prev, kidName: e.target.value }))
                        }
                        className="text-xl font-black text-sky-950 bg-transparent border-b-2 border-dashed border-sky-300 focus:outline-none w-48"
                      />
                      <div className="text-xs font-extrabold text-pink-600 mt-1 tabular-nums">
                        মোট অর্জিত স্টার: ⭐ {kidsState.stars} / 100
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {['🦁', '🐰', '🐼', '🐥', '🦄'].map((emo) => (
                      <button
                        key={emo}
                        type="button"
                        onClick={() => setKidsState((p) => ({ ...p, avatarEmoji: emo }))}
                        className={`w-10 h-10 rounded-xl text-xl border-2 cursor-pointer ${
                          kidsState.avatarEmoji === emo
                            ? 'bg-amber-200 border-amber-500'
                            : 'bg-sky-50 border-sky-200'
                        }`}
                      >
                        {emo}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Progress to 100 Stars = Little Hero Badge */}
                <div className="space-y-2">
                  <div className="w-full h-5 rounded-full bg-sky-100 overflow-hidden border border-sky-200">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 via-yellow-400 to-pink-500 transition-all duration-500"
                      style={{ width: `${starProgressPct}%` }}
                    />
                  </div>
                  <div className="text-xs sm:text-sm font-black text-sky-900">
                    {isLittleHero
                      ? '🏆 অভিনন্দন! তুমি ১০০ স্টার পূরণ করে "লিটল হিরো" ব্যাজ জিতে নিয়েছ!'
                      : `আর মাত্র ${Math.max(0, 100 - kidsState.stars)} স্টার পেলেই মিলবে "লিটল হিরো" ব্যাজ!`}
                  </div>
                </div>

                <div
                  className={`p-5 rounded-2xl border-2 flex items-center gap-4 ${
                    isLittleHero
                      ? 'bg-gradient-to-r from-amber-300 to-yellow-200 border-amber-500'
                      : 'bg-zinc-50 border-zinc-200'
                  }`}
                >
                  <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center shrink-0 shadow">
                    {isLittleHero ? (
                      <Award className="w-8 h-8 text-amber-600" />
                    ) : (
                      <Sparkles className="w-8 h-8 text-sky-500" />
                    )}
                  </div>
                  <div>
                    <div className="text-base font-black text-zinc-950">
                      🎖️ &ldquo;লিটল হিরো&rdquo; ব্যাজ (১০০ স্টার)
                    </div>
                    <p className="text-xs font-bold text-zinc-700 mt-0.5">
                      {isLittleHero
                        ? 'ব্যাজ আনলক হয়েছে! তুমি সত্যিকারের কুরআন-প্রেমী লিটল হিরো।'
                        : 'কার্টুন দেখো আর কুইজ খেলে স্টার জমাতে থাকো!'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Parental Time Limit Settings Modal */}
      {showParentModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white border-4 border-sky-300 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-sky-950 flex items-center gap-2">
                <Clock className="w-5 h-5 text-sky-600" />
                <span>মা-বাবার জন্য Settings</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowParentModal(false);
                  setParentUnlocked(false);
                  setParentAnswer('');
                }}
                className="px-3 py-1 rounded-xl bg-zinc-100 text-xs font-bold cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>

            {!parentUnlocked ? (
              <form onSubmit={handleUnlockParent} className="space-y-3">
                <p className="text-xs font-bold text-zinc-700">
                  অভিভাবক যাচাই: <span className="text-sky-800 font-black">৮ + ৫ = কত?</span>
                </p>
                <input
                  type="number"
                  required
                  value={parentAnswer}
                  onChange={(e) => setParentAnswer(e.target.value)}
                  placeholder="সঠিক উত্তর লিখুন"
                  className="w-full h-11 px-3 rounded-xl border border-zinc-300 text-sm font-bold"
                />
                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-sky-600 text-white text-sm font-black cursor-pointer"
                >
                  আনলক করুন
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-bold text-zinc-700">
                  সন্তানের প্রতিদিন বাচ্চাদের জগৎ দেখার সময়সীমা ঠিক করুন (সময় শেষ হলে অটো লক হয়ে যাবে):
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[5, 15, 30, 60].map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => handleApplyParentLimit(min)}
                      className={`h-11 rounded-xl border-2 text-xs font-black cursor-pointer ${
                        Number(newLimitMin) === min
                          ? 'bg-sky-600 border-sky-700 text-white'
                          : 'bg-sky-50 border-sky-200 text-sky-950'
                      }`}
                    >
                      {min} মিনিট / দিন
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
