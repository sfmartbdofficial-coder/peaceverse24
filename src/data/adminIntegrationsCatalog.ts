export type AdminServiceId =
  | 'supabase'
  | 'cloudflare'
  | 'bunny'
  | 'sslcommerz'
  | 'stripe'
  | 'paypal'
  | 'shurjosms'
  | 'resend'
  | 'livekit'
  | 'onesignal'
  | 'google_analytics'
  | 'search_console'
  | 'adsense'
  | 'admob'
  | 'play_console'
  | 'apple'
  | 'sentry'
  | 'meilisearch'
  | 'uptimerobot'
  | 'hive'
  | 'jamendo'
  | 'pixabay'
  | 'nasheed'
  | 'google_login'
  | 'aamarpay'
  | 'paddle'
  | 'monetag';

export type AdminServiceCategory =
  | 'Database & Infra'
  | 'Payments'
  | 'Messaging & Live'
  | 'Growth & Ads'
  | 'Stores & Health'
  | 'Halal Media & Auth';

export interface AdminServiceCatalogItem {
  id: AdminServiceId;
  number: number;
  name: string;
  category: AdminServiceCategory;
  optionCount: number;
  options: string[];
  keyLabel: string;
  keyPlaceholder: string;
  secondaryKeyLabel?: string;
  secondaryKeyPlaceholder?: string;
  accentColor: string;
}

