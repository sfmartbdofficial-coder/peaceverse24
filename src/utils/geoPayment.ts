import { useEffect, useState, useCallback } from 'react';
import {
  CountryCurrencyProfile,
  GLOBAL_CURRENCY_COUNTRIES,
  PaymentGatewayKind,
  resolveCountryCurrencyProfile,
} from '../data/paymentCatalog';

export type PaymentRegion = 'BD' | 'INTL';

export interface GeoPaymentInfo {
  region: PaymentRegion;
  gateway: PaymentGatewayKind;
  countryCode: string;
  countryName: string;
  flag: string;
  currency: string;
  symbol: string;
  locale: string;
  countryProfile: CountryCurrencyProfile;
  source: 'server' | 'timezone' | 'override';
}

const GEO_OVERRIDE_COUNTRY_KEY = 'peaceverse_payment_country_override';
const LEGACY_GEO_OVERRIDE_KEY = 'peaceverse_payment_region_override';

function buildGeoInfo(
  profile: CountryCurrencyProfile,
  source: 'server' | 'timezone' | 'override'
): GeoPaymentInfo {
  const isBD = profile.code === 'BD';
  return {
    region: isBD ? 'BD' : 'INTL',
    gateway: profile.gateway,
    countryCode: profile.code,
    countryName: profile.name,
    flag: profile.flag,
    currency: profile.currency,
    symbol: profile.symbol,
    locale: profile.locale,
    countryProfile: profile,
    source,
  };
}

export function getSavedCountryOverride(): string | null {
  try {
    const val = localStorage.getItem(GEO_OVERRIDE_COUNTRY_KEY);
    if (val && /^[A-Z]{2}$/i.test(val.trim())) {
      return val.trim().toUpperCase();
    }
    const legacy = localStorage.getItem(LEGACY_GEO_OVERRIDE_KEY);
    if (legacy === 'BD') return 'BD';
    if (legacy === 'INTL') return 'US';
  } catch {}
  return null;
}

export function setSavedCountryOverride(countryCode: string | null): void {
  try {
    if (!countryCode) {
      localStorage.removeItem(GEO_OVERRIDE_COUNTRY_KEY);
      localStorage.removeItem(LEGACY_GEO_OVERRIDE_KEY);
    } else {
      const clean = countryCode.trim().toUpperCase();
      localStorage.setItem(GEO_OVERRIDE_COUNTRY_KEY, clean);
      localStorage.setItem(LEGACY_GEO_OVERRIDE_KEY, clean === 'BD' ? 'BD' : 'INTL');
    }
  } catch {}
}

export function setSavedRegionOverride(region: PaymentRegion | null): void {
  if (!region) {
    setSavedCountryOverride(null);
  } else {
    setSavedCountryOverride(region === 'BD' ? 'BD' : 'US');
  }
}

const TIMEZONE_TO_COUNTRY: Array<[string, string]> = [
  ['Dhaka', 'BD'],
  ['Kolkata', 'IN'],
  ['Calcutta', 'IN'],
  ['Dubai', 'AE'],
  ['Riyadh', 'SA'],
  ['Qatar', 'QA'],
  ['Kuwait', 'KW'],
  ['Muscat', 'OM'],
  ['Kuala_Lumpur', 'MY'],
  ['Singapore', 'SG'],
  ['Karachi', 'PK'],
  ['Jakarta', 'ID'],
  ['London', 'GB'],
  ['Berlin', 'DE'],
  ['Paris', 'FR'],
  ['Rome', 'IT'],
  ['Madrid', 'ES'],
  ['Amsterdam', 'NL'],
  ['Istanbul', 'TR'],
  ['Tokyo', 'JP'],
  ['Seoul', 'KR'],
  ['Bangkok', 'TH'],
  ['Zurich', 'CH'],
  ['Sao_Paulo', 'BR'],
  ['Mexico_City', 'MX'],
  ['Toronto', 'CA'],
  ['Vancouver', 'CA'],
  ['Sydney', 'AU'],
  ['Melbourne', 'AU'],
  ['Auckland', 'NZ'],
  ['Hong_Kong', 'HK'],
  ['Johannesburg', 'ZA'],
];

