import React, { useEffect, useRef, useState } from 'react';
import { Crown, Sparkles } from 'lucide-react';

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

  // 2. Monetag Script (only when ads enabled, configured with valid URL or zone ID)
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

  // 3. Android AAB WebView AdMob Bridge (if wrapped inside Android AAB container)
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

interface PeaceAdSlotProps {
  placement: 'feed' | 'watch';
  isPremium?: boolean;
  adSlotId?: string;
  onUpgradePremium?: () => void;
}

export const PeaceAdSlot: React.FC<PeaceAdSlotProps> = ({
  placement,
  isPremium = false,
  adSlotId,
  onUpgradePremium,
}) => {
  const config = useMonetizationConfig();
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);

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

  // Ad-Free for Premium subscribers or when Admin disables website ads
  if (isPremium || !adsEnabled) {
    return null;
  }

  // Render live Google AdSense unit when configured on live production domain
  if (hasAdSense && config?.adsenseClientId) {
    return (
      <div
        className={`w-full overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50 p-2 ${
          placement === 'watch' ? 'my-2' : ''
        }`}
      >
        <div className="flex items-center justify-between px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
          <span>Sponsored · Halal Ad Network</span>
          {onUpgradePremium && (
            <button
              type="button"
              onClick={onUpgradePremium}
              className="text-[#16A34A] hover:underline font-bold cursor-pointer normal-case tracking-normal"
            >
              Remove ads
            </button>
          )}
        </div>
        <ins
          ref={insRef as any}
          className="adsbygoogle block w-full min-h-[90px]"
          style={{ display: 'block' }}
          data-ad-client={config.adsenseClientId}
          data-ad-slot={adSlotId || (placement === 'watch' ? '8901234567' : '7890123456')}
          data-ad-format={placement === 'watch' ? 'horizontal' : 'auto'}
          data-full-width-responsive="true"
        />
      </div>
    );
  }

  // Clean, subtle Ad-Free Premium / Creator Network strip when ad keys are pending or on preview
  return (
    <div
      className={`rounded-2xl border border-zinc-200 bg-zinc-50/90 px-4 py-3 flex items-center justify-between gap-3 ${
        placement === 'watch' ? 'my-1.5' : 'col-span-1 md:col-span-2 xl:col-span-3'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-10 h-10 rounded-xl bg-emerald-100 text-[#16A34A] flex items-center justify-center shrink-0">
          {placement === 'watch' ? (
            <Crown className="w-5 h-5" />
          ) : (
            <Sparkles className="w-5 h-5" />
          )}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-zinc-900 truncate">
            Peaceverse24 Ad-Free · বিজ্ঞাপন-মুক্ত দেখুন
          </p>
          <p className="text-[11px] text-zinc-500 truncate">
            প্রিমিয়াম মেম্বার হলে কোনো অ্যাড আসবে না + বোনাস Peace Coins পাবেন
          </p>
        </div>
      </div>

      {onUpgradePremium && (
        <button
          type="button"
          onClick={onUpgradePremium}
          className="h-10 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold shrink-0 cursor-pointer transition-colors"
        >
          Go Premium
        </button>
      )}
    </div>
  );
};
