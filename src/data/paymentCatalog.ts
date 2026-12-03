import type { PremiumPlanId } from '../types';

export type PaymentGatewayKind = 'aamarpay' | 'paddle';

export interface CountryCurrencyProfile {
  code: string;
  name: string;
  flag: string;
  currency: string;
  symbol: string;
  locale: string;
  usdRate: number;
  gateway: PaymentGatewayKind;
  paddleCurrency: string;
  paddleMinorFactor: number;
  zeroDecimals?: boolean;
  localMethodsLabel: string;
}

export const GLOBAL_CURRENCY_COUNTRIES: CountryCurrencyProfile[] = [
  {
    code: 'BD',
    name: 'Bangladesh',
    flag: '🇧🇩',
    currency: 'BDT',
    symbol: '৳',
    locale: 'en-BD',
    usdRate: 120,
    gateway: 'aamarpay',
    paddleCurrency: 'USD',
    paddleMinorFactor: 100,
    zeroDecimals: true,
    localMethodsLabel: 'bKash · Nagad · Rocket · Upay · Cards (aamarPay)',
  },
  {
    code: 'IN',
    name: 'India',
    flag: '🇮🇳',
    currency: 'INR',
    symbol: '₹',
    locale: 'en-IN',
    usdRate: 85,
    gateway: 'paddle',
    paddleCurrency: 'INR',
    paddleMinorFactor: 100,
    zeroDecimals: true,
    localMethodsLabel: 'UPI · Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'US',
    name: 'United States',
    flag: '🇺🇸',
    currency: 'USD',
    symbol: '$',
    locale: 'en-US',
    usdRate: 1,
    gateway: 'paddle',
    paddleCurrency: 'USD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    flag: '🇬🇧',
    currency: 'GBP',
    symbol: '£',
    locale: 'en-GB',
    usdRate: 0.79,
    gateway: 'paddle',
    paddleCurrency: 'GBP',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'EU',
    name: 'Europe (Eurozone)',
    flag: '🇪🇺',
    currency: 'EUR',
    symbol: '€',
    locale: 'de-DE',
    usdRate: 0.92,
    gateway: 'paddle',
    paddleCurrency: 'EUR',
    paddleMinorFactor: 100,
    localMethodsLabel: 'SEPA · iDEAL · Bancontact · Cards · Apple Pay (Paddle)',
  },
  {
    code: 'AE',
    name: 'United Arab Emirates',
    flag: '🇦🇪',
    currency: 'AED',
    symbol: 'AED',
    locale: 'en-AE',
    usdRate: 3.67,
    gateway: 'paddle',
    paddleCurrency: 'USD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Visa/Mastercard · Apple Pay · Google Pay (Paddle)',
  },
  {
    code: 'SA',
    name: 'Saudi Arabia',
    flag: '🇸🇦',
    currency: 'SAR',
    symbol: 'SAR',
    locale: 'en-SA',
    usdRate: 3.75,
    gateway: 'paddle',
    paddleCurrency: 'USD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Mada/Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'MY',
    name: 'Malaysia',
    flag: '🇲🇾',
    currency: 'MYR',
    symbol: 'RM',
    locale: 'ms-MY',
    usdRate: 4.45,
    gateway: 'paddle',
    paddleCurrency: 'USD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'SG',
    name: 'Singapore',
    flag: '🇸🇬',
    currency: 'SGD',
    symbol: 'S$',
    locale: 'en-SG',
    usdRate: 1.34,
    gateway: 'paddle',
    paddleCurrency: 'SGD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'CA',
    name: 'Canada',
    flag: '🇨🇦',
    currency: 'CAD',
    symbol: 'C$',
    locale: 'en-CA',
    usdRate: 1.39,
    gateway: 'paddle',
    paddleCurrency: 'CAD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'AU',
    name: 'Australia',
    flag: '🇦🇺',
    currency: 'AUD',
    symbol: 'A$',
    locale: 'en-AU',
    usdRate: 1.54,
    gateway: 'paddle',
    paddleCurrency: 'AUD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'PK',
    name: 'Pakistan',
    flag: '🇵🇰',
    currency: 'PKR',
    symbol: '₨',
    locale: 'en-PK',
    usdRate: 278,
    gateway: 'paddle',
    paddleCurrency: 'USD',
    paddleMinorFactor: 100,
    zeroDecimals: true,
    localMethodsLabel: 'International Cards · Google Pay · Apple Pay (Paddle)',
  },
  {
    code: 'ID',
    name: 'Indonesia',
    flag: '🇮🇩',
    currency: 'IDR',
    symbol: 'Rp',
    locale: 'id-ID',
    usdRate: 15850,
    gateway: 'paddle',
    paddleCurrency: 'USD',
    paddleMinorFactor: 100,
    zeroDecimals: true,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'TR',
    name: 'Türkiye',
    flag: '🇹🇷',
    currency: 'TRY',
    symbol: '₺',
    locale: 'tr-TR',
    usdRate: 34.5,
    gateway: 'paddle',
    paddleCurrency: 'TRY',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay (Paddle)',
  },
  {
    code: 'QA',
    name: 'Qatar',
    flag: '🇶🇦',
    currency: 'QAR',
    symbol: 'QAR',
    locale: 'en-QA',
    usdRate: 3.64,
    gateway: 'paddle',
    paddleCurrency: 'USD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay (Paddle)',
  },
  {
    code: 'KW',
    name: 'Kuwait',
    flag: '🇰🇼',
    currency: 'KWD',
    symbol: 'KWD',
    locale: 'en-KW',
    usdRate: 0.31,
    gateway: 'paddle',
    paddleCurrency: 'USD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay (Paddle)',
  },
  {
    code: 'OM',
    name: 'Oman',
    flag: '🇴🇲',
    currency: 'OMR',
    symbol: 'OMR',
    locale: 'en-OM',
    usdRate: 0.38,
    gateway: 'paddle',
    paddleCurrency: 'USD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay (Paddle)',
  },
  {
    code: 'JP',
    name: 'Japan',
    flag: '🇯🇵',
    currency: 'JPY',
    symbol: '¥',
    locale: 'ja-JP',
    usdRate: 154,
    gateway: 'paddle',
    paddleCurrency: 'JPY',
    paddleMinorFactor: 1,
    zeroDecimals: true,
    localMethodsLabel: 'JCB · Cards · Apple Pay · Google Pay (Paddle)',
  },
  {
    code: 'KR',
    name: 'South Korea',
    flag: '🇰🇷',
    currency: 'KRW',
    symbol: '₩',
    locale: 'ko-KR',
    usdRate: 1390,
    gateway: 'paddle',
    paddleCurrency: 'KRW',
    paddleMinorFactor: 1,
    zeroDecimals: true,
    localMethodsLabel: 'Naver/Kakao Cards · Apple Pay · Google Pay (Paddle)',
  },
  {
    code: 'TH',
    name: 'Thailand',
    flag: '🇹🇭',
    currency: 'THB',
    symbol: '฿',
    locale: 'th-TH',
    usdRate: 34.5,
    gateway: 'paddle',
    paddleCurrency: 'THB',
    paddleMinorFactor: 100,
    zeroDecimals: true,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay (Paddle)',
  },
  {
    code: 'CH',
    name: 'Switzerland',
    flag: '🇨🇭',
    currency: 'CHF',
    symbol: 'CHF',
    locale: 'de-CH',
    usdRate: 0.88,
    gateway: 'paddle',
    paddleCurrency: 'CHF',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'BR',
    name: 'Brazil',
    flag: '🇧🇷',
    currency: 'BRL',
    symbol: 'R$',
    locale: 'pt-BR',
    usdRate: 5.75,
    gateway: 'paddle',
    paddleCurrency: 'BRL',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Pix · Cards · Apple Pay · Google Pay (Paddle)',
  },
  {
    code: 'MX',
    name: 'Mexico',
    flag: '🇲🇽',
    currency: 'MXN',
    symbol: 'MX$',
    locale: 'es-MX',
    usdRate: 20.2,
    gateway: 'paddle',
    paddleCurrency: 'MXN',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay (Paddle)',
  },
  {
    code: 'NZ',
    name: 'New Zealand',
    flag: '🇳🇿',
    currency: 'NZD',
    symbol: 'NZ$',
    locale: 'en-NZ',
    usdRate: 1.69,
    gateway: 'paddle',
    paddleCurrency: 'NZD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'HK',
    name: 'Hong Kong',
    flag: '🇭🇰',
    currency: 'HKD',
    symbol: 'HK$',
    locale: 'en-HK',
    usdRate: 7.78,
    gateway: 'paddle',
    paddleCurrency: 'HKD',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay · PayPal (Paddle)',
  },
  {
    code: 'ZA',
    name: 'South Africa',
    flag: '🇿🇦',
    currency: 'ZAR',
    symbol: 'R',
    locale: 'en-ZA',
    usdRate: 18.1,
    gateway: 'paddle',
    paddleCurrency: 'ZAR',
    paddleMinorFactor: 100,
    localMethodsLabel: 'Cards · Apple Pay · Google Pay (Paddle)',
  },
];