export function detectRegionFromTimezoneFallback(): GeoPaymentInfo {
  const overrideCode = getSavedCountryOverride();
  if (overrideCode) {
    return buildGeoInfo(resolveCountryCurrencyProfile(overrideCode), 'override');
  }

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = (navigator.language || '').toLowerCase();

    for (const [needle, cc] of TIMEZONE_TO_COUNTRY) {
      if (tz.includes(needle)) {
        return buildGeoInfo(resolveCountryCurrencyProfile(cc), 'timezone');
      }
    }

    if (lang === 'bn-bd' || lang.startsWith('bn')) {
      return buildGeoInfo(resolveCountryCurrencyProfile('BD'), 'timezone');
    }
    if (lang.endsWith('-in')) {
      return buildGeoInfo(resolveCountryCurrencyProfile('IN'), 'timezone');
    }
    if (lang.endsWith('-gb')) {
      return buildGeoInfo(resolveCountryCurrencyProfile('GB'), 'timezone');
    }
    if (lang.endsWith('-ae')) {
      return buildGeoInfo(resolveCountryCurrencyProfile('AE'), 'timezone');
    }
    if (lang.endsWith('-sa')) {
      return buildGeoInfo(resolveCountryCurrencyProfile('SA'), 'timezone');
    }
    if (lang.endsWith('-my')) {
      return buildGeoInfo(resolveCountryCurrencyProfile('MY'), 'timezone');
    }
    if (lang.endsWith('-pk')) {
      return buildGeoInfo(resolveCountryCurrencyProfile('PK'), 'timezone');
    }
    if (lang.endsWith('-id')) {
      return buildGeoInfo(resolveCountryCurrencyProfile('ID'), 'timezone');
    }
  } catch {}

  return buildGeoInfo(resolveCountryCurrencyProfile('US'), 'timezone');
}

export async function detectGeoPaymentRegion(): Promise<GeoPaymentInfo> {
  const overrideCode = getSavedCountryOverride();
  if (overrideCode) {
    return buildGeoInfo(resolveCountryCurrencyProfile(overrideCode), 'override');
  }

  try {
    const res = await fetch('/api/geo', { cache: 'no-store' });
    if (res.ok) {
      const json: any = await res.json().catch(() => null);
      if (json && json.ok && typeof json.countryCode === 'string') {
        const cc = json.countryCode.toUpperCase();
        if (cc !== 'UNKNOWN' && json.source !== 'fallback') {
          return buildGeoInfo(resolveCountryCurrencyProfile(cc), 'server');
        }
      }
    }
  } catch {}

  return detectRegionFromTimezoneFallback();
}

export interface BuyMethodOption {
  id: 'aamarpay_bkash' | 'aamarpay_nagad' | 'aamarpay_card' | 'paddle_card' | 'paddle_wallet';
  label: string;
  labelBn: string;
  region: PaymentRegion;
  gateway: PaymentGatewayKind;
}

export const BUY_PAYMENT_METHODS: BuyMethodOption[] = [
  { id: 'aamarpay_bkash', label: 'bKash (aamarPay)', labelBn: 'বিকাশ (aamarPay)', region: 'BD', gateway: 'aamarpay' },
  { id: 'aamarpay_nagad', label: 'Nagad / Rocket (aamarPay)', labelBn: 'নগদ / রকেট (aamarPay)', region: 'BD', gateway: 'aamarpay' },
  { id: 'aamarpay_card', label: 'BD Cards / Upay (aamarPay)', labelBn: 'কার্ড / উপায় (aamarPay)', region: 'BD', gateway: 'aamarpay' },
  { id: 'paddle_card', label: 'Local Currency Card (Paddle)', labelBn: 'লোকাল কার্ড (Paddle)', region: 'INTL', gateway: 'paddle' },
  { id: 'paddle_wallet', label: 'Apple Pay / Google Pay / PayPal', labelBn: 'ওয়ালেট / পেপ্যাল (Paddle)', region: 'INTL', gateway: 'paddle' },
];

export function getPaymentMethodsForRegion(region: PaymentRegion): BuyMethodOption[] {
  return BUY_PAYMENT_METHODS.filter((m) => m.region === region);
}

export function useGeoPayment() {
  const [info, setInfo] = useState<GeoPaymentInfo>(() =>
    detectRegionFromTimezoneFallback()
  );

  useEffect(() => {
    let active = true;
    detectGeoPaymentRegion().then((detected) => {
      if (active) setInfo(detected);
    });
    return () => {
      active = false;
    };
  }, []);

  const setCountryCode = useCallback((countryCode: string) => {
    const clean = countryCode.trim().toUpperCase();
    setSavedCountryOverride(clean);
    setInfo(buildGeoInfo(resolveCountryCurrencyProfile(clean), 'override'));
  }, []);

  const setManualRegion = useCallback((region: PaymentRegion) => {
    const code = region === 'BD' ? 'BD' : 'US';
    setSavedCountryOverride(code);
    setInfo(buildGeoInfo(resolveCountryCurrencyProfile(code), 'override'));
  }, []);

  return {
    ...info,
    countries: GLOBAL_CURRENCY_COUNTRIES,
    setCountryCode,
    setManualRegion,
  };
}
