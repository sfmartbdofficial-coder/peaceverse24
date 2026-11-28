import React, { useState, useMemo } from 'react';
import { X, Coins, CheckCircle2, ArrowRight, Sparkles } from 'lucide-react';
import {
  PEACE_GIFTS,
  PeaceGift,
  GiftTier,
  calculateGiftSplit,
} from '../../data/peaceGifts';

interface YtGiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipientName: string;
  recipientAvatar?: string;
  contextLabel?: string;
  userCoins: number;
  onSendGift: (gift: PeaceGift, message?: string) => boolean | Promise<boolean>;
  onOpenWallet: () => void;
}

const TIER_TABS: { id: GiftTier | 'all'; label: string }[] = [
  { id: 'all', label: 'All 20 Gifts' },
  { id: 'small', label: 'Small' },
  { id: 'medium', label: 'Medium' },
  { id: 'big', label: 'Big' },
  { id: 'monster', label: 'Monster' },
];

export const YtGiftModal: React.FC<YtGiftModalProps> = ({
  isOpen,
  onClose,
  recipientName,
  recipientAvatar,
  contextLabel,
  userCoins,
  onSendGift,
  onOpenWallet,
}) => {
  const [selectedTier, setSelectedTier] = useState<GiftTier | 'all'>('all');
  const [selectedGift, setSelectedGift] = useState<PeaceGift>(PEACE_GIFTS[0]);
  const [note, setNote] = useState('');
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentFeedback, setSentFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const visibleGifts = useMemo(
    () =>
      selectedTier === 'all'
        ? PEACE_GIFTS
        : PEACE_GIFTS.filter((g) => g.tier === selectedTier),
    [selectedTier]
  );

  if (!isOpen) return null;

  const triggerSendGift = async (gift: PeaceGift) => {
    setSelectedGift(gift);
    setErrorMsg(null);

    if (userCoins < gift.coins) {
      setErrorMsg(
        `আপনার ${gift.coins.toLocaleString()} Coins প্রয়োজন (বর্তমান ব্যালেন্স ${userCoins.toLocaleString()})। Buy Peace Coins-এ ক্লিক করুন।`
      );
      return;
    }

    setSendingId(gift.id);
    const ok = await onSendGift(gift, note.trim() || undefined);
    setSendingId(null);

    if (ok) {
      const split = calculateGiftSplit(gift.coins);
      setSentFeedback(
        `${gift.icon} ${gift.name} পাঠানো হয়েছে! Host পেলেন ${split.hostBeans.toLocaleString()} Beans (60%)`
      );
      setNote('');
      window.setTimeout(() => {
        setSentFeedback(null);
        onClose();
      }, 950);
    } else {
      setErrorMsg('গিফট পাঠানো যায়নি। কয়েন ব্যালেন্স চেক করুন।');
    }
  };

  const split = calculateGiftSplit(selectedGift.coins);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-xl bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {recipientAvatar && (
              <img
                src={recipientAvatar}
                alt={recipientName}
                className="w-10 h-10 rounded-full object-cover border border-zinc-200 shrink-0"
              />
            )}
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-zinc-950 truncate flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#16A34A] shrink-0" />
                <span>Send Peace Gift · {recipientName}</span>
              </h3>
              <p className="text-xs text-zinc-500 truncate">
                {contextLabel || 'Click any gift to send · Host 60% Beans · Peaceverse24 40%'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-700 cursor-pointer shrink-0"
            aria-label="Close Gift Panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Balance + Tier Tabs */}
        <div className="px-4 sm:px-5 pt-3 pb-2.5 bg-zinc-50 border-b border-zinc-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950 tabular-nums">
              <Coins className="w-4 h-4 text-[#16A34A]" />
              <span>Coin Balance: {userCoins.toLocaleString()} Coins</span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWallet();
              }}
              className="h-8 px-3.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>+ Buy Peace Coins</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {TIER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTier(t.id)}
                className={`h-8 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectedTier === t.id
                    ? 'bg-[#16A34A] text-white'
                    : 'bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* 20 Gifts in 2 Horizontal Swipeable Rows (Click gift = instant send animation) */}
        <div className="p-4 bg-white">
          <div className="grid grid-rows-2 grid-flow-col auto-cols-[108px] sm:auto-cols-[114px] gap-2.5 overflow-x-auto pb-2 snap-x">
            {visibleGifts.map((gift) => {
              const active = selectedGift.id === gift.id;
              const isSending = sendingId === gift.id;
              const canAfford = userCoins >= gift.coins;
              return (
                <button
                  key={gift.id}
                  type="button"
                  disabled={Boolean(sendingId)}
                  onClick={() => void triggerSendGift(gift)}
                  className={`snap-start p-2.5 rounded-2xl border text-center flex flex-col items-center justify-center gap-1 cursor-pointer transition-all min-h-[108px] ${
                    isSending
                      ? 'border-[#16A34A] bg-emerald-50 scale-95'
                      : active
                      ? 'border-[#16A34A] bg-emerald-50/70 ring-2 ring-[#16A34A]/20'
                      : 'border-zinc-200 bg-white hover:border-[#16A34A]/60 hover:bg-zinc-50'
                  } ${!canAfford ? 'opacity-85' : ''}`}
                >
                  <span className="text-3xl leading-none">{gift.icon}</span>
                  <span className="text-[11px] font-extrabold text-zinc-950 leading-tight line-clamp-1 mt-0.5">
                    {gift.name}
                  </span>
                  <span className="text-[11px] font-extrabold text-[#16A34A] tabular-nums">
                    {gift.coins.toLocaleString()} {gift.coins === 1 ? 'Coin' : 'Coins'}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-zinc-500 text-center mt-1">
            যেকোনো গিফটে ক্লিক করলেই সাথে সাথে সেন্ড অ্যানিমেশন চলবে · Swipe left/right for all 20 gifts
          </p>
        </div>

        {/* Optional Note + Feedback Footer */}
        <div className="px-4 pb-4 pt-2 border-t border-zinc-200 bg-zinc-50 space-y-2.5">
          {sentFeedback && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16A34A]" />
              <span>{sentFeedback}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWallet();
                }}
                className="px-3 py-1 rounded-lg bg-[#16A34A] text-white text-[11px] font-extrabold whitespace-nowrap cursor-pointer"
              >
                Buy Coins
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Write a Dua / Mashallah note (optional)..."
              maxLength={80}
              className="flex-1 h-10 px-3.5 rounded-xl bg-white border border-zinc-200 text-xs text-zinc-950 placeholder:text-zinc-500 focus:outline-none focus:border-[#16A34A]"
            />
            <button
              type="button"
              onClick={() => void triggerSendGift(selectedGift)}
              className="h-10 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold whitespace-nowrap cursor-pointer shrink-0"
            >
              Send {selectedGift.icon} ({selectedGift.coins.toLocaleString()})
            </button>
          </div>

          <p className="text-[11px] text-zinc-500 text-center">
            Selected: {selectedGift.name} · Host {split.hostBeans.toLocaleString()} Beans (60%) / Peaceverse24 {split.appCoins.toLocaleString()} (40%)
          </p>
        </div>
      </div>
    </div>
  );
};
