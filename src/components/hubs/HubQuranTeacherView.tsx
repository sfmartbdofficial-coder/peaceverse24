import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CloudOff,
  Coins,
  Download,
  Flame,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Share2,
  Square,
  Trophy,
  Volume2,
  WifiOff,
} from 'lucide-react';
import {
  ALL_114_SURAHS,
  AMPARA_SURAHS,
  evaluateQuranRecitation,
  OFFLINE_SURAHS_DATA,
  QAIDA_LESSONS,
  QuranAyatItem,
  QuranSurahCatalogItem,
  RECITER_VOICES,
  RecitationEvaluationResult,
  ReciterVoiceId,
} from '../../data/quranTeacherData';
import {
  checkAndTriggerNinePmReport,
  downloadQuranCertificatePng,
  loadQuranTeacherState,
  QuranTeacherProgressState,
  recordStudySeconds,
  saveQuranTeacherState,
} from '../../utils/quranTeacherStorage';
import { QuranParentDashboardModal } from './QuranParentDashboardModal';

interface LeaderboardLearner {
  id: string;
  name: string;
  avatarUrl: string;
  peaceCoins: number;
  streakDays: number;
  surahsFinished: number;
  minutesLearned: number;
}

interface HubQuranTeacherViewProps {
  currentUserId?: string;
  currentUserName?: string;
  currentUserAvatar?: string;
  peaceCoins?: number;
  onEarnPeaceCoins?: (amount: number) => void;
  onBack: () => void;
  onShareCertificate?: (title: string, text: string) => void;
}

type QuranScreen = 'home' | 'level' | 'learning' | 'certificate';

