import type { QuranAyatItem } from '../data/quranTeacherData';

const STORAGE_KEY = 'peaceverse_ai_quran_teacher_v1';

export interface QuranTeacherProgressState {
  peaceCoinsEarned: number;
  streakDays: number;
  lastStreakDate: string; // YYYY-MM-DD when >= 5 minutes learned
  lastActiveDate: string; // YYYY-MM-DD
  dailyMinutesByDate: Record<string, number>;
  todaySecondsLearned: number;
  finishedSurahNumbers: number[];
  mistakenWordsCount: Record<string, number>;
  lastLesson: {
    surahNumber: number;
    surahName: string;
    ayatIndex: number;
    level: 'qaida' | 'ampara' | 'full';
  };
  offlineSurahs: Record<number, QuranAyatItem[]>;
  ninePmReminderEnabled: boolean;
  lastNinePmNotifiedDate: string;
}

export function getLocalDateStr(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayDateStr(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  return getLocalDateStr(dt);
}

const DEFAULT_STATE: QuranTeacherProgressState = {
  peaceCoinsEarned: 0,
  streakDays: 0,
  lastStreakDate: '',
  lastActiveDate: '',
  dailyMinutesByDate: {},
  todaySecondsLearned: 0,
  finishedSurahNumbers: [],
  mistakenWordsCount: {},
  lastLesson: {
    surahNumber: 1,
    surahName: 'Al-Fatiha (সূরা আল-ফাতিহা)',
    ayatIndex: 0,
    level: 'ampara',
  },
  offlineSurahs: {},
  ninePmReminderEnabled: true,
  lastNinePmNotifiedDate: '',
};

export function loadQuranTeacherState(): QuranTeacherProgressState {
  const today = getLocalDateStr();
  const yesterday = getYesterdayDateStr();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE, lastActiveDate: today };
    const parsed = JSON.parse(raw) as Partial<QuranTeacherProgressState>;

    // Reset streak cleanly if user missed yesterday and hasn't earned today's 5-min streak yet
    let streakDays = Number(parsed.streakDays) || 0;
    const lastStreak = parsed.lastStreakDate || '';
    if (streakDays > 0 && lastStreak !== today && lastStreak !== yesterday) {
      streakDays = 0;
    }

    const isNewDay = parsed.lastActiveDate !== today;
    const todaySecondsLearned = isNewDay ? 0 : Math.max(0, Number(parsed.todaySecondsLearned) || 0);

    return {
      ...DEFAULT_STATE,
      ...parsed,
      streakDays,
      lastActiveDate: today,
      todaySecondsLearned,
      dailyMinutesByDate: parsed.dailyMinutesByDate || {},
      finishedSurahNumbers: Array.isArray(parsed.finishedSurahNumbers)
        ? parsed.finishedSurahNumbers
        : [],
      mistakenWordsCount: parsed.mistakenWordsCount || {},
      offlineSurahs: parsed.offlineSurahs || {},
      lastLesson: parsed.lastLesson || DEFAULT_STATE.lastLesson,
      ninePmReminderEnabled: parsed.ninePmReminderEnabled !== false,
    };
  } catch {
    return { ...DEFAULT_STATE, lastActiveDate: today };
  }
}

