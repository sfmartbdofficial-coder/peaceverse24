import React, { useState, useMemo } from 'react';
import {
  X,
  Coins,
  Globe,
  CheckCircle2,
  ArrowDownToLine,
  Sparkles,
  Wallet,
  ShieldCheck,
  Crown,
  Loader2,
  CreditCard,
  AlertCircle,
} from 'lucide-react';
import { GoldenCashoutRequest, PremiumPlanId } from '../../types';
import {
  COIN_TO_BDT,
  COIN_TO_USD,
  HOST_BEAN_SHARE,
  APP_PLATFORM_SHARE,
  MIN_WITHDRAW_BDT,
  MIN_WITHDRAW_BEANS,
} from '../../data/peaceGifts';
import {
  SERVER_COIN_ITEMS,
  SERVER_PREMIUM_PLANS,
  ServerCoinCatalogItem,
  ServerPremiumCatalogItem,
  computeLocalPrice,
} from '../../data/paymentCatalog';
import { useGeoPayment } from '../../utils/geoPayment';

interface YtWalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  userCoins: number;
  userBeans: number;
  userName: string;
  userId: string;
  userEmail?: string;
  userAvatar?: string;
  isPremium?: boolean;
  premiumPlan?: PremiumPlanId;
  premiumExpiresAt?: string;
  onAddCoins: (amount: number) => void;
  onActivatePremium?: (
    planId: PremiumPlanId,
    durationDays: number,
    bonusCoins: number
  ) => void;
  onRequestCashout: (
    req: Omit<GoldenCashoutRequest, 'id' | 'status'>
  ) => boolean;
  cashoutRequests: GoldenCashoutRequest[];
  initialTab?: 'buy' | 'premium' | 'withdraw';
}

interface PendingSandboxCheckout {
  gateway: 'aamarpay' | 'paddle';
  tranId: string;
  previewToken: string;
  itemTitle: string;
  formattedAmount: string;
  currency: string;
  countryName: string;
  kind: 'coins' | 'premium';
}

const BUY_METHODS_AAMARPAY = [
  { id: 'aamarpay_bkash', label: 'bKash (aamarPay)', badge: 'BDT ৳' },
  { id: 'aamarpay_nagad', label: 'Nagad / Rocket', badge: 'BDT ৳' },
  { id: 'aamarpay_card', label: 'Cards / Upay', badge: 'BDT ৳' },
] as const;