export const HubQuranTeacherView: React.FC<HubQuranTeacherViewProps> = ({
  currentUserId,
  currentUserName = 'Peaceverse Learner',
  currentUserAvatar,
  peaceCoins = 0,
  onEarnPeaceCoins,
  onBack,
  onShareCertificate,
}) => {
  const [screen, setScreen] = useState<QuranScreen>('home');
  const [selectedLevel, setSelectedLevel] = useState<'qaida' | 'ampara' | 'full'>('ampara');
  const [state, setState] = useState<QuranTeacherProgressState>(() => loadQuranTeacherState());
  const [weeklyLearners, setWeeklyLearners] = useState<LeaderboardLearner[]>([]);
  const [showParentDashboard, setShowParentDashboard] = useState(false);
  const [ninePmBanner, setNinePmBanner] = useState<string | null>(null);

  // Surah Browser state
  const [surahSearch, setSurahSearch] = useState('');
  const [offlineOnly, setOfflineOnly] = useState(false);
  const [downloadingSurahNum, setDownloadingSurahNum] = useState<number | null>(null);

  // Active Learning screen state
  const [activeSurah, setActiveSurah] = useState<QuranSurahCatalogItem>(ALL_114_SURAHS[0]);
  const [ayats, setAyats] = useState<QuranAyatItem[]>(OFFLINE_SURAHS_DATA[1]);
  const [loadingAyats, setLoadingAyats] = useState(false);
  const [ayatIndex, setAyatIndex] = useState(0);
  const [selectedVoice, setSelectedVoice] = useState<ReciterVoiceId>('mishary');
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);

  // AI Mic + Recording + Evaluation state
  const [isRecording, setIsRecording] = useState(false);
  const [micCountdown, setMicCountdown] = useState(15);
  const [evaluating, setEvaluating] = useState(false);
  const [evalResult, setEvalResult] = useState<RecitationEvaluationResult | null>(null);
  const [practiceFallbackInput, setPracticeFallbackInput] = useState('');
  const [micPermissionNote, setMicPermissionNote] = useState<string | null>(null);
  const [earnedBannerText, setEarnedBannerText] = useState<string | null>(null);
  const [certificateDateLabel, setCertificateDateLabel] = useState('');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const spokenChunksRef = useRef<string[]>([]);
  const audioBlobChunksRef = useRef<Blob[]>([]);
  const recordStartedAtRef = useRef<number>(0);
  const micTimerRef = useRef<number | null>(null);
  const autoNextTimerRef = useRef<number | null>(null);

  const updateState = useCallback((updater: (prev: QuranTeacherProgressState) => QuranTeacherProgressState) => {
    setState((prev) => {
      const next = updater(prev);
      saveQuranTeacherState(next);
      return next;
    });
  }, []);

  // Load weekly learners leaderboard + check 9 PM parent notification
  useEffect(() => {
    fetch('/api/hubs/quran-teacher')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.weeklyLeaderboard)) {
          setWeeklyLearners(data.weeklyLeaderboard);
        }
      })
      .catch(() => {});

    const alertMsg = checkAndTriggerNinePmReport(state, (next) => {
      setState(next);
      saveQuranTeacherState(next);
    });
    if (alertMsg) setNinePmBanner(alertMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Study minutes tracker while inside Learning screen
  useEffect(() => {
    if (screen !== 'learning') return;
    const id = window.setInterval(() => {
      updateState((prev) => recordStudySeconds(prev, 5));
    }, 5000);
    return () => window.clearInterval(id);
  }, [screen, updateState]);

  useEffect(() => {
    return () => {
      if (micTimerRef.current) window.clearInterval(micTimerRef.current);
      if (autoNextTimerRef.current) window.clearTimeout(autoNextTimerRef.current);
      audioRef.current?.pause();
      try {
        recognitionRef.current?.stop();
      } catch {}
      try {
        mediaRecorderRef.current?.stop();
      } catch {}
    };
  }, []);

  const currentAyat = ayats[ayatIndex] || ayats[0];

  const syncServerProgress = useCallback(
    (coinsDelta: number, nextSurahsFinished: number, nextStreak: number, minsDelta = 1) => {
      fetch('/api/hubs/quran-teacher/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUserId || 'learner-guest',
          name: currentUserName,
          coinsEarned: coinsDelta,
          minutesAdded: minsDelta,
          surahsFinished: nextSurahsFinished,
          streakDays: nextStreak,
        }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data?.weeklyLeaderboard)) {
            setWeeklyLearners(data.weeklyLeaderboard);
          }
        })
        .catch(() => {});
    },
    [currentUserId, currentUserName]
  );

  // Fetch Surah Ayats (Offline cache -> Built-in -> Network AlQuran Cloud)
  const loadSurahAyats = useCallback(
    async (surah: QuranSurahCatalogItem, saveForOffline = false): Promise<QuranAyatItem[]> => {
      if (surah.ayats && surah.ayats.length > 0) {
        return surah.ayats;
      }
      if (OFFLINE_SURAHS_DATA[surah.number]) {
        return OFFLINE_SURAHS_DATA[surah.number];
      }
      if (state.offlineSurahs[surah.number]?.length) {
        return state.offlineSurahs[surah.number];
      }

      const res = await fetch(
        `https://api.alquran.cloud/v1/surah/${surah.number}/editions/quran-uthmani,bn.bengali,en.transliteration`
      );
      if (res.ok) {
        const json = await res.json();
        const editions = Array.isArray(json?.data) ? json.data : [];
        const arEd = editions[0]?.ayahs || [];
        const bnEd = editions[1]?.ayahs || [];
        const trEd = editions[2]?.ayahs || [];
        const parsed: QuranAyatItem[] = arEd.map((a: any, idx: number) => ({
          numberInSurah: Number(a.numberInSurah) || idx + 1,
          globalNumber: Number(a.number) || surah.startGlobalAyah + idx,
          arabic: String(a.text || ''),
          banglaTranslit: String(trEd[idx]?.text || ''),
          banglaMeaning: String(bnEd[idx]?.text || ''),
        }));
        if (parsed.length > 0) {
          if (saveForOffline) {
            updateState((prev) => ({
              ...prev,
              offlineSurahs: { ...prev.offlineSurahs, [surah.number]: parsed },
            }));
          }
          return parsed;
        }
      }
      throw new Error('Could not load Surah online');
    },
    [state.offlineSurahs, updateState]
  );

  const handleOpenSurah = async (surah: QuranSurahCatalogItem, startAyatIdx = 0) => {
    setActiveSurah(surah);
    setEvalResult(null);
    setEarnedBannerText(null);
    setScreen('learning');
    setLoadingAyats(true);
    try {
      const loaded = await loadSurahAyats(surah, true);
      setAyats(loaded);
      const boundedIdx = Math.max(0, Math.min(loaded.length - 1, startAyatIdx));
      setAyatIndex(boundedIdx);
      updateState((prev) => ({
        ...prev,
        lastLesson: {
          surahNumber: surah.number,
          surahName: `${surah.englishName} (${surah.banglaName})`,
          ayatIndex: boundedIdx,
          level: surah.level,
        },
      }));
    } catch {
      // Graceful slow-internet fallback if offline & uncached
      setAyats([
        {
          numberInSurah: 1,
          globalNumber: surah.startGlobalAyah,
          arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
          banglaTranslit: 'বিসমিল্লা-হির রাহমা-নির রাহীম',
          banglaMeaning:
            'অফলাইনে পূর্ণ সূরা পেতে ইন্টারনেট থাকা অবস্থায় Download বাটনে চাপ দিন।',
        },
      ]);
      setAyatIndex(0);
    } finally {
      setLoadingAyats(false);
    }
  };

  const handleDownloadOffline = async (surah: QuranSurahCatalogItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setDownloadingSurahNum(surah.number);
    try {
      const loaded = await loadSurahAyats(surah, true);
      updateState((prev) => ({
        ...prev,
        offlineSurahs: { ...prev.offlineSurahs, [surah.number]: loaded },
      }));
    } finally {
      setDownloadingSurahNum(null);
    }
  };

  // Play Recitation Audio (Selected Voice + Normal or Slow Speed + Web Speech fallback)
  const playRecitationAudio = useCallback(
    (playbackRate = 1.0) => {
      if (!currentAyat) return;
      const voice = RECITER_VOICES.find((v) => v.id === selectedVoice) || RECITER_VOICES[0];
      const finalRate = playbackRate < 0.85 ? playbackRate : voice.speechRate;
      const cdnUrl = `https://cdn.islamic.network/quran/audio/128/${voice.cdnPath}/${currentAyat.globalNumber}.mp3`;

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = cdnUrl;
        audioRef.current.playbackRate = finalRate;
        setIsAudioPlaying(true);
        audioRef.current.play().catch(() => {
          // Offline / Bangladeshi Hujur Web Speech synthesis fallback
          if ('speechSynthesis' in window) {
            try {
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(currentAyat.arabic);
              utter.lang = 'ar-SA';
              utter.rate = Math.max(0.55, finalRate * 0.9);
              utter.onend = () => setIsAudioPlaying(false);
              window.speechSynthesis.speak(utter);
            } catch {
              setIsAudioPlaying(false);
            }
          } else {
            setIsAudioPlaying(false);
          }
        });
      }
    },
    [currentAyat, selectedVoice]
  );

  // Finish Surah & Award +50 Peace Coins + Certificate
  const finishSurahAndShowCertificate = useCallback(() => {
    const alreadyFinished = state.finishedSurahNumbers.includes(activeSurah.number);
    const nextFinished = alreadyFinished
      ? state.finishedSurahNumbers
      : [...state.finishedSurahNumbers, activeSurah.number];

    onEarnPeaceCoins?.(50);
    updateState((prev) => ({
      ...recordStudySeconds(prev, 45),
      peaceCoinsEarned: prev.peaceCoinsEarned + 50,
      finishedSurahNumbers: nextFinished,
    }));
    syncServerProgress(50, nextFinished.length, state.streakDays + 1, 2);

    setCertificateDateLabel(
      new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    );
    setScreen('certificate');
  }, [activeSurah.number, onEarnPeaceCoins, state.finishedSurahNumbers, state.streakDays, syncServerProgress, updateState]);

  const advanceToNextAyat = useCallback(() => {
    if (ayatIndex + 1 < ayats.length) {
      const nextIdx = ayatIndex + 1;
      setAyatIndex(nextIdx);
      setEvalResult(null);
      setEarnedBannerText(null);
      updateState((prev) => ({
        ...prev,
        lastLesson: {
          surahNumber: activeSurah.number,
          surahName: `${activeSurah.englishName} (${activeSurah.banglaName})`,
          ayatIndex: nextIdx,
          level: activeSurah.level,
        },
      }));
    } else {
      finishSurahAndShowCertificate();
    }
  }, [ayatIndex, ayats.length, activeSurah, finishSurahAndShowCertificate, updateState]);

  const applyEvaluationResult = useCallback(
    (result: RecitationEvaluationResult) => {
      setEvalResult(result);

      // Record mistaken Arabic words for Parent Dashboard
      if (result.missingWords.length > 0) {
        updateState((prev) => {
          const updated = { ...prev.mistakenWordsCount };
          result.missingWords.forEach((w) => {
            updated[w] = (updated[w] || 0) + 1;
          });
          return { ...recordStudySeconds(prev, 20), mistakenWordsCount: updated };
        });
      } else {
        updateState((prev) => recordStudySeconds(prev, 20));
      }

      if (result.score >= 90) {
        onEarnPeaceCoins?.(10);
        updateState((prev) => ({
          ...prev,
          peaceCoinsEarned: prev.peaceCoinsEarned + 10,
        }));
        syncServerProgress(10, state.finishedSurahNumbers.length, state.streakDays, 1);
        setEarnedBannerText('MashaAllah! Excellent · +10 Peace Coins');

        if (autoNextTimerRef.current) window.clearTimeout(autoNextTimerRef.current);
        autoNextTimerRef.current = window.setTimeout(() => {
          advanceToNextAyat();
        }, 2000);
      } else if (result.score < 50) {
        // Auto play correct audio when score < 50%
        window.setTimeout(() => {
          playRecitationAudio(0.85);
        }, 450);
      }
    },
    [
      advanceToNextAyat,
      onEarnPeaceCoins,
      playRecitationAudio,
      state.finishedSurahNumbers.length,
      state.streakDays,
      syncServerProgress,
      updateState,
    ]
  );

  // Stop Recording & Evaluate Recitation
  const stopAndEvaluateRecording = useCallback(
    async (manualSpokenOverride?: string) => {
      if (micTimerRef.current) {
        window.clearInterval(micTimerRef.current);
        micTimerRef.current = null;
      }
      setIsRecording(false);
      setEvaluating(true);

      try {
        recognitionRef.current?.stop();
      } catch {}

      const elapsedSec = Math.max(1, (Date.now() - recordStartedAtRef.current) / 1000);
      const spokenText = (manualSpokenOverride ?? spokenChunksRef.current.join(' ')).trim();

      let audioBase64 = '';
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          const mr = mediaRecorderRef.current!;
          mr.onstop = () => resolve();
          mr.stop();
        });
        mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      }

      if (!spokenText && audioBlobChunksRef.current.length > 0) {
        try {
          const blob = new Blob(audioBlobChunksRef.current, { type: 'audio/webm' });
          if (blob.size > 400 && blob.size < 2_500_000) {
            audioBase64 = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => {
                const resStr = String(reader.result || '');
                resolve(resStr.includes(',') ? resStr.split(',')[1] : '');
              };
              reader.readAsDataURL(blob);
            });
          }
        } catch {}
      }

      // Fast server AI evaluation -> deterministic offline Arabic Tajweed evaluator fallback
      try {
        const res = await fetch('/api/hubs/quran-teacher/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            expectedArabic: currentAyat.arabic,
            spokenText,
            durationSeconds: elapsedSec,
            audioBase64,
            audioMimeType: 'audio/webm',
          }),
        });
        const data = await res.json();
        if (data?.ok && data.evaluation) {
          applyEvaluationResult(data.evaluation);
          setEvaluating(false);
          return;
        }
      } catch {}

      const localEval = evaluateQuranRecitation(currentAyat.arabic, spokenText, elapsedSec);
      applyEvaluationResult(localEval);
      setEvaluating(false);
    },
    [applyEvaluationResult, currentAyat]
  );

  // Start 15-Second Speech-to-Text + Audio Mic Capture
  const handleStartMic = async () => {
    if (isRecording) {
      void stopAndEvaluateRecording();
      return;
    }
    if (!currentAyat) return;

    audioRef.current?.pause();
    setEvalResult(null);
    setEarnedBannerText(null);
    setMicPermissionNote(null);
    spokenChunksRef.current = [];
    audioBlobChunksRef.current = [];
    recordStartedAtRef.current = Date.now();
    setMicCountdown(15);
    setIsRecording(true);

    // 1. Speech-to-Text (Arabic ar-SA)
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = 'ar-SA';
        rec.interimResults = true;
        rec.continuous = true;
        rec.onresult = (event: any) => {
          const collected: string[] = [];
          for (let i = 0; i < event.results.length; i++) {
            const t = event.results[i]?.[0]?.transcript;
            if (t) collected.push(t);
          }
          spokenChunksRef.current = collected;
        };
        rec.onerror = () => {};
        rec.start();
        recognitionRef.current = rec;
      } catch {}
    }

    // 2. MediaRecorder Audio Capture (for Gemini Audio fallback if STT empty)
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioBlobChunksRef.current.push(ev.data);
        };
        mediaRecorderRef.current = mr;
        mr.start();
      } catch {
        setMicPermissionNote(
          'মাইক্রোফোন অনুমতি না থাকলে নিচের বক্সে তেলাওয়াতের আরবি শব্দ দিয়েও AI চেক করতে পারবেন।'
        );
      }
    }

    micTimerRef.current = window.setInterval(() => {
      setMicCountdown((c) => {
        if (c <= 1) {
          void stopAndEvaluateRecording();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  };

  const totalPeaceCoinsDisplay = peaceCoins + state.peaceCoinsEarned;
  const levelSurahs = useMemo(() => {
    const base =
      selectedLevel === 'qaida'
        ? QAIDA_LESSONS
        : selectedLevel === 'ampara'
        ? AMPARA_SURAHS
        : ALL_114_SURAHS;
    const q = surahSearch.trim().toLowerCase();
    return base.filter((s) => {
      const isCachedOffline =
        Boolean(s.ayats?.length) ||
        Boolean(OFFLINE_SURAHS_DATA[s.number]) ||
        Boolean(state.offlineSurahs[s.number]);
      if (offlineOnly && !isCachedOffline) return false;
      if (!q) return true;
      return (
        s.englishName.toLowerCase().includes(q) ||
        s.banglaName.toLowerCase().includes(q) ||
        s.arabicName.includes(q) ||
        String(s.number) === q
      );
    });
  }, [selectedLevel, surahSearch, offlineOnly, state.offlineSurahs]);

  const avatarFallback = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
    currentUserName
  )}&backgroundColor=0E5A3D`;

  return (
    <div className="min-h-screen bg-white text-zinc-950 pb-24">
      <audio
        ref={audioRef}
        onEnded={() => setIsAudioPlaying(false)}
        onError={() => setIsAudioPlaying(false)}
        className="hidden"
      />

      {/* Top Islamic Green & Gold Header */}
      <header className="sticky top-0 z-30 bg-[#0E5A3D] text-white border-b-2 border-[#D4AF37] px-3 sm:px-6 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            if (screen !== 'home') {
              audioRef.current?.pause();
              setScreen('home');
            } else {
              onBack();
            }
          }}
          className="min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{screen === 'home' ? 'Home' : 'Back'}</span>
        </button>

        <div className="min-w-0 text-center">
          <h1 className="text-sm sm:text-lg font-extrabold text-[#D4AF37] truncate">
            AI Quran Teacher
          </h1>
          <p className="text-[11px] text-emerald-100 truncate">
            শুদ্ধ কুরআন ও তাজভীদ শিক্ষা · বিজ্ঞাপনমুক্ত
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowParentDashboard(true)}
          className="min-h-[40px] px-3 rounded-xl bg-[#D4AF37] hover:brightness-105 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BarChart3 className="w-4 h-4" />
          <span className="hidden sm:inline">Parent Report</span>
          <span className="sm:hidden">Parent</span>
        </button>
      </header>

      <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {ninePmBanner && (
          <div className="p-3.5 rounded-2xl bg-[#0E5A3D] text-white border border-[#D4AF37] flex items-center justify-between gap-2 text-xs font-bold">
            <span>🔔 {ninePmBanner}</span>
            <button
              type="button"
              onClick={() => setNinePmBanner(null)}
              className="underline shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {/* ==================== SCREEN 1: HOME SCREEN ==================== */}
        {screen === 'home' && (
          <div className="space-y-6">
            {/* Top Learner Summary Card */}
            <section className="rounded-2xl border-2 border-[#0E5A3D]/20 bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3">
                <img
                  src={currentUserAvatar || avatarFallback}
                  alt={currentUserName}
                  className="w-12 h-12 rounded-full object-cover border-2 border-[#D4AF37] shrink-0"
                />
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-zinc-950">
                    {currentUserName}
                  </h2>
                  <p className="text-xs font-semibold text-[#0E5A3D]">
                    আজ শিখেছেন: {Math.round(state.todaySecondsLearned / 60)} মিনিট · {state.finishedSurahNumbers.length} সূরা সম্পন্ন
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 text-sm font-extrabold tabular-nums">
                <div className="flex items-center gap-1.5 text-amber-700">
                  <Coins className="w-5 h-5 text-[#D4AF37]" />
                  <span>{totalPeaceCoinsDisplay.toLocaleString()} Peace Coins</span>
                </div>
                <span className="text-zinc-300">|</span>
                <div className="flex items-center gap-1.5 text-[#0E5A3D]">
                  <Flame className="w-5 h-5 text-orange-500" />
                  <span>{state.streakDays} Day Streak</span>
                </div>
              </div>
            </section>

            {/* 3 Level Cards */}
            <section className="space-y-3">
              <h2 className="text-base sm:text-lg font-extrabold text-zinc-950">
                আপনার লেভেল নির্বাচন করুন
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* Level 1: Qaida - Green */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLevel('qaida');
                    setScreen('level');
                  }}
                  className="rounded-2xl bg-[#0E5A3D] hover:brightness-110 text-white p-5 text-left flex flex-col justify-between gap-4 border-2 border-[#0E5A3D] shadow-md cursor-pointer transition-transform active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-200">
                      Level 1
                    </span>
                    <BookOpen className="w-6 h-6 text-[#D4AF37]" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black">Qaida</h3>
                    <p className="text-sm font-semibold text-emerald-100 mt-0.5">For Beginners</p>
                  </div>
                  <div className="text-xs font-bold text-[#D4AF37] inline-flex items-center gap-1">
                    <span>শুরু করুন</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>

                {/* Level 2: Ampara - Blue */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLevel('ampara');
                    setScreen('level');
                  }}
                  className="rounded-2xl bg-[#1D4ED8] hover:brightness-110 text-white p-5 text-left flex flex-col justify-between gap-4 border-2 border-[#1D4ED8] shadow-md cursor-pointer transition-transform active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-sky-200">
                      Level 2
                    </span>
                    <BookOpen className="w-6 h-6 text-amber-300" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black">Ampara</h3>
                    <p className="text-sm font-semibold text-sky-100 mt-0.5">37 Small Surahs</p>
                  </div>
                  <div className="text-xs font-bold text-amber-300 inline-flex items-center gap-1">
                    <span>সূরা ফাতিহা ও আমপারা</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>

                {/* Level 3: Full Quran - Gold */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLevel('full');
                    setScreen('level');
                  }}
                  className="rounded-2xl bg-gradient-to-br from-[#D4AF37] via-amber-400 to-[#B8860B] hover:brightness-105 text-zinc-950 p-5 text-left flex flex-col justify-between gap-4 border-2 border-[#B8860B] shadow-md cursor-pointer transition-transform active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-zinc-900">
                      Level 3
                    </span>
                    <Award className="w-6 h-6 text-[#0E5A3D]" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black">Full Quran</h3>
                    <p className="text-sm font-bold text-zinc-900 mt-0.5">114 Surahs</p>
                  </div>
                  <div className="text-xs font-black text-[#0E5A3D] inline-flex items-center gap-1">
                    <span>পূর্ণ কুরআন শরীফ</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>
              </div>
            </section>

            {/* Continue Learning Section */}
            <section className="rounded-2xl border-2 border-[#D4AF37] bg-amber-50/50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-black uppercase tracking-wide text-[#0E5A3D]">
                  Continue Learning
                </div>
                <h3 className="text-lg font-extrabold text-zinc-950 mt-0.5">
                  {state.lastLesson.surahName}
                </h3>
                <p className="text-xs font-semibold text-zinc-700 tabular-nums">
                  সর্বশেষ পড়া: Ayat {state.lastLesson.ayatIndex + 1} · সরাসরি ফাতিহা বা শেষ সূরা থেকে চালু করুন
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const found =
                      [...QAIDA_LESSONS, ...ALL_114_SURAHS].find(
                        (s) => s.number === state.lastLesson.surahNumber
                      ) || ALL_114_SURAHS[0];
                    void handleOpenSurah(found, state.lastLesson.ayatIndex);
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-[#0E5A3D] hover:bg-[#0B462F] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>Continue</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleOpenSurah(ALL_114_SURAHS[0], 0)}
                  className="min-h-[44px] px-4 rounded-xl bg-white border-2 border-[#0E5A3D] text-[#0E5A3D] hover:bg-emerald-50 text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  Surah Al-Fatiha
                </button>
              </div>
            </section>

            {/* Top Learners This Week Leaderboard */}
            <section className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
              <div className="px-4 py-3.5 bg-[#0E5A3D] text-white flex items-center justify-between">
                <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#D4AF37]" />
                  <span>Top Learners This Week</span>
                </h3>
                <span className="text-xs font-bold text-[#D4AF37]">সাপ্তাহিক সেরা শিক্ষার্থী</span>
              </div>

              <div className="divide-y divide-zinc-200">
                {weeklyLearners.map((learner, idx) => (
                  <div
                    key={learner.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 text-sm font-black tabular-nums shrink-0 ${
                          idx === 0 ? 'text-[#D4AF37]' : 'text-zinc-600'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <img
                        src={learner.avatarUrl}
                        alt={learner.name}
                        className="w-9 h-9 rounded-full object-cover border border-zinc-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-zinc-950 truncate">
                          {learner.name}
                        </div>
                        <div className="text-xs text-zinc-600 tabular-nums">
                          {learner.streakDays} দিন স্ট্রিক · {learner.surahsFinished} সূরা
                        </div>
                      </div>
                    </div>

                    <span className="text-sm font-black text-[#0E5A3D] tabular-nums shrink-0">
                      {learner.peaceCoins} Coins
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ==================== SCREEN 2: LEVEL SURAH / LESSON LIST ==================== */}
        {screen === 'level' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-black text-zinc-950">
                  {selectedLevel === 'qaida'
                    ? 'Level 1: Qaida (For Beginners)'
                    : selectedLevel === 'ampara'
                    ? 'Level 2: Ampara (37 Small Surahs)'
                    : 'Level 3: Full Quran (114 Surahs)'}
                </h2>
                <p className="text-xs text-zinc-600">
                  যেকোনো সূরা চাপলেই শেখার স্ক্রিন খুলবে — অফলাইন ব্যবহারের জন্য Download করুন।
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOfflineOnly((v) => !v)}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                  offlineOnly
                    ? 'bg-[#0E5A3D] border-[#0E5A3D] text-white'
                    : 'bg-zinc-50 border-zinc-300 text-zinc-800'
                }`}
              >
                <WifiOff className="w-3.5 h-3.5" />
                <span>Offline Mode ({Object.keys(state.offlineSurahs).length + 6})</span>
              </button>
            </div>

            <input
              type="search"
              value={surahSearch}
              onChange={(e) => setSurahSearch(e.target.value)}
              placeholder="সূরার নাম বা নাম্বার খুঁজুন (যেমন: Fatiha, Ikhlas, 112)..."
              className="w-full h-11 px-4 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#0E5A3D]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {levelSurahs.map((surah) => {
                const isDone = state.finishedSurahNumbers.includes(surah.number);
                const isOfflineReady =
                  Boolean(surah.ayats?.length) ||
                  Boolean(OFFLINE_SURAHS_DATA[surah.number]) ||
                  Boolean(state.offlineSurahs[surah.number]);
                const isDownloading = downloadingSurahNum === surah.number;

                return (
                  <div
                    key={surah.number}
                    onClick={() => void handleOpenSurah(surah, 0)}
                    className="rounded-2xl border border-zinc-200 hover:border-[#0E5A3D] bg-white p-4 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-[#0E5A3D] text-[#D4AF37] text-xs font-black flex items-center justify-center shrink-0 tabular-nums">
                        {surah.number > 1000 ? `Q${surah.number - 1000}` : surah.number}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-extrabold text-zinc-950 truncate">
                            {surah.englishName}
                          </h3>
                          {isDone && (
                            <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-zinc-600 truncate">
                          {surah.banglaName} · {surah.ayatsCount} Ayats
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-base font-bold text-[#0E5A3D]" dir="rtl">
                        {surah.arabicName}
                      </span>
                      {!isOfflineReady && (
                        <button
                          type="button"
                          onClick={(e) => void handleDownloadOffline(surah, e)}
                          title="Download for Offline Mode"
                          className="w-9 h-9 rounded-lg bg-zinc-100 hover:bg-emerald-50 text-[#0E5A3D] flex items-center justify-center cursor-pointer"
                        >
                          {isDownloading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Download className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== SCREEN 3: LEARNING SCREEN ==================== */}
        {screen === 'learning' && (
          <div className="space-y-5">
            {/* Top Progress + Voice Selector */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-black text-zinc-950">
                    {activeSurah.englishName} ({activeSurah.banglaName})
                  </h2>
                  <p className="text-xs font-extrabold text-[#0E5A3D] tabular-nums">
                    Ayat {ayatIndex + 1} of {ayats.length}
                  </p>
                </div>

                {/* Top Right Voice Selection */}
                <div className="flex items-center gap-2">
                  <label htmlFor="quran-voice-select" className="text-xs font-bold text-zinc-600">
                    Voice:
                  </label>
                  <select
                    id="quran-voice-select"
                    value={selectedVoice}
                    onChange={(e) => setSelectedVoice(e.target.value as ReciterVoiceId)}
                    className="h-10 px-3 rounded-xl border border-[#0E5A3D]/30 bg-white text-xs sm:text-sm font-extrabold text-zinc-950 focus:outline-none focus:border-[#0E5A3D]"
                  >
                    {RECITER_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Clean Progress Bar */}
              <div className="w-full h-3 rounded-full bg-zinc-100 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#0E5A3D] to-[#D4AF37] transition-all duration-300"
                  style={{
                    width: `${Math.round(((ayatIndex + 1) / Math.max(1, ayats.length)) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {loadingAyats ? (
              <div className="py-16 text-center space-y-2">
                <Loader2 className="w-8 h-8 animate-spin text-[#0E5A3D] mx-auto" />
                <p className="text-sm font-bold text-zinc-700">আয়াত লোড হচ্ছে...</p>
              </div>
            ) : (
              currentAyat && (
                <>
                  {/* Main 1-Ayat Display + Dynamic Score Result Background */}
                  <div
                    className={`rounded-3xl border-2 p-5 sm:p-8 text-center space-y-5 transition-colors ${
                      evalResult
                        ? evalResult.score >= 90
                          ? 'bg-emerald-50 border-[#16A34A]'
                          : evalResult.score >= 50
                          ? 'bg-amber-50 border-amber-400'
                          : 'bg-red-50 border-red-500'
                        : 'bg-white border-[#0E5A3D]/25'
                    }`}
                  >
                    {/* Very Big Clear Arabic Font — ONLY 1 Ayat at a Time */}
                    <div
                      dir="rtl"
                      className="text-3xl sm:text-5xl font-bold leading-[1.95] text-zinc-950 tracking-normal select-text"
                    >
                      {evalResult ? (
                        <span className="inline-flex flex-wrap justify-center gap-x-3 gap-y-2">
                          {evalResult.wordStatuses.map((ws, idx) => {
                            let wordCls = 'px-1.5 rounded-lg ';
                            if (evalResult.score >= 90) {
                              wordCls += 'text-[#0E5A3D]';
                            } else if (evalResult.score >= 50) {
                              wordCls +=
                                ws.status === 'correct'
                                  ? 'bg-yellow-300 text-zinc-950'
                                  : 'text-zinc-800';
                            } else {
                              wordCls +=
                                ws.status === 'wrong'
                                  ? 'bg-red-500 text-white'
                                  : ws.status === 'close'
                                  ? 'bg-red-200 text-red-950'
                                  : 'text-zinc-900';
                            }
                            return (
                              <span key={`${ws.word}-${idx}`} className={wordCls}>
                                {ws.word}
                              </span>
                            );
                          })}
                        </span>
                      ) : (
                        currentAyat.arabic
                      )}
                    </div>

                    {/* Small Bangla Transliteration */}
                    <p className="text-sm sm:text-base font-bold text-[#0E5A3D]">
                      {currentAyat.banglaTranslit}
                    </p>

                    {/* Light Grey Bangla Meaning */}
                    <p className="text-xs sm:text-sm text-zinc-500 max-w-2xl mx-auto leading-relaxed">
                      {currentAyat.banglaMeaning}
                    </p>

                    {/* 3 Controls in a Row: Listen | Big Red Mic | Slow */}
                    <div className="pt-2 flex items-center justify-center gap-4 sm:gap-8">
                      <button
                        type="button"
                        onClick={() => playRecitationAudio(1.0)}
                        className="min-h-[52px] px-5 rounded-2xl bg-[#0E5A3D] hover:bg-[#0B462F] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow cursor-pointer"
                      >
                        <Volume2 className={`w-5 h-5 ${isAudioPlaying ? 'animate-pulse' : ''}`} />
                        <span>Listen</span>
                      </button>

                      {/* Big Red Circle Mic Button */}
                      <button
                        type="button"
                        onClick={handleStartMic}
                        disabled={evaluating}
                        aria-label={isRecording ? 'Stop Recording' : 'Start 15s Recitation Mic'}
                        className={`w-20 h-20 rounded-full text-white flex flex-col items-center justify-center shadow-xl border-4 border-white transition-transform cursor-pointer ${
                          isRecording
                            ? 'bg-red-700 scale-110 animate-pulse'
                            : 'bg-[#DC2626] hover:bg-red-600 active:scale-95'
                        }`}
                      >
                        {evaluating ? (
                          <Loader2 className="w-7 h-7 animate-spin" />
                        ) : isRecording ? (
                          <>
                            <Square className="w-6 h-6 fill-white" />
                            <span className="text-[11px] font-black mt-0.5 tabular-nums">
                              {micCountdown}s
                            </span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-7 h-7" />
                            <span className="text-[10px] font-black mt-0.5">REC</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => playRecitationAudio(0.68)}
                        className="min-h-[52px] px-5 rounded-2xl bg-[#D4AF37] hover:brightness-105 text-zinc-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow cursor-pointer"
                      >
                        <Play className="w-4 h-4" />
                        <span>Slow</span>
                      </button>
                    </div>

                    {/* Result Feedback Banner */}
                    {evalResult && (
                      <div className="mt-4 pt-4 border-t border-black/10 space-y-3 text-left max-w-xl mx-auto">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            {evalResult.score >= 90 && (
                              <CheckCircle2 className="w-7 h-7 text-[#16A34A] animate-bounce shrink-0" />
                            )}
                            <div>
                              <div
                                className={`text-base sm:text-lg font-black ${
                                  evalResult.score >= 90
                                    ? 'text-[#0E5A3D]'
                                    : evalResult.score >= 50
                                    ? 'text-amber-900'
                                    : 'text-red-700'
                                }`}
                              >
                                {evalResult.score >= 90
                                  ? 'MashaAllah! Excellent'
                                  : evalResult.score >= 50
                                  ? 'Good, but try again'
                                  : 'This word was wrong. Listen again'}
                              </div>
                              {earnedBannerText && (
                                <div className="text-xs font-black text-[#16A34A]">
                                  {earnedBannerText}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="text-2xl font-black tabular-nums text-zinc-950">
                            {evalResult.score}%
                          </div>
                        </div>

                        {/* 3-Criteria Breakdown: Missing Word | Makhraj | Madd */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                          <div className="p-2.5 rounded-xl bg-white/85 border border-black/10">
                            <div className="font-black text-zinc-900">A) Missing Word</div>
                            <div className="text-zinc-700 mt-0.5">
                              {evalResult.missingWords.length === 0
                                ? 'সব শব্দ সঠিক'
                                : evalResult.missingWords.join(' · ')}
                            </div>
                          </div>

                          <div className="p-2.5 rounded-xl bg-white/85 border border-black/10">
                            <div className="font-black text-zinc-900">B) Makhraj (ح / ع / ق)</div>
                            <div className="text-zinc-700 mt-0.5">
                              {evalResult.makhrajIssues.length === 0
                                ? 'মাখরাজ ঠিক আছে'
                                : evalResult.makhrajIssues[0]}
                            </div>
                          </div>

                          <div className="p-2.5 rounded-xl bg-white/85 border border-black/10">
                            <div className="font-black text-zinc-900">C) Madd (টান)</div>
                            <div className="text-zinc-700 mt-0.5">
                              {evalResult.maddIssue || 'মাদ্দ পরিমিত হয়েছে'}
                            </div>
                          </div>
                        </div>

                        {evalResult.score < 90 && (
                          <div className="flex justify-center pt-1">
                            <button
                              type="button"
                              onClick={handleStartMic}
                              className="min-h-[42px] px-6 rounded-xl bg-zinc-950 text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 cursor-pointer"
                            >
                              <RotateCcw className="w-4 h-4" />
                              <span>Try Again</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Graceful fallback when browser blocks mic or STT */}
                    {micPermissionNote && (
                      <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-left space-y-2 max-w-lg mx-auto">
                        <p className="text-xs font-bold text-zinc-700 flex items-center gap-1.5">
                          <CloudOff className="w-4 h-4 text-[#0E5A3D] shrink-0" />
                          <span>{micPermissionNote}</span>
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            dir="rtl"
                            value={practiceFallbackInput}
                            onChange={(e) => setPracticeFallbackInput(e.target.value)}
                            placeholder="আরবি তেলাওয়াত লিখুন..."
                            className="flex-1 h-10 px-3 rounded-lg border border-zinc-300 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => void stopAndEvaluateRecording(practiceFallbackInput)}
                            className="h-10 px-4 rounded-lg bg-[#0E5A3D] text-white text-xs font-bold cursor-pointer"
                          >
                            AI Check
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Prev / Next Ayat Navigation */}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={ayatIndex === 0}
                      onClick={() => {
                        setAyatIndex((i) => Math.max(0, i - 1));
                        setEvalResult(null);
                      }}
                      className="min-h-[42px] px-4 rounded-xl border border-zinc-300 bg-white disabled:opacity-40 text-xs font-extrabold cursor-pointer"
                    >
                      ← আগের আয়াত
                    </button>

                    <button
                      type="button"
                      onClick={advanceToNextAyat}
                      className="min-h-[42px] px-5 rounded-xl bg-[#0E5A3D] text-white text-xs font-extrabold cursor-pointer"
                    >
                      {ayatIndex + 1 < ayats.length
                        ? 'পরের আয়াত →'
                        : 'সূরা সম্পন্ন ও সার্টিফিকেট নিন →'}
                    </button>
                  </div>
                </>
              )
            )}
          </div>
        )}

        {/* ==================== SCREEN 4: REWARD & CERTIFICATE ==================== */}
        {screen === 'certificate' && (
          <div className="relative space-y-5">
            {/* Confetti Banner */}
            <div className="rounded-2xl bg-[#0E5A3D] text-white p-5 text-center space-y-2 border-2 border-[#D4AF37] shadow-lg">
              <div className="text-3xl animate-bounce">🎉✨🏆✨🎉</div>
              <h2 className="text-xl sm:text-2xl font-black text-[#D4AF37]">
                মাশাআল্লাহ! +50 Peace Coins অর্জন করেছেন!
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100">
                আপনি সফলভাবে {activeSurah.englishName} ({activeSurah.banglaName}) তেলাওয়াত সম্পন্ন করেছেন।
              </p>
            </div>

            {/* Gold Certificate Card */}
            <div className="rounded-3xl border-4 border-[#0E5A3D] bg-white p-2 shadow-xl">
              <div className="rounded-2xl border-2 border-[#D4AF37] p-6 sm:p-10 text-center space-y-4">
                <div className="text-xs font-black tracking-widest text-[#0E5A3D] uppercase">
                  Peaceverse24 · AI Quran Teacher
                </div>
                <h3 className="text-2xl sm:text-3xl font-black text-[#D4AF37]">
                  Certificate of Completion
                </h3>
                <p className="text-sm text-zinc-600">This proudly certifies that</p>
                <div className="text-2xl sm:text-3xl font-black text-[#0E5A3D] border-b-2 border-[#D4AF37] inline-block px-6 pb-1">
                  {currentUserName}
                </div>
                <p className="text-sm text-zinc-700">
                  has completed reciting and learning
                </p>
                <div className="text-xl sm:text-2xl font-black text-zinc-950">
                  {activeSurah.englishName} · {activeSurah.banglaName}
                </div>

                <div className="pt-4 flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-zinc-600 border-t border-zinc-200">
                  <span>Date: {certificateDateLabel}</span>
                  <span className="px-3 py-1 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] text-[#0E5A3D] font-black">
                    ★ Peaceverse24 Certified
                  </span>
                </div>
              </div>
            </div>

            {/* Download & Share to Facebook */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() =>
                  downloadQuranCertificatePng({
                    userName: currentUserName,
                    surahName: `${activeSurah.englishName} (${activeSurah.banglaName})`,
                    dateLabel: certificateDateLabel,
                  })
                }
                className="min-h-[46px] px-6 rounded-xl bg-[#0E5A3D] hover:bg-[#0B462F] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Certificate</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const title = `Peaceverse24 Certified · ${activeSurah.englishName}`;
                  const text = `আলহামদুলিল্লাহ! আমি Peaceverse24 AI Quran Teacher থেকে ${activeSurah.englishName} সম্পন্ন করে Peaceverse24 Certified সার্টিফিকেট অর্জন করেছি।`;
                  if (onShareCertificate) {
                    onShareCertificate(title, text);
                  } else {
                    const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                      window.location.href
                    )}&quote=${encodeURIComponent(text)}`;
                    window.open(fbUrl, '_blank', 'noopener,noreferrer');
                  }
                }}
                className="min-h-[46px] px-6 rounded-xl bg-[#1877F2] hover:brightness-110 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share to Facebook</span>
              </button>

              <button
                type="button"
                onClick={() => setScreen('home')}
                className="min-h-[46px] px-5 rounded-xl bg-[#D4AF37] text-zinc-950 text-sm font-black cursor-pointer"
              >
                অন্য সূরা শিখুন
              </button>
            </div>
          </div>
        )}
      </div>

      <QuranParentDashboardModal
        isOpen={showParentDashboard}
        onClose={() => setShowParentDashboard(false)}
      />
    </div>
  );
};