export function saveQuranTeacherState(state: QuranTeacherProgressState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

export function recordStudySeconds(
  prev: QuranTeacherProgressState,
  deltaSec: number
): QuranTeacherProgressState {
  const today = getLocalDateStr();
  const yesterday = getYesterdayDateStr();
  const baseSec = prev.lastActiveDate === today ? prev.todaySecondsLearned : 0;
  const nextSec = baseSec + Math.max(0, deltaSec);
  const nextMinutesToday = Math.floor(nextSec / 60);

  let nextStreak = prev.streakDays;
  let nextLastStreakDate = prev.lastStreakDate;

  // Award daily streak once >= 5 minutes (300 seconds) learned today
  if (nextSec >= 300 && prev.lastStreakDate !== today) {
    nextStreak = prev.lastStreakDate === yesterday ? prev.streakDays + 1 : 1;
    nextLastStreakDate = today;
  }

  return {
    ...prev,
    lastActiveDate: today,
    todaySecondsLearned: nextSec,
    streakDays: nextStreak,
    lastStreakDate: nextLastStreakDate,
    dailyMinutesByDate: {
      ...prev.dailyMinutesByDate,
      [today]: Math.max(prev.dailyMinutesByDate[today] || 0, nextMinutesToday),
    },
  };
}

export function getWeeklyChartDays(state: QuranTeacherProgressState): {
  date: string;
  label: string;
  minutes: number;
}[] {
  const bnDays = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'];
  const result: { date: string; label: string; minutes: number }[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dt = new Date();
    dt.setDate(dt.getDate() - offset);
    const key = getLocalDateStr(dt);
    result.push({
      date: key,
      label: offset === 0 ? 'আজ' : bnDays[dt.getDay()],
      minutes: state.dailyMinutesByDate[key] || 0,
    });
  }
  return result;
}

export function checkAndTriggerNinePmReport(
  state: QuranTeacherProgressState,
  onSave: (next: QuranTeacherProgressState) => void
): string | null {
  if (!state.ninePmReminderEnabled) return null;
  const now = new Date();
  if (now.getHours() < 21) return null;
  const today = getLocalDateStr(now);
  if (state.lastNinePmNotifiedDate === today) return null;

  const mins = Math.max(1, Math.round(state.todaySecondsLearned / 60));
  const msg = `Your child learned ${mins} minutes today`;

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification('Peaceverse24 AI Quran Teacher', {
        body: msg,
        icon: '/favicon.ico',
      });
    } catch {}
  }

  onSave({ ...state, lastNinePmNotifiedDate: today });
  return msg;
}

export function downloadQuranCertificatePng(params: {
  userName: string;
  surahName: string;
  dateLabel: string;
}): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 840;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // White background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 1200, 840);

  // Outer Islamic Green Border
  ctx.strokeStyle = '#0E5A3D';
  ctx.lineWidth = 22;
  ctx.strokeRect(24, 24, 1152, 792);

  // Inner Gold Accent Border
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 6;
  ctx.strokeRect(48, 48, 1104, 744);

  // Top Header Ribbon
  ctx.fillStyle = '#0E5A3D';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PEACEVERSE24 · AI QURAN TEACHER', 600, 130);

  ctx.fillStyle = '#D4AF37';
  ctx.font = 'bold 48px serif';
  ctx.fillText('CERTIFICATE OF COMPLETION', 600, 200);

  ctx.fillStyle = '#111827';
  ctx.font = '26px sans-serif';
  ctx.fillText('This proudly certifies that', 600, 290);

  ctx.fillStyle = '#0E5A3D';
  ctx.font = 'bold 54px serif';
  ctx.fillText(params.userName || 'Peaceverse Student', 600, 365);

  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(300, 385);
  ctx.lineTo(900, 385);
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.font = '26px sans-serif';
  ctx.fillText('has successfully completed recitation & Tajweed check for', 600, 450);

  ctx.fillStyle = '#0E5A3D';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(params.surahName, 600, 520);

  // Gold Seal Badge
  ctx.fillStyle = '#D4AF37';
  ctx.beginPath();
  ctx.arc(600, 645, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0E5A3D';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('PEACEVERSE24', 600, 640);
  ctx.fillText('CERTIFIED', 600, 664);

  ctx.fillStyle = '#374151';
  ctx.font = '22px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Date: ${params.dateLabel}`, 110, 740);

  ctx.textAlign = 'right';
  ctx.fillText('Peaceverse24 Certified', 1090, 740);

  const link = document.createElement('a');
  link.download = `Peaceverse24-Quran-Certificate-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