const BUY_METHODS_PADDLE = [
  { id: 'paddle_card', label: 'Local Card / UPI', badge: 'Paddle' },
  { id: 'paddle_wallet', label: 'Apple Pay / Google Pay / PayPal', badge: 'Paddle' },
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

function loadPaddleJsScript(): Promise<any> {
  return new Promise((resolve, reject) => {
    const win = window as any;
    if (win.Paddle) {
      resolve(win.Paddle);
      return;
    }
    const existing = document.getElementById('peaceverse-paddle-js');
    if (existing) {
      existing.addEventListener('load', () => resolve((window as any).Paddle));
      existing.addEventListener('error', () => reject(new Error('Failed to load Paddle script')));
      return;
    }
    const script = document.createElement('script');
    script.id = 'peaceverse-paddle-js';
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    script.async = true;
    script.onload = () => resolve((window as any).Paddle);
    script.onerror = () => reject(new Error('Failed to load Paddle Checkout JS'));
    document.head.appendChild(script);
  });
}

export const YtWalletModal: React.FC<YtWalletModalProps> = ({
  isOpen,
  onClose,
  userCoins,
  userBeans,
  userName,
  userId,
  userEmail,
  userAvatar,
  isPremium = false,
  premiumPlan,
  premiumExpiresAt,
  onAddCoins,
  onActivatePremium,
  onRequestCashout,
  cashoutRequests,
  initialTab = 'buy',
}) => {
  const {
    region,
    gateway,
    countryCode,
    countryName,
    flag,
    currency,
    countryProfile,
    countries,
    setCountryCode,
  } = useGeoPayment();

  const [tab, setTab] = useState<'buy' | 'premium' | 'withdraw'>(initialTab);
  const [selectedPack, setSelectedPack] = useState<ServerCoinCatalogItem>(SERVER_COIN_ITEMS[1]);
  const [selectedPremium, setSelectedPremium] = useState<ServerPremiumCatalogItem>(
    SERVER_PREMIUM_PLANS[0]
  );
  const [selectedBuyMethod, setSelectedBuyMethod] = useState<string>('');
  const [selectedWithdrawMethod, setSelectedWithdrawMethod] = useState<string>('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [buyFeedback, setBuyFeedback] = useState<string | null>(null);
  const [pendingSandbox, setPendingSandbox] = useState<PendingSandboxCheckout | null>(null);

  const [withdrawBeans, setWithdrawBeans] = useState<string>(String(MIN_WITHDRAW_BEANS));
  const [withdrawAccount, setWithdrawAccount] = useState<string>('');
  const [withdrawFeedback, setWithdrawFeedback] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setCheckoutError(null);
    }
  }, [isOpen, initialTab]);

  const localizedCoins = useMemo(() => {
    return SERVER_COIN_ITEMS.map((item) => ({
      ...item,
      price: computeLocalPrice(item.bdt, item.usd, countryProfile),
    }));
  }, [countryProfile]);

  if (!isOpen) return null;

  const isBD = region === 'BD' || countryCode === 'BD';
  const buyMethods = isBD ? BUY_METHODS_AAMARPAY : BUY_METHODS_PADDLE;
  const activeBuyMethod =
    buyMethods.find((m) => m.id === selectedBuyMethod) || buyMethods[0];

  const withdrawMethods = isBD ? WITHDRAW_METHODS_BD : WITHDRAW_METHODS_INTL;
  const activeWithdrawMethod =
    withdrawMethods.find((m) => m.id === selectedWithdrawMethod) || withdrawMethods[0];

  const activeCoinPricing =
    localizedCoins.find((c) => c.id === selectedPack.id)?.price ||
    computeLocalPrice(selectedPack.bdt, selectedPack.usd, countryProfile);

  const beansValueBdt = Math.round(userBeans * COIN_TO_BDT);
  const beansValueUsd = Number((userBeans * COIN_TO_USD).toFixed(2));
  const hostPercent = Math.round(HOST_BEAN_SHARE * 100);
  const appPercent = Math.round(APP_PLATFORM_SHARE * 100);
  const estimatedGrossPool = Math.round(userBeans / HOST_BEAN_SHARE);
  const peaceverseShare = Math.max(0, estimatedGrossPool - userBeans);

  const claimAndApplyOrder = async (tranId: string, methodLabel: string) => {
    const verifyRes = await fetch(`/api/payments/verify?tran_id=${encodeURIComponent(tranId)}`, {
      cache: 'no-store',
    });
    const verifyData: any = await verifyRes.json().catch(() => null);
    if (!verifyRes.ok || !verifyData?.ok || !verifyData?.paid) {
      throw new Error(verifyData?.error || 'Payment verification failed.');
    }

    if (verifyData.kind === 'premium' && verifyData.premiumPlanId) {
      if (verifyData.newlyClaimed) {
        onActivatePremium?.(
          verifyData.premiumPlanId,
          Number(verifyData.premiumDays || 30),
          Number(verifyData.coinsToCredit || 0)
        );
      }
      setBuyFeedback(`Peaceverse24 Premium সক্রিয় হয়েছে! (${verifyData.formattedAmount})`);
    } else {
      if (verifyData.newlyClaimed && verifyData.coinsToCredit > 0) {
        onAddCoins(Number(verifyData.coinsToCredit));
      }
      setBuyFeedback(
        `সফলভাবে +${Number(verifyData.totalPackageCoins || 0).toLocaleString()} Peace Coins যোগ হয়েছে! (${verifyData.formattedAmount} · ${methodLabel})`
      );
    }
    setPendingSandbox(null);
    window.setTimeout(() => setBuyFeedback(null), 5000);
  };

  const startGatewayCheckout = async (
    itemId: string,
    itemTitle: string,
    formattedPrice: string,
    kind: 'coins' | 'premium',
    forceAamarPay = false
  ) => {
    setCheckoutBusy(true);
    setCheckoutError(null);
    setBuyFeedback(null);

    try {
      if (isBD || forceAamarPay) {
        const res = await fetch('/api/payments/aamarpay/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            countryCode: 'BD',
            itemId,
            userId,
            userName,
            userEmail,
            paymentMethodHint: forceAamarPay ? 'aamarpay_bkash' : activeBuyMethod.id,
          }),
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || 'aamarPay checkout could not be started.');
        }

        if (data.mode === 'aamarpay_redirect' && data.paymentUrl) {
          window.location.href = data.paymentUrl;
          return;
        }

        if (data.mode === 'sandbox_preview') {
          setPendingSandbox({
            gateway: 'aamarpay',
            tranId: data.tranId,
            previewToken: data.previewToken,
            itemTitle,
            formattedAmount: data.formattedAmount || formattedPrice,
            currency: 'BDT',
            countryName: 'Bangladesh',
            kind,
          });
          return;
        }
      } else {
        const res = await fetch('/api/payments/paddle/create-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            countryCode: countryProfile.code,
            itemId,
            userId,
            userName,
            userEmail,
          }),
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || 'Paddle checkout could not be created.');
        }

        if (data.mode === 'paddle_checkout' && data.transactionId) {
          if (data.clientToken) {
            try {
              const Paddle = await loadPaddleJsScript();
              if (Paddle) {
                if (data.env === 'sandbox' && Paddle.Environment) {
                  Paddle.Environment.set('sandbox');
                }
                Paddle.Initialize({
                  token: data.clientToken,
                  eventCallback: async (evt: any) => {
                    if (evt?.name === 'checkout.completed') {
                      try {
                        await fetch('/api/payments/paddle/verify-client', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            tranId: data.tranId,
                            transactionId: data.transactionId,
                          }),
                        });
                        await claimAndApplyOrder(data.tranId, `Paddle (${data.displayCurrency})`);
                      } catch (err: any) {
                        setCheckoutError(err?.message || 'Paddle verification failed.');
                      }
                    }
                  },
                });
                Paddle.Checkout.open({ transactionId: data.transactionId });
                return;
              }
            } catch {
              // Fall back to hosted checkout URL below
            }
          }
          if (data.checkoutUrl) {
            window.location.href = data.checkoutUrl;
            return;
          }
        }

        if (data.mode === 'sandbox_preview') {
          setPendingSandbox({
            gateway: 'paddle',
            tranId: data.tranId,
            previewToken: data.previewToken,
            itemTitle,
            formattedAmount: data.formattedDisplay || formattedPrice,
            currency: data.displayCurrency || currency,
            countryName: countryProfile.name,
            kind,
          });
          return;
        }
      }
    } catch (err: any) {
      setCheckoutError(err?.message || 'Payment initiation failed. Please try again.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleConfirmSandboxPayment = async () => {
    if (!pendingSandbox) return;
    setCheckoutBusy(true);
    setCheckoutError(null);
    try {
      const endpoint =
        pendingSandbox.gateway === 'aamarpay'
          ? '/api/payments/aamarpay/sandbox-complete'
          : '/api/payments/paddle/sandbox-complete';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tranId: pendingSandbox.tranId,
          previewToken: pendingSandbox.previewToken,
        }),
      });
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Sandbox confirmation failed.');
      }

      const gatewayTitle =
        pendingSandbox.gateway === 'aamarpay'
          ? `aamarPay (${activeBuyMethod.label})`
          : `Paddle (${pendingSandbox.currency})`;
      await claimAndApplyOrder(pendingSandbox.tranId, gatewayTitle);
    } catch (err: any) {
      setCheckoutError(err?.message || 'Unable to confirm test payment.');
    } finally {
      setCheckoutBusy(false);
    }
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

  const formattedExpiry = premiumExpiresAt
    ? new Date(premiumExpiresAt).toLocaleDateString()
    : null;

  const isStandalonePremium = initialTab === 'premium';
  const showWalletChrome = !isStandalonePremium && tab !== 'premium';
  const activePremiumPlanMeta =
    SERVER_PREMIUM_PLANS.find((p) => p.id === premiumPlan) || SERVER_PREMIUM_PLANS[0];
  const selectedPremiumFormattedBdt = `৳${selectedPremium.bdt.toLocaleString('en-US')}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className={`w-full ${
          tab === 'premium' ? 'max-w-md' : 'max-w-lg'
        } bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[92vh] text-zinc-950`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                tab === 'premium'
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-emerald-50 text-[#16A34A]'
              }`}
            >
              {tab === 'premium' ? (
                <Crown className="w-5 h-5" />
              ) : tab === 'buy' ? (
                <Coins className="w-5 h-5" />
              ) : (
                <Wallet className="w-5 h-5" />
              )}
            </span>
            <div>
              <h3 className="text-base font-extrabold text-zinc-950">
                {tab === 'premium'
                  ? 'Peaceverse24 Premium'
                  : tab === 'buy'
                  ? 'Buy Peace Coins'
                  : 'Host Wallet & Withdraw'}
              </h3>
              {tab !== 'premium' && (
                <p className="text-[11px] text-zinc-500">
                  {tab === 'buy'
                    ? 'লাইভ ও ভিডিও গিফটের জন্য Peace Coins কিনুন'
                    : `Host ${hostPercent}% Beans · Peaceverse24 ${appPercent}% · Min ৳${MIN_WITHDRAW_BDT}`}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-700 cursor-pointer"
            aria-label={tab === 'premium' ? 'Close Premium' : 'Close Wallet'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Country, Balance & Tabs — Hidden on Premium purchase view */}
        {!isStandalonePremium && (
          <div className="p-4 bg-zinc-50 border-b border-zinc-200 space-y-3">
            {showWalletChrome && (
              <>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label
                      htmlFor="pv-country-currency-select"
                      className="inline-flex items-center gap-1.5 font-extrabold text-zinc-800"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                      <span>
                        {flag} {countryName} ({currency})
                      </span>
                    </label>
                    <select
                      id="pv-country-currency-select"
                      value={countryCode}
                      onChange={(e) => {
                        setPendingSandbox(null);
                        setCheckoutError(null);
                        setCountryCode(e.target.value);
                      }}
                      className="h-9 px-2.5 rounded-lg border border-zinc-300 bg-white text-xs font-bold text-zinc-900 focus:outline-none focus:border-[#16A34A] cursor-pointer max-w-[190px]"
                    >
                      {countries.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.flag} {c.name} ({c.currency})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] bg-white rounded-xl border border-zinc-200 px-3 py-2">
                    <span className="font-bold text-zinc-700">
                      Gateway:{' '}
                      <strong className="text-[#16A34A]">
                        {gateway === 'aamarpay' ? 'aamarPay (Bangladesh)' : 'Paddle Worldwide'}
                      </strong>
                    </span>
                    <span className="text-zinc-500 truncate">{countryProfile.localMethodsLabel}</span>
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
              </>
            )}

            {/* 3-Tab Switcher: Coin Shop | Premium | Withdraw */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPendingSandbox(null);
                  setTab('buy');
                }}
                className={`h-11 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                  tab === 'buy'
                    ? 'bg-[#16A34A] text-white'
                    : 'bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-100'
                }`}
              >
                Coin Shop
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingSandbox(null);
                  setTab('premium');
                }}
                className={`h-11 rounded-xl text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center justify-center gap-1 ${
                  tab === 'premium'
                    ? 'bg-amber-600 text-white'
                    : 'bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-100'
                }`}
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Premium</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingSandbox(null);
                  setTab('withdraw');
                }}
                className={`h-11 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                  tab === 'withdraw'
                    ? 'bg-[#16A34A] text-white'
                    : 'bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-100'
                }`}
              >
                Withdraw
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {checkoutError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{checkoutError}</span>
            </div>
          )}

          {buyFeedback && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16A34A]" />
              <span>{buyFeedback}</span>
            </div>
          )}

          {pendingSandbox && tab !== 'withdraw' && (
            <div className="p-4 rounded-2xl bg-zinc-950 text-white space-y-3 border border-zinc-800">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                    {pendingSandbox.gateway === 'aamarpay'
                      ? 'aamarPay Sandbox Checkout'
                      : `Paddle Checkout (${pendingSandbox.currency})`}
                  </p>
                  <p className="text-sm font-extrabold mt-0.5">{pendingSandbox.itemTitle}</p>
                </div>
                <span className="text-lg font-black text-emerald-400 tabular-nums">
                  {pendingSandbox.formattedAmount}
                </span>
              </div>
              <p className="text-[11px] text-zinc-300 leading-relaxed">
                Transaction ID: <span className="font-mono">{pendingSandbox.tranId}</span> · Country:{' '}
                {pendingSandbox.countryName}. লাইভ API কী এখনো /admin-এ সেট না করায় এই টেস্ট পেমেন্ট স্যান্ডবক্স মোডে চলছে।
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={checkoutBusy}
                  onClick={() => void handleConfirmSandboxPayment()}
                  className="flex-1 h-11 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {checkoutBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>Confirm Payment ({pendingSandbox.formattedAmount})</span>
                </button>
                <button
                  type="button"
                  disabled={checkoutBusy}
                  onClick={() => setPendingSandbox(null)}
                  className="h-11 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {tab === 'buy' ? (
            /* COIN SHOP TAB */
            <div className="space-y-4">
              <div>
                <p className="text-xs font-extrabold text-zinc-900 mb-2">
                  Select Peace Coin Package ({countryProfile.currency}) · প্যাকেজ বাছাই করুন
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {localizedCoins.map((pkg) => {
                    const active = selectedPack.id === pkg.id;
                    return (
                      <button
                        key={pkg.id}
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
                        <p className="text-sm font-extrabold text-[#16A34A] mt-1 tabular-nums">
                          {pkg.price.formattedDisplay}
                        </p>
                        {!isBD && pkg.price.chargeCurrency !== countryProfile.currency && (
                          <p className="text-[10px] text-zinc-500 mt-0.5 tabular-nums">
                            ≈ ${pkg.usd} USD settled
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Payment Options based on Gateway */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-zinc-900">
                  {isBD
                    ? 'Payment Method (aamarPay BD): bKash / Nagad / Rocket / Cards'
                    : `Payment Method (Paddle · ${countryProfile.currency})`}
                </p>
                <div className={`grid gap-2 ${isBD ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {buyMethods.map((m) => {
                    const active = activeBuyMethod.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedBuyMethod(m.id)}
                        className={`h-11 px-2.5 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-colors flex items-center justify-center text-center ${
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

              <button
                type="button"
                disabled={checkoutBusy}
                onClick={() =>
                  void startGatewayCheckout(
                    selectedPack.id,
                    selectedPack.label,
                    activeCoinPricing.formattedDisplay,
                    'coins'
                  )
                }
                className="w-full h-12 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm"
              >
                {checkoutBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CreditCard className="w-4 h-4" />
                )}
                <span>
                  Pay {activeCoinPricing.formattedDisplay} via{' '}
                  {isBD ? 'aamarPay' : 'Paddle'} ({selectedPack.coins.toLocaleString()} Coins)
                </span>
              </button>
            </div>
          ) : tab === 'premium' ? (
            /* STREAMLINED PREMIUM PURCHASE VIEW */
            <div className="space-y-3.5">
              {isPremium && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Crown className="w-4 h-4 text-amber-600 fill-amber-400 shrink-0" />
                    <p className="text-xs font-bold text-amber-950 truncate">
                      সক্রিয় ({activePremiumPlanMeta.durationLabel})
                      {formattedExpiry ? ` · ${formattedExpiry}` : ''}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-800">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                <span>Premium Badge, 4K Streaming, No Ads</span>
              </div>

              <div className="space-y-2">
                {SERVER_PREMIUM_PLANS.map((plan) => {
                  const active = selectedPremium.id === plan.id;
                  const priceText = `৳${plan.bdt.toLocaleString('en-US')}`;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => {
                        setPendingSandbox(null);
                        setCheckoutError(null);
                        setSelectedPremium(plan);
                      }}
                      className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                        active
                          ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-500'
                          : 'border-zinc-200 bg-white hover:bg-zinc-50'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            active ? 'border-amber-600' : 'border-zinc-300'
                          }`}
                        >
                          {active && <span className="w-2 h-2 rounded-full bg-amber-600" />}
                        </span>
                        <span className="text-sm font-extrabold text-zinc-950">
                          {plan.durationLabel}
                        </span>
                      </span>
                      <span className="text-sm font-black text-amber-700 tabular-nums shrink-0">
                        {priceText}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={checkoutBusy}
                onClick={() =>
                  void startGatewayCheckout(
                    selectedPremium.id,
                    selectedPremium.durationLabel,
                    selectedPremiumFormattedBdt,
                    'premium',
                    true
                  )
                }
                className="w-full h-12 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm tabular-nums"
              >
                {checkoutBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Crown className="w-4 h-4 shrink-0" />
                )}
                <span>Subscribe via aamarPay · {selectedPremiumFormattedBdt}</span>
              </button>
            </div>
          ) : (
            /* HOST WALLET WITHDRAW TAB */
            <form onSubmit={handleWithdrawSubmit} className="space-y-4">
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
