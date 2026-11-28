import React, { useState } from 'react';
import {
  X,
  Coins,
  Globe,
  CheckCircle2,
  ArrowDownToLine,
  Sparkles,
  Wallet,
  ShieldCheck,
} from 'lucide-react';
import { GoldenCashoutRequest } from '../../types';
import {
  COIN_TO_BDT,
  COIN_TO_USD,
  HOST_BEAN_SHARE,
  APP_PLATFORM_SHARE,
  COIN_PACKAGES,
  CoinShopPackage,
  MIN_WITHDRAW_BDT,
  MIN_WITHDRAW_BEANS,
} from '../../data/peaceGifts';
import { useGeoPayment } from '../../utils/geoPayment';

interface YtWalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  userCoins: number;
  userBeans: number;
  userName: string;
  userId: string;
  userAvatar?: string;
  onAddCoins: (amount: number) => void;
  onRequestCashout: (
    req: Omit<GoldenCashoutRequest, 'id' | 'status'>
  ) => boolean;
  cashoutRequests: GoldenCashoutRequest[];
  initialTab?: 'buy' | 'withdraw';
}

const BUY_METHODS_BD = [
  { id: 'bkash', label: 'bKash', labelBn: 'বিকাশ' },
  { id: 'nagad', label: 'Nagad', labelBn: 'নগদ' },
] as const;

const BUY_METHODS_INTL = [
  { id: 'google_play', label: 'Google Play Billing', labelBn: 'Google Play' },
  { id: 'visa_mastercard', label: 'Visa / Mastercard', labelBn: 'Visa / Mastercard' },
] as const;

const WITHDRAW_METHODS_BD = [
  { id: 'bkash', label: 'bKash', placeholder: '01XXXXXXXXX (bKash)' },
  { id: 'nagad', label: 'Nagad', placeholder: '01XXXXXXXXX (Nagad)' },
  { id: 'bank', label: 'Bank', placeholder: 'Bank Name & Account No.' },
] as const;

const WITHDRAW_METHODS_INTL = [
  { id: 'payoneer', label: 'Payoneer', placeholder: 'Payoneer Email (name@email.com)' },
  { id: 'wise', label: 'Wise', placeholder: 'Wise Email or IBAN' },
] as const;

