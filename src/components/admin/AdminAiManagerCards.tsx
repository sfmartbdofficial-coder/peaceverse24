import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, PencilLine, Check, AlertCircle } from 'lucide-react';

interface AudienceCountryRow {
  countryCode: string;
  countryNameBn: string;
  visitors: number;
  percentage: number;
}

interface AiManagerSummary {
  ok: boolean;
  audience: {
    totalVisitors: number;
    totalCountries: number;
    newVisitors: number;
    returningVisitors: number;
    mobileVisitors: number;
    desktopVisitors: number;
    countriesTable: AudienceCountryRow[];
    updatedAt: string;
  };
  tax: {
    monthlyDirectIncomeBdt: number;
    yearlyDirectIncomeBdt: number;
    bdAdsenseIncomeBdt: number;
    foreignIncomeBdt: number;
    gatewayPaidMonthBdt: number;
    gatewayPaidYearBdt: number;
    gatewayPaidOrdersCount: number;
    totalTaxableIncomeBdt: number;
    estimatedTaxBdt: number;
    taxFreeRemainingBdt: number;
    slabBreakdown: Array<{
      labelBn: string;
      ratePct: number;
      taxableAmountBdt: number;
      taxBdt: number;
    }>;
    updatedAt: string;
  };
  aiInsights: {
    taxAdviceOneLine: string;
    audienceAdviceLines: string[];
    lastAiUpdatedAt: string | null;
    geminiConfigured: boolean;
  };
}