const EUROZONE_COUNTRIES = new Set([
  'DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PT', 'IE', 'FI', 'GR', 'LU', 'SK', 'SI', 'EE', 'LV', 'LT', 'CY', 'MT', 'HR',
]);

const EU_COUNTRY_NAMES: Record<string, string> = {
  DE: 'Germany',
  FR: 'France',
  IT: 'Italy',
  ES: 'Spain',
  NL: 'Netherlands',
  BE: 'Belgium',
  AT: 'Austria',
  PT: 'Portugal',
  IE: 'Ireland',
  FI: 'Finland',
  GR: 'Greece',
};

export function resolveCountryCurrencyProfile(countryCodeRaw?: string): CountryCurrencyProfile {
  const code = (countryCodeRaw || 'US').trim().toUpperCase();
  const exact = GLOBAL_CURRENCY_COUNTRIES.find((c) => c.code === code);
  if (exact) return exact;

  if (EUROZONE_COUNTRIES.has(code)) {
    const euBase = GLOBAL_CURRENCY_COUNTRIES.find((c) => c.code === 'EU')!;
    return {
      ...euBase,
      code,
      name: EU_COUNTRY_NAMES[code] || `${code} (Eurozone)`,
    };
  }

  return GLOBAL_CURRENCY_COUNTRIES.find((c) => c.code === 'US')!;
}