export const YtWalletModal: React.FC<YtWalletModalProps> = ({
  isOpen,
  onClose,
  userCoins,
  userBeans,
  userName,
  userId,
  userAvatar,
  onAddCoins,
  onRequestCashout,
  cashoutRequests,
  initialTab = 'buy',
}) => {
  const { region, countryCode, setManualRegion } = useGeoPayment();
  const [tab, setTab] = useState<'buy' | 'withdraw'>(initialTab);
  const [selectedPack, setSelectedPack] = useState<CoinShopPackage>(COIN_PACKAGES[0]);
  const [selectedBuyMethod, setSelectedBuyMethod] = useState<string>('');
  const [selectedWithdrawMethod, setSelectedWithdrawMethod] = useState<string>('');
  const [buyFeedback, setBuyFeedback] = useState<string | null>(null);

  const [withdrawBeans, setWithdrawBeans] = useState<string>(String(MIN_WITHDRAW_BEANS));
  const [withdrawAccount, setWithdrawAccount] = useState<string>('');
  const [withdrawFeedback, setWithdrawFeedback] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const isBD = region === 'BD';
  const buyMethods = isBD ? BUY_METHODS_BD : BUY_METHODS_INTL;
  const activeBuyMethod =
    buyMethods.find((m) => m.id === selectedBuyMethod) || buyMethods[0];

  const withdrawMethods = isBD ? WITHDRAW_METHODS_BD : WITHDRAW_METHODS_INTL;
  const activeWithdrawMethod =
    withdrawMethods.find((m) => m.id === selectedWithdrawMethod) || withdrawMethods[0];

  const beansValueBdt = Math.round(userBeans * COIN_TO_BDT);
  const beansValueUsd = Number((userBeans * COIN_TO_USD).toFixed(2));
  const hostPercent = Math.round(HOST_BEAN_SHARE * 100);
  const appPercent = Math.round(APP_PLATFORM_SHARE * 100);

  // Total estimated gift pool before split so host sees 60% vs 40% clearly
  const estimatedGrossPool = Math.round(userBeans / HOST_BEAN_SHARE);
  const peaceverseShare = Math.max(0, estimatedGrossPool - userBeans);

  const handleBuyCoins = () => {
    onAddCoins(selectedPack.coins);
    const priceLabel = isBD
      ? `৳${selectedPack.bdt.toLocaleString()}`
      : `$${selectedPack.usd}`;
    setBuyFeedback(
      `সফলভাবে +${selectedPack.coins.toLocaleString()} Coins যোগ হয়েছে! (${priceLabel} · ${activeBuyMethod.label})`
    );
    window.setTimeout(() => setBuyFeedback(null), 3500);
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError(null);
    const amountBeans = Math.floor(Number(withdrawBeans));
    const takaAmount = Math.round(amountBeans * COIN_TO_BDT);

    if (!Number.isFinite(amountBeans) || takaAmount < MIN_WITHDRAW_BDT) {
      setWithdrawError(
        `সর্বনিম্ন উইথড্র ${MIN_WITHDRAW_BDT.toLocaleString()} টাকা (${MIN_WITHDRAW_BEANS} Beans)।`
      );
      return;
    }
    if (amountBeans > userBeans) {
      setWithdrawError('পর্যাপ্ত Beans ব্যালেন্স নেই।');
      return;
    }
    if (!withdrawAccount.trim()) {
      setWithdrawError(`অনুগ্রহ করে আপনার ${activeWithdrawMethod.label} অ্যাকাউন্ট নম্বর দিন।`);
      return;
    }

    const moneyAmount = isBD
      ? takaAmount
      : Number((amountBeans * COIN_TO_USD).toFixed(2));

    const ok = onRequestCashout({
      userId,
      userName,
      userAvatar,
      coinsAmount: amountBeans,
      moneyAmount,
      currency: isBD ? 'BDT' : 'USD',
      paymentMethod: activeWithdrawMethod.id as GoldenCashoutRequest['paymentMethod'],
      accountNumber: withdrawAccount.trim(),
      requestedAt: new Date().toISOString(),
    });

    if (ok) {
      setWithdrawFeedback(
        `উইথড্র রিকোয়েস্ট সফল! ${amountBeans.toLocaleString()} Beans (${
          isBD ? `৳${moneyAmount.toLocaleString()}` : `$${moneyAmount}`
        }) -> ${activeWithdrawMethod.label}`
      );
      setWithdrawAccount('');
      window.setTimeout(() => setWithdrawFeedback(null), 4000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[92vh] text-zinc-950">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-emerald-50 text-[#16A34A] flex items-center justify-center">
              {tab === 'buy' ? <Coins className="w-5 h-5" /> : <Wallet className="w-5 h-5" />}
            </span>
            <div>
              <h3 className="text-base font-extrabold text-zinc-950">
                {tab === 'buy' ? 'Buy Peace Coins' : 'Host Wallet & Withdraw'}
              </h3>
              <p className="text-[11px] text-zinc-500">
                {tab === 'buy'
                  ? 'শান্তি কয়েন কিনুন · Instant Balance Update'
                  : `Host ${hostPercent}% Beans · Peaceverse24 ${appPercent}% · Min ৳${MIN_WITHDRAW_BDT}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-700 cursor-pointer"
            aria-label="Close Wallet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Location Selector + Balances + Page Switch */}
        <div className="p-4 bg-zinc-50 border-b border-zinc-200 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-zinc-800">
              <Globe className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>
                {isBD ? `Bangladesh (${countryCode}) · ৳ BDT` : `International (${countryCode}) · $ USD`}
              </span>
            </span>
            <div className="inline-flex rounded-lg bg-zinc-200 p-0.5">
              <button
                type="button"
                onClick={() => setManualRegion('BD')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                  isBD ? 'bg-white text-zinc-950 shadow-2xs' : 'text-zinc-600'
                }`}
              >
                BD (৳)
              </button>
              <button
                type="button"
                onClick={() => setManualRegion('INTL')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                  !isBD ? 'bg-white text-zinc-950 shadow-2xs' : 'text-zinc-600'
                }`}
              >
                International ($)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-white rounded-2xl border border-zinc-200 p-3">
              <p className="text-[11px] font-bold text-zinc-500">Your Peace Coins</p>
              <p className="text-lg font-extrabold text-zinc-950 flex items-center gap-1.5 mt-0.5 tabular-nums">
                <Coins className="w-4 h-4 text-[#16A34A]" />
                <span>{userCoins.toLocaleString()}</span>
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-emerald-200 p-3">
              <p className="text-[11px] font-bold text-[#16A34A]">Host Total Beans (60%)</p>
              <p className="text-lg font-extrabold text-zinc-950 flex items-center gap-1.5 mt-0.5 tabular-nums">
                <Sparkles className="w-4 h-4 text-[#16A34A]" />
                <span>{userBeans.toLocaleString()}</span>
              </p>
              <p className="text-[10px] font-semibold text-zinc-500 tabular-nums">
                ≈ ৳{beansValueBdt.toLocaleString()} / ${beansValueUsd}
              </p>
            </div>
          </div>

          {/* Segmented Page Switch: Coin Shop vs Host Wallet */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTab('buy')}
              className={`h-11 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                tab === 'buy'
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-100'
              }`}
            >
              Coin Shop (Buy Coins)
            </button>
            <button
              type="button"
              onClick={() => setTab('withdraw')}
              className={`h-11 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                tab === 'withdraw'
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-100'
              }`}
            >
              Host Wallet (Withdraw)
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {tab === 'buy' ? (
            /* ===================================================== */
            /* 3. COIN SHOP PAGE: "Buy Peace Coins"                  */
            /* ===================================================== */
            <div className="space-y-4">
              <div>
                <p className="text-xs font-extrabold text-zinc-900 mb-2">
                  Select Coin Package · প্যাকেজ বাছাই করুন
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {COIN_PACKAGES.map((pkg) => {
                    const active = selectedPack.coins === pkg.coins;
                    return (
                      <button
                        key={pkg.coins}
                        type="button"
                        onClick={() => setSelectedPack(pkg)}
                        className={`p-3.5 rounded-2xl border text-left cursor-pointer transition-all relative ${
                          active
                            ? 'border-[#16A34A] bg-emerald-50/70 ring-2 ring-[#16A34A]/20'
                            : 'border-zinc-200 bg-white hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-base font-extrabold text-zinc-950 tabular-nums">
                            {pkg.coins.toLocaleString()} Coins
                          </span>
                          <Coins className="w-4 h-4 text-[#16A34A]" />
                        </div>
                        <p className="text-xs font-extrabold text-[#16A34A] mt-1 tabular-nums">
                          {pkg.bdt.toLocaleString()} Taka / ${pkg.usd}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Payment Options based on Region */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-zinc-900">
                  {isBD
                    ? 'Payment Method (Bangladesh): bKash / Nagad'
                    : 'Payment Method (International): Google Play / Visa & Mastercard'}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {buyMethods.map((m) => {
                    const active = activeBuyMethod.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedBuyMethod(m.id)}
                        className={`h-11 px-3 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                          active
                            ? 'border-[#16A34A] bg-emerald-50 text-emerald-950 ring-1 ring-[#16A34A]'
                            : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
                        }`}
                      >
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {buyFeedback && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16A34A]" />
                  <span>{buyFeedback}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleBuyCoins}
                className="w-full h-12 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm cursor-pointer transition-colors shadow-sm"
              >
                Pay {isBD ? `${selectedPack.bdt.toLocaleString()} Taka` : `$${selectedPack.usd}`} via{' '}
                {activeBuyMethod.label} ({selectedPack.coins.toLocaleString()} Coins)
              </button>
            </div>
          ) : (
            /* ===================================================== */
            /* 4. HOST WALLET: 60% Host / 40% Peaceverse24           */
            /* ===================================================== */
            <form onSubmit={handleWithdrawSubmit} className="space-y-4">
              {/* Revenue Split Transparency Card */}
              <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-zinc-900">Revenue Split · আয়ের হিসাব</span>
                  <span className="text-[#16A34A] inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    100% Halal
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-white border border-zinc-200">
                    <p className="text-[10px] font-bold text-zinc-500">Total Beans</p>
                    <p className="text-sm font-extrabold text-zinc-950 mt-0.5 tabular-nums">
                      {userBeans.toLocaleString()}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                    <p className="text-[10px] font-bold text-[#16A34A]">
                      {hostPercent}% for Host
                    </p>
                    <p className="text-sm font-extrabold text-zinc-950 mt-0.5 tabular-nums">
                      {userBeans.toLocaleString()}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-zinc-200">
                    <p className="text-[10px] font-bold text-zinc-500">
                      {appPercent}% Peaceverse24
                    </p>
                    <p className="text-sm font-extrabold text-zinc-700 mt-0.5 tabular-nums">
                      {peaceverseShare.toLocaleString()}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-600 text-center font-medium">
                  Minimum Withdraw: <strong>1,000 Taka</strong> ({MIN_WITHDRAW_BEANS} Beans) · 1 Bean = 2 Taka
                </p>
              </div>

              {/* Withdraw Payment Method Buttons */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-zinc-900">
                  {isBD
                    ? 'BD Host Withdraw Method: bKash / Nagad / Bank'
                    : 'International Host Withdraw Method: Payoneer / Wise'}
                </p>
                <div className={`grid gap-2 ${isBD ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {withdrawMethods.map((m) => {
                    const active = activeWithdrawMethod.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedWithdrawMethod(m.id)}
                        className={`h-11 px-3 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                          active
                            ? 'border-[#16A34A] bg-emerald-50 text-emerald-950 ring-1 ring-[#16A34A]'
                            : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-800 mb-1">
                    Beans (Min {MIN_WITHDRAW_BEANS} = ৳1,000)
                  </label>
                  <input
                    type="number"
                    min={MIN_WITHDRAW_BEANS}
                    max={Math.max(MIN_WITHDRAW_BEANS, userBeans)}
                    value={withdrawBeans}
                    onChange={(e) => setWithdrawBeans(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 text-sm font-bold text-zinc-950 focus:outline-none focus:border-[#16A34A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-800 mb-1">
                    {activeWithdrawMethod.label} Account
                  </label>
                  <input
                    type="text"
                    value={withdrawAccount}
                    onChange={(e) => setWithdrawAccount(e.target.value)}
                    placeholder={activeWithdrawMethod.placeholder}
                    className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-[#16A34A]"
                  />
                </div>
              </div>

              {withdrawError && (
                <p className="text-xs font-bold text-red-600">{withdrawError}</p>
              )}
              {withdrawFeedback && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16A34A]" />
                  <span>{withdrawFeedback}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowDownToLine className="w-4 h-4" />
                <span>Withdraw via {activeWithdrawMethod.label} (Min ৳1,000)</span>
              </button>

              {cashoutRequests.length > 0 && (
                <div className="pt-2 space-y-2">
                  <p className="text-xs font-bold text-zinc-500">Recent Withdrawals</p>
                  {cashoutRequests.slice(0, 4).map((req) => (
                    <div
                      key={req.id}
                      className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-bold text-zinc-900">
                          {req.coinsAmount.toLocaleString()} Beans · {req.paymentMethod.toUpperCase()}
                        </p>
                        <p className="text-[11px] text-zinc-500">{req.accountNumber}</p>
                      </div>
                      <span className="font-extrabold uppercase text-[10px] text-[#16A34A]">
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
