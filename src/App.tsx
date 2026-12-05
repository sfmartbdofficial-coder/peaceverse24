import React, { useState, useEffect, useMemo } from 'react';
import {
  INITIAL_POSTS,
  INITIAL_STORIES,
  INITIAL_NOTIFICATIONS,
  USER_PROFILE
} from './data/islamicPosts';
import {
  findDummyCommunityUser,
  LEGACY_DUMMY_POST_IDS,
  LEGACY_DUMMY_USER_IDS,
} from './data/dummyCommunity';
import {
  PostItem,
  StoryItem,
  ChatFriend,
  NotificationItem,
  FacebookMainTab,
  ReactionType,
  UserProfile,
  GoldenCashoutRequest,
  NidVerificationData,
  PeaceLiveRoom,
  PeaceLiveType,
  PostComment,
  BoostCampaignRecord,
  PremiumPlanId,
} from './types';
import { YtTopHeader } from './components/youtube/YtTopHeader';
import { YtBottomNav } from './components/youtube/YtBottomNav';
import { YtHomeFeed } from './components/youtube/YtHomeFeed';
import { YtShortsView } from './components/youtube/YtShortsView';
import { YtPeaceLiveView } from './components/youtube/YtPeaceLiveView';
import { YtStudioProfileView, StudioTab } from './components/youtube/YtStudioProfileView';
import { YtPublicChannelView } from './components/youtube/YtPublicChannelView';
import { YtUploadModal } from './components/youtube/YtUploadModal';
import { YtCreateChannelModal } from './components/youtube/YtCreateChannelModal';
import { YtVideoWatchModal } from './components/youtube/YtVideoWatchModal';
import { YtGiftModal } from './components/youtube/YtGiftModal';
import { YtWalletModal } from './components/youtube/YtWalletModal';
import { YtReportBlockModal } from './components/youtube/YtReportBlockModal';
import { YtShareModal, ShareTargetPayload } from './components/youtube/YtShareModal';
import { BoostPostModal } from './components/boost/BoostPostModal';
import {
  fetchMonetizationConfig,
  injectWebMonetizationScripts,
} from './components/ads/PeaceAdSlot';
import { isShortDurationPost } from './utils/videoDuration';
import { SHOWCASE_VIDEOS } from './data/youtubeShowcase';
import { PeaceGift, calculateGiftSplit } from './data/peaceGifts';
import { AdminMasterHub } from './components/admin/AdminMasterHub';
import { LegalModal, LegalTabType } from './components/legal/LegalModal';
import { PWAInstallBanner } from './components/pwa/PWAInstallBanner';
import { PWAInstallModal } from './components/pwa/PWAInstallModal';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { installApp, usePWAInstall } from './hooks/usePWAInstall';
import { FirebaseAuthModal } from './components/auth/FirebaseAuthModal';
import { useLanguage } from './context/LanguageContext';
import { Bell, Loader2, ShieldAlert, Trash2, X } from 'lucide-react';
import { onAuthStateChanged, updateProfile, User as FirebaseUser } from 'firebase/auth';
import { GlobalPrayerQiblaView } from './components/global/GlobalPrayerQiblaView';
import { FbBlogView } from './components/facebook/FbBlogView';
import { PeaceHubRouterView } from './components/hubs/PeaceHubRouterView';
import type { HubPageId } from './components/hubs/hubCatalog';
import {
  checkAndTriggerNinePmReport,
  loadQuranTeacherState,
  saveQuranTeacherState,
} from './utils/quranTeacherStorage';
import { tryAutoGoogleOneTapSignIn } from './lib/googleOneTap';
import {
  GLOBAL_CITIES,
  GlobalCity,
  PrayerSchedule,
  computeNextPrayer,
  detectUserGlobalCity,
  fetchPrayerTimesForCity,
  getCachedOrFallbackPrayerSchedule,
} from './lib/globalPrayer';
import {
  fetchSupabasePosts,
  fetchSupabaseStories,
  insertSupabasePost,
  saveSupabaseVideoAndNotify,
  deleteSupabaseVideoAndEdgeFunction,
} from './lib/supabase';
import {
  fetchServerPublicPosts,
  publishServerPublicPost,
  updateServerPublicPost,
  deleteServerPublicPost,
  incrementServerPostView,
  syncChannelSubscribeOnServer,
  getOrCreateGuestSubscriberId,
} from './lib/publicFeed';
import {
  searchMeilisearchWithSupabaseFallback,
  indexPostInMeilisearch,
} from './lib/meilisearch';
import {
  auth,
  loginWithGoogle,
  consumeGoogleRedirectResult,
  logoutUser,
  testFirebaseConnection,
  seedInitialPostsIfEmpty,
  subscribeToRealtimePosts,
  subscribeToRealtimeNotifications,
  toggleRealtimeReaction,
  addRealtimeComment,
  setRealtimeTypingStatus,
  moderateRealtimePost,
  deleteRealtimePost,
  createRealtimePost,
  incrementRealtimePostView,
  markNotificationAsRead,
  markAllRealtimeNotificationsRead,
  saveUserProfileToFirestore,
  fetchUserProfileFromFirestore,
  fetchUserProfileByNameFromFirestore,
  syncUserDirectoryProfile,
  invalidateUserDirectoryCache,
  fetchCommunityDirectoryUsers,
  isDefaultGeneratedAvatar,
  searchUsersFromFirestore,
  toggleFollowUser,
  isTargetFollowedLocally,
  setTargetFollowedLocally,
  subscribeToUserFollowsList,
  fetchSentFriendRequestIds,
  sendFriendRequestToUser,
  cancelFriendRequestToUser,
  fetchUserFriendsFromFirestore,
  subscribeToUserFriendsFromFirestore,
  subscribeToIncomingFriendRequests,
  subscribeToAcceptedOutgoingFriendRequests,
  acceptFriendRequestInFirestore,
  declineFriendRequestInFirestore,
  syncLocalFriendsStore,
  subscribeToUserChats,
  subscribeToChatMessages,
  markChatThreadRead,
  sendRealtimeDirectMessage,
  getChatRoomId,
  IncomingFriendRequestItem,
  readSentFriendRequestsStore,
  setFriendRequestSentLocally,
  addLocalFriend,
  logUserActivity,
  markCurrentUserEmailOtpVerified,
  reactivateCurrentUserAccount,
  permanentlyDeleteCurrentUserAccount,
  ACCOUNT_DELETION_GRACE_DAYS,
  saveUserWalletAndNidToFirestore,
  getBlockedCreatorIds,
  toggleBlockedCreatorId,
  subscribeToPeaceLiveRooms,
  syncChannelToServerDirectory,
  fetchPublicChannelByHandle,
} from './lib/firebase';
import {
  recordLocalSubscriptionMeta,
  recordGiftHistoryEntry,
} from './lib/channelExtras';
import { SearchedUserProfile } from './types';
import {
  PUSH_PROMPTED_STORAGE_KEY,
  registerPushServiceWorker,
  enableWebPushNotifications,
  syncExistingFcmToken,
  subscribeToForegroundFcm,
  subscribeToServerPushStream,
  broadcastCreatorNotification,
} from './lib/fcm';
import {
  ONESIGNAL_FIRST_PROMPT_MESSAGE,
  ONESIGNAL_PROMPTED_STORAGE_KEY,
  initOneSignalSdk,
  requestOneSignalFirstOpenPermission,
  syncDhakaFiveMinAndAyatToSw,
  isNotificationsMasterEnabled,
} from './lib/oneSignal';
import { loadPeaceSettings, savePeaceSettings } from './utils/settingsStorage';
import { tickScreenTimeSeconds } from './utils/privacyMask';
import {
  detectAndBlockExposedUrlKeys,
  emitApiKeyEnvWarning,
  enforceHttpsProtocol,
  recordSessionStartIfMissing,
  clearSessionStart,
  checkDailyBackupReminder,
  dismissBackupReminderToday,
  exportUserDataJson,
  sanitizeInput,
  encryptMessageBase64,
  checkDailyFriendRequestLimit,
  POST_MAX_LENGTH,
} from './utils/security';
import {
  initHistoryBase,
  resetHistoryToHome,
  pushAppNavigation,
  goAppBack,
  registerRouteSyncHandler,
  useHistoryBack,
} from './utils/backNavigation';
import { applyPageSeo } from './utils/seo';
import {
  buildChannelShareUrl,
  extractHandleFromUrl,
  normalizeChannelHandle,
} from './utils/channelHandle';

const VALID_MAIN_TABS: FacebookMainTab[] = [
  'home',
  'shorts',
  'live',
  'reels',
  'friends',
  'marketplace',
  'notifications',
  'profile',
  'menu',
  'saved',
  'groups',
  'pages',
  'feeds',
  'memories',
];

