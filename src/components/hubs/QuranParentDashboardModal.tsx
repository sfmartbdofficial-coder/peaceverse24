import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Clock,
  X,
} from 'lucide-react';
import {
  getWeeklyChartDays,
  loadQuranTeacherState,
  QuranTeacherProgressState,
  saveQuranTeacherState,
} from '../../utils/quranTeacherStorage';

interface QuranParentDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QuranParentDashboardModal: React.FC<QuranParentDashboardModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [state, setState] = useState<QuranTeacherProgressState>(() => loadQuranTeacherState());
  const [testToast, setTestToast] = useState<string>('');

  const weeklyDays = useMemo(() => getWeeklyChartDays(state), [state]);
  const maxMinutes = Math.max(10, ...weeklyDays.map((d) => d.minutes));

  const todayMinutes = Math.round(state.todaySecondsLearned / 60);
  const topMistakenWords = useMemo(
    () =>
      Object.entries(state.mistakenWordsCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6),
    [state.mistakenWordsCount]
  );

  if (!isOpen) return null;

  const handleToggleNinePm = () => {
    const next: QuranTeacherProgressState = {
      ...state,
      ninePmReminderEnabled: !state.ninePmReminderEnabled,
    };
    setState(next);
    saveQuranTeacherState(next);
  };

  const handleSendNinePmReportNow = async () => {
    const mins = Math.max(todayMinutes, 15);
    const body = `Your child learned ${mins} minutes today`;
    setTestToast(body);

    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => {});
      }
      if (Notification.permission === 'granted') {
        try {
          new Notification('Peaceverse24 AI Quran Teacher · 9:00 PM Report', {
            body,
            icon: '/favicon.ico',
          });
        } catch {}
      }
    }
    window.setTimeout(() => setTestToast(''), 4000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white text-zinc-950 border-2 border-[#0E5A3D] shadow-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-[#0E5A3D] text-[#D4AF37] flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-zinc-950">Parent Dashboard</h2>
              <p className="text-xs text-zinc-600">
                AI Quran Teacher · শিশু ও শিক্ষার্থীর দৈনিক প্রগতি রিপোর্ট
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Parent Dashboard"
            className="w-10 h-10 rounded-full bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Key Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#0E5A3D]/25 bg-emerald-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#0E5A3D]">
              <Clock className="w-4 h-4" />
              <span>Today Learned Minutes</span>
            </div>
            <div className="text-2xl font-black text-zinc-950 mt-1 tabular-nums">
              {todayMinutes} min
            </div>
          </div>

          <div className="rounded-2xl border border-[#D4AF37]/50 bg-amber-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
              <Award className="w-4 h-4" />
              <span>Total Surahs Finished</span>
            </div>
            <div className="text-2xl font-black text-zinc-950 mt-1 tabular-nums">
              {state.finishedSurahNumbers.length} Surahs
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
            <div className="flex items-center gap-2 text-xs font-extrabold text-zinc-700">
              <BookOpen className="w-4 h-4 text-[#0E5A3D]" />
              <span>Day Streak</span>
            </div>
            <div className="text-2xl font-black text-zinc-950 mt-1 tabular-nums">
              {state.streakDays} Days
            </div>
          </div>
        </div>

        {/* Weekly Graph */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-zinc-950">Weekly Graph (মিনিট)</h3>
            <span className="text-xs font-bold text-[#0E5A3D]">গত ৭ দিনের তেলাওয়াত</span>
          </div>
          <div className="h-36 flex items-end justify-between gap-2 pt-4">
            {weeklyDays.map((day) => {
              const barPct = Math.max(8, Math.round((day.minutes / maxMinutes) * 100));
              return (
                <div key={day.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[11px] font-bold text-zinc-700 tabular-nums">
                    {day.minutes}m
                  </span>
                  <div className="w-full max-w-[34px] flex-1 flex items-end bg-zinc-100 rounded-lg overflow-hidden">
                    <div
                      className="w-full rounded-t-lg bg-gradient-to-t from-[#0E5A3D] to-[#D4AF37] transition-all duration-500"
                      style={{ height: `${barPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-zinc-600">{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Most Mistaken Words */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-2.5">
          <h3 className="text-sm font-extrabold text-zinc-950 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>Most Mistaken Words (অনুশীলনে ভুল হওয়া শব্দ)</span>
          </h3>
          {topMistakenWords.length === 0 ? (
            <p className="text-xs text-zinc-600">
              এখনো কোনো ভুল শব্দ রেকর্ড হয়নি — AI তেলাওয়াত চেকার ব্যবহার করলে ভুল শব্দগুলো এখানে দেখা যাবে।
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {topMistakenWords.map(([word, count]) => (
                <div
                  key={word}
                  className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-2"
                >
                  <span className="text-lg font-bold text-zinc-950" dir="rtl">
                    {word}
                  </span>
                  <span className="text-xs font-extrabold text-red-700 tabular-nums">
                    {count}× ভুল
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 9 PM Daily Notification Control */}
        <div className="rounded-2xl border border-[#D4AF37] bg-amber-50/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-extrabold text-zinc-950 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-[#0E5A3D]" />
                <span>রাত ৯:০০ টায় দৈনিক নোটিফিকেশন</span>
              </div>
              <p className="text-xs text-zinc-700 mt-0.5">
                প্রতিদিন রাত ৯টায় মেসেজ যাবে: &ldquo;Your child learned {Math.max(1, todayMinutes)} minutes today&rdquo;
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleNinePm}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold cursor-pointer ${
                state.ninePmReminderEnabled
                  ? 'bg-[#0E5A3D] text-white'
                  : 'bg-zinc-200 text-zinc-800'
              }`}
            >
              {state.ninePmReminderEnabled ? 'চালু আছে' : 'বন্ধ'}
            </button>
          </div>

          <button
            type="button"
            onClick={handleSendNinePmReportNow}
            className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] hover:brightness-105 text-zinc-950 text-xs font-black cursor-pointer"
          >
            রাত ৯টার রিপোর্ট প্রিভিউ / টেস্ট নোটিফিকেশন পাঠান
          </button>

          {testToast && (
            <div className="p-2.5 rounded-xl bg-emerald-900 text-amber-200 text-xs font-bold">
              🔔 {testToast}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