export interface ServerCoinCatalogItem {
  id: string;
  kind: 'coins';
  label: string;
  coins: number;
  bdt: number;
  usd: number;
  popular?: boolean;
}

export interface ServerPremiumCatalogItem {
  id: PremiumPlanId;
  kind: 'premium';
  title: string;
  titleBn: string;
  durationLabel: string;
  durationDays: number;
  bonusCoins: number;
  bdt: number;
  usd: number;
  badge?: string;
  perks: string[];
}

export const SERVER_COIN_ITEMS: ServerCoinCatalogItem[] = [
  { id: 'coins_100', kind: 'coins', label: '100 Peace Coins', coins: 100, bdt: 200, usd: 1.5 },
  { id: 'coins_500', kind: 'coins', label: '500 Peace Coins', coins: 500, bdt: 900, usd: 7, popular: true },
  { id: 'coins_1000', kind: 'coins', label: '1,000 Peace Coins', coins: 1000, bdt: 1700, usd: 13 },
  { id: 'coins_5000', kind: 'coins', label: '5,000 Peace Coins', coins: 5000, bdt: 8000, usd: 60 },
  { id: 'coins_10000', kind: 'coins', label: '10,000 Peace Coins', coins: 10000, bdt: 15500, usd: 115 },
];

export const SERVER_PREMIUM_PLANS: ServerPremiumCatalogItem[] = [
  {
    id: 'premium_monthly',
    kind: 'premium',
    title: 'Peaceverse24 Premium (1 Month)',
    titleBn: '১ মাস',
    durationLabel: '১ মাস',
    durationDays: 30,
    bonusCoins: 0,
    bdt: 199,
    usd: 2.99,
    perks: ['Premium Badge, 4K Streaming, No Ads'],
  },
  {
    id: 'premium_3m',
    kind: 'premium',
    title: 'Peaceverse24 Premium (3 Months)',
    titleBn: '৩ মাস',
    durationLabel: '৩ মাস',
    durationDays: 90,
    bonusCoins: 0,
    bdt: 549,
    usd: 7.99,
    perks: ['Premium Badge, 4K Streaming, No Ads'],
  },
  {
    id: 'premium_6m',
    kind: 'premium',
    title: 'Peaceverse24 Premium (6 Months)',
    titleBn: '৬ মাস',
    durationLabel: '৬ মাস',
    durationDays: 180,
    bonusCoins: 0,
    bdt: 999,
    usd: 14.99,
    perks: ['Premium Badge, 4K Streaming, No Ads'],
  },
  {
    id: 'premium_annual',
    kind: 'premium',
    title: 'Peaceverse24 Premium (1 Year)',
    titleBn: '১ বছর',
    durationLabel: '১ বছর',
    durationDays: 365,
    bonusCoins: 0,
    bdt: 1790,
    usd: 26.99,
    perks: ['Premium Badge, 4K Streaming, No Ads'],
  },
];