export default function App() {
  const [currentTab, setCurrentTab] = useState<FacebookMainTab>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab') as FacebookMainTab | null;
      if (urlTab && VALID_MAIN_TABS.includes(urlTab)) return urlTab;
      const savedTab = localStorage.getItem('peaceverse_current_tab_v1') as FacebookMainTab | null;
      if (savedTab && VALID_MAIN_TABS.includes(savedTab)) return savedTab;
    } catch {}
    return 'home';
  });
  const [tabHistory, setTabHistory] = useState<FacebookMainTab[]>(() => [currentTab]);

  useEffect(() => {
    try {
      localStorage.setItem('peaceverse_current_tab_v1', currentTab);
    } catch {}
  }, [currentTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [liveResetTick, setLiveResetTick] = useState(0);
  const [liveRequestedFormat, setLiveRequestedFormat] = useState<PeaceLiveType | null>(null);
  const [liveLaunchTick, setLiveLaunchTick] = useState(0);
  const [liveRooms, setLiveRooms] = useState<PeaceLiveRoom[]>([]);
  const [liveRequestedRoomId, setLiveRequestedRoomId] = useState<string | null>(null);
  const [liveRequestedRoomTick, setLiveRequestedRoomTick] = useState(0);
  const [shareTarget, setShareTarget] = useState<ShareTargetPayload | null>(null);
  const [userSearchResults, setUserSearchResults] = useState<SearchedUserProfile[]>([]);
  const [postSearchResults, setPostSearchResults] = useState<PostItem[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [sentFriendRequests, setSentFriendRequests] = useState<Record<string, boolean>>(() =>
    readSentFriendRequestsStore()
  );
  const [viewedProfile, setViewedProfile] = useState<UserProfile | null>(null);

  // Modals state
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [initialPostPhotos, setInitialPostPhotos] = useState<string[]>([]);
  const [showCreateStory, setShowCreateStory] = useState(false);
  const [showCreateReel, setShowCreateReel] = useState(false);
  const [showLive, setShowLive] = useState(false);
  const [showHalalPolicy, setShowHalalPolicy] = useState(false);
  const [activeReelPostId, setActiveReelPostId] = useState<string | null>(null);
  const [showPushOptInBanner, setShowPushOptInBanner] = useState(false);
  const [pushOptInBusy, setPushOptInBusy] = useState(false);
  const [pendingOpenPostId, setPendingOpenPostId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('postId') || params.get('post') || null;
    } catch {
      return null;
    }
  });

  // Peaceverse24 YouTube UI state (public by default like YouTube — no login wall)
  const [guestBrowseMode] = useState<boolean>(true);
  const [googleLoginBusy, setGoogleLoginBusy] = useState<boolean>(false);
  const [showCreateChannelModal, setShowCreateChannelModal] = useState<boolean>(false);
  const [pendingCreateChannelAfterAuth, setPendingCreateChannelAfterAuth] =
    useState<boolean>(false);
  const [authModalInitialShowEmail, setAuthModalInitialShowEmail] = useState<boolean>(false);
  const [watchingVideoPost, setWatchingVideoPost] = useState<PostItem | null>(null);
  const [showYtUpload, setShowYtUpload] = useState(false);
  const [ytUploadMode, setYtUploadMode] = useState<'choose' | 'video' | 'short'>('choose');
  const [showBoostModal, setShowBoostModal] = useState(false);
  const [boostTargetPost, setBoostTargetPost] = useState<PostItem | null>(null);
  const [boostTriggeredFromUpload, setBoostTriggeredFromUpload] = useState(false);
  const [boostInitialMode, setBoostInitialMode] = useState<'upload' | 'existing' | 'channel' | undefined>(undefined);
  const [activeBoostCampaigns, setActiveBoostCampaigns] = useState<BoostCampaignRecord[]>([]);
  const [studioTab, setStudioTab] = useState<StudioTab>('videos');
  const [blockedCreatorIds, setBlockedCreatorIds] = useState<string[]>(() =>
    getBlockedCreatorIds()
  );
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'video' | 'short' | 'live' | 'channel';
    targetId: string;
    targetTitle?: string;
    creatorId: string;
    creatorName: string;
  } | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<PostItem | null>(null);
  const [deleteVideoBusy, setDeleteVideoBusy] = useState(false);
  const [deletedVideoIds, setDeletedVideoIds] = useState<string[]>([]);
  const [deleteVideoToast, setDeleteVideoToast] = useState<string | null>(null);
  const { currentLang } = useLanguage();
  const [globalCity, setGlobalCity] = useState<GlobalCity>(
    () => GLOBAL_CITIES.find((c) => c.id === 'dhaka') || GLOBAL_CITIES[0]
  );
  const [globalPrayerSchedule, setGlobalPrayerSchedule] = useState<PrayerSchedule | null>(() =>
    getCachedOrFallbackPrayerSchedule()
  );
  const [adhanEnabled, setAdhanEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('adhanEnabled') === 'true';
    } catch {
      return false;
    }
  });
  const [adhanToast, setAdhanToast] = useState<string | null>(null);
  const adhanToastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAdhanCheckKeyRef = React.useRef<string>('');

  const showAdhanToast = React.useCallback((message: string) => {
    setAdhanToast(message);
    if (adhanToastTimerRef.current) {
      clearTimeout(adhanToastTimerRef.current);
    }
    adhanToastTimerRef.current = setTimeout(() => {
      setAdhanToast(null);
    }, 5000);
  }, []);

  const playAdhanTone = React.useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(440, now);
      oscillator.frequency.linearRampToValueAtTime(600, now + 2.0);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.3, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.0);

      oscillator.connect(gain);
      gain.connect(ctx.destination);

      oscillator.start(now);
      oscillator.stop(now + 2.05);
      oscillator.onended = () => {
        ctx.close().catch(() => {});
      };
    } catch {
      // Ignore if audio context is blocked before user gesture
    }
  }, []);

  useEffect(() => {
    let active = true;
    detectUserGlobalCity().then((detected) => {
      if (active) {
        setGlobalCity(detected);
        fetchPrayerTimesForCity(detected).then((res) => {
          if (active) setGlobalPrayerSchedule(res);
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Sync prayer schedule & Adhan toggle state to Service Worker
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (!globalPrayerSchedule) return;

    const scheduleArray = (['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const).map((name) => ({
      name,
      time: String(globalPrayerSchedule.times[name] || '').split(' ')[0].slice(0, 5),
    }));

    const payload = {
      type: 'PEACEVERSE_SYNC_PRAYER_SCHEDULE',
      payload: {
        city: globalPrayerSchedule.city || globalCity.city || 'Dhaka',
        enabled: adhanEnabled,
        schedule: scheduleArray,
      },
    };

    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage(payload);
    }
    navigator.serviceWorker.ready
      .then((reg) => {
        reg.active?.postMessage(payload);
      })
      .catch(() => {});
  }, [globalPrayerSchedule, globalCity, adhanEnabled]);

  const checkPrayerTime = React.useCallback(() => {
    if (!globalPrayerSchedule) return;

    // Keep nextPrayer countdown fresh
    const updatedNext = computeNextPrayer(globalPrayerSchedule.times);
    setGlobalPrayerSchedule((prev) =>
      prev &&
      (prev.nextPrayer.name !== updatedNext.name ||
        prev.nextPrayer.remainingText !== updatedNext.remainingText)
        ? { ...prev, nextPrayer: updatedNext }
        : prev
    );

    if (!adhanEnabled) return;

    const now = new Date();
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const todayKey = now.toISOString().slice(0, 10);

    const prayers: Array<{ name: keyof PrayerSchedule['times']; label: string }> = [
      { name: 'Fajr', label: 'Fajr' },
      { name: 'Dhuhr', label: 'Dhuhr' },
      { name: 'Asr', label: 'Asr' },
      { name: 'Maghrib', label: 'Maghrib' },
      { name: 'Isha', label: 'Isha' },
    ];

    for (const prayer of prayers) {
      const cleanTime = String(globalPrayerSchedule.times[prayer.name] || '')
        .split(' ')[0]
        .slice(0, 5);
      if (currentHHMM === cleanTime) {
        const dedupeKey = `${todayKey}-${prayer.label}-${cleanTime}`;
        if (lastAdhanCheckKeyRef.current === dedupeKey) return;
        lastAdhanCheckKeyRef.current = dedupeKey;

        playAdhanTone();
        showAdhanToast(`🕌 ${prayer.label} Adhan - Time to Pray - Allahu Akbar`);
        break;
      }
    }
  }, [globalPrayerSchedule, adhanEnabled, playAdhanTone, showAdhanToast]);

  // Every 60s check if current time matches prayer schedule
  useEffect(() => {
    checkPrayerTime();
    const intervalId = setInterval(checkPrayerTime, 60 * 1000);
    return () => clearInterval(intervalId);
  }, [checkPrayerTime]);

  const handleToggleAdhan = React.useCallback(async () => {
    const nextState = !adhanEnabled;
    setAdhanEnabled(nextState);
    try {
      localStorage.setItem('adhanEnabled', String(nextState));
    } catch {}

    if (nextState) {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted') {
        try {
          await Notification.requestPermission();
        } catch {}
      }

      playAdhanTone();
      showAdhanToast('🔔 Adhan notifications ON');

      const prayerName = globalPrayerSchedule?.nextPrayer?.name || 'Maghrib';
      const prayerTime = globalPrayerSchedule?.nextPrayer?.time || '17:15';
      const cityLabel = globalPrayerSchedule?.city || globalCity.city || 'Dhaka';

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.ready;
            await reg.showNotification(`🕌 ${prayerName} Adhan`, {
              body: `${cityLabel} • ${prayerName} (${prayerTime}) • Time to pray. May Allah accept it.`,
              icon: '/icon-512.png',
              badge: '/icon-192.png',
              tag: `adhan-${prayerName}`,
              renotify: true,
            } as NotificationOptions);
          } else {
            new Notification(`🕌 ${prayerName} Adhan`, {
              body: `${cityLabel} • ${prayerName} (${prayerTime}) • Time to pray. May Allah accept it.`,
              icon: '/icon-512.png',
            });
          }
        } catch {}
      }
    } else {
      showAdhanToast('🔕 Adhan notifications OFF');
    }
  }, [adhanEnabled, globalPrayerSchedule, globalCity, playAdhanTone, showAdhanToast]);

  // Pure YouTube-style: No Facebook Pages — clear any legacy switched-page state
  useEffect(() => {
    try {
      localStorage.removeItem('qalby_switched_page');
      localStorage.removeItem('peaceverse_selected_page_id_v1');
    } catch {}
  }, []);
  // Google Play Store & Legal Policy Modal state (supports direct hash: #about, #privacy, #terms, #guidelines, #delete-account, #contact)
  const [legalModalTab, setLegalModalTab] = useState<LegalTabType | null>(() => {
    const hash = window.location.hash.replace('#', '');
    if (['about', 'privacy', 'terms', 'guidelines', 'delete-account', 'contact'].includes(hash)) {
      return hash as LegalTabType;
    }
    return null;
  });

  // PWA In-App Install Modal state (supports direct #install hash)
  const { isInstalled: isPwaInstalled } = usePWAInstall();
  const [showInstallModal, setShowInstallModal] = useState(() => {
    return window.location.hash === '#install';
  });

  // Creator Monetization Modal state (supports direct #monetization or #creator-studio hash)
  const [showMonetizationModal, setShowMonetizationModal] = useState(() => {
    return window.location.hash === '#monetization' || window.location.hash === '#creator-studio';
  });

  // Firebase Authentication Modal state (supports #login or #auth hash)
  const [showAuthModal, setShowAuthModal] = useState(() => {
    return window.location.hash === '#login' || window.location.hash === '#auth';
  });

  // Golden Gift & Wallet state
  const [selectedGiftPost, setSelectedGiftPost] = useState<PostItem | null>(null);
  const [showGoldenWallet, setShowGoldenWallet] = useState(false);
  const [walletInitialTab, setWalletInitialTab] = useState<'buy' | 'premium' | 'withdraw'>('buy');
  const [cashoutRequests, setCashoutRequests] = useState<GoldenCashoutRequest[]>(() => {
    try {
      const saved = localStorage.getItem('qalby_golden_cashouts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((r: GoldenCashoutRequest) => r.id !== 'cashout-sample-1');
        }
      }
    } catch {}
    return [];
  });

  const persistCashouts = (reqs: GoldenCashoutRequest[]) => {
    setCashoutRequests(reqs);
    try {
      localStorage.setItem('qalby_golden_cashouts', JSON.stringify(reqs));
    } catch {}
  };

  // Standalone Admin Portal state with /admin, #admin, #asol-admin-secret, /asol-admin-secret, or ?panel=admin
  const checkIsAdmin = () => {
    const hash = window.location.hash.replace('#', '').toLowerCase();
    const path = window.location.pathname.toLowerCase();
    return (
      path === '/admin' ||
      path.startsWith('/admin/') ||
      path.includes('asol-admin-secret') ||
      hash === 'admin' ||
      hash === 'asol-admin-secret' ||
      window.location.search.includes('panel=admin')
    );
  };

  const [showAdminPortal, setShowAdminPortal] = useState(() => checkIsAdmin());
  const [feedPrivacyFilter, setFeedPrivacyFilter] = useState<'all' | 'public' | 'friends' | 'private'>('all');

  // Path-based routing for Landing (/), Login (/login), Signup (/signup), Home (/home), Standalone Admin (/admin), and Direct Channel Links (/@handle)
  const [currentPath, setCurrentPath] = useState<string>(() => {
    const p = window.location.pathname || '/';
    if (p === '/index.html' || p === '/login' || p === '/signup') return '/';
    return p;
  });
  const [activeChannelHandle, setActiveChannelHandle] = useState<string | null>(() =>
    extractHandleFromUrl(window.location.pathname, window.location.search)
  );
  const [activeHubPage, setActiveHubPage] = useState<HubPageId | null>(null);
  const [publicChannelData, setPublicChannelData] = useState<{
    profile: UserProfile | null;
    posts: PostItem[];
    subscribersCount: number;
    loading: boolean;
    notFound: boolean;
  }>({
    profile: null,
    posts: [],
    subscribersCount: 0,
    loading: false,
    notFound: false,
  });
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(true);
  const [pendingDeletionInfo, setPendingDeletionInfo] = useState<{
    scheduledAt?: string;
    executeAt: number;
  } | null>(null);
  const [pendingDeletionBusy, setPendingDeletionBusy] = useState<boolean>(false);
  const [accountReactivatedToast, setAccountReactivatedToast] = useState<string | null>(null);
  const [urlKeyBlockedMsg, setUrlKeyBlockedMsg] = useState<string | null>(null);
  const [disableCopyOnSensitive, setDisableCopyOnSensitive] = useState<boolean>(
    () => loadPeaceSettings().disableCopyOnSensitive !== false
  );
  const [backupReminderDismissed, setBackupReminderDismissed] = useState<boolean>(
    () => checkDailyBackupReminder().dismissedToday
  );
  const [ninePmParentReportToast, setNinePmParentReportToast] = useState<string | null>(null);

  useEffect(() => {
    const checkReport = () => {
      const msg = checkAndTriggerNinePmReport(loadQuranTeacherState(), saveQuranTeacherState);
      if (msg) setNinePmParentReportToast(msg);
    };
    checkReport();
    const timer = window.setInterval(checkReport, 60000);
    return () => window.clearInterval(timer);
  }, []);

  // Military-grade mount security: HTTPS enforce, API key env warning, exposed URL key blocker
  useEffect(() => {
    enforceHttpsProtocol();
    emitApiKeyEnvWarning();
    const urlCheck = detectAndBlockExposedUrlKeys();
    if (urlCheck.blocked) {
      setUrlKeyBlockedMsg(urlCheck.reason || 'Sensitive key exposed in URL was blocked.');
    }
  }, []);

  // Track real site visitor once per browser session (skips /admin routes)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname.toLowerCase().startsWith('/admin')) return;
    try {
      if (window.sessionStorage.getItem('pv24_visit_sent') === '1') return;

      let visitorId = window.localStorage.getItem('pv24_visitor_id') || '';
      if (!visitorId || visitorId.length < 8) {
        const rand =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID().replace(/-/g, '')
            : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
        visitorId = `pv_${rand}`;
        window.localStorage.setItem('pv24_visitor_id', visitorId);
      }

      let sessionId = window.sessionStorage.getItem('pv24_session_id') || '';
      if (!sessionId || sessionId.length < 6) {
        sessionId = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        window.sessionStorage.setItem('pv24_session_id', sessionId);
      }

      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      const language = navigator.language || '';
      const isMobile =
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
          navigator.userAgent || ''
        ) || window.innerWidth < 768;

      window.sessionStorage.setItem('pv24_visit_sent', '1');
      void fetch('/api/analytics/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId,
          sessionId,
          timezone,
          language,
          isMobile,
        }),
        keepalive: true,
      }).catch(() => {
        try {
          window.sessionStorage.removeItem('pv24_visit_sent');
        } catch {}
      });
    } catch {}
  }, []);

  // Initialize OneSignal SDK + sync Dhaka 5-min Prayer & 7 AM Ayat schedules + First-open permission prompt
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname.toLowerCase().startsWith('/admin')) return;

    const uid = firebaseUser?.uid;
    void initOneSignalSdk(uid);
    void syncDhakaFiveMinAndAyatToSw();

    const onSettingsUpdated = () => {
      void syncDhakaFiveMinAndAyatToSw();
    };
    window.addEventListener('peaceverse:settings-updated', onSettingsUpdated);

    if (!('Notification' in window)) {
      return () => {
        window.removeEventListener('peaceverse:settings-updated', onSettingsUpdated);
      };
    }

    if (Notification.permission === 'granted') {
      void syncExistingFcmToken(uid);
      setShowPushOptInBanner(false);
      return () => {
        window.removeEventListener('peaceverse:settings-updated', onSettingsUpdated);
      };
    }

    if (Notification.permission === 'denied' || !isNotificationsMasterEnabled()) {
      setShowPushOptInBanner(false);
      return () => {
        window.removeEventListener('peaceverse:settings-updated', onSettingsUpdated);
      };
    }

    let alreadyPrompted = false;
    try {
      alreadyPrompted =
        localStorage.getItem(ONESIGNAL_PROMPTED_STORAGE_KEY) === '1' ||
        localStorage.getItem(PUSH_PROMPTED_STORAGE_KEY) === '1';
    } catch {}
    if (alreadyPrompted) {
      return () => {
        window.removeEventListener('peaceverse:settings-updated', onSettingsUpdated);
      };
    }

    const timer = window.setTimeout(() => {
      setShowPushOptInBanner(true);
    }, 650);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('peaceverse:settings-updated', onSettingsUpdated);
    };
  }, [firebaseUser?.uid]);

  // Live Discovery subscription (excludes private solo lives)
  useEffect(() => {
    const unsub = subscribeToPeaceLiveRooms((rooms) => {
      setLiveRooms(rooms.filter((r) => !r.isPrivateSolo && r.liveType !== 'solo'));
    });
    return () => unsub();
  }, []);

  // Sync sensitive-data copy protection setting and enforce right-click/copy guard on [data-sensitive="true"]
  useEffect(() => {
    const syncCopySetting = () => {
      setDisableCopyOnSensitive(loadPeaceSettings().disableCopyOnSensitive !== false);
    };
    window.addEventListener('peaceverse:settings-updated', syncCopySetting);
    window.addEventListener('storage', syncCopySetting);
    return () => {
      window.removeEventListener('peaceverse:settings-updated', syncCopySetting);
      window.removeEventListener('storage', syncCopySetting);
    };
  }, []);

  useEffect(() => {
    if (!disableCopyOnSensitive) return;
    const blockSensitive = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-sensitive="true"]')) {
        e.preventDefault();
      }
    };
    document.addEventListener('contextmenu', blockSensitive);
    document.addEventListener('copy', blockSensitive);
    return () => {
      document.removeEventListener('contextmenu', blockSensitive);
      document.removeEventListener('copy', blockSensitive);
    };
  }, [disableCopyOnSensitive]);

  // Initialize Browser History Base once Firebase auth state resolves so Back always
  // steps back through History entries to Home before exiting the app.
  useEffect(() => {
    if (isAuthChecking) return;
    initHistoryBase(currentPath, currentTab, Boolean(firebaseUser));
  }, [isAuthChecking, firebaseUser]);

  // Dynamic per-page SEO title, meta description, OpenGraph, and canonical URL
  useEffect(() => {
    applyPageSeo({
      path: currentPath,
      tab: currentTab,
      isAdminView: showAdminPortal,
      channelTitle:
        publicChannelData.profile?.channelName || publicChannelData.profile?.name,
      channelHandle: activeChannelHandle || undefined,
    });
  }, [
    currentPath,
    currentTab,
    showAdminPortal,
    activeChannelHandle,
    publicChannelData.profile?.channelName,
    publicChannelData.profile?.name,
  ]);

  // Sync top-level route & tab state whenever popstate fires (Android Hardware Back / Browser Back)
  useEffect(() => {
    return registerRouteSyncHandler((state) => {
      const nextPath = state.pvPath || window.location.pathname || '/';
      const nextHandle = extractHandleFromUrl(nextPath, window.location.search);
      let pathOrTabChanged = false;

      setCurrentPath((prev) => {
        if (prev !== nextPath) pathOrTabChanged = true;
        return nextPath;
      });
      setActiveChannelHandle((prev) => {
        if (prev !== nextHandle) pathOrTabChanged = true;
        return nextHandle;
      });

      if (state.pvTab && VALID_MAIN_TABS.includes(state.pvTab as FacebookMainTab)) {
        const syncedTab = state.pvTab as FacebookMainTab;
        setCurrentTab((prev) => {
          if (prev !== syncedTab) pathOrTabChanged = true;
          return syncedTab;
        });
        setTabHistory((prev) => {
          const last = prev[prev.length - 1];
          return last === syncedTab ? prev : [...prev.slice(-10), syncedTab];
        });
        if (syncedTab !== 'profile') {
          setViewedProfile(null);
        }
      } else {
        const params = new URLSearchParams(window.location.search);
        const urlTab = params.get('tab') as FacebookMainTab | null;
        if (urlTab && VALID_MAIN_TABS.includes(urlTab)) {
          setCurrentTab((prev) => {
            if (prev !== urlTab) pathOrTabChanged = true;
            return urlTab;
          });
        }
      }
      setShowAdminPortal(checkIsAdmin());
      if (pathOrTabChanged) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }, []);

  // Register every App-level Modal, Drawer & Viewer on the History Back stack
  useHistoryBack(Boolean(viewedProfile), () => setViewedProfile(null), 'viewed-profile');
  useHistoryBack(showCreatePost, () => {
    setShowCreatePost(false);
    setInitialPostPhotos([]);
  }, 'create-post');
  useHistoryBack(showCreateStory, () => setShowCreateStory(false), 'create-story');
  useHistoryBack(showCreateReel, () => setShowCreateReel(false), 'create-reel');
  useHistoryBack(showLive, () => setShowLive(false), 'live-modal');
  useHistoryBack(showHalalPolicy, () => setShowHalalPolicy(false), 'halal-policy');
  useHistoryBack(Boolean(legalModalTab), () => setLegalModalTab(null), 'legal-modal');
  useHistoryBack(showInstallModal, () => setShowInstallModal(false), 'install-modal');
  useHistoryBack(showMonetizationModal, () => setShowMonetizationModal(false), 'monetization-modal');
  useHistoryBack(showAuthModal, () => setShowAuthModal(false), 'auth-modal');
  useHistoryBack(showCreateChannelModal, () => setShowCreateChannelModal(false), 'create-channel');
  useHistoryBack(Boolean(activeReelPostId), () => setActiveReelPostId(null), 'reels-player');
  useHistoryBack(Boolean(selectedGiftPost), () => setSelectedGiftPost(null), 'golden-gift');
  useHistoryBack(showGoldenWallet, () => setShowGoldenWallet(false), 'golden-wallet');
  useHistoryBack(Boolean(deleteConfirmTarget), () => {
    if (!deleteVideoBusy) setDeleteConfirmTarget(null);
  }, 'delete-video-confirm');

  const navigateToPath = (path: string) => {
    const url = new URL(path, window.location.origin);
    const nextPath = url.pathname || '/';
    const nextFull = nextPath + url.search + url.hash;
    const curFull = window.location.pathname + window.location.search + window.location.hash;
    const leavingAuth =
      (currentPath === '/' || currentPath === '/login' || currentPath === '/signup') &&
      nextPath === '/home';

    if (leavingAuth) {
      resetHistoryToHome('/home');
      setCurrentTab('home');
      setTabHistory(['home']);
    } else if (curFull !== nextFull) {
      pushAppNavigation(nextPath, currentTab, nextFull);
    }
    setCurrentPath(nextPath);
    setShowAdminPortal(checkIsAdmin());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Auto-detect Gmail on the user's phone via Google One Tap / FedCM without blocking the public video feed
  useEffect(() => {
    if (isAuthChecking || firebaseUser || showAdminPortal) return;
    const timer = window.setTimeout(() => {
      void tryAutoGoogleOneTapSignIn();
    }, 250);
    const handleFirstTap = () => {
      if (!auth.currentUser) {
        void tryAutoGoogleOneTapSignIn();
      }
    };
    window.addEventListener('pointerdown', handleFirstTap, { once: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', handleFirstTap);
    };
  }, [isAuthChecking, firebaseUser, showAdminPortal]);

  // Sync Firebase Auth State & Enforce Landing / Home redirection rules
  useEffect(() => {
    let authReady = false;
    let cancelled = false;
    let latestObservedUser: FirebaseUser | null = auth.currentUser;

    void consumeGoogleRedirectResult();
    Promise.resolve(typeof auth.authStateReady === 'function' ? auth.authStateReady() : undefined)
      .catch(() => {})
      .finally(() => {
        if (cancelled) return;
        authReady = true;
        if (auth.currentUser) {
          latestObservedUser = auth.currentUser;
          setFirebaseUser(auth.currentUser);
        }
        setIsAuthChecking(false);
      });

    const unsub = onAuthStateChanged(auth, (usr) => {
      if (cancelled) return;
      latestObservedUser = usr;
      invalidateUserDirectoryCache();
      setFirebaseUser(usr);
      if (usr || authReady) {
        setIsAuthChecking(false);
      }
      if (usr) {
        recordSessionStartIfMissing();
        void fetchCommunityDirectoryUsers(true)
          .then(() => window.dispatchEvent(new Event('peaceverse:directory-hydrated')))
          .catch(() => {});
        const savedName = localStorage.getItem('peaceverse_registered_name');
        const emailFallback = usr.email ? usr.email.split('@')[0] : 'Member';
        const resolvedName =
          usr.displayName && usr.displayName !== 'Sharif Hasan'
            ? usr.displayName
            : savedName || (usr.email ? emailFallback : 'Member');

        if (!usr.displayName && resolvedName) {
          updateProfile(usr, { displayName: resolvedName }).catch(() => {});
        }

        const isDefaultCover = (url?: string) => !url || url === USER_PROFILE.coverPhoto;
        const resolvedAvatar =
          usr.photoURL ||
          `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(resolvedName)}&chars=1&backgroundColor=16a34a,1877f2,0ea5e9`;

        let initialPreservedAvatar = '';
        let localChannelCreated = false;
        try {
          localChannelCreated = localStorage.getItem(`peaceverse_channel_created_${usr.uid}`) === 'true';
        } catch {}
        setUserProfile((prev) => {
          const sameAccount = prev.id === usr.uid;
          const nextAvatar =
            sameAccount && !isDefaultGeneratedAvatar(prev.avatar) ? prev.avatar : resolvedAvatar;
          initialPreservedAvatar = !isDefaultGeneratedAvatar(nextAvatar) ? nextAvatar : '';
          return {
            ...prev,
            id: usr.uid,
            name: resolvedName,
            email: usr.email || prev.email,
            avatar: nextAvatar,
            isCreator: Boolean((sameAccount && prev.isCreator) || localChannelCreated),
            channelBanner: sameAccount ? prev.channelBanner || '' : '',
            channelCommentsEnabled: sameAccount ? prev.channelCommentsEnabled ?? true : true,
            defaultVideoPrivacy: sameAccount ? prev.defaultVideoPrivacy || 'public' : 'public',
            coverPhoto:
              sameAccount && !isDefaultCover(prev.coverPhoto)
                ? prev.coverPhoto
                : USER_PROFILE.coverPhoto,
            friendsCount:
              sameAccount
                ? prev.friendsCount === 330 || prev.friendsCount === 331
                  ? 0
                  : prev.friendsCount || 0
                : 0,
            bio: sameAccount ? prev.bio || '' : '',
            phone: sameAccount ? prev.phone || '' : '',
            profileCategory: sameAccount ? prev.profileCategory || '' : '',
            location: sameAccount ? prev.location || '' : '',
            hometown: sameAccount ? prev.hometown || '' : '',
            work: sameAccount ? prev.work || '' : '',
            education: sameAccount ? prev.education || '' : '',
            birthDate: sameAccount ? prev.birthDate || '' : '',
            relationship: sameAccount ? prev.relationship || '' : '',
            website: sameAccount ? prev.website || '' : '',
            thoughtBubble: sameAccount ? prev.thoughtBubble || 'Drop a thought...' : 'Drop a thought...',
            whatsapp: sameAccount ? prev.whatsapp || '' : '',
            imo: sameAccount ? prev.imo || '' : '',
            viber: sameAccount ? prev.viber || '' : '',
            messengerLink: sameAccount ? prev.messengerLink || '' : '',
            hobbies: sameAccount ? prev.hobbies || [] : [],
          };
        });

        fetchUserFriendsFromFirestore(usr.uid).then(({ count, friends }) => {
          syncLocalFriendsStore(friends);
          setUserProfile((prev) =>
            prev.id === usr.uid ? { ...prev, friendsCount: count } : prev
          );
        });
        fetchSentFriendRequestIds(usr.uid).then((ids) => {
          if (ids.length === 0) return;
          ids.forEach((id) => setFriendRequestSentLocally(true, id));
          setSentFriendRequests((prev) => {
            const next = { ...prev };
            ids.forEach((id) => {
              next[id] = true;
            });
            return next;
          });
        });

        if (usr.email) {
          try {
            localStorage.setItem(
              `peaceverse_otp_verified_${usr.uid}`,
              usr.email.trim().toLowerCase()
            );
          } catch {}
        }

        fetchUserProfileFromFirestore(usr.uid).then((remote) => {
          if (!remote) {
            void markCurrentUserEmailOtpVerified();
            void syncUserDirectoryProfile(
              usr.uid,
              resolvedName,
              usr.email || '',
              initialPreservedAvatar || resolvedAvatar
            );
            return;
          }
          if (remote.accountStatus === 'deactivated') {
            void reactivateCurrentUserAccount();
            setAccountReactivatedToast('আপনার সাময়িক নিষ্ক্রিয় অ্যাকাউন্টটি আবার সক্রিয় করা হয়েছে! স্বাগতম।');
            setTimeout(() => setAccountReactivatedToast(null), 5000);
          } else if (remote.accountStatus === 'pending_deletion') {
            const execAt =
              remote.deletionExecuteAt ||
              Date.now() + ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000;
            if (remote.deletionExecuteAt && Date.now() >= remote.deletionExecuteAt) {
              void permanentlyDeleteCurrentUserAccount()
                .catch(() => {})
                .finally(() => {
                  void handleLogout();
                });
              return;
            }
            setPendingDeletionInfo({
              scheduledAt: remote.deletionScheduledAt,
              executeAt: execAt,
            });
          } else {
            setPendingDeletionInfo(null);
          }
          if (!remote.emailOtpVerified) {
            void markCurrentUserEmailOtpVerified();
          }
          setUserProfile((prev) => {
            const sameAccount = prev.id === usr.uid;
            const emailPrefix = usr.email ? usr.email.split('@')[0].toLowerCase() : '';
            const prevIsPlaceholder =
              !prev.name ||
              prev.name === 'Member' ||
              prev.name === 'User' ||
              (emailPrefix && prev.name.toLowerCase() === emailPrefix);
            const resolvedRemoteName =
              remote.name && remote.name !== 'Member' && remote.name !== 'User'
                ? remote.name
                : '';
            const nextName =
              prevIsPlaceholder && resolvedRemoteName ? resolvedRemoteName : prev.name;

            const remoteHasAvatar = Boolean(
              remote.avatar && !isDefaultGeneratedAvatar(remote.avatar)
            );
            const localHasAvatar = sameAccount && !isDefaultGeneratedAvatar(prev.avatar);
            const nextAvatar =
              localHasAvatar && !remoteHasAvatar
                ? prev.avatar
                : remoteHasAvatar
                ? remote.avatar!
                : prev.avatar || resolvedAvatar;

            const remoteHasCover = !isDefaultCover(remote.coverPhoto);
            const localHasCover = sameAccount && !isDefaultCover(prev.coverPhoto);
            const nextCoverPhoto =
              localHasCover && !remoteHasCover
                ? prev.coverPhoto
                : remoteHasCover
                ? remote.coverPhoto!
                : prev.coverPhoto || USER_PROFILE.coverPhoto;

            const nextBio = prev.bio || remote.bio || '';
            const nextLocation = prev.location || remote.location || '';
            const nextUsername = prev.username || remote.username || '';

            let localChannelFlag = false;
            try {
              localChannelFlag = localStorage.getItem(`peaceverse_channel_created_${usr.uid}`) === 'true';
            } catch {}
            const resolvedIsCreator = Boolean(prev.isCreator || remote.isCreator || localChannelFlag);

            const mergedProfile: UserProfile = {
              ...prev,
              id: usr.uid,
              name: nextName,
              username: nextUsername,
              avatar: nextAvatar,
              coverPhoto: nextCoverPhoto,
              isCreator: resolvedIsCreator,
              channelType: prev.channelType || remote.channelType,
              channelCategory: prev.channelCategory || remote.channelCategory || '',
              channelName: prev.channelName || remote.channelName || '',
              channelHandle: prev.channelHandle || remote.channelHandle || '',
              channelAvatar: prev.channelAvatar || remote.channelAvatar || '',
              channelBanner: prev.channelBanner || remote.channelBanner || '',
              channelPasswordSet: Boolean(prev.channelPasswordSet || remote.channelPasswordSet),
              channelCommentsEnabled:
                prev.channelCommentsEnabled !== undefined
                  ? prev.channelCommentsEnabled
                  : remote.channelCommentsEnabled !== undefined
                  ? remote.channelCommentsEnabled
                  : true,
              defaultVideoPrivacy: prev.defaultVideoPrivacy || remote.defaultVideoPrivacy || 'public',
              phone: prev.phone || remote.phone || '',
              profileCategory: prev.profileCategory || remote.profileCategory || '',
              whatsapp: prev.whatsapp || remote.whatsapp || '',
              imo: prev.imo || remote.imo || '',
              viber: prev.viber || remote.viber || '',
              messengerLink: prev.messengerLink || remote.messengerLink || '',
              contactPrivacy: prev.contactPrivacy || remote.contactPrivacy || 'public',
              bio: nextBio,
              location: nextLocation,
              hometown: prev.hometown || remote.hometown || '',
              work: prev.work || remote.work || '',
              education: prev.education || remote.education || '',
              relationship: prev.relationship || remote.relationship || '',
              website: prev.website || remote.website || '',
              thoughtBubble:
                prev.thoughtBubble && prev.thoughtBubble !== 'Drop a thought...'
                  ? prev.thoughtBubble
                  : remote.thoughtBubble || prev.thoughtBubble || 'Drop a thought...',
              hobbies:
                prev.hobbies && prev.hobbies.length > 0
                  ? prev.hobbies
                  : remote.hobbies || [],
              friendsCount:
                typeof remote.friendsCount === 'number'
                  ? Math.max(prev.friendsCount || 0, remote.friendsCount)
                  : prev.friendsCount,
              isPremium: Boolean(prev.isPremium || remote.isPremium),
              premiumPlan: prev.premiumPlan || remote.premiumPlan,
              premiumStartedAt: prev.premiumStartedAt || remote.premiumStartedAt,
              premiumExpiresAt: prev.premiumExpiresAt || remote.premiumExpiresAt,
            };

            if ((localHasAvatar && !remoteHasAvatar) || (localHasCover && !remoteHasCover)) {
              void saveUserProfileToFirestore(mergedProfile);
            } else {
              void syncUserDirectoryProfile(
                usr.uid,
                nextName,
                usr.email || '',
                nextAvatar,
                {
                  bio: nextBio,
                  location: nextLocation,
                  username: nextUsername,
                  allowFriendRequests: !resolvedIsCreator,
                }
              );
            }

            return mergedProfile;
          });
        });
      } else if (authReady) {
        clearSessionStart();
      }
    });

    // When returning to tab/app after 1+ hours in background, silently refresh short-lived ID token
    // using the durable refresh token without ever signing out on temporary offline glitches.
    const handleResumeRefresh = () => {
      if (document.visibilityState === 'visible' && auth.currentUser) {
        void auth.currentUser.getIdToken(false).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleResumeRefresh);
    window.addEventListener('online', handleResumeRefresh);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleResumeRefresh);
      window.removeEventListener('online', handleResumeRefresh);
      unsub();
    };
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '');
      if (checkIsAdmin()) {
        setShowAdminPortal(true);
        setLegalModalTab(null);
        setShowInstallModal(false);
        setShowMonetizationModal(false);
        setShowAuthModal(false);
      } else if (hash === 'install') {
        setShowInstallModal(true);
        setShowAdminPortal(false);
      } else if (hash === 'login' || hash === 'auth') {
        setShowAuthModal(true);
        setShowAdminPortal(false);
      } else if (hash === 'monetization' || hash === 'creator-studio') {
        setShowMonetizationModal(true);
        setShowAdminPortal(false);
        setShowInstallModal(false);
        setShowAuthModal(false);
        setLegalModalTab(null);
      } else if (['about', 'privacy', 'terms', 'guidelines', 'delete-account', 'contact'].includes(hash)) {
        setLegalModalTab(hash as LegalTabType);
        setShowAdminPortal(false);
        setShowInstallModal(false);
        setShowMonetizationModal(false);
        setShowAuthModal(false);
      } else {
        setShowAdminPortal(false);
      }
    };
    const handleOpenInstallModalEvent = () => setShowInstallModal(true);
    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('peaceverse:open-install-modal', handleOpenInstallModalEvent);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('peaceverse:open-install-modal', handleOpenInstallModalEvent);
    };
  }, []);

  // User Profile with localStorage persistence
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const stored = localStorage.getItem('qalby_user_profile');
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          ...USER_PROFILE,
          ...parsed,
          name: parsed.name === 'Sharif Hasan' ? 'Member' : (parsed.name || 'Member'),
          friendsCount: parsed.friendsCount === 330 || parsed.friendsCount === 331 ? 0 : (parsed.friendsCount || 0),
          bio: parsed.bio && parsed.bio.includes('আলহামদুলিল্লাহ আলা কুল্লি হাল') ? '' : (parsed.bio || ''),
          location: parsed.location && parsed.location === 'Dhaka, Bangladesh' ? '' : (parsed.location || ''),
          hometown: parsed.hometown && parsed.hometown === 'Dhaka, Bangladesh' ? '' : (parsed.hometown || ''),
          birthDate: parsed.birthDate && parsed.birthDate === 'August 17, 1991' ? '' : (parsed.birthDate || ''),
          relationship: parsed.relationship && parsed.relationship === 'Married' ? '' : (parsed.relationship || ''),
          goldenCoins: parsed.goldenCoins === 120 ? 100 : (parsed.goldenCoins ?? 100),
          earnedCoins: parsed.earnedCoins === 65 ? 0 : (parsed.earnedCoins ?? 0),
          beansBalance: parsed.beansBalance ?? parsed.earnedCoins ?? 0,
        };
      }
      return USER_PROFILE;
    } catch {
      return USER_PROFILE;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('qalby_user_profile', JSON.stringify(userProfile));
    } catch {}
  }, [userProfile]);

  // Pure YouTube-style profile: ONLY Email ID + Your Channel (never overridden by Facebook Pages)
  const effectiveProfile: UserProfile = useMemo(() => {
    const email = firebaseUser?.email || userProfile.email || '';
    return {
      ...userProfile,
      id: firebaseUser?.uid || userProfile.id,
      email,
    };
  }, [userProfile, firebaseUser?.uid, firebaseUser?.email]);

  // Messenger State (real user threads & real friends)
  const [chatFriends, setChatFriends] = useState<ChatFriend[]>(() => {
    try {
      const stored = localStorage.getItem('qalby_chat_friends');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.filter((f: ChatFriend) => f && f.id && !String(f.id).startsWith('chat-'));
        }
      }
      return [];
    } catch {
      return [];
    }
  });
  const [showMessengerModal, setShowMessengerModal] = useState<boolean>(false);
  const [activeChatFriend, setActiveChatFriend] = useState<ChatFriend | null>(null);
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<IncomingFriendRequestItem[]>([]);

  useHistoryBack(showMessengerModal, () => {
    setShowMessengerModal(false);
    setActiveChatFriend(null);
  }, 'messenger-modal');
  useHistoryBack(Boolean(activeChatFriend), () => setActiveChatFriend(null), 'messenger-chat');

  useEffect(() => {
    try {
      localStorage.setItem('qalby_chat_friends', JSON.stringify(chatFriends));
    } catch {}
  }, [chatFriends]);

  // Dynamic unread messages count
  const unreadMessagesCount = useMemo(() => {
    return chatFriends.reduce((sum, f) => sum + (f.unreadCount || 0), 0);
  }, [chatFriends]);

  // Persistent theme state is managed by ThemeProvider (localStorage 'peaceverse-theme')

  // Stories (100% empty by default per Part 1 cleanup - genuine stories load from Supabase / uploads)
  const [stories, setStories] = useState<StoryItem[]>([]);

  // Common "All Posts" Global Feed (100% genuine posts only - legacy dummy/seeded IDs stripped)
  const isGenuineFeedPost = React.useCallback((p?: PostItem | null): p is PostItem => {
    if (!p || !p.id) return false;
    if (LEGACY_DUMMY_POST_IDS.has(p.id)) return false;
    if (p.authorId && LEGACY_DUMMY_USER_IDS.has(p.authorId)) return false;
    return true;
  }, []);

  const sanitizeLegacyPostMetrics = React.useCallback((p: PostItem): PostItem => {
    if (!p || !p.id || p.id.startsWith('pv-yt-')) return p;
    const hadLegacyFakeSub = p.channelSubscribers === 120;
    const nextViews =
      typeof p.viewsCount === 'number'
        ? hadLegacyFakeSub && p.viewsCount === 1
          ? 0
          : Math.max(0, p.viewsCount)
        : 0;
    if (!hadLegacyFakeSub && nextViews === p.viewsCount) return p;
    const copy: PostItem = {
      ...p,
      viewsCount: nextViews,
    };
    if (hadLegacyFakeSub) {
      delete copy.channelSubscribers;
    }
    return copy;
  }, []);

  const [posts, setPosts] = useState<PostItem[]>(() => {
    const cleanPost = (p: PostItem): PostItem => {
      if (!p || !p.id || p.id.startsWith('pv-yt-')) return p;
      const hadLegacyFakeSub = p.channelSubscribers === 120;
      const nextViews =
        typeof p.viewsCount === 'number'
          ? hadLegacyFakeSub && p.viewsCount === 1
            ? 0
            : Math.max(0, p.viewsCount)
          : 0;
      const copy: PostItem = { ...p, viewsCount: nextViews };
      if (hadLegacyFakeSub) delete copy.channelSubscribers;
      return copy;
    };

    const mergeUniquePosts = (primary: PostItem[], fallback: PostItem[]): PostItem[] => {
      const byId = new Map<string, PostItem>();
      fallback.forEach((p) => {
        if (p && p.id && !LEGACY_DUMMY_POST_IDS.has(p.id) && !(p.authorId && LEGACY_DUMMY_USER_IDS.has(p.authorId))) {
          byId.set(p.id, cleanPost(p));
        }
      });
      primary.forEach((p) => {
        if (!p || !p.id || LEGACY_DUMMY_POST_IDS.has(p.id) || (p.authorId && LEGACY_DUMMY_USER_IDS.has(p.authorId))) {
          return;
        }
        const cleaned = cleanPost(p);
        const base = byId.get(p.id);
        byId.set(
          p.id,
          base
            ? {
                ...base,
                ...cleaned,
                createdAtMillis: cleaned.createdAtMillis || base.createdAtMillis,
              }
            : cleaned
        );
      });
      return Array.from(byId.values()).sort(
        (a, b) => (b.createdAtMillis || 0) - (a.createdAtMillis || 0)
      );
    };

    try {
      const stored = localStorage.getItem('peaceverse_posts');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return mergeUniquePosts(parsed, INITIAL_POSTS);
        }
      }
      return INITIAL_POSTS;
    } catch {
      return INITIAL_POSTS;
    }
  });

  // Reactive trigger whenever user follows/unfollows anyone across Search, Profile, or Feed
  const [followsTick, setFollowsTick] = useState(0);
  useEffect(() => {
    const onFollowsChanged = () => setFollowsTick((t) => t + 1);
    window.addEventListener('peaceverse:follows-updated', onFollowsChanged);
    window.addEventListener('storage', onFollowsChanged);
    return () => {
      window.removeEventListener('peaceverse:follows-updated', onFollowsChanged);
      window.removeEventListener('storage', onFollowsChanged);
    };
  }, []);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const unsub = subscribeToUserFollowsList(firebaseUser.uid, () => {
      setFollowsTick((t) => t + 1);
    });
    return () => unsub();
  }, [firebaseUser?.uid]);

  // Infinite Scroll state: load 10 videos/posts at a time, scroll down to load next 10
  const [visibleCount, setVisibleCount] = useState<number>(10);
  const bottomSentinelRef = React.useRef<HTMLDivElement | null>(null);
  const supabasePageRef = React.useRef<number>(0);
  const hasMoreSupabaseRef = React.useRef<boolean>(true);
  const isFetchingMoreRef = React.useRef<boolean>(false);

  // Facebook-style "Posting..." charging upload progress + 3-minute #1 top pin window
  const FRESH_PIN_WINDOW_MS = 3 * 60 * 1000;
  const [pendingUploadPost, setPendingUploadPost] = useState<{
    post: PostItem;
    progress: number;
  } | null>(null);
  const [freshNowTick, setFreshNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!pendingUploadPost) return;
    const watchdog = window.setTimeout(() => {
      setPendingUploadPost((cur) => (cur ? { ...cur, progress: 100 } : null));
      window.setTimeout(() => {
        setPendingUploadPost((cur) => {
          if (!cur) return null;
          setFreshNowTick(Date.now());
          setPosts((prev) => [cur.post, ...prev.filter((p) => p.id !== cur.post.id)]);
          return null;
        });
      }, 180);
    }, 4000);
    return () => window.clearTimeout(watchdog);
  }, [pendingUploadPost?.post.id]);

  useEffect(() => {
    const hasFreshPost = posts.some(
      (p) => (p.createdAtMillis || 0) > 0 && Date.now() - (p.createdAtMillis || 0) < FRESH_PIN_WINDOW_MS
    );
    if (!hasFreshPost) return;
    const timer = window.setInterval(() => {
      setFreshNowTick(Date.now());
    }, 20000);
    return () => window.clearInterval(timer);
  }, [posts, FRESH_PIN_WINDOW_MS]);

  // Notifications with Real-time synchronization
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Initialize Supabase & Firebase listeners
  useEffect(() => {
    testFirebaseConnection();

    // 1. Fetch genuine public posts from shared server feed + Supabase so any visitor sees all creators' videos immediately
    Promise.allSettled([
      fetchServerPublicPosts(200),
      fetchSupabasePosts(0, 50),
    ]).then(([srvRes, spRes]) => {
      const incoming = [
        ...(srvRes.status === 'fulfilled' ? srvRes.value : []),
        ...(spRes.status === 'fulfilled' ? spRes.value : []),
      ]
        .filter(isGenuineFeedPost)
        .map(sanitizeLegacyPostMetrics);
      if (incoming.length > 0) {
        setPosts((prev) => {
          const map = new Map<string, PostItem>();
          prev.filter(isGenuineFeedPost).forEach((p) => map.set(p.id, sanitizeLegacyPostMetrics(p)));
          incoming.forEach((p) => {
            if (!map.has(p.id)) map.set(p.id, p);
          });
          return Array.from(map.values()).sort(
            (a, b) => (b.createdAtMillis || 0) - (a.createdAtMillis || 0)
          );
        });
      }
    });

    // 2. Fetch genuine stories from Supabase "stories" table
    fetchSupabaseStories().then((spStories) => {
      if (spStories.length > 0) {
        setStories(spStories);
      }
    });

    // 3. Sync real-time Firestore posts into the shared "All Posts" global feed
    const unsubPosts = subscribeToRealtimePosts((livePosts) => {
      const genuineLivePosts = livePosts.filter(isGenuineFeedPost).map(sanitizeLegacyPostMetrics);
      setPosts((prev) => {
        const map = new Map<string, PostItem>();
        prev.filter(isGenuineFeedPost).forEach((p) => map.set(p.id, sanitizeLegacyPostMetrics(p)));
        genuineLivePosts.forEach((p) => {
          const existing = map.get(p.id);
          if (existing) {
            // Merge comments cleanly by id so local/remote comments never overwrite each other
            const commentMap = new Map<string, any>();
            (existing.comments || []).forEach((c) => commentMap.set(c.id, c));
            (p.comments || []).forEach((c) => commentMap.set(c.id, c));
            const mergedComments = Array.from(commentMap.values());
            map.set(p.id, {
              ...existing,
              ...p,
              authorId: p.authorId || existing.authorId,
              createdAtMillis: p.createdAtMillis || existing.createdAtMillis,
              mediaType:
                p.mediaType && p.mediaType !== 'none' ? p.mediaType : existing.mediaType,
              mediaUrl: p.mediaUrl || existing.mediaUrl,
              mediaUrls:
                p.mediaUrls && p.mediaUrls.length > 0 ? p.mediaUrls : existing.mediaUrls,
              comments: mergedComments,
            });
          } else {
            map.set(p.id, p);
          }
        });
        return Array.from(map.values()).sort((a: any, b: any) => {
          const tA = Number(a.createdAtMillis || (a.createdAt ? Date.parse(a.createdAt) : 0)) || 0;
          const tB = Number(b.createdAtMillis || (b.createdAt ? Date.parse(b.createdAt) : 0)) || 0;
          return tB - tA;
        });
      });
    });

    // 4. Register Firebase FCM / Web Push Service Worker, foreground listener & live push stream
    registerPushServiceWorker();
    let unsubFcm = () => {};
    subscribeToForegroundFcm((item) => {
      setNotifications((prev) => (prev.some((n) => n.id === item.id) ? prev : [item, ...prev]));
    }).then((unsub) => {
      unsubFcm = unsub;
    });

    const unsubSsePush = subscribeToServerPushStream((item) => {
      setNotifications((prev) => (prev.some((n) => n.id === item.id) ? prev : [item, ...prev]));
    });

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'PEACEVERSE_OPEN_POST') {
        const targetId = String(event.data.postId || '').trim();
        if (targetId) {
          setPendingOpenPostId(targetId);
        }
      }
    };
    const handleCustomOpenPost = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      const targetId = String(detail?.postId || '').trim();
      if (targetId) {
        setPendingOpenPostId(targetId);
      }
    };
    window.addEventListener('peaceverse:open-post', handleCustomOpenPost);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      unsubPosts();
      unsubFcm();
      unsubSsePush();
      window.removeEventListener('peaceverse:open-post', handleCustomOpenPost);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  // Per-user real-time listeners: Notifications, Incoming/Outgoing Friend Requests, Friends list, & Messenger Threads
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) {
      setNotifications([]);
      setIncomingFriendRequests([]);
      return;
    }

    const unsubNotifs = subscribeToRealtimeNotifications(uid, (liveNotifs) => {
      setNotifications(liveNotifs);
    });

    const unsubIncomingReqs = subscribeToIncomingFriendRequests(uid, (reqs) => {
      setIncomingFriendRequests(reqs);
    });

    const unsubOutgoingReqs = subscribeToAcceptedOutgoingFriendRequests(uid, (syncedFriend) => {
      setSentFriendRequests((prev) => {
        if (!prev[syncedFriend.id]) return prev;
        const next = { ...prev };
        delete next[syncedFriend.id];
        return next;
      });
    });

    const unsubFriends = subscribeToUserFriendsFromFirestore(uid, ({ count, friends }) => {
      syncLocalFriendsStore(friends);
      setUserProfile((prev) => (prev.id === uid ? { ...prev, friendsCount: count } : prev));
      if (friends.length > 0) {
        setChatFriends((prev) => {
          const map = new Map(prev.map((f) => [f.id, f]));
          friends.forEach((f) => {
            const existing = map.get(f.id);
            const fallbackAvatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
              f.name
            )}&backgroundColor=1877f2,0ea5e9,3b82f6`;
            if (!existing) {
              map.set(f.id, {
                id: f.id,
                name: f.name,
                avatar: f.avatar || fallbackAvatar,
                online: true,
                lastSeen: 'Active now',
                unreadCount: 0,
                messages: [],
              });
            } else if (f.name || f.avatar) {
              map.set(f.id, {
                ...existing,
                name: f.name || existing.name,
                avatar: f.avatar || existing.avatar,
              });
            }
          });
          return Array.from(map.values());
        });
      }
    });

    const unsubChats = subscribeToUserChats(uid, (threads) => {
      setChatFriends((prev) => {
        const map = new Map(prev.map((f) => [f.id, f]));
        const ordered: ChatFriend[] = [];
        threads.forEach((t) => {
          const existing = map.get(t.partnerId);
          const previewMsgs =
            existing && existing.messages.length > 0
              ? existing.messages
              : t.lastMessageText
              ? [
                  {
                    id: `preview-${t.roomId}`,
                    sender: (t.lastSenderId === uid ? 'me' : 'them') as 'me' | 'them',
                    text: t.lastMessageText,
                    time: t.updatedAtMillis
                      ? new Date(t.updatedAtMillis).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Just now',
                  },
                ]
              : [];
          ordered.push({
            id: t.partnerId,
            name: t.partnerName,
            avatar: t.partnerAvatar,
            online: true,
            lastSeen: 'Active now',
            unreadCount: t.unreadCount,
            messages: previewMsgs,
          });
          map.delete(t.partnerId);
        });
        map.forEach((remaining) => {
          if (!String(remaining.id).startsWith('chat-')) {
            ordered.push(remaining);
          }
        });
        return ordered;
      });
    });

    return () => {
      unsubNotifs();
      unsubIncomingReqs();
      unsubOutgoingReqs();
      unsubFriends();
      unsubChats();
    };
  }, [firebaseUser?.uid]);

  // Real-time messages subscription for whichever conversation is open in Messenger
  useEffect(() => {
    const uid = firebaseUser?.uid;
    const partnerId = activeChatFriend?.id;
    if (!uid || !partnerId || partnerId.startsWith('chat-')) return;

    const roomId = getChatRoomId(uid, partnerId);
    void markChatThreadRead(roomId, uid);

    const unsubMsgs = subscribeToChatMessages(roomId, uid, (msgs) => {
      setActiveChatFriend((prev) =>
        prev && prev.id === partnerId ? { ...prev, messages: msgs, unreadCount: 0 } : prev
      );
      setChatFriends((prev) =>
        prev.map((f) => (f.id === partnerId ? { ...f, messages: msgs, unreadCount: 0 } : f))
      );
    });

    return () => unsubMsgs();
  }, [firebaseUser?.uid, activeChatFriend?.id]);

  // Pull-to-refresh & silent background refresh state (no visible button)
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const touchStartYRef = React.useRef<number | null>(null);

  const refreshFeedSilently = React.useCallback(async () => {
    try {
      const [srvPosts, spPosts, spStories] = await Promise.all([
        fetchServerPublicPosts(200),
        fetchSupabasePosts(0, 50),
        fetchSupabaseStories(),
      ]);

      const incoming = [...srvPosts, ...spPosts]
        .filter(isGenuineFeedPost)
        .map(sanitizeLegacyPostMetrics);
      if (incoming.length > 0) {
        setPosts((prev) => {
          const map = new Map<string, PostItem>();
          prev.filter(isGenuineFeedPost).forEach((p) => map.set(p.id, sanitizeLegacyPostMetrics(p)));
          incoming.forEach((p) => {
            const existing = map.get(p.id);
            if (existing) {
              map.set(p.id, {
                ...existing,
                ...p,
                authorId: p.authorId || existing.authorId,
                createdAtMillis: p.createdAtMillis || existing.createdAtMillis,
                mediaType: p.mediaType && p.mediaType !== 'none' ? p.mediaType : existing.mediaType,
                mediaUrl: p.mediaUrl || existing.mediaUrl,
                thumbnailUrl: p.thumbnailUrl || existing.thumbnailUrl,
                mediaUrls: p.mediaUrls && p.mediaUrls.length > 0 ? p.mediaUrls : existing.mediaUrls,
              });
            } else {
              map.set(p.id, p);
            }
          });
          return Array.from(map.values()).sort((a: any, b: any) => {
            const tA = Number(a.createdAtMillis || (a.createdAt ? Date.parse(a.createdAt) : 0)) || 0;
            const tB = Number(b.createdAtMillis || (b.createdAt ? Date.parse(b.createdAt) : 0)) || 0;
            return tB - tA;
          });
        });
      }

      if (spStories.length > 0) {
        setStories(spStories);
      }
    } catch {
      // Silent background refresh
    }
  }, [isGenuineFeedPost]);

  // Silent background refresh every 20 seconds and on tab focus so new creator uploads appear immediately
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void refreshFeedSilently();
    }, 20000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshFeedSilently();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshFeedSilently]);

  // Infinite Scroll IntersectionObserver: loads next 10 videos/posts as user scrolls down
  useEffect(() => {
    if (currentTab !== 'home') return;
    const sentinel = bottomSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first.isIntersecting) {
          // Reveal next 10 videos/posts from feed
          setVisibleCount((prev) => prev + 10);

          // Fetch next batch from Supabase if available
          if (hasMoreSupabaseRef.current && !isFetchingMoreRef.current) {
            isFetchingMoreRef.current = true;
            supabasePageRef.current += 1;
            fetchSupabasePosts(supabasePageRef.current, 10)
              .then((morePosts) => {
                if (morePosts.length === 0) {
                  hasMoreSupabaseRef.current = false;
                } else {
                  setPosts((prev) => {
                    const ids = new Set(prev.map((p) => p.id));
                    const newPosts = morePosts.filter((p) => !ids.has(p.id));
                    return [...prev, ...newPosts];
                  });
                }
              })
              .finally(() => {
                isFetchingMoreRef.current = false;
              });
          }
        }
      },
      { rootMargin: '350px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [posts.length, currentTab]);

  useEffect(() => {
    try {
      localStorage.setItem('peaceverse_posts', JSON.stringify(posts));
    } catch {}
  }, [posts]);

  useEffect(() => {
    try {
      localStorage.setItem('qalby_chat_friends', JSON.stringify(chatFriends));
    } catch {}
  }, [chatFriends]);

  // Navigate to tab with real Browser History (pushState) + local stack tracking
  const navigateToTab = (newTab: FacebookMainTab) => {
    if (newTab !== 'profile') {
      setViewedProfile(null);
    }
    setActiveHubPage(null);
    setActiveChannelHandle(null);
    if (newTab === currentTab && !activeChannelHandle && !activeHubPage && (currentPath === '/home' || currentPath === '/')) return;

    const basePath = firebaseUser ? '/home' : '/';
    const targetUrl = newTab === 'home' ? basePath : `${basePath}?tab=${newTab}`;
    pushAppNavigation(basePath, newTab, targetUrl);
    setCurrentPath(basePath);
    setTabHistory((prev) => [...prev, newTab]);
    setCurrentTab(newTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Back button handler synced with window.history / Android hardware Back
  const goBack = () => {
    goAppBack(() => {
      if (tabHistory.length > 1) {
        const nextHistory = [...tabHistory];
        nextHistory.pop();
        const previous = nextHistory[nextHistory.length - 1] || 'home';
        setTabHistory(nextHistory);
        setCurrentTab(previous);
      } else {
        setCurrentTab('home');
        setTabHistory(['home']);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  // Handle post reaction toggle with Realtime Firestore sync (supports showcase videos too)
  const handleToggleReaction = (postId: string, reaction: ReactionType) => {
    const post = posts.find((p) => p.id === postId) || SHOWCASE_VIDEOS.find((p) => p.id === postId);
    const currentReaction = post?.userReaction;

    const getCountKey = (r: ReactionType) => {
      switch (r) {
        case 'like': return 'likeCount' as const;
        case 'love': return 'loveCount' as const;
        case 'subhanallah': return 'subhanallahCount' as const;
        case 'mashaallah': return 'mashaallahCount' as const;
        case 'care': return 'careCount' as const;
        case 'sad': return 'sadCount' as const;
      }
    };

    const applyReaction = (p: PostItem): PostItem => {
      const isSameReaction = p.userReaction === reaction;
      const nextReaction = isSameReaction ? null : reaction;
      const totalDiff = isSameReaction ? -1 : p.userReaction ? 0 : 1;
      const nextCounts = { ...p.reactions };

      if (p.userReaction) {
        const oldKey = getCountKey(p.userReaction);
        nextCounts[oldKey] = Math.max(0, (nextCounts[oldKey] || 0) - 1);
      }
      if (nextReaction) {
        const newKey = getCountKey(nextReaction);
        nextCounts[newKey] = (nextCounts[newKey] || 0) + 1;
      }

      return {
        ...p,
        userReaction: nextReaction,
        reactions: {
          ...nextCounts,
          total: Math.max(0, p.reactions.total + totalDiff),
        },
      };
    };

    const updatedPostSnapshot = post ? applyReaction(post) : null;

    setPosts((prev) => {
      if (prev.some((p) => p.id === postId)) {
        return prev.map((p) => (p.id === postId ? applyReaction(p) : p));
      }
      const showcase = SHOWCASE_VIDEOS.find((sv) => sv.id === postId);
      return showcase ? [...prev, applyReaction(showcase)] : prev;
    });

    // Sync to Firestore & public server feed
    toggleRealtimeReaction(postId, userProfile.name, userProfile.avatar, reaction, currentReaction);
    if (updatedPostSnapshot) {
      void updateServerPublicPost(postId, { reactions: updatedPostSnapshot.reactions });
    }
    if (currentReaction !== reaction) {
      logUserActivity(
        userProfile.id,
        'Reaction',
        `আপনি একটি পোস্টে ${reaction} রিঅ্যাকশন দিয়েছেন`
      );
      if (activeBoostCampaigns.some((c) => c.postId === postId)) {
        fetch('/api/boosts/track-engagement', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ postId, event: 'like' }),
        }).catch(() => {});
      }
    }
  };

  // Handle post save (supports showcase videos too)
  const handleToggleSave = (postId: string) => {
    setPosts((prev) => {
      if (prev.some((p) => p.id === postId)) {
        return prev.map((p) => (p.id === postId ? { ...p, isSaved: !p.isSaved } : p));
      }
      const showcase = SHOWCASE_VIDEOS.find((sv) => sv.id === postId);
      return showcase ? [...prev, { ...showcase, isSaved: !showcase.isSaved }] : prev;
    });
  };

  // Handle comment submit with Realtime Firestore sync & DOMPurify XSS sanitization
  const handleAddComment = (postId: string, text: string) => {
    const safeText = sanitizeInput(text, POST_MAX_LENGTH);
    if (!safeText) return;
    const commentAuthorName = sanitizeInput(effectiveProfile.name || userProfile.name, 80);
    const commentAuthorAvatar = effectiveProfile.avatar || userProfile.avatar;
    const newComment: PostComment = {
      id: `c-${Date.now()}`,
      authorId: effectiveProfile.id || userProfile.id,
      author: commentAuthorName,
      avatar: commentAuthorAvatar,
      text: safeText,
      timeAgo: 'Just now',
      likes: 0,
      replies: [],
    };

    const existingPost =
      posts.find((p) => p.id === postId) || SHOWCASE_VIDEOS.find((sv) => sv.id === postId);

    if (activeBoostCampaigns.some((c) => c.postId === postId)) {
      fetch('/api/boosts/track-engagement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId, event: 'comment' }),
      }).catch(() => {});
    }

    setPosts((prev) => {
      if (prev.some((p) => p.id === postId)) {
        return prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments: [newComment, ...(p.comments || [])],
                commentsCount:
                  typeof p.commentsCount === 'number'
                    ? p.commentsCount + 1
                    : (p.comments?.length ?? 0) + 1,
              }
            : p
        );
      }
      const showcase = SHOWCASE_VIDEOS.find((sv) => sv.id === postId);
      return showcase
        ? [
            ...prev,
            {
              ...showcase,
              comments: [newComment, ...(showcase.comments || [])],
              commentsCount:
                typeof showcase.commentsCount === 'number'
                  ? showcase.commentsCount + 1
                  : (showcase.comments?.length ?? 0) + 1,
            },
          ]
        : prev;
    });

    addRealtimeComment(postId, newComment, existingPost?.author.name, existingPost);
    logUserActivity(
      effectiveProfile.id || userProfile.id,
      'Comment',
      `মন্তব্য করেছেন: "${safeText.slice(0, 60)}"`
    );
  };

  const handleReplyComment = (postId: string, parentCommentId: string, text: string) => {
    const safeText = sanitizeInput(text, POST_MAX_LENGTH);
    if (!safeText) return;
    const reply: PostComment = {
      id: `cr-${Date.now()}`,
      authorId: effectiveProfile.id || userProfile.id,
      author: sanitizeInput(effectiveProfile.name || userProfile.name, 80),
      avatar: effectiveProfile.avatar || userProfile.avatar,
      text: safeText,
      timeAgo: 'Just now',
      likes: 0,
    };

    const applyReply = (p: PostItem): PostItem => ({
      ...p,
      comments: (p.comments || []).map((c) =>
        c.id === parentCommentId
          ? { ...c, replies: [...(c.replies || []), reply] }
          : c
      ),
    });

    setPosts((prev) => {
      if (prev.some((p) => p.id === postId)) {
        return prev.map((p) => (p.id === postId ? applyReply(p) : p));
      }
      const showcase = SHOWCASE_VIDEOS.find((sv) => sv.id === postId);
      return showcase ? [...prev, applyReply(showcase)] : prev;
    });
  };

  const handleLikeComment = (postId: string, commentId: string) => {
    const applyLike = (c: PostComment): PostComment => {
      if (c.id !== commentId) {
        return c.replies
          ? { ...c, replies: c.replies.map(applyLike) }
          : c;
      }
      const nextLiked = !c.isLiked;
      return {
        ...c,
        isLiked: nextLiked,
        likes: Math.max(0, (c.likes || 0) + (nextLiked ? 1 : -1)),
      };
    };

    setPosts((prev) => {
      if (prev.some((p) => p.id === postId)) {
        return prev.map((p) =>
          p.id === postId ? { ...p, comments: (p.comments || []).map(applyLike) } : p
        );
      }
      const showcase = SHOWCASE_VIDEOS.find((sv) => sv.id === postId);
      return showcase
        ? [...prev, { ...showcase, comments: (showcase.comments || []).map(applyLike) }]
        : prev;
    });
  };

  const handleDeleteComment = (postId: string, commentId: string) => {
    const removeComment = (list: PostComment[]): PostComment[] =>
      list
        .filter((c) => c.id !== commentId)
        .map((c) => (c.replies ? { ...c, replies: removeComment(c.replies) } : c));

    setPosts((prev) => {
      if (prev.some((p) => p.id === postId)) {
        return prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments: removeComment(p.comments || []),
                commentsCount: Math.max(0, (p.commentsCount ?? p.comments?.length ?? 1) - 1),
              }
            : p
        );
      }
      const showcase = SHOWCASE_VIDEOS.find((sv) => sv.id === postId);
      return showcase
        ? [
            ...prev,
            {
              ...showcase,
              comments: removeComment(showcase.comments || []),
              commentsCount: Math.max(
                0,
                (showcase.commentsCount ?? showcase.comments?.length ?? 1) - 1
              ),
            },
          ]
        : prev;
    });
  };

  const handleUpdatePost = React.useCallback((postId: string, patch: Partial<PostItem>) => {
    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...patch } : p)));
    if (patch.status && patch.status !== 'draft') {
      moderateRealtimePost(postId, patch.status, patch.moderationReason || '');
    }
    void updateServerPublicPost(postId, patch);
  }, []);

  const handleSharePost = (postId: string) => {
    setPosts((prev) => {
      if (prev.some((p) => p.id === postId)) {
        return prev.map((p) =>
          p.id === postId ? { ...p, sharesCount: (p.sharesCount || 0) + 1 } : p
        );
      }
      const showcase = SHOWCASE_VIDEOS.find((sv) => sv.id === postId);
      return showcase
        ? [...prev, { ...showcase, sharesCount: (showcase.sharesCount || 0) + 1 }]
        : prev;
    });
    logUserActivity(userProfile.id, 'Share', `পোস্ট শেয়ার করেছেন`);
  };

  // Handle sending 20 Peace Gifts (Host gets 60% Beans, App gets 40%)
  const handleSendPeaceGiftAmount = (
    amount: number,
    isHostRecipient: boolean,
    postId?: string,
    message?: string
  ) => {
    const currentCoins = userProfile.goldenCoins ?? 0;
    if (currentCoins < amount) {
      return false;
    }

    const { hostBeans } = calculateGiftSplit(amount);
    const nextCoins = Math.max(0, currentCoins - amount);
    const nextBeans = (userProfile.beansBalance ?? userProfile.earnedCoins ?? 0) + (isHostRecipient ? hostBeans : 0);

    setUserProfile((prev) => ({
      ...prev,
      goldenCoins: nextCoins,
      beansBalance: nextBeans,
      earnedCoins: nextBeans,
    }));
    void saveUserWalletAndNidToFirestore({
      goldenCoins: nextCoins,
      beansBalance: nextBeans,
      earnedCoins: nextBeans,
    });

    if (postId) {
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id === postId) {
            return {
              ...p,
              goldenGiftsCount: (p.goldenGiftsCount || 0) + 1,
              goldenGiftsAmount: (p.goldenGiftsAmount || 0) + amount,
            };
          }
          return p;
        })
      );
    }

    const giftNotif: NotificationItem = {
      id: `notif-gift-${Date.now()}`,
      type: 'general',
      avatar: userProfile.avatar,
      title: `${userProfile.name} sent ${amount.toLocaleString()} Coins Peace Gift!`,
      subtitle: message || `Host received ${hostBeans.toLocaleString()} Beans (60%)`,
      timeAgo: 'Just now',
      isUnread: true,
      badgeType: 'heart',
      postId,
    };
    setNotifications((prev) => [giftNotif, ...prev]);

    return true;
  };

  // Handle sending golden gift coins (legacy wrapper)
  const handleSendGoldenGift = (postId: string, amount: number, message?: string) => {
    const targetPost = posts.find((p) => p.id === postId);
    const isSelf = Boolean(
      targetPost && (targetPost.author.name === userProfile.name || targetPost.authorId === userProfile.id)
    );
    return handleSendPeaceGiftAmount(amount, isSelf, postId, message);
  };

  // Handle adding coins (Buy Coins)
  const handleAddGoldenCoins = (amount: number) => {
    const nextCoins = (userProfile.goldenCoins ?? 0) + amount;
    setUserProfile((prev) => ({
      ...prev,
      goldenCoins: nextCoins,
    }));
    void saveUserWalletAndNidToFirestore({ goldenCoins: nextCoins });
  };

  // Handle activating Peaceverse24 Premium membership
  const handleActivatePremium = (
    planId: PremiumPlanId,
    durationDays: number,
    bonusCoins = 0
  ) => {
    const now = Date.now();
    const existingEnd = userProfile.premiumExpiresAt
      ? Date.parse(userProfile.premiumExpiresAt)
      : 0;
    const baseTime = Number.isFinite(existingEnd) && existingEnd > now ? existingEnd : now;
    const nextExpiresAt = new Date(baseTime + durationDays * 24 * 60 * 60 * 1000).toISOString();
    const nextStartedAt = userProfile.premiumStartedAt || new Date(now).toISOString();
    const cleanBonus = Math.max(0, bonusCoins);
    const nextCoins = (userProfile.goldenCoins ?? 0) + cleanBonus;

    setUserProfile((prev) => ({
      ...prev,
      isPremium: true,
      premiumPlan: planId,
      premiumStartedAt: nextStartedAt,
      premiumExpiresAt: nextExpiresAt,
      ...(cleanBonus > 0 ? { goldenCoins: nextCoins } : {}),
    }));

    void saveUserWalletAndNidToFirestore({
      isPremium: true,
      premiumPlan: planId,
      premiumStartedAt: nextStartedAt,
      premiumExpiresAt: nextExpiresAt,
      ...(cleanBonus > 0 ? { goldenCoins: nextCoins } : {}),
    });
  };

  const isPremiumUser = useMemo(() => {
    return Boolean(
      effectiveProfile.isPremium &&
        (!effectiveProfile.premiumExpiresAt ||
          Date.parse(effectiveProfile.premiumExpiresAt) > Date.now())
    );
  }, [effectiveProfile.isPremium, effectiveProfile.premiumExpiresAt]);

  // Initialize AdSense / Monetag / AdMob scripts globally & verify gateway redirects (aamarPay / Paddle)
  useEffect(() => {
    void fetch('/api/boosts/active', { cache: 'no-store' })
      .then((r) => r.json().catch(() => null))
      .then((res: any) => {
        if (res?.ok && Array.isArray(res.campaigns)) {
          setActiveBoostCampaigns(res.campaigns);
        }
      })
      .catch(() => {});

    void fetchMonetizationConfig().then((cfg) => {
      injectWebMonetizationScripts(cfg, isPremiumUser);
    });
  }, [isPremiumUser]);

  const refreshActiveBoostCampaigns = React.useCallback(async () => {
    try {
      const res = await fetch('/api/boosts/active', { cache: 'no-store' });
      const data: any = await res.json().catch(() => null);
      if (data?.ok && Array.isArray(data.campaigns)) {
        setActiveBoostCampaigns(data.campaigns);
      }
    } catch {}
  }, []);

  const openBoostModal = React.useCallback(
    (
      post?: PostItem | null,
      fromUpload = false,
      mode?: 'upload' | 'existing' | 'channel'
    ) => {
      setBoostTargetPost(post || null);
      setBoostTriggeredFromUpload(fromUpload);
      setBoostInitialMode(mode);
      setShowBoostModal(true);
    },
    []
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payStatus = params.get('payment_status');
    const tranId = params.get('tran_id');
    if (!payStatus) return;

    const cleanUrl = () => {
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete('payment_status');
        nextUrl.searchParams.delete('gateway');
        nextUrl.searchParams.delete('tran_id');
        nextUrl.searchParams.delete('reason');
        window.history.replaceState({}, document.title, nextUrl.pathname + nextUrl.search + nextUrl.hash);
      } catch {}
    };

    if (payStatus === 'success' && tranId) {
      fetch(`/api/payments/verify?tran_id=${encodeURIComponent(tranId)}`, { cache: 'no-store' })
        .then((r) => r.json().catch(() => null))
        .then((data: any) => {
          if (data?.ok && data?.paid) {
            if (data.kind === 'boost' && data.boostCampaign) {
              void refreshActiveBoostCampaigns();
              setAccountReactivatedToast(
                `পোস্ট বুস্ট সফলভাবে চালু হয়েছে! (${data.formattedAmount || ''})`
              );
            } else if (data.kind === 'premium' && data.premiumPlanId) {
              if (data.newlyClaimed) {
                handleActivatePremium(
                  data.premiumPlanId,
                  Number(data.premiumDays || 30),
                  Number(data.coinsToCredit || 0)
                );
              }
              setAccountReactivatedToast('Peaceverse24 Premium সক্রিয় হয়েছে!');
            } else {
              if (data.newlyClaimed && data.coinsToCredit > 0) {
                handleAddGoldenCoins(Number(data.coinsToCredit));
              }
              setAccountReactivatedToast(
                `পেমেন্ট সফল! +${Number(data.totalPackageCoins || 0).toLocaleString()} Peace Coins যোগ হয়েছে।`
              );
            }
            window.setTimeout(() => setAccountReactivatedToast(null), 5000);
          }
        })
        .catch(() => {})
        .finally(cleanUrl);
    } else {
      if (payStatus === 'cancelled') {
        setAccountReactivatedToast('পেমেন্ট বাতিল করা হয়েছে।');
      } else if (payStatus === 'failed') {
        setAccountReactivatedToast('পেমেন্ট সম্পন্ন হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
      window.setTimeout(() => setAccountReactivatedToast(null), 4000);
      cleanUrl();
    }
  }, []);

  // Handle requesting cashout / Beans withdrawal (bKash / Nagad / Visa / Mastercard)
  const handleRequestCashout = (reqData: Omit<GoldenCashoutRequest, 'id' | 'status'>) => {
    const newReq: GoldenCashoutRequest = {
      ...reqData,
      id: `cashout-${Date.now()}`,
      status: 'pending',
    };

    const currentBeans = userProfile.beansBalance ?? userProfile.earnedCoins ?? 0;
    const nextBeans = Math.max(0, currentBeans - reqData.coinsAmount);
    setUserProfile((prev) => ({
      ...prev,
      beansBalance: nextBeans,
      earnedCoins: nextBeans,
    }));
    void saveUserWalletAndNidToFirestore({
      beansBalance: nextBeans,
      earnedCoins: nextBeans,
    });

    const updated = [newReq, ...cashoutRequests];
    persistCashouts(updated);
    return true;
  };

  // Admin handles cashout approval & rejection
  const handleApproveGoldenCashout = (id: string) => {
    const updated = cashoutRequests.map((r) =>
      r.id === id ? { ...r, status: 'approved' as const, processedAt: new Date().toISOString() } : r
    );
    persistCashouts(updated);
  };

  const handleRejectGoldenCashout = (id: string) => {
    const target = cashoutRequests.find((r) => r.id === id);
    if (target && target.status === 'pending') {
      setUserProfile((prev) => ({
        ...prev,
        earnedCoins: (prev.earnedCoins ?? 0) + target.coinsAmount,
      }));
    }
    const updated = cashoutRequests.map((r) =>
      r.id === id ? { ...r, status: 'rejected' as const, processedAt: new Date().toISOString() } : r
    );
    persistCashouts(updated);
  };

  // Handle real-time typing status
  const handleTypingChange = (postId: string, isTyping: boolean) => {
    setRealtimeTypingStatus(postId, userProfile.name, userProfile.name, isTyping);
  };

  // Handle post moderation (block, reject, approve)
  const handleModeratePost = (
    postId: string,
    status: 'approved' | 'blocked' | 'rejected',
    reason: string
  ) => {
    const post = posts.find((p) => p.id === postId);
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              status,
              moderationReason: reason,
              appealStatus: status === 'approved' ? 'resolved' : p.appealStatus,
            }
          : p
      )
    );
    moderateRealtimePost(postId, status, reason, post?.author.name);
  };

  const addLocalBroadcastNotification = React.useCallback((item: NotificationItem) => {
    setNotifications((prev) => (prev.some((n) => n.id === item.id) ? prev : [item, ...prev]));
  }, []);

  const handleOpenNotification = React.useCallback(
    (notif: NotificationItem) => {
      // Mark read locally & in Firestore
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isUnread: false, read: true } : n))
      );
      markNotificationAsRead(notif.id);

      if (notif.postId) {
        setPendingOpenPostId(notif.postId);
        return;
      }

      if (notif.link?.includes('tab=marketplace')) {
        navigateToTab('marketplace');
        return;
      }
      if (notif.link?.includes('tab=pages')) {
        navigateToTab('pages');
        return;
      }
      if (notif.link?.includes('tab=reels')) {
        navigateToTab('reels');
        return;
      }

      navigateToTab('home');
    },
    []
  );

  // Handle new post created (enforces DOMPurify sanitization + Firestore/Supabase save)
  const handlePostCreated = async (newPost: PostItem) => {
    const nowMillis = newPost.createdAtMillis || Date.now();
    const resolvedAuthorName =
      newPost.author?.name || effectiveProfile.channelName || effectiveProfile.name || 'Creator';
    const resolvedAuthorAvatar =
      newPost.author?.avatar || effectiveProfile.channelAvatar || effectiveProfile.avatar || '/icon-192.png';
    const sanitizedPost: PostItem = {
      ...newPost,
      authorId: firebaseUser?.uid || effectiveProfile.id || newPost.authorId || userProfile.id,
      author: {
        ...newPost.author,
        name: resolvedAuthorName,
        avatar: resolvedAuthorAvatar,
        verified: Boolean(newPost.author?.verified ?? effectiveProfile.verified),
      },
      createdAtMillis: nowMillis,
      isFreshUpload: true,
      contentBangla: sanitizeInput(newPost.contentBangla || '', POST_MAX_LENGTH),
      translation: newPost.translation ? sanitizeInput(newPost.translation, POST_MAX_LENGTH) : newPost.translation,
    };

    // Close modal & immediately show charging ring if not a Draft
    setShowCreatePost(false);
    setInitialPostPhotos([]);
    if (sanitizedPost.status !== 'draft') {
      navigateToTab('home');
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {}
      setPendingUploadPost({ post: sanitizedPost, progress: 14 });
    } else {
      setPosts((prev) => [sanitizedPost, ...prev.filter((p) => p.id !== sanitizedPost.id)]);
    }

    const stageTimer1 = window.setTimeout(() => {
      setPendingUploadPost((cur) => (cur?.post.id === sanitizedPost.id ? { ...cur, progress: 42 } : cur));
    }, 260);
    const stageTimer2 = window.setTimeout(() => {
      setPendingUploadPost((cur) => (cur?.post.id === sanitizedPost.id ? { ...cur, progress: 74 } : cur));
    }, 620);
    const stageTimer3 = window.setTimeout(() => {
      setPendingUploadPost((cur) => (cur?.post.id === sanitizedPost.id ? { ...cur, progress: 92 } : cur));
    }, 960);

    try {
      const dbWrites = Promise.allSettled([
        publishServerPublicPost(sanitizedPost),
        insertSupabasePost(sanitizedPost, firebaseUser?.uid || userProfile.id),
        ...(sanitizedPost.mediaType === 'video'
          ? [saveSupabaseVideoAndNotify(sanitizedPost, firebaseUser?.uid || userProfile.id)]
          : []),
        createRealtimePost(sanitizedPost),
        firebaseUser
          ? firebaseUser
              .getIdToken()
              .then((tok) => indexPostInMeilisearch(sanitizedPost, tok))
              .catch(() => false)
          : Promise.resolve(false),
      ]);
      const dbMaxWait = new Promise<void>((resolve) => window.setTimeout(resolve, 10000));
      const minVisualDelay = new Promise<void>((resolve) => window.setTimeout(resolve, 1250));

      await Promise.all([minVisualDelay, Promise.race([dbWrites, dbMaxWait])]);
    } catch (err) {
      console.warn('Upload background sync warning:', err);
    } finally {
      window.clearTimeout(stageTimer1);
      window.clearTimeout(stageTimer2);
      window.clearTimeout(stageTimer3);

      setPendingUploadPost((cur) => (cur?.post.id === sanitizedPost.id ? { ...cur, progress: 100 } : cur));
      await new Promise<void>((resolve) => window.setTimeout(resolve, 200));

      setPendingUploadPost((cur) => (cur?.post.id === sanitizedPost.id ? null : cur));
      setFreshNowTick(Date.now());
      setPosts((prev) => [sanitizedPost, ...prev.filter((p) => p.id !== sanitizedPost.id)]);
    }

    logUserActivity(
      userProfile.id,
      'Post',
      `নতুন পোস্ট শেয়ার করেছেন${sanitizedPost.contentBangla ? `: "${sanitizedPost.contentBangla.slice(0, 50)}"` : ''}`
    );

    const prefs = loadPeaceSettings();
    if (
      prefs.creatorNotifyFollowersOnPost !== false &&
      sanitizedPost.status !== 'draft' &&
      (newPost.privacy || 'public') === 'public'
    ) {
      const contentType =
        newPost.mediaType === 'video' ? 'video' : newPost.mediaType === 'image' ? 'photo' : 'post';
      const creatorName = newPost.author?.name || 'PeaceVerse24';
      const mediaFallback =
        contentType === 'video'
          ? `${creatorName} নতুন ভিডিও পোস্ট করেছেন`
          : contentType === 'photo'
          ? `${creatorName} নতুন ছবি পোস্ট করেছেন`
          : `${creatorName} নতুন পোস্ট শেয়ার করেছেন`;
      broadcastCreatorNotification({
        creatorId: newPost.authorId || effectiveProfile.id || creatorName,
        creatorName,
        creatorAvatar: newPost.author?.avatar || effectiveProfile.avatar,
        contentType,
        title: 'নতুন পোস্ট আসছে, দেখে আসুন',
        body: newPost.contentBangla?.trim().slice(0, 95) || mediaFallback,
        thumbnail: newPost.mediaUrl,
        postId: newPost.id,
        link: `/?postId=${encodeURIComponent(newPost.id)}`,
        broadcastToAll: true,
        onLocalNotify: addLocalBroadcastNotification,
      });
    }
  };

  // Handle new story created
  const handleStoryCreated = (newStory: StoryItem) => {
    setStories((prev) => [newStory, ...prev]);
    setShowCreateStory(false);
    navigateToTab('home');
  };

  // Handle new reel created (triggers Creator Broadcast /api/notify-all when enabled)
  const handleReelCreated = async (newReel: PostItem) => {
    const resolvedOwnerUid = firebaseUser?.uid || userProfile.id;
    const taggedReel: PostItem = {
      ...newReel,
      authorId: resolvedOwnerUid || newReel.authorId,
      createdAtMillis: newReel.createdAtMillis || Date.now(),
    };
    setPosts((prev) => [taggedReel, ...prev.filter((p) => p.id !== taggedReel.id)]);
    setShowCreateReel(false);
    navigateToTab('reels');
    logUserActivity(userProfile.id, 'Reel', 'নতুন ভিডিও রিল আপলোড করেছেন');

    try {
      await Promise.allSettled([
        publishServerPublicPost(taggedReel),
        insertSupabasePost(taggedReel, resolvedOwnerUid),
        ...(taggedReel.mediaType === 'video'
          ? [saveSupabaseVideoAndNotify(taggedReel, resolvedOwnerUid)]
          : []),
        createRealtimePost(taggedReel),
        firebaseUser
          ? firebaseUser
              .getIdToken()
              .then((tok) => indexPostInMeilisearch(taggedReel, tok))
              .catch(() => false)
          : Promise.resolve(false),
      ]);
    } catch (err) {
      console.warn('Reel persistence sync notice:', err);
    }

    const prefs = loadPeaceSettings();
    if (prefs.creatorNotifyFollowersOnPost !== false) {
      const creatorName = taggedReel.author?.name || 'PeaceVerse24';
      broadcastCreatorNotification({
        creatorId: taggedReel.authorId || effectiveProfile.id || creatorName,
        creatorName,
        creatorAvatar: taggedReel.author?.avatar || effectiveProfile.avatar,
        contentType: 'video',
        title: 'নতুন পোস্ট আসছে, দেখে আসুন',
        body:
          taggedReel.contentBangla?.trim().slice(0, 95) ||
          `${creatorName} নতুন শর্ট ভিডিও পোস্ট করেছেন`,
        thumbnail: taggedReel.mediaUrl,
        postId: taggedReel.id,
        link: `/?postId=${encodeURIComponent(taggedReel.id)}`,
        broadcastToAll: true,
        onLocalNotify: addLocalBroadcastNotification,
      });
    }
  };

  // Handle new live created
  const handleLiveCreated = (newLive: PostItem) => {
    const taggedLive: PostItem = {
      ...newLive,
      authorId: firebaseUser?.uid || newLive.authorId || userProfile.id,
      createdAtMillis: newLive.createdAtMillis || Date.now(),
    };
    setPosts((prev) => [taggedLive, ...prev]);
    setShowLive(false);
    navigateToTab('home');
  };

  // Handle edit post
  const handleEditPost = (postId: string, newContent: string, newArabic?: string, newTranslation?: string) => {
    const safeContent = sanitizeInput(newContent);
    const safeTranslation = newTranslation !== undefined ? sanitizeInput(newTranslation) : undefined;
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          return {
            ...p,
            contentBangla: safeContent,
            arabicVerse: newArabic !== undefined ? newArabic : p.arabicVerse,
            translation: safeTranslation !== undefined ? safeTranslation : p.translation,
          };
        }
        return p;
      })
    );
  };

  // Handle delete post with Realtime Firestore sync
  const handleDeletePost = (postId: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    setDeletedVideoIds((prev) => (prev.includes(postId) ? prev : [...prev, postId]));
    deleteRealtimePost(postId);
    void deleteServerPublicPost(postId);
  };

  // Confirm delete video + invoke Supabase Edge Function 'delete-video'
  const handleConfirmDeleteVideo = async () => {
    const target = deleteConfirmTarget;
    if (!target || deleteVideoBusy) return;
    setDeleteVideoBusy(true);
    try {
      await deleteSupabaseVideoAndEdgeFunction(target.id, target.mediaUrl);
      handleDeletePost(target.id);
      if (watchingVideoPost?.id === target.id) {
        setWatchingVideoPost(null);
      }
      if (activeReelPostId === target.id) {
        setActiveReelPostId(null);
      }
      setDeleteConfirmTarget(null);
      setDeleteVideoToast('ভিডিও ডিলিট হয়ে গেছে');
      window.setTimeout(() => setDeleteVideoToast(null), 4000);
    } finally {
      setDeleteVideoBusy(false);
    }
  };

  // Handle friend confirmation in notifications & Friends view
  const handleConfirmRequest = (notifOrFollowId: string) => {
    const matchedNotif = notifications.find((n) => n.id === notifOrFollowId);
    setNotifications((prev) =>
      prev.map((n) => (n.id === notifOrFollowId ? { ...n, isUnread: false, read: true } : n))
    );

    if (matchedNotif && firebaseUser?.uid) {
      const senderIdFromReq = matchedNotif.requestData?.id?.includes('_')
        ? matchedNotif.requestData.id.split('_')[0]
        : '';
      const senderId = String(matchedNotif.from || senderIdFromReq || '').trim();
      const senderName = String(
        matchedNotif.requestData?.name ||
          (matchedNotif.title.includes(' sent you')
            ? matchedNotif.title.split(' sent you')[0]
            : 'Friend')
      ).trim();
      const senderAvatar = String(
        matchedNotif.requestData?.avatar || matchedNotif.avatar || ''
      ).trim();

      if (senderId) {
        addLocalFriend({ id: senderId, name: senderName, avatar: senderAvatar });
        void acceptFriendRequestInFirestore(
          {
            id: firebaseUser.uid,
            name: effectiveProfile.name,
            avatar: effectiveProfile.avatar,
          },
          {
            id: senderId,
            name: senderName,
            avatar: senderAvatar,
          },
          matchedNotif.requestData?.id,
          matchedNotif.id
        );
      }
    }

    setUserProfile((prev: UserProfile) => ({ ...prev, friendsCount: prev.friendsCount + 1 }));
  };

  // Handle friend delete in notifications & Friends view
  const handleDeleteRequest = (notifOrFollowId: string) => {
    const matchedNotif = notifications.find((n) => n.id === notifOrFollowId);
    setNotifications((prev) => prev.filter((n) => n.id !== notifOrFollowId));

    if (matchedNotif && firebaseUser?.uid) {
      const senderIdFromReq = matchedNotif.requestData?.id?.includes('_')
        ? matchedNotif.requestData.id.split('_')[0]
        : '';
      const senderId = String(matchedNotif.from || senderIdFromReq || '').trim();
      if (senderId) {
        void declineFriendRequestInFirestore(
          firebaseUser.uid,
          senderId,
          matchedNotif.requestData?.id,
          matchedNotif.id
        );
      }
    }
  };

  const openChatWithUser = React.useCallback(
    (target: { id: string; name: string; avatar: string }) => {
      if (!target?.id) return;
      const fallbackAvatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
        target.name || 'User'
      )}&backgroundColor=1877f2,0ea5e9,3b82f6`;
      const resolvedAvatar = target.avatar || fallbackAvatar;

      let chosen: ChatFriend | null = null;
      setChatFriends((prev) => {
        const existing = prev.find((f) => f.id === target.id);
        if (existing) {
          chosen = { ...existing, name: target.name || existing.name, avatar: resolvedAvatar, unreadCount: 0 };
          return prev.map((f) => (f.id === target.id ? chosen! : f));
        }
        chosen = {
          id: target.id,
          name: target.name || 'Member',
          avatar: resolvedAvatar,
          online: true,
          lastSeen: 'Active now',
          unreadCount: 0,
          messages: [],
        };
        return [chosen, ...prev];
      });

      setActiveChatFriend(
        chosen || {
          id: target.id,
          name: target.name || 'Member',
          avatar: resolvedAvatar,
          online: true,
          lastSeen: 'Active now',
          unreadCount: 0,
          messages: [],
        }
      );
      setShowMessengerModal(true);
    },
    []
  );

  // Handle send message (Real-time Firestore sync, Base64 encrypted)
  const handleSendMessage = (friendId: string, text: string) => {
    if (!firebaseUser) return;
    const encrypted = encryptMessageBase64(text);
    if (!encrypted) return;
    const newMsg = {
      id: `msg-${Date.now()}`,
      sender: 'me' as const,
      text: encrypted,
      time: 'Just now',
    };

    const recipient =
      (activeChatFriend?.id === friendId ? activeChatFriend : null) ||
      chatFriends.find((f) => f.id === friendId);

    setChatFriends((prev) =>
      prev.map((f) => {
        if (f.id === friendId) {
          return { ...f, messages: [...f.messages, newMsg] };
        }
        return f;
      })
    );

    setActiveChatFriend((prev) =>
      prev && prev.id === friendId ? { ...prev, messages: [...prev.messages, newMsg] } : prev
    );

    if (firebaseUser.uid && !friendId.startsWith('chat-')) {
      void sendRealtimeDirectMessage(
        {
          id: firebaseUser.uid,
          name: effectiveProfile.name,
          avatar: effectiveProfile.avatar,
        },
        {
          id: friendId,
          name: recipient?.name || 'Member',
          avatar: recipient?.avatar || '',
        },
        encrypted
      );
    }
  };

  const latestSearchSeqRef = React.useRef(0);

  // Debounced Meilisearch (users + posts) search with automatic Supabase & Firestore fallback
  const runUserSearch = React.useCallback(async (rawQuery: string, forceRefresh = false) => {
    const trimmed = rawQuery.trim();
    const seq = ++latestSearchSeqRef.current;
    if (!trimmed) {
      setUserSearchResults([]);
      setPostSearchResults([]);
      setIsSearchingUsers(false);
      return;
    }

    setIsSearchingUsers(true);
    try {
      const meiliRes = await searchMeilisearchWithSupabaseFallback(trimmed);
      if (latestSearchSeqRef.current !== seq) return;

      let finalUsers = meiliRes.users;
      if (finalUsers.length === 0) {
        finalUsers = await searchUsersFromFirestore(trimmed, forceRefresh);
        if (latestSearchSeqRef.current !== seq) return;
      }

      setUserSearchResults(finalUsers);
      setPostSearchResults(meiliRes.posts);
    } finally {
      if (latestSearchSeqRef.current === seq) {
        setIsSearchingUsers(false);
      }
    }
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      latestSearchSeqRef.current += 1;
      setUserSearchResults([]);
      setPostSearchResults([]);
      setIsSearchingUsers(false);
      return;
    }

    setIsSearchingUsers(true);
    const timer = window.setTimeout(() => {
      void runUserSearch(trimmed, false);
    }, 220);

    return () => window.clearTimeout(timer);
  }, [searchQuery, runUserSearch]);

  const handleUserSearchSubmit = React.useCallback(
    (submittedQuery: string) => {
      if (currentTab !== 'home') {
        navigateToTab('home');
      }
      if (submittedQuery.trim()) {
        void runUserSearch(submittedQuery, true);
      }
    },
    [currentTab, runUserSearch]
  );

  const openPublicChannel = React.useCallback(
    (input: {
      handle?: string;
      id?: string;
      name?: string;
      avatar?: string;
      coverPhoto?: string;
      bio?: string;
      verified?: boolean;
    }) => {
      const resolvedHandle = normalizeChannelHandle(input.handle, input.name);
      const targetPath = `/@${encodeURIComponent(resolvedHandle)}`;
      setSearchQuery('');
      setViewedProfile(null);
      setActiveChannelHandle(resolvedHandle);

      if (input.name || input.id) {
        const channelDisplayName = input.name || `@${resolvedHandle}`;
        setPublicChannelData({
          profile: {
            id: input.id || resolvedHandle,
            name: channelDisplayName,
            channelName: channelDisplayName,
            channelHandle: resolvedHandle,
            username: resolvedHandle,
            avatar: input.avatar || '/icon-192.png',
            channelAvatar: input.avatar || '/icon-192.png',
            coverPhoto: input.coverPhoto || '',
            channelBanner: input.coverPhoto || '',
            bio: input.bio || '',
            friendsCount: 0,
            birthDate: '',
            location: '',
            verified: Boolean(input.verified),
            isCreator: true,
          },
          posts: [],
          subscribersCount: 0,
          loading: true,
          notFound: false,
        });
      }

      pushAppNavigation(targetPath, 'home', targetPath);
      setCurrentPath(targetPath);
      setCurrentTab('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const openSearchedUserProfile = React.useCallback(
    async (targetUser: SearchedUserProfile) => {
      openPublicChannel({
        handle: targetUser.username,
        id: targetUser.id,
        name: targetUser.displayName,
        avatar: targetUser.avatar,
        coverPhoto: targetUser.coverPhoto,
        bio: targetUser.bio,
        verified: targetUser.verified,
      });
    },
    [openPublicChannel]
  );

  const handleToggleFriendRequest = React.useCallback(
    async (targetUser: SearchedUserProfile) => {
      const senderId = firebaseUser?.uid || userProfile.id || '';
      if (!senderId || senderId === targetUser.id) return;

      const currentlySent = Boolean(sentFriendRequests[targetUser.id]);
      if (!currentlySent) {
        const dailyCap = checkDailyFriendRequestLimit(senderId, false);
        if (!dailyCap.allowed) {
          console.warn(dailyCap.message || 'Max 20 friend requests per day reached.');
          return;
        }
      }

      const nextSent = !currentlySent;
      setSentFriendRequests((prev) => ({
        ...prev,
        [targetUser.id]: nextSent,
      }));
      setFriendRequestSentLocally(nextSent, targetUser.id, targetUser.displayName);

      if (currentlySent) {
        await cancelFriendRequestToUser(senderId, targetUser.id);
      } else {
        await sendFriendRequestToUser(
          senderId,
          userProfile.name,
          userProfile.avatar,
          targetUser
        );
      }
    },
    [firebaseUser?.uid, userProfile.id, userProfile.name, userProfile.avatar, sentFriendRequests]
  );

  const [feedSortMode, setFeedSortMode] = useState<'for_you' | 'latest'>('for_you');

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        tickScreenTimeSeconds(15);
      }
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Privacy filtered + Fresh #1 Top Pin (3 mins) + For You / Latest ranked posts for Feed
  const filteredPosts = useMemo(() => {
    const base = posts.filter((p) => {
      if (pendingUploadPost?.post.id === p.id) {
        return false;
      }

      const privacy = p.privacy || (p.isPublic ? 'public' : 'friends');
      const isAuthor = p.author.name === userProfile.name || p.author.name === effectiveProfile.name;

      // Rejected posts are hidden from feed
      if (p.status === 'rejected' && !isAuthor) {
        return false;
      }

      // "Only Me" (private) posts: ONLY author can see in feed!
      if (privacy === 'private' && !isAuthor) {
        return false;
      }

      // Filter by privacy chip
      if (feedPrivacyFilter === 'public' && privacy !== 'public') return false;
      if (feedPrivacyFilter === 'friends' && privacy !== 'friends') return false;
      if (feedPrivacyFilter === 'private' && (privacy !== 'private' || !isAuthor)) return false;

      return true;
    });

    const isFresh = (p: PostItem) =>
      (p.createdAtMillis || 0) > 0 && freshNowTick - (p.createdAtMillis || 0) < FRESH_PIN_WINDOW_MS;

    // Home Feed = Global Feed:
    // 1) Just-uploaded post (< 3 mins) pinned at #1
    // 2) Posts from people I Follow, sorted newest-first
    // 3) All other users' posts, sorted newest-first
    if (feedSortMode === 'latest') {
      return [...base].sort((a, b) => (b.createdAtMillis || 0) - (a.createdAtMillis || 0));
    }

    return [...base].sort((a, b) => {
      const aFresh = isFresh(a);
      const bFresh = isFresh(b);
      if (aFresh && !bFresh) return -1;
      if (!aFresh && bFresh) return 1;
      if (aFresh && bFresh) return (b.createdAtMillis || 0) - (a.createdAtMillis || 0);

      const aFollowed = isTargetFollowedLocally(a.authorId, a.author.name);
      const bFollowed = isTargetFollowedLocally(b.authorId, b.author.name);
      if (aFollowed && !bFollowed) return -1;
      if (!aFollowed && bFollowed) return 1;

      return (b.createdAtMillis || 0) - (a.createdAtMillis || 0);
    });
  }, [
    posts,
    pendingUploadPost?.post.id,
    feedPrivacyFilter,
    feedSortMode,
    userProfile.name,
    effectiveProfile.name,
    freshNowTick,
    FRESH_PIN_WINDOW_MS,
    followsTick,
  ]);

  // Freshly uploaded posts (< 3 minutes old) shown directly below Stories at #1 like Facebook
  const freshTopPosts = useMemo(() => {
    return filteredPosts.filter(
      (p) => (p.createdAtMillis || 0) > 0 && freshNowTick - (p.createdAtMillis || 0) < FRESH_PIN_WINDOW_MS
    );
  }, [filteredPosts, freshNowTick, FRESH_PIN_WINDOW_MS]);

  // Infinite scroll visible posts slice (loads 10 at a time, excluding freshTopPosts already rendered above)
  const visiblePosts = useMemo(() => {
    return filteredPosts.slice(0, visibleCount);
  }, [filteredPosts, visibleCount]);

  const regularVisiblePosts = useMemo(() => {
    if (freshTopPosts.length === 0) return visiblePosts;
    const freshIds = new Set(freshTopPosts.map((p) => p.id));
    return visiblePosts.filter((p) => !freshIds.has(p.id));
  }, [visiblePosts, freshTopPosts]);

  const matchesProfileAuthor = React.useCallback((post: PostItem, profile: UserProfile) => {
    const norm = (s?: string) => (s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
    if (profile.id && post.authorId && post.authorId === profile.id) return true;
    const authorNorm = norm(post.author?.name);
    if (!authorNorm) return false;
    return authorNorm === norm(profile.name) || (Boolean(profile.channelName) && authorNorm === norm(profile.channelName));
  }, []);

  const userPosts = useMemo(() => {
    return posts.filter((p) => matchesProfileAuthor(p, effectiveProfile));
  }, [posts, effectiveProfile, matchesProfileAuthor]);

  const pendingFriendRequestsCount = useMemo(() => {
    if (incomingFriendRequests.length > 0) {
      return incomingFriendRequests.length;
    }
    return notifications.filter((n) => n.type === 'friend_request').length;
  }, [incomingFriendRequests.length, notifications]);

  const unreadNotificationsCount = useMemo(() => {
    return notifications.filter((n) => n.isUnread).length;
  }, [notifications]);

  // Peaceverse24 YouTube Feed (Showcase + Real-time Firestore/Uploaded videos)
  const youtubeFeedPosts = React.useMemo(() => {
    const deletedSet = new Set(deletedVideoIds);
    const map = new Map<string, PostItem>();
    posts.forEach((p) => {
      if (p && p.id && !deletedSet.has(p.id)) map.set(p.id, p);
    });
    SHOWCASE_VIDEOS.forEach((sv) => {
      if (!map.has(sv.id) && !deletedSet.has(sv.id)) {
        map.set(sv.id, sv);
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => (b.createdAtMillis || 0) - (a.createdAtMillis || 0)
    );
  }, [posts, deletedVideoIds]);

  const handleToggleSubscribeCreator = React.useCallback(
    (post: PostItem) => {
      const targetId = post.authorId || post.author.name;
      const trackBoostFollowIfActive = (followed: boolean) => {
        if (followed && activeBoostCampaigns.some((c) => c.postId === post.id)) {
          fetch('/api/boosts/track-engagement', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ postId: post.id, event: 'follow' }),
          }).catch(() => {});
        }
      };
      const syncToServerSubscribers = async (followed: boolean) => {
        const token = firebaseUser ? await firebaseUser.getIdToken().catch(() => null) : null;
        await syncChannelSubscribeOnServer({
          channelId: targetId,
          channelName: post.author.name,
          subscriberId: firebaseUser?.uid || getOrCreateGuestSubscriberId(),
          subscriberName: effectiveProfile.name || 'Peaceverse Viewer',
          subscriberAvatar: effectiveProfile.avatar || '/icon-192.png',
          subscribed: followed,
          idToken: token,
        });
        setFollowsTick((t) => t + 1);
      };
      if (!firebaseUser) {
        const current = isTargetFollowedLocally(targetId, post.author.name);
        const nextFollowed = !current;
        setTargetFollowedLocally(nextFollowed, targetId, post.author.name);
        recordLocalSubscriptionMeta(nextFollowed, targetId, post.author.name, post.author.avatar);
        trackBoostFollowIfActive(nextFollowed);
        setFollowsTick((t) => t + 1);
        void syncToServerSubscribers(nextFollowed);
        return;
      }
      void toggleFollowUser(
        firebaseUser.uid,
        effectiveProfile.name,
        effectiveProfile.avatar,
        targetId,
        post.author.name,
        post.author.avatar
      ).then((followed) => {
        recordLocalSubscriptionMeta(followed, targetId, post.author.name, post.author.avatar);
        trackBoostFollowIfActive(followed);
        setFollowsTick((t) => t + 1);
        void syncToServerSubscribers(followed);
      });
    },
    [firebaseUser, effectiveProfile.name, effectiveProfile.avatar, activeBoostCampaigns]
  );

  const handleOpenSharePostModal = React.useCallback(
    (post: PostItem) => {
      handleSharePost(post.id);
      if (activeBoostCampaigns.some((c) => c.postId === post.id)) {
        fetch('/api/boosts/track-engagement', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ postId: post.id, event: 'share' }),
        }).catch(() => {});
      }
      setShareTarget({
        title: post.contentBangla || 'Peaceverse24 Video',
        text: `${post.author.name}: ${post.contentBangla || 'Watch on Peaceverse24'}`,
        url: `${window.location.origin}/?postId=${encodeURIComponent(post.id)}`,
        kind: post.isShort || post.videoKind === 'reel' ? 'short' : 'video',
      });
    },
    [activeBoostCampaigns]
  );

  const handleToggleBlockCreator = React.useCallback((creatorId: string) => {
    const next = toggleBlockedCreatorId(creatorId);
    setBlockedCreatorIds(next);
    setUserProfile((prev) => ({ ...prev, blockedUserIds: next }));
  }, []);

  const requireAuthOrRun = React.useCallback(
    (fn: () => void) => {
      if (!firebaseUser) {
        setAuthModalInitialShowEmail(false);
        setShowAuthModal(true);
        return;
      }
      fn();
    },
    [firebaseUser]
  );

  const handleContinueWithGoogle = React.useCallback(async () => {
    if (googleLoginBusy) return;
    setGoogleLoginBusy(true);
    try {
      const usr = await loginWithGoogle();
      if (usr) {
        let localHasChannel = false;
        try {
          localHasChannel = localStorage.getItem(`peaceverse_channel_created_${usr.uid}`) === 'true';
        } catch {}
        setAccountReactivatedToast(
          localHasChannel
            ? `স্বাগতম, ${usr.displayName || 'Creator'}!`
            : `আপনার মেইন আইডি (${usr.email || 'Google'}) চালু হয়েছে! চ্যানেলের ধরন ও তথ্য দিন।`
        );
        setTimeout(() => setAccountReactivatedToast(null), 4500);
        if (pendingCreateChannelAfterAuth && !localHasChannel) {
          setPendingCreateChannelAfterAuth(false);
          fetchUserProfileFromFirestore(usr.uid)
            .then((remote) => {
              if (!remote?.isCreator) setShowCreateChannelModal(true);
            })
            .catch(() => setShowCreateChannelModal(true));
        }
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAuthModalInitialShowEmail(true);
        setShowAuthModal(true);
        setAccountReactivatedToast(
          'Google Sign-In পপআপ চালু হয়নি — Email দিয়ে সাথে সাথে আপনার Main ID চালু করুন।'
        );
        setTimeout(() => setAccountReactivatedToast(null), 5000);
      }
    } finally {
      setGoogleLoginBusy(false);
    }
  }, [googleLoginBusy, pendingCreateChannelAfterAuth]);

  // Ensure active creator channel handle is synced in server directory for cross-device /@handle links
  useEffect(() => {
    if (!effectiveProfile.isCreator) return;
    const chName = (effectiveProfile.channelName || effectiveProfile.name || '').trim();
    if (!chName) return;
    void syncChannelToServerDirectory(effectiveProfile);
  }, [
    effectiveProfile.isCreator,
    effectiveProfile.id,
    effectiveProfile.channelName,
    effectiveProfile.name,
    effectiveProfile.channelHandle,
    effectiveProfile.username,
    effectiveProfile.channelAvatar,
    effectiveProfile.avatar,
    effectiveProfile.channelBanner,
  ]);

  // Resolve public channel page whenever /@handle route is active
  useEffect(() => {
    if (!activeChannelHandle) {
      setPublicChannelData({
        profile: null,
        posts: [],
        subscribersCount: 0,
        loading: false,
        notFound: false,
      });
      return;
    }

    let cancelled = false;
    const cleanTarget = normalizeChannelHandle(activeChannelHandle);
    const selfHandle = effectiveProfile.isCreator
      ? normalizeChannelHandle(
          effectiveProfile.channelHandle || effectiveProfile.username,
          effectiveProfile.channelName || effectiveProfile.name
        )
      : '';
    const isSelfMatch = Boolean(
      effectiveProfile.isCreator &&
        (selfHandle === cleanTarget || (effectiveProfile.id || '').toLowerCase() === cleanTarget)
    );

    const findLocalPostsForChannel = (prof: UserProfile | null, handleSlug: string): PostItem[] => {
      const targetNames = new Set(
        [prof?.channelName, prof?.name].filter(Boolean).map((s) => String(s).trim().toLowerCase())
      );
      return youtubeFeedPosts.filter((p) => {
        if (prof?.id && p.authorId && p.authorId === prof.id) return true;
        const aName = String(p.author?.name || '').trim();
        if (aName && targetNames.has(aName.toLowerCase())) return true;
        const aSlug = normalizeChannelHandle('', aName);
        if (handleSlug && aSlug === handleSlug) return true;
        return false;
      });
    };

    const initialProf = isSelfMatch ? effectiveProfile : null;
    const initialLocalPosts = findLocalPostsForChannel(initialProf, cleanTarget);
    const derivedFallbackProfile: UserProfile | null =
      initialProf ||
      (initialLocalPosts.length > 0
        ? {
            id: initialLocalPosts[0].authorId || `author-${initialLocalPosts[0].author.name}`,
            name: initialLocalPosts[0].author.name,
            channelName: initialLocalPosts[0].author.name,
            channelHandle: cleanTarget,
            username: cleanTarget,
            avatar: initialLocalPosts[0].author.avatar || '/icon-192.png',
            channelAvatar: initialLocalPosts[0].author.avatar || '/icon-192.png',
            coverPhoto: '',
            channelBanner: '',
            friendsCount: 0,
            birthDate: '',
            location: '',
            verified: Boolean(initialLocalPosts[0].author.verified),
            isCreator: true,
          }
        : null);

    setPublicChannelData((prev) => ({
      profile: derivedFallbackProfile || prev.profile,
      posts: initialLocalPosts.length > 0 ? initialLocalPosts : prev.posts,
      subscribersCount: prev.subscribersCount,
      loading: !derivedFallbackProfile,
      notFound: false,
    }));

    fetchPublicChannelByHandle(cleanTarget)
      .then((res) => {
        if (cancelled) return;
        const resolvedProfile = res?.profile || derivedFallbackProfile;
        if (!resolvedProfile) {
          setPublicChannelData({
            profile: null,
            posts: [],
            subscribersCount: 0,
            loading: false,
            notFound: true,
          });
          return;
        }
        const mergedMap = new Map<string, PostItem>();
        (res?.posts || []).forEach((p) => {
          if (p?.id) mergedMap.set(p.id, p);
        });
        findLocalPostsForChannel(resolvedProfile, cleanTarget).forEach((p) => {
          if (p?.id && !mergedMap.has(p.id)) mergedMap.set(p.id, p);
        });
        const mergedPosts = Array.from(mergedMap.values()).sort(
          (a, b) => (b.createdAtMillis || 0) - (a.createdAtMillis || 0)
        );
        setPublicChannelData({
          profile: resolvedProfile,
          posts: mergedPosts,
          subscribersCount: res?.subscribersCount ?? 0,
          loading: false,
          notFound: false,
        });
      })
      .catch(() => {
        if (cancelled) return;
        if (derivedFallbackProfile) {
          setPublicChannelData({
            profile: derivedFallbackProfile,
            posts: initialLocalPosts,
            subscribersCount: 0,
            loading: false,
            notFound: false,
          });
        } else {
          setPublicChannelData({
            profile: null,
            posts: [],
            subscribersCount: 0,
            loading: false,
            notFound: true,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeChannelHandle, effectiveProfile, youtubeFeedPosts]);

  const handleSaveChannelProfile = React.useCallback(
    async (updated: UserProfile) => {
      const normalizedHandle = normalizeChannelHandle(
        updated.channelHandle || updated.username,
        updated.channelName || updated.name
      );
      const next: UserProfile = {
        ...updated,
        channelHandle: normalizedHandle,
        username: normalizedHandle,
        isCreator: true,
      };
      setUserProfile(next);
      if (firebaseUser?.uid) {
        try {
          localStorage.setItem(`peaceverse_channel_created_${firebaseUser.uid}`, 'true');
        } catch {}
        await updateProfile(firebaseUser, {
          displayName: next.name,
          photoURL: next.avatar,
        }).catch(() => {});
      }
      await Promise.allSettled([
        saveUserProfileToFirestore(next),
        syncChannelToServerDirectory(next),
      ]);
    },
    [firebaseUser]
  );

  const handleDeleteChannel = React.useCallback(async () => {
    const cleared: UserProfile = {
      ...userProfile,
      isCreator: false,
      channelType: undefined,
      channelCategory: '',
      channelName: '',
      channelHandle: '',
      channelAvatar: '',
      channelBanner: '',
      channelPasswordSet: false,
    };
    setUserProfile(cleared);
    if (firebaseUser?.uid) {
      try {
        localStorage.removeItem(`peaceverse_channel_created_${firebaseUser.uid}`);
      } catch {}
    }
    await saveUserProfileToFirestore(cleared);
    setAccountReactivatedToast('আপনার চ্যানেল ডিলিট করা হয়েছে।');
    setTimeout(() => setAccountReactivatedToast(null), 4000);
    navigateToTab('home');
  }, [userProfile, firebaseUser]);

  const openCreateOrUpload = React.useCallback(
    (mode: 'choose' | 'video' | 'short' = 'choose') => {
      if (!userProfile.isCreator) {
        setShowCreateChannelModal(true);
        return;
      }
      setYtUploadMode(mode);
      setShowYtUpload(true);
    },
    [userProfile.isCreator]
  );

  useHistoryBack(Boolean(watchingVideoPost), () => setWatchingVideoPost(null), 'yt-watch');
  useHistoryBack(showYtUpload, () => setShowYtUpload(false), 'yt-upload');
  useHistoryBack(showBoostModal, () => setShowBoostModal(false), 'yt-boost');
  useHistoryBack(Boolean(reportTarget), () => setReportTarget(null), 'yt-report');
  useHistoryBack(Boolean(shareTarget), () => setShareTarget(null), 'yt-share');
  useHistoryBack(Boolean(activeHubPage), () => setActiveHubPage(null), 'peace-hub');

  // Clean logout handler
  const handleLogout = async () => {
    clearSessionStart();
    try {
      await logoutUser();
    } catch (err) {
      console.error('Logout error:', err);
    }
    setPendingDeletionInfo(null);
    setFirebaseUser(null);
    setNotifications([]);
    setIncomingFriendRequests([]);
    setChatFriends([]);
    setSentFriendRequests({});
    setCurrentTab('home');
    setTabHistory(['home']);
    try {
      localStorage.removeItem('qalby_user_profile');
      localStorage.removeItem('peaceverse_registered_name');
      localStorage.removeItem('qalby_switched_page');
      localStorage.removeItem('peaceverse_current_tab_v1');
      localStorage.removeItem('peaceverse_selected_page_id_v1');
      localStorage.removeItem('peaceverse_page_subtab_v1');
      localStorage.removeItem('peace_friends_list');
      localStorage.removeItem('peace_friends_confirmed');
      localStorage.removeItem('peace_friends_deleted');
      localStorage.removeItem('peaceverse_sent_friend_requests_v1');
      localStorage.removeItem('peaceverse_removed_suggestions_v1');
      localStorage.removeItem('qalby_chat_friends');
    } catch {}
    setUserProfile(USER_PROFILE);
    navigateToPath('/');
  };

  // Export My Data JSON download
  const handleExportMyData = () => {
    exportUserDataJson({
      userProfile: {
        ...userProfile,
        email: firebaseUser?.email || userProfile.email,
      },
      myPosts: userPosts,
      notificationsCount: notifications.length,
      cashoutRequests,
    });
    setBackupReminderDismissed(true);
  };

  // 1. Secret /admin Page (100% separate owner login — never mixed with regular user login)
  if (showAdminPortal) {
    return (
      <AdminMasterHub
        onBackToApp={() => {
          goAppBack(() => {
            setShowAdminPortal(false);
            navigateToPath('/');
          });
        }}
        posts={posts}
        goldenCashoutRequests={cashoutRequests}
        onApproveGoldenCashout={handleApproveGoldenCashout}
        onRejectGoldenCashout={handleRejectGoldenCashout}
        onModeratePost={handleModeratePost}
        onBroadcastNotification={addLocalBroadcastNotification}
        userProfile={effectiveProfile}
      />
    );
  }

  if (currentPath === '/blog') {
    return (
      <FbBlogView
        authorName={userProfile.name}
        onBack={() => goAppBack(() => navigateToPath('/'))}
      />
    );
  }

  // Note: Home, Shorts, and Live are 100% public on open (like YouTube) — no login wall.
  void guestBrowseMode;
  void isAuthChecking;

  // 4.5 Facebook-style 30-day Account Deletion Recovery Screen
  if (pendingDeletionInfo) {
    const formattedDate = new Date(pendingDeletionInfo.executeAt).toLocaleDateString('bn-BD', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center p-4 text-[#050505]">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#E4E6EB] shadow-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#050505]">
                আপনার অ্যাকাউন্ট ডিলিট করার জন্য নির্ধারিত রয়েছে
              </h2>
              <p className="text-xs text-[#65676B]">
                Facebook-এর {ACCOUNT_DELETION_GRACE_DAYS} দিনের নিয়ম প্রযোজ্য
              </p>
            </div>
          </div>

          <p className="text-xs text-[#1C1E21] leading-relaxed bg-[#F0F2F5] p-3.5 rounded-2xl">
            আপনার অ্যাকাউন্টটি <strong>{formattedDate}</strong> তারিখে স্থায়ীভাবে মুছে ফেলার জন্য শিডিউল করা আছে। আপনি চাইলে এখনই ডিলিট বাতিল করে আবার ব্যবহার শুরু করতে পারেন, অথবা ডিলিট শিডিউল বহাল রেখে লগ-আউট থাকতে পারেন।
          </p>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={pendingDeletionBusy}
              onClick={async () => {
                setPendingDeletionBusy(true);
                try {
                  await reactivateCurrentUserAccount();
                  setPendingDeletionInfo(null);
                  setAccountReactivatedToast('অ্যাকাউন্ট ডিলিট বাতিল করা হয়েছে! স্বাগতম।');
                  setTimeout(() => setAccountReactivatedToast(null), 5000);
                } finally {
                  setPendingDeletionBusy(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-[#0866FF] hover:bg-[#166FE5] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {pendingDeletionBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>ডিলিট বাতিল করুন এবং অ্যাকাউন্ট চালু রাখুন</span>
            </button>

            <button
              type="button"
              disabled={pendingDeletionBusy}
              onClick={async () => {
                setPendingDeletionBusy(true);
                try {
                  await handleLogout();
                } finally {
                  setPendingDeletionBusy(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              ডিলিট বহাল রাখুন এবং লগ-আউট করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (currentPath === '/qibla') {
    return <GlobalPrayerQiblaView onBack={() => goAppBack(() => navigateToPath('/home'))} />;
  }

  const recordPostView = React.useCallback((postId: string) => {
    if (!postId) return;
    setPosts((prev) => {
      if (prev.some((p) => p.id === postId)) {
        return prev.map((p) =>
          p.id === postId ? { ...p, viewsCount: Math.max(0, p.viewsCount || 0) + 1 } : p
        );
      }
      const showcase = SHOWCASE_VIDEOS.find((sv) => sv.id === postId);
      return showcase
        ? [...prev, { ...showcase, viewsCount: Math.max(0, showcase.viewsCount || 0) + 1 }]
        : prev;
    });
    void incrementServerPostView(postId).then((serverCount) => {
      if (typeof serverCount === 'number') {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, viewsCount: serverCount } : p))
        );
      }
    });
    void incrementRealtimePostView(postId);
  }, []);

  const activeWatchingPost = watchingVideoPost
    ? youtubeFeedPosts.find((p) => p.id === watchingVideoPost.id) || watchingVideoPost
    : null;
  const handleWatchVideoOrShort = React.useCallback(
    (post: PostItem) => {
      if (activeBoostCampaigns.some((c) => c.postId === post.id)) {
        fetch('/api/boosts/track-engagement', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ postId: post.id, event: 'view' }),
        }).catch(() => {});
      }
      if (isShortDurationPost(post)) {
        setWatchingVideoPost(null);
        setActiveReelPostId(post.id);
        navigateToTab('shorts');
      } else {
        recordPostView(post.id);
        setWatchingVideoPost(post);
      }
    },
    [navigateToTab, activeBoostCampaigns, recordPostView]
  );
  // Deep-link directly to target post when user taps an FCM / Web Push notification
  useEffect(() => {
    if (!pendingOpenPostId) return;
    const targetId = pendingOpenPostId;
    const matched =
      posts.find((p) => p.id === targetId) ||
      youtubeFeedPosts.find((p) => p.id === targetId);

    const openMatchedPost = (postObj: PostItem) => {
      setPendingOpenPostId(null);
      try {
        const nextUrl = new URL(window.location.href);
        if (nextUrl.searchParams.has('postId') || nextUrl.searchParams.has('post')) {
          nextUrl.searchParams.delete('postId');
          nextUrl.searchParams.delete('post');
          window.history.replaceState(
            {},
            document.title,
            nextUrl.pathname + nextUrl.search + nextUrl.hash
          );
        }
      } catch {}

      if (isShortDurationPost(postObj)) {
        setWatchingVideoPost(null);
        setActiveReelPostId(postObj.id);
        navigateToTab('shorts');
      } else {
        navigateToTab('home');
        setWatchingVideoPost(postObj);
        window.setTimeout(() => {
          const el = document.getElementById(`post-${postObj.id}`);
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 250);
      }
    };

    if (matched) {
      openMatchedPost(matched);
      return;
    }

    let cancelled = false;
    fetchServerPublicPosts(250)
      .then((srvPosts) => {
        if (cancelled) return;
        const foundRaw = srvPosts.find((p) => p.id === targetId);
        const found = foundRaw ? sanitizeLegacyPostMetrics(foundRaw) : undefined;
        if (found) {
          setPosts((prev) =>
            prev.some((p) => p.id === found.id) ? prev : [found, ...prev]
          );
          openMatchedPost(found);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [pendingOpenPostId, posts, youtubeFeedPosts, navigateToTab]);

  const isShortsTab = currentTab === 'shorts' || currentTab === 'reels';
  const navActiveTab: 'home' | 'shorts' | 'live' | 'profile' =
    currentTab === 'live'
      ? 'live'
      : isShortsTab
      ? 'shorts'
      : currentTab === 'profile'
      ? 'profile'
      : 'home';

  return (
    <div
      className={`min-h-screen w-full overflow-x-clip font-sans selection:bg-[#DC2626] selection:text-white ${
        isShortsTab ? 'bg-black text-white' : 'bg-white text-zinc-950'
      }`}
    >
      {accountReactivatedToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#16A34A] text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-lg">
          {accountReactivatedToast}
        </div>
      )}

      {ninePmParentReportToast && (
        <div className="fixed top-16 right-4 z-50 max-w-xs bg-[#0E5A3D] text-white border border-[#D4AF37] text-xs font-bold px-4 py-3 rounded-xl shadow-xl flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#D4AF37]">
              9 PM Parent Report
            </p>
            <p>{ninePmParentReportToast}</p>
          </div>
          <button
            type="button"
            onClick={() => setNinePmParentReportToast(null)}
            className="text-white/80 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {urlKeyBlockedMsg && (
        <div className="bg-rose-600 text-white text-xs font-bold px-4 py-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{urlKeyBlockedMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setUrlKeyBlockedMsg(null)}
            className="text-white/90 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* 1. YouTube-Style Top Header (hidden during full-screen vertical Peace Shorts) */}
      {!isShortsTab && (
        <YtTopHeader
          userProfile={effectiveProfile}
          isAuthenticated={Boolean(firebaseUser)}
          hasChannel={Boolean(effectiveProfile.isCreator)}
          googleLoginBusy={googleLoginBusy}
          isAppInstalled={isPwaInstalled}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            if (q.trim() && currentTab !== 'home') {
              navigateToTab('home');
            }
          }}
          onSearchSubmit={() => {
            if (currentTab !== 'home') {
              navigateToTab('home');
            }
          }}
          onLogoClick={() => {
            setSearchQuery('');
            navigateToTab('home');
          }}
          onOpenShorts={() => navigateToTab(isShortsTab ? 'home' : 'shorts')}
          isShortsActive={isShortsTab}
          onOpenWallet={() => {
            setWalletInitialTab('buy');
            setShowGoldenWallet(true);
          }}
          onOpenPremium={() => {
            setWalletInitialTab('premium');
            setShowGoldenWallet(true);
          }}
          onOpenProfile={() => {
            setStudioTab('videos');
            navigateToTab('profile');
          }}
          onOpenSettings={() => {
            setStudioTab('settings');
            navigateToTab('profile');
          }}
          onOpenAuth={() => {
            setAuthModalInitialShowEmail(false);
            setShowAuthModal(true);
          }}
          onContinueWithGoogle={() => {
            void handleContinueWithGoogle();
          }}
          onOpenCreateChannel={() => setShowCreateChannelModal(true)}
          onOpenUpload={() => openCreateOrUpload('choose')}
          onInstallApp={() => {
            void installApp(() => setShowInstallModal(true));
          }}
        />
      )}

      {/* One-time First-Open OneSignal Notification Prompt */}
      {showPushOptInBanner && !isShortsTab && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-3 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-full bg-[#0E5A3D] text-[#D4AF37] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-zinc-950">
                {ONESIGNAL_FIRST_PROMPT_MESSAGE}
              </p>
              <p className="text-[11px] text-zinc-600">
                Dhaka Prayer Time (5 min before) • Daily Ayat at 7 AM • New Videos
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={pushOptInBusy}
              onClick={async () => {
                setPushOptInBusy(true);
                try {
                  await requestOneSignalFirstOpenPermission(firebaseUser?.uid);
                  void syncDhakaFiveMinAndAyatToSw();
                  try {
                    localStorage.setItem(ONESIGNAL_PROMPTED_STORAGE_KEY, '1');
                    localStorage.setItem(PUSH_PROMPTED_STORAGE_KEY, '1');
                  } catch {}
                  setShowPushOptInBanner(false);
                } finally {
                  setPushOptInBusy(false);
                }
              }}
              className="min-h-[42px] px-4 rounded-xl bg-[#0E5A3D] hover:bg-[#09432D] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {pushOptInBusy ? 'Enabling...' : 'Allow'}
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.setItem(ONESIGNAL_PROMPTED_STORAGE_KEY, '1');
                  localStorage.setItem(PUSH_PROMPTED_STORAGE_KEY, '1');
                } catch {}
                setShowPushOptInBanner(false);
              }}
              aria-label="Not Now"
              className="min-h-[42px] px-3 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-700 text-xs font-bold flex items-center justify-center cursor-pointer"
            >
              Not Now
            </button>
          </div>
        </div>
      )}

      {/* 2. Main Views */}
      <main className="w-full">
        {/* SHORTS TAB */}
        {isShortsTab ? (
          <YtShortsView
            posts={youtubeFeedPosts}
            initialShortId={activeReelPostId}
            userProfile={effectiveProfile}
            blockedCreatorIds={blockedCreatorIds}
            followsTick={followsTick}
            onBack={() => navigateToTab('home')}
            onOpenUploadShort={() => openCreateOrUpload('short')}
            onToggleSubscribe={handleToggleSubscribeCreator}
            onToggleLike={(postId) => handleToggleReaction(postId, 'like')}
            onToggleSave={handleToggleSave}
            onShare={handleOpenSharePostModal}
            onAddComment={handleAddComment}
            onReplyComment={handleReplyComment}
            onLikeComment={handleLikeComment}
            onDeleteComment={handleDeleteComment}
            onOpenGift={(p) => setSelectedGiftPost(p)}
            onOpenReportBlock={(p) =>
              setReportTarget({
                targetType: 'short',
                targetId: p.id,
                targetTitle: p.contentBangla,
                creatorId: p.authorId || p.author.name,
                creatorName: p.author.name,
              })
            }
            onRecordView={recordPostView}
          />
        ) : currentTab === 'live' ? (
          /* LIVE TAB: Solo, Public, Private, Group & Battle Live Modes (No Subscriber/Like Requirement) */
          <YtPeaceLiveView
            userProfile={effectiveProfile}
            hasChannel={Boolean(effectiveProfile.isCreator)}
            blockedCreatorIds={blockedCreatorIds}
            followsTick={followsTick}
            resetToListTick={liveResetTick}
            requestedFormat={liveRequestedFormat}
            launchModalTick={liveLaunchTick}
            requestedRoomId={liveRequestedRoomId}
            requestedRoomTick={liveRequestedRoomTick}
            onRequireCreateChannel={() => setShowCreateChannelModal(true)}
            onDeductCoinsAndAwardBeans={(coins, isHost) =>
              handleSendPeaceGiftAmount(coins, isHost)
            }
            onOpenWallet={() => {
              setWalletInitialTab('buy');
              setShowGoldenWallet(true);
            }}
            onOpenHostWallet={() => {
              setWalletInitialTab('withdraw');
              setShowGoldenWallet(true);
            }}
            onRequestNidVerification={() => {
              setStudioTab('nid');
              navigateToTab('profile');
            }}
            onOpenReportBlockRoom={(room: PeaceLiveRoom) =>
              setReportTarget({
                targetType: 'live',
                targetId: room.id,
                targetTitle: room.title,
                creatorId: room.hostId,
                creatorName: room.hostName,
              })
            }
            onToggleFollowHost={(hostId, hostName, hostAvatar) => {
              if (firebaseUser) {
                void toggleFollowUser(
                  firebaseUser.uid,
                  effectiveProfile.name,
                  effectiveProfile.avatar,
                  hostId,
                  hostName,
                  hostAvatar
                ).then((followed) => {
                  recordLocalSubscriptionMeta(followed, hostId, hostName, hostAvatar);
                  setFollowsTick((t) => t + 1);
                });
              } else {
                const current = isTargetFollowedLocally(hostId, hostName);
                setTargetFollowedLocally(!current, hostId, hostName);
                recordLocalSubscriptionMeta(!current, hostId, hostName, hostAvatar);
                setFollowsTick((t) => t + 1);
              }
            }}
            onShareRoom={(room) =>
              setShareTarget({
                title: room.title,
                text: `Watch ${room.hostName} Live on Peaceverse24!`,
                url: `${window.location.origin}/?tab=live`,
                kind: 'live',
              })
            }
            onUploadSoloAsVideo={() => openCreateOrUpload('video')}
          />
        ) : currentTab === 'profile' ? (
          /* MY CHANNEL / STUDIO TAB: A-I Channel Hub */
          <YtStudioProfileView
            userProfile={effectiveProfile}
            isAuthenticated={Boolean(firebaseUser)}
            myPosts={userPosts}
            savedPosts={youtubeFeedPosts.filter((p) => p.isSaved)}
            liveRooms={liveRooms}
            initialTab={studioTab}
            blockedCreatorIds={blockedCreatorIds}
            followsTick={followsTick}
            onBack={() => navigateToTab('home')}
            onWatchVideo={handleWatchVideoOrShort}
            onOpenWallet={() => {
              setWalletInitialTab('withdraw');
              setShowGoldenWallet(true);
            }}
            onOpenAuth={() => {
              setPendingCreateChannelAfterAuth(true);
              setAuthModalInitialShowEmail(true);
              setShowAuthModal(true);
            }}
            onContinueWithGoogle={() => {
              setPendingCreateChannelAfterAuth(true);
              void handleContinueWithGoogle();
            }}
            onOpenCreateChannel={() => setShowCreateChannelModal(true)}
            onUpdateChannel={handleSaveChannelProfile}
            onSaveNidVerification={async (nid: NidVerificationData) => {
              setUserProfile((prev) => ({ ...prev, nidVerification: nid }));
              await saveUserWalletAndNidToFirestore({ nidVerification: nid });
            }}
            onUnblockCreator={handleToggleBlockCreator}
            onBlockCreator={handleToggleBlockCreator}
            onOpenLegalTab={(tab) => setLegalModalTab(tab)}
            onDeleteVideo={(p) => setDeleteConfirmTarget(p)}
            onUpdatePost={handleUpdatePost}
            onPostCreated={async (newPost) => {
              await handlePostCreated(newPost);
              if (newPost.status !== 'draft') {
                openBoostModal(newPost, true);
              }
            }}
            onOpenUploadModal={(kind) => openCreateOrUpload(kind)}
            onGoLive={() => navigateToTab('live')}
            onGoLiveWithType={(liveType) => {
              setLiveRequestedFormat(liveType);
              setLiveLaunchTick((t) => t + 1);
              navigateToTab('live');
            }}
            onShareChannel={(prof) => {
              const directUrl = buildChannelShareUrl(prof);
              const handleSlug = normalizeChannelHandle(
                prof.channelHandle || prof.username,
                prof.channelName || prof.name
              );
              setShareTarget({
                title: prof.channelName || prof.name,
                text: `${prof.channelName || prof.name} (@${handleSlug}) চ্যানেলে সাবস্ক্রাইব করুন এবং ভিডিও দেখুন Peaceverse24-এ!`,
                url: directUrl,
                kind: 'channel',
              });
            }}
            onPromoteChannel={() => openBoostModal(null, false, 'channel')}
            onDeleteChannel={handleDeleteChannel}
            onUploadSoloLive={() => openCreateOrUpload('video')}
            isAppInstalled={isPwaInstalled}
            onInstallApp={() => {
              void installApp(() => setShowInstallModal(true));
            }}
            onLogout={handleLogout}
          />
        ) : activeHubPage ? (
          <PeaceHubRouterView
            hubId={activeHubPage}
            currentUserId={firebaseUser?.uid || effectiveProfile.id}
            currentUserName={effectiveProfile.channelName || effectiveProfile.name}
            currentUserAvatar={
              effectiveProfile.isCreator
                ? effectiveProfile.channelAvatar || effectiveProfile.avatar
                : effectiveProfile.avatar
            }
            peaceCoins={effectiveProfile.goldenCoins ?? 0}
            onEarnPeaceCoins={handleAddGoldenCoins}
            onBack={() => setActiveHubPage(null)}
            onShareLink={(title, text) =>
              setShareTarget({
                title,
                text,
                url: window.location.href,
                kind: 'live',
              })
            }
          />
        ) : activeChannelHandle ? (
          /* PUBLIC YOUTUBE-STYLE CHANNEL VIEW FOR DIRECT /@handle SHARE LINKS */
          <YtPublicChannelView
            handle={activeChannelHandle}
            channelProfile={publicChannelData.profile}
            channelPosts={publicChannelData.posts}
            initialSubscribersCount={publicChannelData.subscribersCount}
            isLoading={publicChannelData.loading}
            notFound={publicChannelData.notFound}
            isOwnChannel={Boolean(
              publicChannelData.profile &&
                ((firebaseUser?.uid && publicChannelData.profile.id === firebaseUser.uid) ||
                  (effectiveProfile.id && publicChannelData.profile.id === effectiveProfile.id))
            )}
            isSubscribed={
              publicChannelData.profile
                ? isTargetFollowedLocally(
                    publicChannelData.profile.id,
                    publicChannelData.profile.channelName || publicChannelData.profile.name
                  )
                : false
            }
            followsTick={followsTick}
            onBackHome={() => navigateToTab('home')}
            onManageInStudio={() => {
              setStudioTab('videos');
              navigateToTab('profile');
            }}
            onWatchVideo={handleWatchVideoOrShort}
            onToggleSubscribe={handleToggleSubscribeCreator}
            onShareChannel={(prof) => {
              const directUrl = buildChannelShareUrl(prof);
              const handleSlug = normalizeChannelHandle(
                prof.channelHandle || prof.username,
                prof.channelName || prof.name
              );
              setShareTarget({
                title: prof.channelName || prof.name,
                text: `${prof.channelName || prof.name} (@${handleSlug}) চ্যানেলে সাবস্ক্রাইব করুন এবং ভিডিও দেখুন Peaceverse24-এ!`,
                url: directUrl,
                kind: 'channel',
              });
            }}
          />
        ) : (
          /* HOME TAB: Public YouTube-Style Video Feed + Peace Shorts Shelf + Live Discovery */
          <YtHomeFeed
            posts={youtubeFeedPosts}
            liveRooms={liveRooms}
            isAuthenticated={Boolean(firebaseUser)}
            currentUserId={firebaseUser?.uid || effectiveProfile.id}
            currentUserName={effectiveProfile.name}
            searchQuery={searchQuery}
            searchedUsers={userSearchResults}
            searchedPosts={postSearchResults}
            isSearching={isSearchingUsers}
            blockedCreatorIds={blockedCreatorIds}
            onOpenUserProfile={openSearchedUserProfile}
            onOpenChannel={(post) =>
              openPublicChannel({
                handle:
                  effectiveProfile.isCreator && matchesProfileAuthor(post, effectiveProfile)
                    ? effectiveProfile.channelHandle || effectiveProfile.username
                    : undefined,
                id: post.authorId,
                name: post.author.name,
                avatar: post.author.avatar,
                verified: post.author.verified,
              })
            }
            onClearSearch={() => setSearchQuery('')}
            followsTick={followsTick}
            onToggleSubscribe={handleToggleSubscribeCreator}
            onWatchVideo={handleWatchVideoOrShort}
            onOpenShortsAt={(id) => {
              setActiveReelPostId(id || null);
              navigateToTab('shorts');
            }}
            onOpenLiveRoom={(roomId) => {
              setLiveRequestedRoomId(roomId);
              setLiveRequestedRoomTick((t) => t + 1);
              navigateToTab('live');
            }}
            onToggleLike={(postId) => handleToggleReaction(postId, 'like')}
            onOpenComments={handleWatchVideoOrShort}
            onShare={handleOpenSharePostModal}
            onToggleSave={handleToggleSave}
            onOpenGift={(p) => requireAuthOrRun(() => setSelectedGiftPost(p))}
            onOpenReportBlock={(p) =>
              setReportTarget({
                targetType: p.isShort || p.videoKind === 'reel' ? 'short' : 'video',
                targetId: p.id,
                targetTitle: p.contentBangla,
                creatorId: p.authorId || p.author.name,
                creatorName: p.author.name,
              })
            }
            onDeleteVideo={(p) => setDeleteConfirmTarget(p)}
            onOpenUpload={() => openCreateOrUpload('choose')}
            onOpenLive={() => {
              setLiveResetTick((t) => t + 1);
              navigateToTab('live');
            }}
            isPremium={isPremiumUser}
            onOpenPremium={() => {
              setWalletInitialTab('premium');
              setShowGoldenWallet(true);
            }}
            boostCampaigns={activeBoostCampaigns}
            onOpenBoost={(p) => openBoostModal(p || null, false)}
            onOpenHubPage={(hubId) => {
              setActiveHubPage(hubId);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </main>

      {/* 3. 6-BUTTON Bottom Navigation: Home | Shorts | + Upload | Live | Learn Quran | My Channel */}
      {!isShortsTab && (
        <YtBottomNav
          activeTab={navActiveTab}
          isLearnQuranActive={activeHubPage === 'quran_teacher'}
          liveRoomsCount={liveRooms.length}
          hasChannel={Boolean(effectiveProfile.isCreator)}
          isAuthenticated={Boolean(firebaseUser)}
          userAvatar={
            effectiveProfile.isCreator
              ? effectiveProfile.channelAvatar || effectiveProfile.avatar
              : effectiveProfile.avatar
          }
          userName={
            effectiveProfile.isCreator
              ? effectiveProfile.channelName || effectiveProfile.name
              : effectiveProfile.name
          }
          userEmail={effectiveProfile.email}
          onSelectHome={() => navigateToTab('home')}
          onSelectShorts={() => navigateToTab('shorts')}
          onOpenCreate={() => openCreateOrUpload('choose')}
          onSelectLive={() => {
            setLiveResetTick((t) => t + 1);
            navigateToTab('live');
          }}
          onSelectLearnQuran={() => {
            setActiveChannelHandle(null);
            setCurrentTab('home');
            setActiveHubPage('quran_teacher');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectProfile={() => {
            setStudioTab('videos');
            navigateToTab('profile');
          }}
        />
      )}

      {/* 4. Easy Upload Modal (Video / Photo / Peace Short / 5 Live Modes / No-Channel Boost) */}
      <YtUploadModal
        isOpen={showYtUpload}
        initialMode={ytUploadMode}
        userProfile={effectiveProfile}
        onClose={() => setShowYtUpload(false)}
        onPostCreated={async (newPost) => {
          await handlePostCreated(newPost);
          setShowYtUpload(false);
          if (newPost.status === 'draft') {
            setStudioTab('videos');
            navigateToTab('profile');
          } else if (newPost.isShort || newPost.videoKind === 'reel') {
            setActiveReelPostId(newPost.id);
            navigateToTab('shorts');
            openBoostModal(newPost, true);
          } else {
            navigateToTab('home');
            openBoostModal(newPost, true);
          }
        }}
        onSelectGoLive={(mode) => {
          setShowYtUpload(false);
          setLiveRequestedFormat(mode || 'public');
          setLiveLaunchTick((t) => t + 1);
          navigateToTab('live');
        }}
        onOpenBoost={() => openBoostModal(null, false)}
      />

      {/* 4.5 Create Channel Modal (Also offers instant Boost Without Channel) */}
      <YtCreateChannelModal
        isOpen={showCreateChannelModal}
        userProfile={effectiveProfile}
        onClose={() => setShowCreateChannelModal(false)}
        onBoostWithoutChannel={() => openBoostModal(null, false)}
        onSaveChannel={async (updated) => {
          await handleSaveChannelProfile(updated);
          setStudioTab('videos');
          navigateToTab('profile');
          setAccountReactivatedToast(`Channel "${updated.name}" created! Open Peace studio to manage everything.`);
          setTimeout(() => setAccountReactivatedToast(null), 4000);
        }}
        onSaveAndUpload={async (updated) => {
          await handleSaveChannelProfile(updated);
          setYtUploadMode('choose');
          setShowYtUpload(true);
        }}
      />

      {/* 4.75 Boost Post Modal (Auto-shown after video/photo upload OR opened anytime with/without channel) */}
      <BoostPostModal
        isOpen={showBoostModal}
        initialPost={boostTargetPost}
        initialMode={boostInitialMode}
        triggeredFromUpload={boostTriggeredFromUpload}
        userProfile={effectiveProfile}
        availablePosts={youtubeFeedPosts}
        onClose={() => {
          setShowBoostModal(false);
          setBoostTargetPost(null);
          setBoostTriggeredFromUpload(false);
          setBoostInitialMode(undefined);
        }}
        onBoostActivated={(campaign) => {
          setActiveBoostCampaigns((prev) => [
            campaign,
            ...prev.filter((c) => c.id !== campaign.id),
          ]);
          void refreshActiveBoostCampaigns();
          navigateToTab('home');
        }}
        onCampaignStatusChange={() => {
          void refreshActiveBoostCampaigns();
        }}
      />

      {/* 5. Full YouTube Watch Modal (16:9 Video / Subscribe + Bell / Like / Comment / Save / Share / Gift / Boost / Report + 3m+ Up Next) */}
      <YtVideoWatchModal
        post={activeWatchingPost}
        relatedPosts={youtubeFeedPosts}
        onSelectVideo={handleWatchVideoOrShort}
        onClose={() => setWatchingVideoPost(null)}
        userProfile={effectiveProfile}
        followsTick={followsTick}
        isSubscribed={
          activeWatchingPost
            ? isTargetFollowedLocally(
                activeWatchingPost.authorId || activeWatchingPost.author.name,
                activeWatchingPost.author.name
              )
            : false
        }
        isOwnVideo={
          activeWatchingPost
            ? Boolean(
                (firebaseUser?.uid &&
                  activeWatchingPost.authorId &&
                  activeWatchingPost.authorId === firebaseUser.uid) ||
                  matchesProfileAuthor(activeWatchingPost, effectiveProfile)
              )
            : false
        }
        onToggleSubscribe={handleToggleSubscribeCreator}
        onToggleLike={(postId) => handleToggleReaction(postId, 'like')}
        onToggleSave={handleToggleSave}
        onShare={handleOpenSharePostModal}
        onAddComment={handleAddComment}
        onReplyComment={handleReplyComment}
        onLikeComment={handleLikeComment}
        onDeleteComment={handleDeleteComment}
        onOpenGift={(p) => requireAuthOrRun(() => setSelectedGiftPost(p))}
        onOpenReportBlock={(p) =>
          setReportTarget({
            targetType: p.isShort || p.videoKind === 'reel' ? 'short' : 'video',
            targetId: p.id,
            targetTitle: p.contentBangla,
            creatorId: p.authorId || p.author.name,
            creatorName: p.author.name,
          })
        }
        onDeleteVideo={(p) => setDeleteConfirmTarget(p)}
        onOpenPremium={() => {
          setWalletInitialTab('premium');
          setShowGoldenWallet(true);
        }}
        boostCampaigns={activeBoostCampaigns}
        onOpenBoost={(p) => openBoostModal(p || null, false)}
        onOpenChannel={(post) =>
          openPublicChannel({
            handle:
              effectiveProfile.isCreator && matchesProfileAuthor(post, effectiveProfile)
                ? effectiveProfile.channelHandle || effectiveProfile.username
                : undefined,
            id: post.authorId,
            name: post.author.name,
            avatar: post.author.avatar,
            verified: post.author.verified,
          })
        }
      />

      {/* 5.5 Delete Video Confirmation Dialog */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl border border-zinc-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-red-50 text-[#DC2626] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-zinc-950">
                  আপনি কি ডিলিট করতে চান?
                </h3>
                <p className="text-xs text-zinc-500 truncate mt-0.5">
                  {deleteConfirmTarget.contentBangla || 'Peaceverse24 Video'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={deleteVideoBusy}
                onClick={() => setDeleteConfirmTarget(null)}
                className="flex-1 h-10 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                না, বাতিল করুন
              </button>
              <button
                type="button"
                disabled={deleteVideoBusy}
                onClick={() => void handleConfirmDeleteVideo()}
                className="flex-1 h-10 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deleteVideoBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>হ্যাঁ, ডিলিট করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteVideoToast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[75] bg-[#16A34A] text-white text-xs font-extrabold px-5 py-2.5 rounded-full shadow-xl">
          {deleteVideoToast}
        </div>
      )}

      {/* 6. 20 Peace Gifts Modal (Small, Medium, Big, Monster — 60% Host Beans / 40% App) */}
      <YtGiftModal
        isOpen={Boolean(selectedGiftPost)}
        onClose={() => setSelectedGiftPost(null)}
        recipientName={selectedGiftPost?.author.name || 'Creator'}
        recipientAvatar={selectedGiftPost?.author.avatar}
        contextLabel={selectedGiftPost?.contentBangla}
        userCoins={userProfile.goldenCoins ?? 0}
        onSendGift={(gift: PeaceGift, message?: string) => {
          if (!selectedGiftPost) return false;
          const isSelf =
            selectedGiftPost.authorId === userProfile.id ||
            selectedGiftPost.author.name === userProfile.name;
          const ok = handleSendPeaceGiftAmount(
            gift.coins,
            isSelf,
            selectedGiftPost.id,
            message
          );
          if (ok) {
            recordGiftHistoryEntry({
              senderId: effectiveProfile.id || userProfile.id || 'guest',
              senderName: effectiveProfile.name,
              senderAvatar: effectiveProfile.avatar,
              recipientId: selectedGiftPost.authorId || selectedGiftPost.author.name,
              recipientName: selectedGiftPost.author.name,
              giftId: gift.id,
              giftName: gift.name,
              giftIcon: gift.icon,
              coins: gift.coins,
              beans: calculateGiftSplit(gift.coins).hostBeans,
              contextLabel: selectedGiftPost.contentBangla,
            });
          }
          return ok;
        }}
        onOpenWallet={() => {
          setSelectedGiftPost(null);
          setWalletInitialTab('buy');
          setShowGoldenWallet(true);
        }}
      />

      {/* 7. Geo-Detected Coins, Premium & Beans Wallet Modal (BD: aamarPay, Global: Paddle Local Currencies) */}
      <YtWalletModal
        isOpen={showGoldenWallet}
        onClose={() => setShowGoldenWallet(false)}
        initialTab={walletInitialTab}
        userCoins={userProfile.goldenCoins ?? 0}
        userBeans={userProfile.beansBalance ?? userProfile.earnedCoins ?? 0}
        userName={effectiveProfile.name}
        userId={effectiveProfile.id || userProfile.id || 'guest-user'}
        userEmail={effectiveProfile.email}
        userAvatar={effectiveProfile.avatar}
        isPremium={isPremiumUser}
        premiumPlan={effectiveProfile.premiumPlan}
        premiumExpiresAt={effectiveProfile.premiumExpiresAt}
        onAddCoins={handleAddGoldenCoins}
        onActivatePremium={handleActivatePremium}
        onRequestCashout={handleRequestCashout}
        cashoutRequests={cashoutRequests}
      />

      {/* 8. Report & Block Creator Modal */}
      <YtReportBlockModal
        isOpen={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType={reportTarget?.targetType || 'video'}
        targetId={reportTarget?.targetId || ''}
        targetTitle={reportTarget?.targetTitle}
        creatorId={reportTarget?.creatorId || ''}
        creatorName={reportTarget?.creatorName || ''}
        reporterId={firebaseUser?.uid || userProfile.id || 'guest-user'}
        isBlocked={Boolean(
          reportTarget && blockedCreatorIds.includes(reportTarget.creatorId)
        )}
        onToggleBlockCreator={(cid) => handleToggleBlockCreator(cid)}
      />

      {/* 9. Firebase Auth, Legal Policies, PWA Install & Offline Status */}
      <FirebaseAuthModal
        isOpen={showAuthModal}
        initialShowEmail={authModalInitialShowEmail}
        onClose={() => {
          setShowAuthModal(false);
          setAuthModalInitialShowEmail(false);
          setPendingCreateChannelAfterAuth(false);
        }}
        onSuccess={(usr) => {
          const shouldOpenChannelOptions = pendingCreateChannelAfterAuth;
          setPendingCreateChannelAfterAuth(false);
          setUserProfile((prev) => ({
            ...prev,
            id: usr.uid,
            name: usr.displayName || prev.name,
            email: usr.email || prev.email,
            avatar: usr.photoURL || prev.avatar,
          }));
          if (shouldOpenChannelOptions) {
            let localHasChannel = false;
            try {
              localHasChannel =
                localStorage.getItem(`peaceverse_channel_created_${usr.uid}`) === 'true';
            } catch {}
            if (!localHasChannel) {
              fetchUserProfileFromFirestore(usr.uid)
                .then((remote) => {
                  if (!remote?.isCreator) setShowCreateChannelModal(true);
                })
                .catch(() => setShowCreateChannelModal(true));
            }
          }
        }}
      />

      {legalModalTab && (
        <LegalModal
          initialTab={legalModalTab}
          onClose={() => setLegalModalTab(null)}
        />
      )}

      {!isShortsTab && (
        <PWAInstallBanner onOpenGuide={() => setShowInstallModal(true)} />
      )}

      {showInstallModal && (
        <PWAInstallModal onClose={() => setShowInstallModal(false)} />
      )}

      <YtShareModal target={shareTarget} onClose={() => setShareTarget(null)} />

      <OfflineIndicator />
    </div>
  );
}