export const ADMIN_SERVICES_CATALOG: AdminServiceCatalogItem[] = [
  {
    id: 'supabase',
    number: 1,
    name: 'Supabase',
    category: 'Database & Infra',
    optionCount: 4,
    options: ['Total Users', 'Total Videos', 'Total Comments', 'Coin History'],
    keyLabel: 'Supabase Service Role / API Key',
    keyPlaceholder: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    secondaryKeyLabel: 'Supabase Project URL',
    secondaryKeyPlaceholder: 'https://your-project.supabase.co',
    accentColor: '#3ECF8E',
  },
  {
    id: 'cloudflare',
    number: 2,
    name: 'Cloudflare',
    category: 'Database & Infra',
    optionCount: 3,
    options: ['Site On/Off', 'Video Cost', 'Hack Alert'],
    keyLabel: 'Cloudflare API Token',
    keyPlaceholder: 'cf_api_token_...',
    secondaryKeyLabel: 'Zone ID',
    secondaryKeyPlaceholder: 'zone_id_...',
    accentColor: '#F38020',
  },
  {
    id: 'bunny',
    number: 3,
    name: 'Bunny',
    category: 'Database & Infra',
    optionCount: 2,
    options: ['Video Upload Status', 'Video Playing or Not'],
    keyLabel: 'Bunny Stream API Key',
    keyPlaceholder: 'bunny-stream-api-key-...',
    secondaryKeyLabel: 'Library ID',
    secondaryKeyPlaceholder: '786492',
    accentColor: '#FF784F',
  },
  {
    id: 'sslcommerz',
    number: 4,
    name: 'SSLCommerz',
    category: 'Payments',
    optionCount: 2,
    options: ['Today Taka', 'Who Paid'],
    keyLabel: 'SSLCommerz Store Password / Key',
    keyPlaceholder: 'store_passwd_...',
    secondaryKeyLabel: 'Store ID',
    secondaryKeyPlaceholder: 'peaceverse24live',
    accentColor: '#16A34A',
  },
  {
    id: 'stripe',
    number: 5,
    name: 'Stripe',
    category: 'Payments',
    optionCount: 2,
    options: ['Total Dollar', 'Who Paid'],
    keyLabel: 'Stripe Secret Key',
    keyPlaceholder: 'sk_live_...',
    accentColor: '#635BFF',
  },
  {
    id: 'paypal',
    number: 6,
    name: 'PayPal',
    category: 'Payments',
    optionCount: 2,
    options: ['Total Dollar', 'Who Paid'],
    keyLabel: 'PayPal Client Secret',
    keyPlaceholder: 'paypal_secret_...',
    secondaryKeyLabel: 'Client ID',
    secondaryKeyPlaceholder: 'paypal_client_id_...',
    accentColor: '#0070BA',
  },
  {
    id: 'shurjosms',
    number: 7,
    name: 'ShurjoSMS',
    category: 'Messaging & Live',
    optionCount: 1,
    options: ['OTP Sent or Not'],
    keyLabel: 'ShurjoSMS API Key',
    keyPlaceholder: 'shurjosms_key_...',
    accentColor: '#10B981',
  },
  {
    id: 'resend',
    number: 8,
    name: 'Resend',
    category: 'Messaging & Live',
    optionCount: 1,
    options: ['Email Sent or Not'],
    keyLabel: 'Resend API Key',
    keyPlaceholder: 're_...',
    accentColor: '#E2E8F0',
  },
  {
    id: 'livekit',
    number: 9,
    name: 'LiveKit',
    category: 'Messaging & Live',
    optionCount: 2,
    options: ['How Many People in LIVE', 'Stop LIVE Button'],
    keyLabel: 'LiveKit API Secret',
    keyPlaceholder: 'livekit_secret_...',
    secondaryKeyLabel: 'LiveKit API Key / Host',
    secondaryKeyPlaceholder: 'APILiveKit...',
    accentColor: '#38BDF8',
  },
  {
    id: 'onesignal',
    number: 10,
    name: 'OneSignal',
    category: 'Messaging & Live',
    optionCount: 2,
    options: ['Send Notification', 'How Many Seen'],
    keyLabel: 'OneSignal REST API Key',
    keyPlaceholder: 'os_v2_app_...',
    secondaryKeyLabel: 'App ID',
    secondaryKeyPlaceholder: 'onesignal-app-uuid',
    accentColor: '#EF4444',
  },
  {
    id: 'google_analytics',
    number: 11,
    name: 'Google Analytics',
    category: 'Growth & Ads',
    optionCount: 1,
    options: ['Today Visitors'],
    keyLabel: 'GA4 API Key / Measurement Secret',
    keyPlaceholder: 'ga4_secret_...',
    secondaryKeyLabel: 'Property ID',
    secondaryKeyPlaceholder: 'G-XXXXXXXXXX',
    accentColor: '#F59E0B',
  },
  {
    id: 'search_console',
    number: 12,
    name: 'Search Console',
    category: 'Growth & Ads',
    optionCount: 1,
    options: ['Google Views'],
    keyLabel: 'Google Search Console API Key',
    keyPlaceholder: 'gsc_api_key_...',
    accentColor: '#60A5FA',
  },
  {
    id: 'adsense',
    number: 13,
    name: 'AdSense',
    category: 'Growth & Ads',
    optionCount: 2,
    options: ['Website Ad Earning', 'Ad On/Off'],
    keyLabel: 'AdSense API Key',
    keyPlaceholder: 'adsense_api_...',
    secondaryKeyLabel: 'Publisher ID',
    secondaryKeyPlaceholder: 'pub-0000000000000000',
    accentColor: '#34D399',
  },
  {
    id: 'admob',
    number: 14,
    name: 'AdMob',
    category: 'Growth & Ads',
    optionCount: 2,
    options: ['App Ad Earning', 'Ad On/Off'],
    keyLabel: 'AdMob API Key',
    keyPlaceholder: 'admob_api_...',
    secondaryKeyLabel: 'AdMob App ID',
    secondaryKeyPlaceholder: 'ca-app-pub-...',
    accentColor: '#FBBF24',
  },
  {
    id: 'play_console',
    number: 15,
    name: 'Play Console',
    category: 'Stores & Health',
    optionCount: 2,
    options: ['App Downloads', 'Bad Reviews'],
    keyLabel: 'Google Play Developer API Key',
    keyPlaceholder: 'play_service_key_...',
    accentColor: '#22C55E',
  },
  {
    id: 'apple',
    number: 16,
    name: 'Apple',
    category: 'Stores & Health',
    optionCount: 2,
    options: ['iPhone Downloads', 'Reviews'],
    keyLabel: 'App Store Connect API Key',
    keyPlaceholder: 'apple_p8_key_...',
    accentColor: '#CBD5E1',
  },
  {
    id: 'sentry',
    number: 17,
    name: 'Sentry',
    category: 'Stores & Health',
    optionCount: 1,
    options: ['App Error List'],
    keyLabel: 'Sentry Auth Token / DSN',
    keyPlaceholder: 'sntrys_...',
    accentColor: '#A855F7',
  },
  {
    id: 'meilisearch',
    number: 18,
    name: 'Meilisearch',
    category: 'Stores & Health',
    optionCount: 1,
    options: ['Search Working or Not'],
    keyLabel: 'Meilisearch Master / Admin Key',
    keyPlaceholder: 'meili_master_...',
    secondaryKeyLabel: 'Meilisearch Host',
    secondaryKeyPlaceholder: 'https://search.peaceverse24.com',
    accentColor: '#EC4899',
  },
  {
    id: 'uptimerobot',
    number: 19,
    name: 'UptimeRobot',
    category: 'Stores & Health',
    optionCount: 1,
    options: ['Site Running or Down'],
    keyLabel: 'UptimeRobot API Key',
    keyPlaceholder: 'ur_api_key_...',
    accentColor: '#4ADE80',
  },
  {
    id: 'hive',
    number: 20,
    name: 'Hive',
    category: 'Halal Media & Auth',
    optionCount: 1,
    options: ['Bad Videos Blocked Count'],
    keyLabel: 'Hive Moderation API Key',
    keyPlaceholder: 'hive_mod_...',
    accentColor: '#F97316',
  },
  {
    id: 'jamendo',
    number: 21,
    name: 'Jamendo',
    category: 'Halal Media & Auth',
    optionCount: 1,
    options: ['Music List'],
    keyLabel: 'Jamendo Client ID / Key',
    keyPlaceholder: 'jamendo_client_...',
    accentColor: '#F43F5E',
  },
  {
    id: 'pixabay',
    number: 22,
    name: 'Pixabay',
    category: 'Halal Media & Auth',
    optionCount: 1,
    options: ['Image/Video List'],
    keyLabel: 'Pixabay API Key',
    keyPlaceholder: 'pixabay_api_...',
    accentColor: '#22D3EE',
  },
  {
    id: 'nasheed',
    number: 23,
    name: 'Nasheed',
    category: 'Halal Media & Auth',
    optionCount: 1,
    options: ['Nasheed List'],
    keyLabel: 'Nasheed Catalog API Key',
    keyPlaceholder: 'nasheed_api_...',
    accentColor: '#16A34A',
  },
  {
    id: 'google_login',
    number: 24,
    name: 'Google Login',
    category: 'Halal Media & Auth',
    optionCount: 1,
    options: ['Google Login Working or Not'],
    keyLabel: 'Google OAuth Client ID',
    keyPlaceholder: '1234567890-xxx.apps.googleusercontent.com',
    accentColor: '#3B82F6',
  },
  {
    id: 'aamarpay',
    number: 25,
    name: 'aamarPay (BD)',
    category: 'Payments',
    optionCount: 2,
    options: ['bKash / Nagad / Rocket (BDT)', 'Bangladesh Only Gateway'],
    keyLabel: 'aamarPay Signature Key',
    keyPlaceholder: 'dbb74894e82415a2f7ff0ec3a97e4183',
    secondaryKeyLabel: 'aamarPay Store ID',
    secondaryKeyPlaceholder: 'aamarpaytest / peaceverse24',
    accentColor: '#16A34A',
  },
  {
    id: 'paddle',
    number: 26,
    name: 'Paddle Worldwide',
    category: 'Payments',
    optionCount: 2,
    options: ['26+ Country Local Currencies', 'Coins & Premium Checkout'],
    keyLabel: 'Paddle API Key',
    keyPlaceholder: 'pdl_live_apikey_... / pdl_sdbx_apikey_...',
    secondaryKeyLabel: 'Paddle Client-Side Token',
    secondaryKeyPlaceholder: 'live_... / test_...',
    accentColor: '#6366F1',
  },
  {
    id: 'monetag',
    number: 27,
    name: 'Monetag Ads',
    category: 'Growth & Ads',
    optionCount: 2,
    options: ['Meta Tag Verified', 'MultiTag / In-Page Ad Zone'],
    keyLabel: 'Monetag API Token (Optional)',
    keyPlaceholder: 'monetag_api_...',
    secondaryKeyLabel: 'Monetag Zone ID',
    secondaryKeyPlaceholder: '8492014',
    accentColor: '#0EA5E9',
  },
];

