import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Crown, MoreVertical, ShieldCheck } from 'lucide-react';

import type { PlatformMonetizationPolicy } from '../../data/adminIntegrationsCatalog';

export interface PublicMonetizationConfig {
  siteEnabled: boolean;
  adsenseEnabled: boolean;
  admobEnabled: boolean;
  adsenseClientId: string;
  monetagMetaContent: string;
  monetagZoneId: string;
  monetagMultitagUrl: string;
  admob: {
    appId: string;
    bannerUnitId: string;
    interstitialUnitId: string;
    rewardedUnitId: string;
  };
  aamarpayConfigured: boolean;
  aamarpaySandbox: boolean;
  paddleConfigured: boolean;
  paddleClientToken: string;
  paddleEnv: 'production' | 'sandbox';
  monetizationPolicy?: PlatformMonetizationPolicy;
}

let cachedConfig: PublicMonetizationConfig | null = null;
let inflightPromise: Promise<PublicMonetizationConfig | null> | null = null;

export async function fetchMonetizationConfig(
  force = false
): Promise<PublicMonetizationConfig | null> {
  if (cachedConfig && !force) return cachedConfig;
  if (inflightPromise && !force) return inflightPromise;

  inflightPromise = fetch('/api/public/monetization-config', { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) return null;
      const json: any = await res.json().catch(() => null);
      if (json && json.ok) {
        cachedConfig = json as PublicMonetizationConfig;
        return cachedConfig;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function useMonetizationConfig() {
  const [config, setConfig] = useState<PublicMonetizationConfig | null>(cachedConfig);

  useEffect(() => {
    let active = true;
    fetchMonetizationConfig().then((cfg) => {
      if (active && cfg) setConfig(cfg);
    });
    return () => {
      active = false;
    };
  }, []);

  return config;
}

function isPreviewOrLocalHost(): boolean {
  try {
    const host = window.location.hostname || '';
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.local') ||
      host.endsWith('.run.app')
    );
  } catch {
    return true;
  }
}

export function injectWebMonetizationScripts(
  config: PublicMonetizationConfig | null,
  isPremium: boolean
): void {
  if (!config || isPremium || isPreviewOrLocalHost()) return;

  // 1. Google AdSense Script (only when enabled & client ID configured)
  if (config.adsenseEnabled && config.adsenseClientId) {
    const existingId = 'peaceverse-adsense-script';
    if (!document.getElementById(existingId)) {
      const script = document.createElement('script');
      script.id = existingId;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
        config.adsenseClientId
      )}`;
      document.head.appendChild(script);
    }
  }

  // 2. Optional Monetag Extra MultiTag Script (when configured in /admin)
  if (config.adsenseEnabled && (config.monetagMultitagUrl || config.monetagZoneId)) {
    const existingMonetag = 'peaceverse-monetag-script';
    if (!document.getElementById(existingMonetag)) {
      const mScript = document.createElement('script');
      mScript.id = existingMonetag;
      mScript.async = true;
      if (config.monetagMultitagUrl) {
        mScript.src = config.monetagMultitagUrl;
      } else {
        mScript.dataset.zone = config.monetagZoneId;
        mScript.src = 'https://alwingulla.com/88/tag.min.js';
      }
      document.head.appendChild(mScript);
    }
  }

  // 3. Android AAB WebView AdMob Native Bridge
  if (config.admobEnabled && config.admob.appId) {
    try {
      const win = window as any;
      if (win.AndroidAdMob && typeof win.AndroidAdMob.init === 'function') {
        win.AndroidAdMob.init(JSON.stringify(config.admob));
      } else if (win.PeaceAdBridge && typeof win.PeaceAdBridge.configure === 'function') {
        win.PeaceAdBridge.configure(JSON.stringify(config.admob));
      }
    } catch {}
  }
}

export type AdSlotPlacement = 'feed' | 'watch_top' | 'watch_related';

interface PeaceAdSlotProps {
  placement: AdSlotPlacement;
  isPremium?: boolean;
  adSlotId?: string;
  onUpgradePremium?: () => void;
}

const SLOT_COPY: Record<
  AdSlotPlacement,
  {
    title: string;
    brand: string;
    subline: string;
    ctaLabel: string;
  }
> = {
  feed: {
    title: 'Peaceverse24 Premium — বিজ্ঞাপন ছাড়াই ১০০% হালাল ভিডিও ও লাইভ দেখুন',
    brand: 'Peaceverse24 Official',
    subline: 'Sponsored · Ad-Free + বোনাস Peace Coins',
    ctaLabel: 'Upgrade Now',
  },
  watch_top: {
    title: 'বিরতিহীন 4K ভিডিও ও লাইভ উপভোগ করুন — Peaceverse24 Premium',
    brand: 'Peaceverse24 Studio',
    subline: 'Sponsored · Remove all video & feed ads',
    ctaLabel: 'Go Ad-Free',
  },
  watch_related: {
    title: 'ক্রিয়েটর ও ভিউয়ারদের জন্য এক্সক্লুসিভ প্রিমিয়াম মেম্বারশিপ ও কয়েন প্যাক',
    brand: 'Peaceverse24 Global',
    subline: 'Sponsored · aamarPay & Paddle Supported',
    ctaLabel: 'Explore Plans',
  },
};

export const PeaceAdSlot: React.FC<PeaceAdSlotProps> = ({
  placement,
  isPremium = false,
  adSlotId,
  onUpgradePremium,
}) => {
  const config = useMonetizationConfig();
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const adsEnabled = config ? config.adsenseEnabled : true;
  const hasAdSense = Boolean(
    config?.adsenseEnabled && config?.adsenseClientId && !isPreviewOrLocalHost()
  );

  useEffect(() => {
    if (!config || isPremium) return;
    injectWebMonetizationScripts(config, isPremium);
  }, [config, isPremium]);

  useEffect(() => {
    if (!hasAdSense || !insRef.current || pushedRef.current || isPremium) return;
    try {
      const win = window as any;
      win.adsbygoogle = win.adsbygoogle || [];
      win.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {}
  }, [hasAdSense, isPremium]);

  if (isPremium || !adsEnabled) {
    return null;
  }

  const copy = SLOT_COPY[placement];
  const isFeed = placement === 'feed';

  // Live Google AdSense Native / Display Unit inside Video Card Geometry
  if (hasAdSense && config?.adsenseClientId) {
    return (
      <article
        className={`bg-white flex flex-col overflow-hidden ${
          isFeed
            ? 'border-b sm:border sm:border-zinc-200 sm:rounded-2xl'
            : 'border-y border-zinc-200'
        }`}
      >
        <div className="w-full min-h-[250px] bg-zinc-50 flex items-center justify-center overflow-hidden">
          <ins
            ref={insRef as any}
            className="adsbygoogle block w-full min-h-[250px]"
            style={{ display: 'block' }}
            data-ad-client={config.adsenseClientId}
            data-ad-slot={
              adSlotId ||
              (placement === 'feed'
                ? '7890123456'
                : placement === 'watch_top'
                ? '8901234567'
                : '9012345678')
            }
            data-ad-format={placement === 'feed' ? 'fluid' : 'auto'}
            data-full-width-responsive="true"
          />
        </div>
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white">
          <span className="text-xs font-extrabold text-zinc-900">Sponsored</span>
          {onUpgradePremium && (
            <button
              type="button"
              onClick={onUpgradePremium}
              className="text-xs font-bold text-[#16A34A] hover:underline cursor-pointer"
            >
              Go Ad-Free
            </button>
          )}
        </div>
      </article>
    );
  }

  // Native Full-Bleed Sponsored Ad Card (Matches Screenshot 1, 2, 3 Video-Feed Card Layout)
  return (
    <article
      className={`bg-white flex flex-col relative ${
        isFeed
          ? 'border-b sm:border sm:border-zinc-200 sm:rounded-2xl overflow-hidden'
          : 'overflow-hidden'
      }`}
    >
      {/* Large Visual Media Block */}
      <button
        type="button"
        onClick={onUpgradePremium}
        className={`relative w-full overflow-hidden bg-zinc-950 block cursor-pointer group text-left ${
          isFeed ? 'aspect-[4/3] sm:aspect-video' : 'aspect-[4/3] sm:aspect-video'
        }`}
      >
        <img
          src="/assets/halal_sponsor_banner.jpg"
          alt={copy.title}
          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

        {/* Subtle Top Badge + Bottom-Right Action Arrow (matches screenshot native ad card) */}
        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold tracking-wide inline-flex items-center gap-1">
          <ShieldCheck className="w-3 h-3 text-[#16A34A]" />
          <span>Sponsored</span>
        </span>

        <span
          aria-hidden="true"
          className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-black/75 text-white flex items-center justify-center shadow-md group-hover:bg-[#16A34A] transition-colors"
        >
          <ArrowUpRight className="w-4 h-4" />
        </span>

        <div className="absolute bottom-3 left-3 right-14">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16A34A] text-white text-[11px] font-extrabold shadow-sm">
            <Crown className="w-3.5 h-3.5" />
            <span>{copy.ctaLabel}</span>
          </span>
        </div>
      </button>

      {/* Bottom Native Card Metadata Row: Avatar + Title + Brand/Sponsored + 3-dot Menu */}
      <div className="px-3.5 py-3 flex items-start gap-3 bg-white">
        <button
          type="button"
          onClick={onUpgradePremium}
          className="w-10 h-10 rounded-xl bg-zinc-950 border border-zinc-200 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer"
          aria-label={copy.brand}
        >
          <img
            src="/icon-192.png"
            alt={copy.brand}
            className="w-full h-full object-cover"
          />
        </button>

        <div
          role="button"
          tabIndex={0}
          onClick={onUpgradePremium}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onUpgradePremium?.();
            }
          }}
          className="flex-1 min-w-0 cursor-pointer"
        >
          <h3 className="text-[15px] font-bold text-zinc-950 leading-snug line-clamp-2">
            {copy.title}
          </h3>
          <p className="text-xs text-zinc-600 mt-0.5 truncate">{copy.brand}</p>
          <p className="text-xs font-extrabold text-zinc-900 mt-0.5">{copy.subline}</p>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Ad options"
            className="w-8 h-8 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-600 cursor-pointer"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 bottom-9 z-30 w-48 bg-white border border-zinc-200 rounded-2xl shadow-xl py-1 text-xs">
              {onUpgradePremium && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onUpgradePremium();
                  }}
                  className="w-full px-3.5 py-2.5 text-left font-bold text-[#16A34A] hover:bg-emerald-50 flex items-center gap-2 cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Remove ads (Premium)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="w-full px-3.5 py-2 text-left font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
              >
                Close menu
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