interface AdminAiManagerCardsProps {
  sessionToken: string;
  onNotice?: (msg: string) => void;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

function formatBanglaNumber(value: number, fractionDigits = 0): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
  return formatted.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

function formatBanglaDateTime(iso: string | null): string {
  if (!iso) return '';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleString('bn-BD', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const AdminAiManagerCards: React.FC<AdminAiManagerCardsProps> = ({
  sessionToken,
  onNotice,
}) => {
  const [summary, setSummary] = useState<AiManagerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiBusy, setAiBusy] = useState(false);
  const [savingLedger, setSavingLedger] = useState(false);
  const [editingLedger, setEditingLedger] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [ledgerError, setLedgerError] = useState<string | null>(null);

  const [monthlyInput, setMonthlyInput] = useState('0');
  const [yearlyInput, setYearlyInput] = useState('0');
  const [adsenseInput, setAdsenseInput] = useState('0');
  const [foreignInput, setForeignInput] = useState('0');

  const autoTriggeredRef = useRef(false);

  const syncDraftFromSummary = (data: AiManagerSummary) => {
    setMonthlyInput(String(data.tax.monthlyDirectIncomeBdt || 0));
    setYearlyInput(String(data.tax.yearlyDirectIncomeBdt || 0));
    setAdsenseInput(String(data.tax.bdAdsenseIncomeBdt || 0));
    setForeignInput(String(data.tax.foreignIncomeBdt || 0));
  };

  const handleGenerateAi = useCallback(
    async (silentIfUnconfigured = false) => {
      if (!sessionToken) return;
      setAiBusy(true);
      setAiError(null);
      try {
        const res = await fetch('/api/admin/ai-manager/generate', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${sessionToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          if (!(silentIfUnconfigured && data?.code === 'GEMINI_API_KEY_MISSING')) {
            setAiError(data?.error || 'AI পরামর্শ এখন আনা যায়নি।');
          }
          return;
        }
        setSummary(data);
        syncDraftFromSummary(data);
        if (!silentIfUnconfigured) {
          onNotice?.('AI দিয়ে হিসাব ও পরামর্শ আপডেট হয়েছে।');
        }
      } catch {
        if (!silentIfUnconfigured) {
          setAiError('AI সার্ভারের সাথে সংযোগ পাওয়া যায়নি।');
        }
      } finally {
        setAiBusy(false);
      }
    },
    [sessionToken, onNotice]
  );

  const fetchSummary = useCallback(async () => {
    if (!sessionToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/ai-manager/summary', {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: 'no-store',
      });
      const data: AiManagerSummary = await res.json();
      if (res.ok && data?.ok) {
        setSummary(data);
        syncDraftFromSummary(data);

        // Auto-run AI advisor once when panel opens if Gemini is configured & no advice cached yet
        if (
          data.aiInsights.geminiConfigured &&
          !data.aiInsights.lastAiUpdatedAt &&
          !autoTriggeredRef.current
        ) {
          autoTriggeredRef.current = true;
          void handleGenerateAi(true);
        }
      }
    } catch {
      setAiError('হিসাবের তথ্য লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, handleGenerateAi]);

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  const handleSaveLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setLedgerError(null);

    const monthly = Number(monthlyInput || 0);
    const yearly = Number(yearlyInput || 0);
    const adsense = Number(adsenseInput || 0);
    const foreign = Number(foreignInput || 0);

    if (
      !Number.isFinite(monthly) ||
      monthly < 0 ||
      !Number.isFinite(yearly) ||
      yearly < 0 ||
      !Number.isFinite(adsense) ||
      adsense < 0 ||
      !Number.isFinite(foreign) ||
      foreign < 0
    ) {
      setLedgerError('অনুগ্রহ করে ০ বা তার বেশি সঠিক সংখ্যা লিখুন।');
      return;
    }

    setSavingLedger(true);
    try {
      const res = await fetch('/api/admin/ai-manager/ledger', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          monthlyDirectIncomeBdt: Math.round(monthly),
          yearlyDirectIncomeBdt: Math.round(Math.max(yearly, monthly)),
          bdAdsenseIncomeBdt: Math.round(adsense),
          foreignIncomeBdt: Math.round(foreign),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setLedgerError(data?.error || 'আয়ের হিসাব সেভ করা যায়নি।');
        return;
      }
      setSummary(data);
      syncDraftFromSummary(data);
      setEditingLedger(false);
      onNotice?.('বাংলাদেশ ট্যাক্সের হিসাব সেভ ও আপডেট হয়েছে।');
      if (data.aiInsights?.geminiConfigured) {
        void handleGenerateAi(true);
      }
    } catch {
      setLedgerError('সার্ভারে সেভ করা যায়নি।');
    } finally {
      setSavingLedger(false);
    }
  };

  if (loading && !summary) {
    return (
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4" aria-label="AI হিসাব লোড হচ্ছে">
        <div className="h-72 rounded-2xl bg-[#121826] border border-slate-800 animate-pulse p-5" />
        <div className="h-72 rounded-2xl bg-[#121826] border border-slate-800 animate-pulse p-5" />
      </section>
    );
  }

  const tax = summary?.tax;
  const audience = summary?.audience;
  const aiInsights = summary?.aiInsights;

  return (
    <section
      className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch"
      aria-label="বাংলাদেশ ট্যাক্স ও অডিয়েন্স AI ম্যানেজার"
    >
      {/* কার্ড ১: 🇧🇩 বাংলাদেশ ট্যাক্স (আলাদা স্বয়ংক্রিয় কার্ড) */}
      <article className="rounded-2xl bg-[#121826] border border-emerald-500/30 p-5 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
            <div>
              <h2 className="text-lg font-extrabold text-white tracking-tight">
                🇧🇩 বাংলাদেশ ট্যাক্স
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                শুধু বাংলাদেশের টাকার অটো হিসাব · ২০২৬–২৭ সরকারি নিয়ম
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingLedger((prev) => !prev)}
              className="h-9 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PencilLine className="w-3.5 h-3.5 text-emerald-400" />
              <span>{editingLedger ? 'বন্ধ করুন' : 'আয়ের হিসাব লিখুন'}</span>
            </button>
          </div>

          {editingLedger && (
            <form
              onSubmit={handleSaveLedger}
              className="p-4 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-3"
            >
              <p className="text-xs font-bold text-emerald-400">
                বাংলাদেশ থেকে হাতে বা ব্যাংকে পাওয়া সরাসরি আয় লিখুন (অনলাইন পেমেন্ট অটো যোগ হবে)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">
                    এই মাসে বাংলাদেশি কোম্পানি থেকে সরাসরি আয় (টাকা)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={monthlyInput}
                    onChange={(e) => setMonthlyInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#121826] border border-slate-700 text-sm text-white tabular-nums focus:outline-none focus:border-[#16A34A]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">
                    এই বছরে বাংলাদেশ থেকে মোট সরাসরি আয় (টাকা)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={yearlyInput}
                    onChange={(e) => setYearlyInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#121826] border border-slate-700 text-sm text-white tabular-nums focus:outline-none focus:border-[#16A34A]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">
                    বাংলাদেশি মানুষ থেকে AdSense আয় (টাকা — ০% ট্যাক্স)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={adsenseInput}
                    onChange={(e) => setAdsenseInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#121826] border border-slate-700 text-sm text-white tabular-nums focus:outline-none focus:border-[#16A34A]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">
                    বিদেশ থেকে আসা আয় (টাকা — ০% ট্যাক্স)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={foreignInput}
                    onChange={(e) => setForeignInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#121826] border border-slate-700 text-sm text-white tabular-nums focus:outline-none focus:border-[#16A34A]"
                  />
                </label>
              </div>
              {ledgerError && (
                <p className="text-xs text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{ledgerError}</span>
                </p>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingLedger}
                  className="h-9 px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingLedger ? 'সেভ হচ্ছে...' : 'হিসাব সেভ করুন'}</span>
                </button>
              </div>
            </form>
          )}

          {/* মূল ৪টি হিসাব */}
          <dl className="divide-y divide-slate-800/80">
            <div className="py-3 flex items-baseline justify-between gap-3">
              <dt className="text-sm text-slate-300">
                ১. এই বছর বাংলাদেশ থেকে ট্যাক্সের ইনকাম:
              </dt>
              <dd className="text-lg font-extrabold text-white tabular-nums whitespace-nowrap">
                {formatBanglaNumber(tax?.totalTaxableIncomeBdt ?? 0)} টাকা
              </dd>
            </div>

            <div className="py-3 flex items-baseline justify-between gap-3">
              <dt className="text-sm text-slate-300">২. এখন ট্যাক্স লাগবো:</dt>
              <dd
                className={`text-lg font-extrabold tabular-nums whitespace-nowrap ${
                  (tax?.estimatedTaxBdt ?? 0) > 0 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {formatBanglaNumber(tax?.estimatedTaxBdt ?? 0)} টাকা
              </dd>
            </div>

            <div className="py-3 flex items-baseline justify-between gap-3">
              <dt className="text-sm text-slate-300">
                ৩. আর কত টাকা পর্যন্ত ট্যাক্স লাগবো না:
              </dt>
              <dd className="text-lg font-extrabold text-emerald-400 tabular-nums whitespace-nowrap">
                {formatBanglaNumber(tax?.taxFreeRemainingBdt ?? 400000)} টাকা
              </dd>
            </div>

            <div className="py-3 space-y-1">
              <dt className="text-sm font-bold text-amber-300">৪. ১ লাইনে পরামর্শ:</dt>
              <dd className="text-sm leading-relaxed text-slate-100">
                {aiInsights?.taxAdviceOneLine ? (
                  aiInsights.taxAdviceOneLine
                ) : aiBusy ? (
                  <span className="text-slate-400">AI হিসাব দেখে পরামর্শ তৈরি করছে...</span>
                ) : (
                  <span className="text-slate-400">
                    ডান দিকের &quot;AI দিয়ে আপডেট&quot; বাটনে চাপ দিলে আজকের সহজ পরামর্শ আসবে।
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        {/* নিচের সংক্ষিপ্ত সত্য তথ্য (কোনো পিল বক্স ছাড়া) */}
        <div className="pt-3 border-t border-slate-800 text-xs text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
          <span>
            এই মাসে আয়:{' '}
            <strong className="text-slate-200">
              {formatBanglaNumber(
                (tax?.monthlyDirectIncomeBdt ?? 0) + (tax?.gatewayPaidMonthBdt ?? 0)
              )}{' '}
              টাকা
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            AdSense (০% ট্যাক্স):{' '}
            <strong className="text-slate-200">
              {formatBanglaNumber(tax?.bdAdsenseIncomeBdt ?? 0)} টাকা
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            বিদেশের টাকা (০% ট্যাক্স):{' '}
            <strong className="text-slate-200">
              {formatBanglaNumber(tax?.foreignIncomeBdt ?? 0)} টাকা
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>প্রথম ৪ লাখ টাকা পর্যন্ত ট্যাক্স ০%</span>
        </div>
      </article>

      {/* কার্ড ২: 🌍 অডিয়েন্স কার্ড (সব দেশের মানুষের হিসাব) */}
      <article className="rounded-2xl bg-[#121826] border border-sky-500/30 p-5 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
            <div>
              <h2 className="text-lg font-extrabold text-white tracking-tight">
                🌍 অডিয়েন্স কার্ড
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                সাইটে সব দেশ থেকে আসা আসল মানুষের হিসাব
                {aiInsights?.lastAiUpdatedAt
                  ? ` · AI আপডেট: ${formatBanglaDateTime(aiInsights.lastAiUpdatedAt)}`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleGenerateAi(false)}
              disabled={aiBusy}
              className="h-9 px-3.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-xs font-extrabold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${aiBusy ? 'animate-spin' : ''}`} />
              <span>{aiBusy ? 'AI ভাবছে...' : 'AI দিয়ে আপডেট'}</span>
            </button>
          </div>

          {/* ১. মোট ভিজিটর ও মোট দেশ */}
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="text-slate-300">
              ১. মোট ভিজিটর:{' '}
              <strong className="text-lg font-extrabold text-white tabular-nums">
                {formatBanglaNumber(audience?.totalVisitors ?? 0)} জন
              </strong>
            </span>
            <span className="text-slate-300">
              মোট দেশ:{' '}
              <strong className="text-lg font-extrabold text-sky-400 tabular-nums">
                {formatBanglaNumber(audience?.totalCountries ?? 0)} টা
              </strong>
            </span>
          </div>

          {/* ২. দেশের টেবিল — বাংলাদেশ সবার উপরে */}
          <div className="overflow-x-auto border border-slate-800 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0B0F17] text-xs font-bold text-slate-400">
                  <th className="py-2.5 px-3">দেশের নাম</th>
                  <th className="py-2.5 px-3 text-right">কয়জন ঢুকলো</th>
                  <th className="py-2.5 px-3 text-right">কত %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {(audience?.countriesTable || []).map((row) => (
                  <tr
                    key={row.countryCode}
                    className={
                      row.countryCode === 'BD'
                        ? 'bg-emerald-500/5 font-bold text-white'
                        : 'text-slate-200 hover:bg-slate-800/30'
                    }
                  >
                    <td className="py-2 px-3">{row.countryNameBn}</td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      {formatBanglaNumber(row.visitors)} জন
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-sky-300">
                      {formatBanglaNumber(row.percentage, 1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ৩. নতুন, পুরাতন, মোবাইল, কম্পিউটার */}
          <div className="py-2.5 px-3 rounded-xl bg-[#0B0F17] border border-slate-800 text-xs sm:text-sm text-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1.5 tabular-nums">
            <span>
              নতুন:{' '}
              <strong className="text-emerald-400">
                {formatBanglaNumber(audience?.newVisitors ?? 0)} জন
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              পুরাতন:{' '}
              <strong className="text-sky-400">
                {formatBanglaNumber(audience?.returningVisitors ?? 0)} জন
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              মোবাইল:{' '}
              <strong className="text-white">
                {formatBanglaNumber(audience?.mobileVisitors ?? 0)} জন
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              কম্পিউটার:{' '}
              <strong className="text-white">
                {formatBanglaNumber(audience?.desktopVisitors ?? 0)} জন
              </strong>
            </span>
          </div>

          {/* ৪. ৩ লাইনে পরামর্শ */}
          <div className="space-y-1.5 pt-1">
            <p className="text-sm font-bold text-amber-300">৩ লাইনে পরামর্শ:</p>
            {aiError && (
              <p className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{aiError}</span>
              </p>
            )}
            {aiInsights?.audienceAdviceLines && aiInsights.audienceAdviceLines.length > 0 ? (
              <ol className="space-y-1.5 text-sm leading-relaxed text-slate-100">
                {aiInsights.audienceAdviceLines.slice(0, 3).map((line, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-bold text-emerald-400 tabular-nums shrink-0">
                      {BN_DIGITS[idx + 1] || idx + 1}.
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-slate-400">
                {aiBusy
                  ? 'AI কোন দেশ থেকে কত মানুষ আসছে দেখে ৩ লাইনের পরামর্শ লিখছে...'
                  : 'উপরের "AI দিয়ে আপডেট" বাটনে চাপ দিন, AI নিজেই কোন দেশের জন্য কী পোস্ট দেবেন তা লিখে দিবে।'}
              </p>
            )}
          </div>
        </div>
      </article>
    </section>
  );
};