export const TOTAL_ADMIN_OPTIONS_COUNT = ADMIN_SERVICES_CATALOG.reduce(
  (acc, item) => acc + item.optionCount,
  0
);

export interface ServiceConnectionState {
  id: AdminServiceId;
  connected: boolean;
  hasSavedKey: boolean;
  source: 'env' | 'saved_key' | 'auto_linked';
  maskedKey: string;
  maskedSecondaryKey?: string;
  lastCheckedAt: string;
  statusNote: string;
}

export interface PlatformMonetizationPolicy {
  monetizationEnabled: boolean;
  minSubscribers: number;
  minWatchHours: number;
  creatorVideoSharePct: number;
  creatorShortsSharePct: number;
  creatorGiftSharePct: number;
  minWithdrawalUsd: number;
  updatedAt: string;
}

export interface CreatorMonetizationApplication {
  userId: string;
  channelName: string;
  channelHandle?: string;
  subscribersCount: number;
  watchHours: number;
  status: 'pending' | 'approved' | 'rejected';
  note?: string;
  appliedAt: string;
  reviewedAt?: string;
}

export interface AdminHubPayload {
  ok: boolean;
  ownerEmail: string;
  connectedCount: number;
  totalServices: number;
  totalOptions: number;
  services: Record<AdminServiceId, ServiceConnectionState>;
  controls: {
    siteEnabled: boolean;
    adsenseEnabled: boolean;
    admobEnabled: boolean;
    liveStoppedAt: string | null;
  };
  monetizationPolicy: PlatformMonetizationPolicy;
  monetizationApplications: CreatorMonetizationApplication[];
  metrics: {
    supabase: {
      totalUsers: number;
      totalVideos: number;
      totalComments: number;
      coinHistory: Array<{
        id: string;
        user: string;
        coins: number;
        type: 'Buy' | 'Gift' | 'Cashout';
        amountLabel: string;
        time: string;
      }>;
    };
    cloudflare: {
      siteEnabled: boolean;
      videoCostUsd: number;
      videoCostTrend: number[];
      hackAlertsBlocked: number;
      lastAlert: string;
    };
    bunny: {
      uploadStatus: 'Healthy' | 'Degraded';
      uploadsToday: number;
      playingStatus: 'Playing Smoothly' | 'Check Required';
      libraryIdConfigured: boolean;
      latencyMs: number;
    };
    sslcommerz: {
      todayTaka: number;
      whoPaid: Array<{ id: string; name: string; method: string; amountBdt: number; time: string }>;
    };
    stripe: {
      totalDollar: number;
      whoPaid: Array<{ id: string; name: string; plan: string; amountUsd: number; time: string }>;
    };
    paypal: {
      totalDollar: number;
      whoPaid: Array<{ id: string; email: string; item: string; amountUsd: number; time: string }>;
    };
    shurjosms: {
      otpSent: boolean;
      sentToday: number;
      deliveryRate: number;
      lastStatus: string;
    };
    resend: {
      emailSent: boolean;
      sentToday: number;
      providerActive: boolean;
      lastStatus: string;
    };
    livekit: {
      peopleInLive: number;
      activeRooms: number;
      liveStopped: boolean;
    };
    onesignal: {
      totalSent: number;
      seenCount: number;
      seenRatePct: number;
      lastBroadcastTitle: string;
    };
    googleAnalytics: {
      todayVisitors: number;
      hourlyVisitors: number[];
    };
    searchConsole: {
      googleViews: number;
      dailyViews: number[];
      ctrPct: number;
    };
    adsense: {
      websiteAdEarningUsd: number;
      adEnabled: boolean;
      dailyEarningUsd: number[];
    };
    admob: {
      appAdEarningUsd: number;
      adEnabled: boolean;
      dailyEarningUsd: number[];
    };
    playConsole: {
      appDownloads: number;
      badReviews: Array<{ id: string; user: string; rating: number; text: string; date: string }>;
    };
    apple: {
      iphoneDownloads: number;
      reviews: Array<{ id: string; user: string; rating: number; text: string; date: string }>;
    };
    sentry: {
      errors: Array<{
        id: string;
        title: string;
        level: 'error' | 'warning';
        count: number;
        lastSeen: string;
        resolved: boolean;
      }>;
    };
    meilisearch: {
      working: boolean;
      indexedDocs: number;
      queryMs: number;
    };
    uptimerobot: {
      status: 'Running' | 'Down';
      uptimePct: number;
      responseMs: number;
      bars: number[];
    };
    hive: {
      badVideosBlockedCount: number;
      recentBlockedReason: string;
    };
    jamendo: {
      tracks: Array<{ id: string; title: string; artist: string; duration: string; mood: string }>;
    };
    pixabay: {
      mediaItems: Array<{ id: string; title: string; type: 'Image' | 'Video'; resolution: string }>;
    };
    nasheed: {
      tracks: Array<{ id: string; title: string; reciter: string; duration: string; vocalOnly: boolean }>;
    };
    googleLogin: {
      working: boolean;
      provider: string;
      lastChecked: string;
    };
    aamarpay?: {
      configured: boolean;
      sandboxMode: boolean;
      methods: string[];
    };
    paddle?: {
      configured: boolean;
      env: string;
      currenciesSupported: number;
    };
    monetag?: {
      verifiedMetaTag: boolean;
      zoneConfigured: boolean;
      adEnabled: boolean;
    };
  };
}
