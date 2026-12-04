import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Crown,
  Flame,
  Pin,
  Radio,
  Search,
  Send,
  ThumbsUp,
  Trophy,
  Upload,
} from 'lucide-react';

interface ScholarItem {
  id: string;
  countryKey: string;
  flag: string;
  name: string;
  madrasa: string;
  topic: string;
}

interface FatwaQuestion {
  id: string;
  askerName: string;
  countryFocus: string;
  questionText: string;
  status: 'pending' | 'answered';
  answerText?: string;
  scholarName?: string;
  scholarCountry?: string;
  scholarMadrasa?: string;
  pinned?: boolean;
  createdAt: string;
}

interface QariEntry {
  id: string;
  qariName: string;
  country: string;
  countryFlag: string;
  paraCount: number;
  points: number;
  avatarUrl: string;
}

interface HubFatwaQariViewProps {
  currentUserName?: string;
  onBack: () => void;
}

export const HubFatwaQariView: React.FC<HubFatwaQariViewProps> = ({
  currentUserName,
  onBack,
}) => {
  const [section, setSection] = useState<'fatwa' | 'leaderboard'>('fatwa');
  const [scholars, setScholars] = useState<ScholarItem[]>([]);
  const [activeScholarIdx, setActiveScholarIdx] = useState(() => new Date().getDay() % 4);
  const [pinnedQuestion, setPinnedQuestion] = useState<FatwaQuestion | null>(null);
  const [library, setLibrary] = useState<FatwaQuestion[]>([]);
  const [pending, setPending] = useState<FatwaQuestion[]>([]);
  const [librarySearch, setLibrarySearch] = useState('');

  const [askerName, setAskerName] = useState(currentUserName || '');
  const [questionText, setQuestionText] = useState('');
  const [submittingQ, setSubmittingQ] = useState(false);
  const [answeringId, setAnsweringId] = useState<string | null>(null);
  const [scholarAnswerDraft, setScholarAnswerDraft] = useState('');

  // Leaderboard state
  const [leaderboard, setLeaderboard] = useState<QariEntry[]>([]);
  const [myQariName, setMyQariName] = useState(currentUserName || 'Qari Peaceverse');
  const [myParaCount, setMyParaCount] = useState('30');
  const [actionToast, setActionToast] = useState('');

  const loadFatwa = () => {
    fetch('/api/hubs/fatwa')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.scholars)) setScholars(data.scholars);
        setPinnedQuestion(data?.pinnedQuestion || null);
        if (Array.isArray(data?.library)) setLibrary(data.library);
        if (Array.isArray(data?.pending)) setPending(data.pending);
      })
      .catch(() => {});
  };

  const loadLeaderboard = () => {
    fetch('/api/hubs/leaderboard')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.entries)) setLeaderboard(data.entries);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadFatwa();
    loadLeaderboard();
  }, []);

  const currentScholar = scholars[activeScholarIdx % Math.max(1, scholars.length)] || {
    id: 'sch-bd',
    countryKey: 'বাংলাদেশ',
    flag: '🇧🇩',
    name: 'মুফতি শায়খ আহমাদুল্লাহ মাদানী',
    madrasa: 'জামিয়া দারুল উলূম মাদানিয়া, ঢাকা',
    topic: 'আধুনিক আর্থিক লেনদেন ও পারিবারিক মাসআলা',
  };

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim() || submittingQ) return;
    setSubmittingQ(true);
    try {
      const res = await fetch('/api/hubs/fatwa/question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          askerName: askerName.trim() || 'প্রশ্নকারী',
          countryFocus: currentScholar.countryKey,
          questionText: questionText.trim(),
        }),
      });
      const data = await res.json();
      if (data?.ok && data.question) {
        setPending((prev) => [data.question, ...prev]);
        setQuestionText('');
        setActionToast('আপনার প্রশ্ন লাইভ আলেমের বোর্ডে যুক্ত হয়েছে!');
        window.setTimeout(() => setActionToast(''), 3000);
      }
    } finally {
      setSubmittingQ(false);
    }
  };

  const handleAnswerAndPin = async (questionId: string) => {
    if (!scholarAnswerDraft.trim()) return;
    const res = await fetch('/api/hubs/fatwa/answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        questionId,
        answerText: scholarAnswerDraft.trim(),
        scholarName: currentScholar.name,
        scholarCountry: `${currentScholar.countryKey} ${currentScholar.flag}`,
        scholarMadrasa: currentScholar.madrasa,
        pinToTop: true,
      }),
    });
    const data = await res.json();
    if (data?.ok) {
      setAnsweringId(null);
      setScholarAnswerDraft('');
      loadFatwa();
    }
  };

  const handleLeaderboardBoost = async (
    actionType: 'upload_tilawat' | 'daily_tilawat' | 'vote',
    targetId?: string
  ) => {
    const res = await fetch('/api/hubs/leaderboard/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actionType,
        targetId,
        qariName: myQariName.trim() || currentUserName || 'Qari Peaceverse',
        paraCount: Number(myParaCount) || 30,
        country: 'Bangladesh',
        countryFlag: '🇧🇩',
      }),
    });
    const data = await res.json();
    if (data?.ok && Array.isArray(data.entries)) {
      setLeaderboard(data.entries);
      setActionToast(
        `মাশাআল্লাহ! +${data.awardedPoints} পয়েন্ট যুক্ত হয়েছে — World Qari Ranking আপডেট হয়েছে!`
      );
      window.setTimeout(() => setActionToast(''), 3000);
    }
  };

  const filteredLibrary = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return library;
    return library.filter(
      (item) =>
        item.questionText.toLowerCase().includes(q) ||
        (item.answerText || '').toLowerCase().includes(q) ||
        (item.scholarName || '').toLowerCase().includes(q)
    );
  }, [library, librarySearch]);

  const topThree = leaderboard.slice(0, 3);
  const restRows = leaderboard.slice(3, 100);

  return (
    <div className="min-h-screen bg-[#F5F9F6] text-zinc-950 pb-24">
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
          <h1 className="text-sm sm:text-lg font-extrabold text-zinc-950 truncate">
            লাইভ ফতোয়া + World Qari Leaderboard
          </h1>
          <p className="text-[11px] text-emerald-700 font-semibold truncate">
            আন্তর্জাতিক আলেম বোর্ড · বিশ্বসেরা ১০০ ক্বারী র‍্যাংকিং
          </p>
        </div>

        <span className="min-h-[38px] px-3 rounded-xl bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
          <Crown className="w-4 h-4 text-amber-600" />
          <span>Top 100</span>
        </span>
      </header>

      <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {/* 2 Primary Tabs */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setSection('fatwa')}
            className={`min-h-[52px] px-4 rounded-2xl border text-sm sm:text-base font-extrabold cursor-pointer ${
              section === 'fatwa'
                ? 'bg-[#16A34A] border-[#15803D] text-white'
                : 'bg-white border-emerald-200 text-zinc-900 hover:bg-emerald-50'
            }`}
          >
            ১. Live Fatwa (আলেম প্রশ্নোত্তর)
          </button>
          <button
            type="button"
            onClick={() => setSection('leaderboard')}
            className={`min-h-[52px] px-4 rounded-2xl border text-sm sm:text-base font-extrabold cursor-pointer ${
              section === 'leaderboard'
                ? 'bg-gradient-to-r from-amber-500 to-yellow-400 border-amber-500 text-zinc-950'
                : 'bg-white border-emerald-200 text-zinc-900 hover:bg-emerald-50'
            }`}
          >
            ২. Global Quran Leaderboard (#1–#100)
          </button>
        </div>

        {actionToast && (
          <div className="p-3.5 rounded-2xl bg-emerald-600 text-white text-xs sm:text-sm font-bold">
            {actionToast}
          </div>
        )}

        {section === 'fatwa' ? (
          <div className="space-y-5">
            {/* Daily Rotating Countries Bar */}
            <div className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-emerald-800 uppercase tracking-wide">
                  প্রতিদিন এক এক দেশের প্রখ্যাত আলেম লাইভ
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {scholars.map((sch, idx) => (
                    <button
                      key={sch.id}
                      type="button"
                      onClick={() => setActiveScholarIdx(idx)}
                      className={`h-9 px-3 rounded-xl text-xs font-extrabold border cursor-pointer whitespace-nowrap ${
                        idx === activeScholarIdx % scholars.length
                          ? 'bg-emerald-700 border-emerald-800 text-white'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }`}
                    >
                      {sch.flag} {sch.countryKey}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scholar Video Stage */}
              <div className="rounded-2xl bg-gradient-to-r from-[#052E16] via-[#064E3B] to-[#022C22] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-amber-400/30">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs font-extrabold text-amber-300">
                    <Radio className="w-3.5 h-3.5 text-red-400 animate-pulse" />
                    <span>LIVE FATWA DESK · {currentScholar.flag} {currentScholar.countryKey}</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-white">
                    {currentScholar.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-emerald-100 font-semibold">
                    মাদ্রাসা: {currentScholar.madrasa}
                  </p>
                  <p className="text-xs text-amber-200">আজকের বিষয়: {currentScholar.topic}</p>
                </div>
                <div className="w-20 h-20 rounded-2xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center text-4xl shrink-0">
                  {currentScholar.flag}
                </div>
              </div>

              {/* Ask Question Box */}
              <form onSubmit={handleSubmitQuestion} className="space-y-2.5 pt-1">
                <h3 className="text-sm font-extrabold text-zinc-950">
                  সরাসরি মাসআলা / প্রশ্ন জমা দিন
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    value={askerName}
                    onChange={(e) => setAskerName(e.target.value)}
                    placeholder="আপনার নাম"
                    className="h-11 px-3.5 rounded-xl border border-zinc-300 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    placeholder="আপনার শরয়ী প্রশ্ন লিখুন..."
                    className="sm:col-span-2 h-11 px-3.5 rounded-xl border border-zinc-300 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={submittingQ}
                    className="h-11 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>প্রশ্ন পাঠান</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Pinned Answer */}
            {pinnedQuestion && (
              <section className="rounded-2xl border-2 border-amber-400 bg-amber-50/70 p-4 sm:p-5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black text-amber-900 uppercase">
                  <Pin className="w-4 h-4 text-amber-700" />
                  <span>পিন করা গুরুত্বপূর্ণ ফতোয়া ও উত্তর</span>
                </div>
                <h3 className="text-base font-extrabold text-zinc-950">
                  প্রশ্ন: {pinnedQuestion.questionText}
                </h3>
                <p className="text-sm text-zinc-800 leading-relaxed bg-white/80 rounded-xl p-3.5 border border-amber-200">
                  <strong className="text-emerald-800">উত্তর:</strong> {pinnedQuestion.answerText}
                </p>
                <div className="text-xs font-bold text-emerald-900">
                  উত্তরদাতা: {pinnedQuestion.scholarName} · {pinnedQuestion.scholarCountry} ·{' '}
                  {pinnedQuestion.scholarMadrasa}
                </div>
              </section>
            )}

            {/* Pending live queue */}
            {pending.length > 0 && (
              <section className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-zinc-950">
                  অপেক্ষমান প্রশ্নসমূহ ({pending.length})
                </h3>
                <div className="space-y-2.5">
                  {pending.map((q) => (
                    <div
                      key={q.id}
                      className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-emerald-800">
                            {q.askerName} · {q.countryFocus}
                          </div>
                          <p className="text-sm font-semibold text-zinc-900">{q.questionText}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAnsweringId(answeringId === q.id ? null : q.id)}
                          className="h-8 px-3 rounded-lg bg-emerald-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                        >
                          উত্তর ও পিন করুন
                        </button>
                      </div>
                      {answeringId === q.id && (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={scholarAnswerDraft}
                            onChange={(e) => setScholarAnswerDraft(e.target.value)}
                            placeholder="উত্তর লিখে ফতোয়া লাইব্রেরিতে পিন করুন..."
                            className="flex-1 h-10 px-3 rounded-lg border border-zinc-300 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleAnswerAndPin(q.id)}
                            className="h-10 px-4 rounded-lg bg-amber-500 text-zinc-950 text-xs font-extrabold cursor-pointer"
                          >
                            সংরক্ষণ
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Searchable Fatwa Library */}
            <section className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-base font-extrabold text-zinc-950 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-700" />
                  <span>ফতোয়া লাইব্রেরি (সব উত্তর সংরক্ষিত)</span>
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={librarySearch}
                    onChange={(e) => setLibrarySearch(e.target.value)}
                    placeholder="মাসআলা খুঁজুন..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-zinc-300 text-xs"
                  />
                </div>
              </div>

              <div className="divide-y divide-zinc-200">
                {filteredLibrary.map((item) => (
                  <div key={item.id} className="py-3.5 space-y-1.5">
                    <div className="text-sm font-extrabold text-zinc-950">{item.questionText}</div>
                    <p className="text-xs sm:text-sm text-zinc-700 leading-relaxed">
                      {item.answerText}
                    </p>
                    <div className="text-[11px] font-bold text-emerald-800">
                      {item.scholarName} · {item.scholarCountry}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-5">
            {/* 3 Action Buttons to Increase Own Points */}
            <div className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-zinc-950">
                  নিজের পয়েন্ট বাড়ান ও World Ranking-এ উঠুন
                </h2>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={myQariName}
                    onChange={(e) => setMyQariName(e.target.value)}
                    placeholder="আপনার নাম"
                    className="h-9 px-3 rounded-lg border border-zinc-300 text-xs font-bold w-40"
                  />
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={myParaCount}
                    onChange={(e) => setMyParaCount(e.target.value)}
                    placeholder="পারা"
                    className="h-9 px-2.5 rounded-lg border border-zinc-300 text-xs font-bold w-16 tabular-nums"
                    title="কত পারা মুখস্থ"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleLeaderboardBoost('upload_tilawat')}
                  className="min-h-[46px] px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>তেলাওয়াত আপলোড করি (+120)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLeaderboardBoost('daily_tilawat')}
                  className="min-h-[46px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Flame className="w-4 h-4" />
                  <span>প্রতিদিনের তেলাওয়াত (+45)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLeaderboardBoost('vote')}
                  className="min-h-[46px] px-4 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-amber-300 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ThumbsUp className="w-4 h-4" />
                  <span>ভোট দেই (+25)</span>
                </button>
              </div>
            </div>

            {/* Top 3 Exciting Podium */}
            {topThree.length >= 3 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                {[topThree[1], topThree[0], topThree[2]].map((qari, slot) => {
                  const actualRank = slot === 1 ? 1 : slot === 0 ? 2 : 3;
                  const isFirst = actualRank === 1;
                  return (
                    <div
                      key={qari.id}
                      className={`rounded-2xl border p-4 text-center space-y-2.5 ${
                        isFirst
                          ? 'bg-gradient-to-b from-amber-400 via-yellow-300 to-amber-500 border-amber-500 text-zinc-950 shadow-xl sm:pb-7'
                          : 'bg-white border-emerald-200 text-zinc-950'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1.5 text-xs font-black uppercase">
                        {isFirst ? <Crown className="w-5 h-5" /> : <Trophy className="w-4 h-4 text-amber-600" />}
                        <span>
                          #{actualRank} {isFirst ? '· World Best Qari (Golden Badge)' : ''}
                        </span>
                      </div>
                      <img
                        src={qari.avatarUrl}
                        alt={qari.qariName}
                        className={`mx-auto rounded-full object-cover border-2 ${
                          isFirst ? 'w-20 h-20 border-zinc-950' : 'w-16 h-16 border-emerald-500'
                        }`}
                      />
                      <div>
                        <div className="text-base font-black">{qari.qariName}</div>
                        <div className="text-xs font-bold opacity-85">
                          {qari.countryFlag} {qari.country} · {qari.paraCount} পারা মুখস্থ
                        </div>
                      </div>
                      <div className="text-lg font-black tabular-nums">
                        {qari.points.toLocaleString()} pts
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Ranks #4 to #100 */}
            <div className="bg-white border border-emerald-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-xs font-extrabold text-emerald-950">
                <span>#4 থেকে #100 পর্যন্ত বিশ্ব ক্বারী তালিকা</span>
                <span className="tabular-nums">মোট {leaderboard.length} জন</span>
              </div>
              <div className="divide-y divide-zinc-100 max-h-[540px] overflow-y-auto">
                {restRows.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-emerald-50/40"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 text-xs font-black text-zinc-500 tabular-nums shrink-0">
                        #{idx + 4}
                      </span>
                      <img
                        src={entry.avatarUrl}
                        alt={entry.qariName}
                        className="w-9 h-9 rounded-full object-cover border border-emerald-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-zinc-950 truncate">
                          {entry.qariName}
                        </div>
                        <div className="text-xs text-zinc-600 font-medium">
                          {entry.countryFlag} {entry.country} · {entry.paraCount} পারা মুখস্থ
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-black text-emerald-800 tabular-nums">
                        {entry.points.toLocaleString()} pts
                      </span>
                      <button
                        type="button"
                        onClick={() => handleLeaderboardBoost('vote', entry.id)}
                        className="h-8 px-2.5 rounded-lg bg-emerald-100 hover:bg-emerald-600 hover:text-white text-emerald-900 text-xs font-bold cursor-pointer"
                      >
                        Vote
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