export interface ServerBoostCatalogItem {
  id: 'boost_starter' | 'boost_growth' | 'boost_viral' | 'boost_mega';
  kind: 'boost';
  title: string;
  titleBn: string;
  durationDays: number;
  estimatedReachMin: number;
  estimatedReachMax: number;
  bdt: number;
  usd: number;
  badge?: string;
}

export const SERVER_BOOST_PLANS: ServerBoostCatalogItem[] = [
  {
    id: 'boost_starter',
    kind: 'boost',
    title: 'Starter Boost (3 Days)',
    titleBn: 'স্টার্টার বুস্ট (৩ দিন)',
    durationDays: 3,
    estimatedReachMin: 2500,
    estimatedReachMax: 6000,
    bdt: 150,
    usd: 1.5,
  },
  {
    id: 'boost_growth',
    kind: 'boost',
    title: 'Growth Boost (7 Days)',
    titleBn: 'গ্রোথ বুস্ট (৭ দিন)',
    durationDays: 7,
    estimatedReachMin: 8000,
    estimatedReachMax: 20000,
    bdt: 450,
    usd: 4.0,
    badge: 'Most Popular',
  },
  {
    id: 'boost_viral',
    kind: 'boost',
    title: 'Viral Reach (14 Days)',
    titleBn: 'ভাইরাল রিচ (১৪ দিন)',
    durationDays: 14,
    estimatedReachMin: 25000,
    estimatedReachMax: 60000,
    bdt: 1200,
    usd: 10.0,
  },
  {
    id: 'boost_mega',
    kind: 'boost',
    title: 'Mega Campaign (30 Days)',
    titleBn: 'মেগা ক্যাম্পেইন (৩০ দিন)',
    durationDays: 30,
    estimatedReachMin: 75000,
    estimatedReachMax: 180000,
    bdt: 3000,
    usd: 25.0,
    badge: 'Best Reach',
  },
];

export function computeLocalPrice(
  bdtAmount: number,
  usdAmount: number,
  profile: CountryCurrencyProfile
): {
  displayAmount: number;
  formattedDisplay: string;
  chargeCurrency: string;
  chargeAmount: number;
  chargeMinorUnits: number;
} {
  if (profile.code === 'BD') {
    const cleanBdt = Math.round(bdtAmount);
    return {
      displayAmount: cleanBdt,
      formattedDisplay: `৳${cleanBdt.toLocaleString('en-US')}`,
      chargeCurrency: 'BDT',
      chargeAmount: cleanBdt,
      chargeMinorUnits: cleanBdt * 100,
    };
  }

  const rawLocal = usdAmount * profile.usdRate;
  const displayAmount = profile.zeroDecimals
    ? Math.max(1, Math.round(rawLocal))
    : Math.max(0.5, Number(rawLocal.toFixed(2)));

  let formattedDisplay = `${profile.symbol} ${displayAmount}`;
  try {
    formattedDisplay = new Intl.NumberFormat(profile.locale || 'en-US', {
      style: 'currency',
      currency: profile.currency,
      maximumFractionDigits: profile.zeroDecimals ? 0 : 2,
      minimumFractionDigits: profile.zeroDecimals ? 0 : 2,
    }).format(displayAmount);
  } catch {
    formattedDisplay = `${profile.symbol}${profile.zeroDecimals ? Math.round(displayAmount) : displayAmount.toFixed(2)}`;
  }

  const usesNativePaddleCurrency = profile.paddleCurrency === profile.currency;
  const chargeAmount = usesNativePaddleCurrency
    ? displayAmount
    : Number(usdAmount.toFixed(2));
  const chargeMinorUnits = Math.max(
    1,
    Math.round(chargeAmount * profile.paddleMinorFactor)
  );

  return {
    displayAmount,
    formattedDisplay,
    chargeCurrency: profile.paddleCurrency,
    chargeAmount,
    chargeMinorUnits,
  };
}

export function formatCurrencyAmount(
  amount: number,
  currency: string,
  locale = 'en-US'
): string {
  const zeroDec = ['BDT', 'INR', 'PKR', 'IDR', 'JPY', 'KRW', 'THB'].includes(currency.toUpperCase());
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency.toUpperCase(),
      maximumFractionDigits: zeroDec ? 0 : 2,
      minimumFractionDigits: zeroDec ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency.toUpperCase()} ${zeroDec ? Math.round(amount) : amount.toFixed(2)}`;
  }
}
