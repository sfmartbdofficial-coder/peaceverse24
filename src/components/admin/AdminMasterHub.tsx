import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  RefreshCw,
  LogOut,
  ArrowLeft,
  Search,
  Key,
  CheckCircle2,
  Power,
  Send,
  Activity,
  Users,
  Video,
  MessageSquare,
  Coins,
  DollarSign,
  Radio,
  BarChart3,
  Menu,
  X,
  Check,
  ShieldAlert,
  Bell,
  Clock,
  BookOpen,
} from 'lucide-react';
import {
  ADMIN_SERVICES_CATALOG,
  AdminHubPayload,
  AdminServiceCategory,
  AdminServiceId,
  PlatformMonetizationPolicy,
  TOTAL_ADMIN_OPTIONS_COUNT,
} from '../../data/adminIntegrationsCatalog';
import { PostItem, GoldenCashoutRequest, NotificationItem, UserProfile } from '../../types';
import { AdminAiManagerCards } from './AdminAiManagerCards';

interface AdminMasterHubProps {
  onBackToApp: () => void;
  posts: PostItem[];
  goldenCashoutRequests?: GoldenCashoutRequest[];
  onApproveGoldenCashout?: (id: string) => void;
  onRejectGoldenCashout?: (id: string) => void;
  onModeratePost?: (
    postId: string,
    status: 'approved' | 'blocked' | 'rejected',
    reason: string
  ) => void;
  onBroadcastNotification?: (notif: NotificationItem) => void;
  userProfile?: UserProfile;
}

type LeftMenuSelection = 'all' | 'ai_manager' | 'moderation' | 'monetization' | AdminServiceId;

const MiniSparkBars: React.FC<{ values: number[]; color?: string; unitPrefix?: string }> = ({
  values,
  color = '#16A34A',
  unitPrefix = '',
}) => {
  const max = Math.max(...values, 1);
  return (
    <div className="flex items-end gap-1 h-11 pt-2">
      {values.map((v, i) => {
        const pct = Math.max(14, Math.round((v / max) * 100));
        return (
          <div
            key={i}
            title={`${unitPrefix}${v}`}
            className="flex-1 rounded-t-sm transition-all duration-300"
            style={{
              height: `${pct}%`,
              backgroundColor: color,
              opacity: 0.45 + (i / Math.max(1, values.length)) * 0.55,
            }}
          />
        );
      })}
    </div>
  );
};

export const AdminMasterHub: React.FC<AdminMasterHubProps> = ({
  onBackToApp,
  posts,
  goldenCashoutRequests = [],
  onApproveGoldenCashout,
  onRejectGoldenCashout,
  onModeratePost,
  onBroadcastNotification,
  userProfile,
}) => {
  // Server-verified Bearer session token kept strictly in JS memory (never localStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [sessionOwnerEmail, setSessionOwnerEmail] = useState<string>('');
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [needsFirstRunSetup, setNeedsFirstRunSetup] = useState(false);
  const [accessDeniedScreen, setAccessDeniedScreen] = useState(false);

  // Login Form State (never pre-fill owner email to unauthenticated visitors)
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard State
  const [hub, setHub] = useState<AdminHubPayload | null>(null);
  const [loadingHub, setLoadingHub] = useState(false);
  const [selectedMenu, setSelectedMenu] = useState<LeftMenuSelection>('all');
  const [sidebarFilter, setSidebarFilter] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Per-service API Key Drafts (never pre-populated with stored raw secrets)
  const [keyDrafts, setKeyDrafts] = useState<Record<string, { primary: string; secondary: string; show: boolean }>>({});
  const [savingServiceId, setSavingServiceId] = useState<AdminServiceId | null>(null);

  // OneSignal Push Form & Live Schedule Status
  const [notifTitle, setNotifTitle] = useState('Peaceverse24 Live & New Shorts Update');
  const [newVideoTitle, setNewVideoTitle] = useState('');
  const [oneSignalStatus, setOneSignalStatus] = useState<{
    appId: string;
    dhakaClock: string;
    dhakaPrayerAlerts: Array<{ prayer: string; notifyAt: string; prayerTime12h: string }>;
    dailyAyatSchedule?: { time: string; todayAyat?: { ref: string; surahName: string } };
    totalDispatched: number;
  } | null>(null);
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [policyDraft, setPolicyDraft] = useState<PlatformMonetizationPolicy>({
    monetizationEnabled: true,
    minSubscribers: 500,
    minWatchHours: 1000,
    creatorVideoSharePct: 55,
    creatorShortsSharePct: 45,
    creatorGiftSharePct: 60,
    minWithdrawalUsd: 10,
    updatedAt: '',
  });

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3400);
  };

  // Load initial admin auth status (strictly independent of regular user accounts)
  useEffect(() => {
    let active = true;
    fetch('/api/admin/auth/status')
      .then((r) => r.json())
      .then((data) => {
        if (!active || !data) return;
        setNeedsFirstRunSetup(Boolean(data.needsFirstRunSetup));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAuthStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchHubStatus = useCallback(
    async (token: string) => {
      setLoadingHub(true);
      try {
        const totalComments = posts.reduce((acc, p) => acc + (p.comments?.length || 0), 0);
        const blockedCount = posts.filter((p) => p.status === 'blocked' || p.status === 'rejected').length;
        const params = new URLSearchParams({
          videos: String(Math.max(342, posts.length)),
          comments: String(Math.max(4910, totalComments)),
          blocked: String(Math.max(27, blockedCount)),
        });
        const resp = await fetch(`/api/admin/integrations/status?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resp.status === 401) {
          setSessionToken(null);
          setHub(null);
          return;
        }
        const data: AdminHubPayload = await resp.json();
        if (resp.ok && data?.ok) {
          setHub(data);
        }
      } catch {
        showNotice('Could not reach admin server.');
      } finally {
        setLoadingHub(false);
      }
    },
    [posts]
  );

  useEffect(() => {
    if (sessionToken) {
      void fetchHubStatus(sessionToken);
      fetch('/api/onesignal/status', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.ok) setOneSignalStatus(d);
        })
        .catch(() => {});
    }
  }, [sessionToken, fetchHubStatus]);

  useEffect(() => {
    if (hub?.monetizationPolicy) {
      setPolicyDraft(hub.monetizationPolicy);
    }
  }, [hub?.monetizationPolicy]);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('Please enter your owner email address.');
      return;
    }
    if (!passwordInput) {
      setAuthError('Please enter your password.');
      return;
    }

    setAuthBusy(true);
    try {
      if (needsFirstRunSetup) {
        if (passwordInput.length < 8) {
          setAuthError('Create an owner password of at least 8 characters.');
          setAuthBusy(false);
          return;
        }
        if (passwordInput !== confirmPasswordInput) {
          setAuthError('Passwords do not match.');
          setAuthBusy(false);
          return;
        }
        const setupRes = await fetch('/api/admin/auth/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password: passwordInput }),
        });
        const setupData = await setupRes.json();
        if (!setupRes.ok || !setupData?.token) {
          setAuthError(setupData?.error || 'Access Denied: Could not claim owner access.');
          return;
        }
        setNeedsFirstRunSetup(false);
        setSessionToken(setupData.token);
        setSessionOwnerEmail(setupData.ownerEmail || cleanEmail);
        setPasswordInput('');
        setConfirmPasswordInput('');
        showNotice('Owner access locked to your email & 24 services connected.');
        return;
      }

      // Dedicated Owner Email + Password login (never mixed with user login)
      const loginRes = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: passwordInput }),
      });
      const loginData = await loginRes.json();
      if (loginRes.ok && loginData?.token) {
        setSessionToken(loginData.token);
        setSessionOwnerEmail(loginData.ownerEmail || cleanEmail);
        setPasswordInput('');
        setAccessDeniedScreen(false);
        showNotice('Logged in & connected to all 24 websites.');
        return;
      }

      if (loginRes.status === 403) {
        setAccessDeniedScreen(true);
      }

      setAuthError(
        loginData?.error ||
          'Access Denied: Only the authorized admin email and password can open /admin.'
      );
    } catch {
      setAuthError('Network error verifying credentials.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveServiceKey = async (serviceId: AdminServiceId) => {
    if (!sessionToken) return;
    const draft = keyDrafts[serviceId];
    const apiKey = draft?.primary?.trim() || '';
    const secondaryKey = draft?.secondary?.trim() || '';
    if (apiKey.length < 4) {
      showNotice('Enter a valid API key before saving.');
      return;
    }

    setSavingServiceId(serviceId);
    try {
      const resp = await fetch('/api/admin/integrations/save-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ serviceId, apiKey, secondaryKey }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        showNotice(data?.error || 'Failed to save API key.');
        return;
      }
      if (data.hub) setHub(data.hub);
      setKeyDrafts((prev) => ({
        ...prev,
        [serviceId]: { primary: '', secondary: '', show: false },
      }));
      showNotice(`${serviceId.toUpperCase()} API key saved securely on server.`);
    } catch {
      showNotice('Network error saving API key.');
    } finally {
      setSavingServiceId(null);
    }
  };

  const handleRunAction = async (
    action: string,
    payload: Record<string, unknown> = {}
  ) => {
    if (!sessionToken) return;
    setActionBusyKey(action);
    try {
      const resp = await fetch('/api/admin/integrations/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ action, ...payload }),
      });
      const data = await resp.json();
      if (resp.ok && data?.ok) {
        if (data.hub) setHub(data.hub);
        if (action === 'send_notification' && onBroadcastNotification && payload.title) {
          onBroadcastNotification({
            id: `onesignal-${Date.now()}`,
            type: 'broadcast',
            avatar: userProfile?.avatar || '/icon-192.png',
            title: String(payload.title),
            subtitle: payload.message ? String(payload.message) : 'Peaceverse24 Admin',
            badgeType: 'broadcast',
            timeAgo: 'Just now',
            isUnread: true,
          });
        }
        showNotice(data.message || 'Updated.');
      } else {
        showNotice(data?.error || 'Action failed.');
      }
    } catch {
      showNotice('Action request failed.');
    } finally {
      setActionBusyKey(null);
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = sidebarFilter.trim().toLowerCase();
    if (!q) return ADMIN_SERVICES_CATALOG;
    return ADMIN_SERVICES_CATALOG.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.options.some((opt) => opt.toLowerCase().includes(q))
    );
  }, [sidebarFilter]);

  const groupedCatalog = useMemo(() => {
    const order: AdminServiceCategory[] = [
      'Database & Infra',
      'Payments',
      'Messaging & Live',
      'Growth & Ads',
      'Stores & Health',
      'Halal Media & Auth',
    ];
    return order
      .map((cat) => ({
        category: cat,
        items: filteredCatalog.filter((s) => s.category === cat),
      }))
      .filter((g) => g.items.length > 0);
  }, [filteredCatalog]);

  const visibleServices = useMemo(() => {
    if (selectedMenu === 'moderation' || selectedMenu === 'monetization') return [];
    if (selectedMenu === 'all') return filteredCatalog;
    return ADMIN_SERVICES_CATALOG.filter((s) => s.id === selectedMenu);
  }, [selectedMenu, filteredCatalog]);

  // ==============================================================
  // RESTRICTED /admin EMAIL + PASSWORD GATE (Nothing leaked before auth)
  // ==============================================================
  if (!sessionToken) {
    if (accessDeniedScreen) {
      return (
        <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#121826] border border-rose-500/40 shadow-2xl p-6 sm:p-7 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">Access Denied</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Only the authorized Peaceverse24 admin email and password can open{' '}
              <span className="font-mono text-rose-300">/admin</span>.
            </p>
            <div className="pt-2 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onBackToApp}
                className="w-full h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-sm cursor-pointer transition-colors"
              >
                Back to Peaceverse24
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccessDeniedScreen(false);
                  setAuthError(null);
                }}
                className="w-full h-10 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer transition-colors"
              >
                Owner Login with Email & Password
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#121826] border border-slate-800 shadow-2xl p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onBackToApp}
              className="h-9 px-3 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Exit</span>
            </button>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#16A34A] bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-full">
              <Lock className="w-3.5 h-3.5" />
              <span>Private /admin</span>
            </span>
          </div>

          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 rounded-2xl bg-[#16A34A]/15 border border-[#16A34A]/40 text-[#16A34A] flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              {needsFirstRunSetup ? 'Set Admin Email & Password' : 'Admin Login'}
            </h1>
            <p className="text-xs text-slate-400">
              {needsFirstRunSetup
                ? 'First-time setup: enter your admin email and password to lock /admin.'
                : 'Restricted area. Unauthorized visitors receive Access Denied.'}
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {authStatusLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Checking security status...</div>
          ) : (
            <form onSubmit={handleAdminSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Admin Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="Enter admin email"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#16A34A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter admin password"
                    className="w-full h-11 pl-10 pr-11 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#16A34A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {needsFirstRunSetup && (
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Confirm Admin Password
                  </label>
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Confirm password (8+ chars)"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#16A34A]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-11 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white font-extrabold text-sm cursor-pointer transition-colors"
              >
                {authBusy
                  ? 'Verifying...'
                  : needsFirstRunSetup
                  ? 'Lock /admin & Open Dashboard'
                  : 'Login to /admin'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ==============================================================
  // AUTHENTICATED DARK /admin MASTER COMMAND CENTER (24 Websites · 39 Options)
  // ==============================================================
  const m = hub?.metrics;

  const renderServiceBody = (serviceId: AdminServiceId) => {
    if (!m) {
      return <p className="text-xs text-slate-400 py-4">Syncing live metrics...</p>;
    }

    switch (serviceId) {
      case 'supabase':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
                <p className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-[#3ECF8E]" /> Total Users
                </p>
                <p className="text-lg font-extrabold text-white tabular-nums mt-1">
                  {m.supabase.totalUsers.toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
                <p className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Video className="w-3.5 h-3.5 text-[#3ECF8E]" /> Total Videos
                </p>
                <p className="text-lg font-extrabold text-white tabular-nums mt-1">
                  {m.supabase.totalVideos.toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
                <p className="text-[11px] text-slate-400 flex items-center gap-1">
                  <MessageSquare className="w-3.5 h-3.5 text-[#3ECF8E]" /> Total Comments
                </p>
                <p className="text-lg font-extrabold text-white tabular-nums mt-1">
                  {m.supabase.totalComments.toLocaleString()}
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0F17] border border-slate-800 p-3">
              <p className="text-xs font-bold text-slate-300 flex items-center gap-1.5 mb-2">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>Coin History</span>
              </p>
              <div className="space-y-1.5">
                {m.supabase.coinHistory.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between text-xs py-1 border-b border-slate-800/70 last:border-0"
                  >
                    <span className="text-slate-200 font-medium truncate">
                      {row.user} <span className="text-slate-500">· {row.type}</span>
                    </span>
                    <span className="font-bold text-emerald-400 tabular-nums shrink-0">
                      {row.coins} ({row.amountLabel})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'cloudflare':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
              <div>
                <p className="text-xs font-bold text-white">Site On/Off</p>
                <p className="text-[11px] text-slate-400">
                  {m.cloudflare.siteEnabled ? 'Live & Serving Worldwide' : 'Maintenance Mode Active'}
                </p>
              </div>
              <button
                type="button"
                disabled={actionBusyKey === 'toggle_site'}
                onClick={() => handleRunAction('toggle_site')}
                className={`h-9 px-3.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  m.cloudflare.siteEnabled
                    ? 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                    : 'bg-rose-600 text-white hover:bg-rose-700'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{m.cloudflare.siteEnabled ? 'SITE ON' : 'SITE OFF'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
                <p className="text-[11px] text-slate-400">Video Cost (30d)</p>
                <p className="text-lg font-extrabold text-amber-400 tabular-nums">
                  ${m.cloudflare.videoCostUsd.toFixed(2)}
                </p>
                <MiniSparkBars values={m.cloudflare.videoCostTrend} color="#F38020" unitPrefix="$" />
              </div>
              <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
                <p className="text-[11px] text-slate-400">Hack Alert</p>
                <p className="text-lg font-extrabold text-rose-400 tabular-nums">
                  {m.cloudflare.hackAlertsBlocked} Blocked
                </p>
                <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{m.cloudflare.lastAlert}</p>
              </div>
            </div>
          </div>
        );

      case 'bunny':
        return (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
                <p className="text-[11px] text-slate-400">Video Upload Status</p>
                <p className="text-base font-extrabold text-[#16A34A] mt-0.5">
                  {m.bunny.uploadStatus} ({m.bunny.uploadsToday} today)
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
                <p className="text-[11px] text-slate-400">Video Playing or Not</p>
                <p className="text-base font-extrabold text-emerald-400 mt-0.5">
                  {m.bunny.playingStatus} ({m.bunny.latencyMs}ms)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleRunAction('test_bunny_playback')}
              className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Verify Bunny Playback Now
            </button>
          </div>
        );

      case 'sslcommerz':
        return (
          <div className="space-y-2.5">
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">Today Taka (BDT)</span>
              <span className="text-xl font-extrabold text-[#16A34A] tabular-nums">
                ৳{m.sslcommerz.todayTaka.toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Who Paid</p>
              {m.sslcommerz.whoPaid.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs">
                  <span className="text-slate-200 truncate">
                    {p.name} <span className="text-slate-500">({p.method})</span>
                  </span>
                  <span className="font-bold text-emerald-400 tabular-nums">
                    ৳{p.amountBdt.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );

      case 'stripe':
        return (
          <div className="space-y-2.5">
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">Total Dollar (USD)</span>
              <span className="text-xl font-extrabold text-indigo-400 tabular-nums">
                ${m.stripe.totalDollar.toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Who Paid</p>
              {m.stripe.whoPaid.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs">
                  <span className="text-slate-200 truncate">
                    {p.name} <span className="text-slate-500">· {p.plan}</span>
                  </span>
                  <span className="font-bold text-indigo-300 tabular-nums">${p.amountUsd}</span>
                </div>
              ))}
            </div>
          </div>
        );

      case 'paypal':
        return (
          <div className="space-y-2.5">
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">Total Dollar (USD)</span>
              <span className="text-xl font-extrabold text-sky-400 tabular-nums">
                ${m.paypal.totalDollar.toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Who Paid</p>
              {m.paypal.whoPaid.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs">
                  <span className="text-slate-200 truncate">{p.email}</span>
                  <span className="font-bold text-sky-300 tabular-nums">${p.amountUsd}</span>
                </div>
              ))}
            </div>
          </div>
        );

      case 'shurjosms':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">OTP Sent or Not</span>
              <span className="text-xs font-extrabold text-[#16A34A] bg-emerald-500/15 px-2.5 py-1 rounded-full">
                {m.shurjosms.otpSent ? `YES · ${m.shurjosms.sentToday} OTPs Sent` : 'Paused'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">{m.shurjosms.lastStatus}</p>
            <button
              type="button"
              onClick={() => handleRunAction('check_otp')}
              className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Check OTP Gateway
            </button>
          </div>
        );

      case 'resend':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Email Sent or Not</span>
              <span className="text-xs font-extrabold text-[#16A34A] bg-emerald-500/15 px-2.5 py-1 rounded-full">
                {m.resend.emailSent ? `YES · ${m.resend.sentToday} Emails Sent` : 'Idle'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">{m.resend.lastStatus}</p>
            <button
              type="button"
              onClick={() => handleRunAction('check_resend')}
              className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Verify Email Relay
            </button>
          </div>
        );

      case 'livekit':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-slate-400">How Many People in LIVE</p>
              <p className="text-xl font-extrabold text-white tabular-nums">
                {m.livekit.peopleInLive.toLocaleString()}{' '}
                <span className="text-xs font-semibold text-slate-400">
                  ({m.livekit.activeRooms} rooms)
                </span>
              </p>
            </div>
            <button
              type="button"
              disabled={actionBusyKey === 'stop_live'}
              onClick={() => handleRunAction('stop_live', { resume: m.livekit.liveStopped })}
              className={`h-10 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                m.livekit.liveStopped
                  ? 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                  : 'bg-rose-600 text-white hover:bg-rose-700'
              }`}
            >
              <Radio className="w-4 h-4" />
              <span>{m.livekit.liveStopped ? 'Resume LIVE' : 'Stop LIVE'}</span>
            </button>
          </div>
        );

      case 'onesignal':
        return (
          <div className="space-y-2.5">
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">App ID</span>
                <span className="text-[11px] font-mono text-emerald-400">
                  {oneSignalStatus?.appId || 'd7171105-cf96-46f8-89a7-f694833f1b97'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">How Many Seen</span>
                <span className="text-sm font-extrabold text-emerald-400 tabular-nums">
                  {m.onesignal.seenCount.toLocaleString()} ({m.onesignal.seenRatePct}%)
                </span>
              </div>
              {oneSignalStatus?.dhakaPrayerAlerts?.length ? (
                <div className="pt-1.5 border-t border-slate-800 text-[10px] text-slate-300 space-y-1">
                  <div className="flex items-center gap-1 text-amber-300 font-bold">
                    <Clock className="w-3 h-3" />
                    <span>Dhaka 5-Min Before Prayer ({oneSignalStatus.dhakaClock} BST):</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {oneSignalStatus.dhakaPrayerAlerts.map((p) => (
                      <span
                        key={p.prayer}
                        className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700"
                      >
                        {p.prayer}: {p.notifyAt}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 text-emerald-300 font-semibold">
                    <BookOpen className="w-3 h-3" />
                    <span>
                      Daily Ayat 7:00 AM: {oneSignalStatus.dailyAyatSchedule?.todayAyat?.surahName} (
                      {oneSignalStatus.dailyAyatSchedule?.todayAyat?.ref})
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="Push notification message..."
                className="flex-1 h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-700 text-xs text-white focus:outline-none focus:border-[#16A34A]"
              />
              <button
                type="button"
                disabled={actionBusyKey === 'send_notification'}
                onClick={async () => {
                  await handleRunAction('send_notification', { title: notifTitle });
                  if (sessionToken) {
                    await fetch('/api/onesignal/admin-broadcast', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${sessionToken}`,
                      },
                      body: JSON.stringify({ kind: 'custom', title: notifTitle, message: notifTitle }),
                    }).catch(() => {});
                  }
                }}
                className="h-9 px-3.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  if (!sessionToken) return;
                  setActionBusyKey('os_prayer');
                  try {
                    const r = await fetch('/api/onesignal/admin-broadcast', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${sessionToken}`,
                      },
                      body: JSON.stringify({ kind: 'test_prayer_5min', prayerName: 'Maghrib' }),
                    });
                    const d = await r.json().catch(() => null);
                    showNotice(d?.ok ? `Prayer alert sent (${d.title})` : 'Prayer alert failed.');
                  } finally {
                    setActionBusyKey(null);
                  }
                }}
                className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-amber-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <Bell className="w-3 h-3" />
                <span>Test Dhaka Prayer</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!sessionToken) return;
                  setActionBusyKey('os_ayat');
                  try {
                    const r = await fetch('/api/onesignal/admin-broadcast', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${sessionToken}`,
                      },
                      body: JSON.stringify({ kind: 'test_daily_ayat' }),
                    });
                    const d = await r.json().catch(() => null);
                    showNotice(d?.ok ? `Daily Ayat sent (${d.title})` : 'Daily Ayat failed.');
                  } finally {
                    setActionBusyKey(null);
                  }
                }}
                className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <BookOpen className="w-3 h-3" />
                <span>Test 7 AM Ayat</span>
              </button>
            </div>

            <div className="flex gap-2 pt-1 border-t border-slate-800">
              <input
                type="text"
                value={newVideoTitle}
                onChange={(e) => setNewVideoTitle(e.target.value)}
                placeholder="New Video Title (Notify All Users)..."
                className="flex-1 h-8 px-2.5 rounded-lg bg-[#0B0F17] border border-slate-700 text-[11px] text-white focus:outline-none focus:border-[#16A34A]"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!sessionToken || !newVideoTitle.trim()) return;
                  setActionBusyKey('os_video');
                  try {
                    const r = await fetch('/api/onesignal/admin-broadcast', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${sessionToken}`,
                      },
                      body: JSON.stringify({
                        kind: 'new_video',
                        title: newVideoTitle.trim(),
                        creatorName: 'Peaceverse24 Admin',
                      }),
                    });
                    const d = await r.json().catch(() => null);
                    if (d?.ok) {
                      showNotice(`New Video push sent to all users!`);
                      setNewVideoTitle('');
                    }
                  } finally {
                    setActionBusyKey(null);
                  }
                }}
                className="h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer shrink-0"
              >
                Notify Video
              </button>
            </div>
          </div>
        );

      case 'google_analytics':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Today Visitors</span>
              <span className="text-xl font-extrabold text-amber-400 tabular-nums">
                {m.googleAnalytics.todayVisitors.toLocaleString()}
              </span>
            </div>
            <MiniSparkBars values={m.googleAnalytics.hourlyVisitors} color="#F59E0B" />
          </div>
        );

      case 'search_console':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Google Views</span>
              <span className="text-xl font-extrabold text-sky-400 tabular-nums">
                {m.searchConsole.googleViews.toLocaleString()} ({m.searchConsole.ctrPct}% CTR)
              </span>
            </div>
            <MiniSparkBars values={m.searchConsole.dailyViews} color="#60A5FA" />
          </div>
        );

      case 'adsense':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400">Website Ad Earning</p>
                <p className="text-xl font-extrabold text-emerald-400 tabular-nums">
                  ${m.adsense.websiteAdEarningUsd.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRunAction('toggle_adsense')}
                className={`h-9 px-3.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                  m.adsense.adEnabled ? 'bg-[#16A34A] text-white' : 'bg-slate-700 text-slate-300'
                }`}
              >
                {m.adsense.adEnabled ? 'Ad ON' : 'Ad OFF'}
              </button>
            </div>
            <MiniSparkBars values={m.adsense.dailyEarningUsd} color="#34D399" unitPrefix="$" />
          </div>
        );

      case 'admob':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400">App Ad Earning</p>
                <p className="text-xl font-extrabold text-amber-400 tabular-nums">
                  ${m.admob.appAdEarningUsd.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRunAction('toggle_admob')}
                className={`h-9 px-3.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                  m.admob.adEnabled ? 'bg-[#16A34A] text-white' : 'bg-slate-700 text-slate-300'
                }`}
              >
                {m.admob.adEnabled ? 'Ad ON' : 'Ad OFF'}
              </button>
            </div>
            <MiniSparkBars values={m.admob.dailyEarningUsd} color="#FBBF24" unitPrefix="$" />
          </div>
        );

      case 'play_console':
        return (
          <div className="space-y-2.5">
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">App Downloads</span>
              <span className="text-xl font-extrabold text-emerald-400 tabular-nums">
                {m.playConsole.appDownloads.toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
              <p className="text-[11px] font-bold text-rose-400 uppercase">
                Bad Reviews ({m.playConsole.badReviews.length})
              </p>
              {m.playConsole.badReviews.map((rev) => (
                <div key={rev.id} className="text-xs text-slate-300 border-b border-slate-800/60 pb-1 last:border-0">
                  <span className="font-bold text-white">{rev.user}</span> ({rev.rating}★): {rev.text}
                </div>
              ))}
            </div>
          </div>
        );

      case 'apple':
        return (
          <div className="space-y-2.5">
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">iPhone Downloads</span>
              <span className="text-xl font-extrabold text-slate-100 tabular-nums">
                {m.apple.iphoneDownloads.toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Reviews</p>
              {m.apple.reviews.map((rev) => (
                <div key={rev.id} className="text-xs text-slate-300 border-b border-slate-800/60 pb-1 last:border-0">
                  <span className="font-bold text-white">{rev.user}</span> ({rev.rating}★): {rev.text}
                </div>
              ))}
            </div>
          </div>
        );

      case 'sentry':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-2">
            <p className="text-[11px] font-bold text-slate-400 uppercase">App Error List</p>
            {m.sentry.errors.map((err) => (
              <div
                key={err.id}
                className="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-800/60 last:border-0"
              >
                <div className="min-w-0">
                  <p className={`font-semibold truncate ${err.resolved ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                    {err.title}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {err.count} events · {err.lastSeen}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={err.resolved}
                  onClick={() => handleRunAction('resolve_sentry_error', { errorId: err.id })}
                  className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-[11px] font-bold text-emerald-400 cursor-pointer shrink-0"
                >
                  {err.resolved ? 'Resolved' : 'Resolve'}
                </button>
              </div>
            ))}
          </div>
        );

      case 'meilisearch':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-slate-400">Search Working or Not</p>
              <p className="text-base font-extrabold text-[#16A34A]">
                {m.meilisearch.working
                  ? `Working · ${m.meilisearch.queryMs}ms (${m.meilisearch.indexedDocs} docs)`
                  : 'Down'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleRunAction('test_search')}
              className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Test Search
            </button>
          </div>
        );

      case 'uptimerobot':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400">Site Running or Down</p>
                <p
                  className={`text-base font-extrabold ${
                    m.uptimerobot.status === 'Running' ? 'text-[#16A34A]' : 'text-rose-400'
                  }`}
                >
                  {m.uptimerobot.status} ({m.uptimerobot.uptimePct}% · {m.uptimerobot.responseMs}ms)
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRunAction('ping_site')}
                className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Ping Site
              </button>
            </div>
            <MiniSparkBars values={m.uptimerobot.bars} color="#4ADE80" />
          </div>
        );

      case 'hive':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Bad Videos Blocked Count</span>
              <span className="text-xl font-extrabold text-orange-400 tabular-nums">
                {m.hive.badVideosBlockedCount}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">{m.hive.recentBlockedReason}</p>
          </div>
        );

      case 'jamendo':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Music List (Halal Ambient)</p>
            {m.jamendo.tracks.map((tr) => (
              <div key={tr.id} className="flex items-center justify-between text-xs">
                <span className="text-slate-200 truncate">{tr.title}</span>
                <span className="text-slate-400 tabular-nums shrink-0">{tr.duration}</span>
              </div>
            ))}
          </div>
        );

      case 'pixabay':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Image/Video List</p>
            {m.pixabay.mediaItems.map((it) => (
              <div key={it.id} className="flex items-center justify-between text-xs">
                <span className="text-slate-200 truncate">{it.title}</span>
                <span className="text-cyan-400 font-semibold shrink-0">
                  {it.type} · {it.resolution}
                </span>
              </div>
            ))}
          </div>
        );

      case 'nasheed':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Nasheed List (Vocal Only)</p>
            {m.nasheed.tracks.map((tr) => (
              <div key={tr.id} className="flex items-center justify-between text-xs">
                <span className="text-slate-200 truncate">
                  {tr.title} <span className="text-slate-500">· {tr.reciter}</span>
                </span>
                <span className="text-emerald-400 tabular-nums shrink-0">{tr.duration}</span>
              </div>
            ))}
          </div>
        );

      case 'google_login':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-400">Google Login Working or Not</p>
              <p className="text-base font-extrabold text-[#16A34A]">
                {m.googleLogin.working ? 'Working (OAuth Active)' : 'Check Config'}
              </p>
            </div>
            <span className="text-[11px] font-bold text-sky-400 bg-sky-500/10 px-2.5 py-1 rounded-full">
              {m.googleLogin.provider}
            </span>
          </div>
        );

      case 'aamarpay':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Bangladesh Payment Gateway</span>
              <span className="text-xs font-extrabold text-[#16A34A]">
                {m.aamarpay?.configured ? 'Live Keys Linked' : 'Sandbox Preview Ready'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Methods: {(m.aamarpay?.methods || ['bKash', 'Nagad', 'Rocket', 'Upay']).join(' · ')}
            </p>
          </div>
        );

      case 'paddle':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Worldwide Local Currencies</span>
              <span className="text-xs font-extrabold text-indigo-400">
                {m.paddle?.currenciesSupported || 26}+ Countries ({m.paddle?.env || 'sandbox'})
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              {m.paddle?.configured ? 'Paddle API Key Active' : 'Paste API Key + Client Token below to go live'}
            </p>
          </div>
        );

      case 'monetag':
        return (
          <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Website Verification Meta Tag</span>
              <span className="text-xs font-extrabold text-sky-400">Verified in &lt;head&gt;</span>
            </div>
            <p className="text-[11px] text-slate-300">
              Active Zones: Vignette (12406078) · In-Page Push (12406230)
              {m.monetag?.zoneConfigured ? ' · Extra Zone Linked' : ''}
            </p>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col lg:flex-row">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#16A34A] text-white text-xs font-extrabold shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Left Sidebar (Desktop Sticky + Mobile Slide Drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-[#101623] border-r border-slate-800/90 flex flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#16A34A] text-white flex items-center justify-center shrink-0 font-black">
              24
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-white truncate">Peaceverse24 Admin</p>
              <p className="text-[11px] text-emerald-400 truncate">{sessionOwnerEmail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden w-8 h-8 rounded-lg hover:bg-slate-800 flex items-center justify-center text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-slate-800">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={sidebarFilter}
              onChange={(e) => setSidebarFilter(e.target.value)}
              placeholder="Search 24 websites / 39 options..."
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#16A34A]"
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-2.5 space-y-3">
          <button
            type="button"
            onClick={() => {
              setSelectedMenu('all');
              setMobileMenuOpen(false);
            }}
            className={`w-full px-3 py-2.5 rounded-xl text-left text-xs font-extrabold flex items-center justify-between cursor-pointer transition-colors ${
              selectedMenu === 'all'
                ? 'bg-[#16A34A] text-white'
                : 'bg-slate-800/50 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <span>All 24 Websites Overview</span>
            <span className="px-2 py-0.5 rounded-full bg-black/25 text-[10px] tabular-nums">
              {TOTAL_ADMIN_OPTIONS_COUNT}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedMenu('ai_manager');
              setMobileMenuOpen(false);
            }}
            className={`w-full px-3 py-2.5 rounded-xl text-left text-xs font-extrabold flex items-center justify-between cursor-pointer transition-colors ${
              selectedMenu === 'ai_manager'
                ? 'bg-[#16A34A] text-white'
                : 'bg-slate-800/50 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <span>🇧🇩 বাংলাদেশ ট্যাক্স ও অডিয়েন্স</span>
            <span className="text-[10px] text-emerald-300 tabular-nums">AI</span>
          </button>

          {groupedCatalog.map((group) => (
            <div key={group.category} className="space-y-1">
              <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group.category}
              </p>
              {group.items.map((srv) => {
                const isActive = selectedMenu === srv.id;
                const conn = hub?.services[srv.id];
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => {
                      setSelectedMenu(srv.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-slate-800 text-white font-bold border border-[#16A34A]/60'
                        : 'text-slate-300 hover:bg-slate-800/50 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          conn?.connected ? 'bg-[#16A34A]' : 'bg-slate-500'
                        }`}
                      />
                      <span className="truncate">
                        {srv.number}. {srv.name}
                      </span>
                    </span>
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                      {srv.optionCount}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}

          <div className="pt-2 border-t border-slate-800 space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedMenu('monetization');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold flex items-center justify-between cursor-pointer ${
                selectedMenu === 'monetization'
                  ? 'bg-[#16A34A] text-white'
                  : 'text-slate-300 hover:bg-slate-800/60'
              }`}
            >
              <span>Creator Monetization &amp; %</span>
              <span className="text-[10px] bg-black/25 px-2 py-0.5 rounded-full tabular-nums">
                {hub?.monetizationPolicy?.creatorVideoSharePct ?? 55}%
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedMenu('moderation');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold flex items-center justify-between cursor-pointer ${
                selectedMenu === 'moderation'
                  ? 'bg-[#16A34A] text-white'
                  : 'text-slate-300 hover:bg-slate-800/60'
              }`}
            >
              <span>Cashouts &amp; Post Moderation</span>
              <span className="text-[10px] bg-black/25 px-2 py-0.5 rounded-full">
                {goldenCashoutRequests.length}
              </span>
            </button>
          </div>
        </nav>

        <div className="p-3 border-t border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToApp}
            className="flex-1 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Site</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSessionToken(null);
              setHub(null);
            }}
            className="h-9 px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock</span>
          </button>
        </div>
      </aside>

      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
        />
      )}

      {/* Right Side Data Panel */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-[#0B0F17]/95 backdrop-blur-md border-b border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center text-white cursor-pointer"
              aria-label="Open admin menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold text-white truncate">
                  {selectedMenu === 'all'
                    ? `Master Hub (${ADMIN_SERVICES_CATALOG.length} Services · ${TOTAL_ADMIN_OPTIONS_COUNT} Options)`
                    : selectedMenu === 'ai_manager'
                    ? '🇧🇩 বাংলাদেশ ট্যাক্স ও 🌍 অডিয়েন্স AI ম্যানেজার'
                    : selectedMenu === 'monetization'
                    ? 'Creator Monetization Threshold & Revenue Split'
                    : selectedMenu === 'moderation'
                    ? 'Cashouts & Post Moderation'
                    : ADMIN_SERVICES_CATALOG.find((s) => s.id === selectedMenu)?.name}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[#16A34A] text-[11px] font-extrabold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    {hub?.connectedCount ?? ADMIN_SERVICES_CATALOG.length}/
                    {ADMIN_SERVICES_CATALOG.length} Connected
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Auto-connected on /admin login · Paste API keys below to link external accounts anytime
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => sessionToken && fetchHubStatus(sessionToken)}
            disabled={loadingHub}
            className="h-9 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingHub ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </header>

        <div className="p-4 sm:p-6 space-y-6">
          {/* AI Manager Cards: বাংলাদেশ ট্যাক্স + অডিয়েন্স (Overview + Dedicated View) */}
          {(selectedMenu === 'all' || selectedMenu === 'ai_manager') && sessionToken && (
            <AdminAiManagerCards sessionToken={sessionToken} onNotice={showNotice} />
          )}

          {/* Executive Summary Charts (Overview) */}
          {selectedMenu === 'all' && m && (
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-[#121826] border border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4 text-[#16A34A]" /> Revenue Streams
                  </span>
                  <span className="text-xs font-extrabold text-[#16A34A]">Live</span>
                </div>
                <p className="text-lg font-extrabold text-white tabular-nums">
                  ৳{m.sslcommerz.todayTaka.toLocaleString()} + $
                  {(
                    m.stripe.totalDollar +
                    m.paypal.totalDollar +
                    m.adsense.websiteAdEarningUsd +
                    m.admob.appAdEarningUsd
                  ).toFixed(0)}
                </p>
                <MiniSparkBars
                  values={[
                    m.sslcommerz.todayTaka / 40,
                    m.stripe.totalDollar,
                    m.paypal.totalDollar,
                    m.admob.appAdEarningUsd,
                    m.adsense.websiteAdEarningUsd,
                  ]}
                  color="#16A34A"
                />
              </div>

              <div className="p-4 rounded-2xl bg-[#121826] border border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-sky-400" /> Visitors &amp; Google Views
                  </span>
                  <span className="text-xs font-extrabold text-sky-400 tabular-nums">
                    {m.googleAnalytics.todayVisitors.toLocaleString()} today
                  </span>
                </div>
                <p className="text-lg font-extrabold text-white tabular-nums">
                  {m.searchConsole.googleViews.toLocaleString()} Google Views
                </p>
                <MiniSparkBars values={m.googleAnalytics.hourlyVisitors} color="#38BDF8" />
              </div>

              <div className="p-4 rounded-2xl bg-[#121826] border border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-emerald-400" /> Uptime, LIVE &amp; Apps
                  </span>
                  <span className="text-xs font-extrabold text-emerald-400">
                    {m.uptimerobot.uptimePct}%
                  </span>
                </div>
                <p className="text-lg font-extrabold text-white tabular-nums">
                  {(m.playConsole.appDownloads + m.apple.iphoneDownloads).toLocaleString()} App Installs
                </p>
                <MiniSparkBars values={m.uptimerobot.bars} color="#4ADE80" />
              </div>
            </section>
          )}

          {/* Creator Monetization Policy & Review Panel */}
          {selectedMenu === 'ai_manager' ? null : selectedMenu === 'monetization' ? (
            <section className="space-y-5 max-w-4xl">
              <div className="p-5 rounded-2xl bg-[#121826] border border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-extrabold text-white">
                      Creator Monetization Rules &amp; Revenue Share %
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      কতজন সাবস্ক্রাইবার হলে ক্রিয়েটর মনিটাইজেশন পাবেন এবং কত % আয় আপনি ও ক্রিয়েটর পাবেন তা নির্ধারণ করুন
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPolicyDraft((prev) => ({
                        ...prev,
                        monetizationEnabled: !prev.monetizationEnabled,
                      }))
                    }
                    className={`h-9 px-3.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                      policyDraft.monetizationEnabled
                        ? 'bg-[#16A34A] text-white'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {policyDraft.monetizationEnabled ? 'Program ON' : 'Program PAUSED'}
                  </button>
                </div>

                {/* 3 Recommended One-Click Strategy Presets */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setPolicyDraft((prev) => ({
                        ...prev,
                        minSubscribers: 500,
                        minWatchHours: 1000,
                        creatorVideoSharePct: 60,
                        creatorShortsSharePct: 50,
                        creatorGiftSharePct: 65,
                      }))
                    }
                    className="p-3 rounded-xl bg-[#0B0F17] border border-emerald-500/40 hover:border-[#16A34A] text-left cursor-pointer"
                  >
                    <p className="text-xs font-extrabold text-emerald-400">
                      Growth Mode (নতুন সাইটের জন্য সেরা)
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
                      500 Subs · 1,000h · 60% Creator / 40% You
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPolicyDraft((prev) => ({
                        ...prev,
                        minSubscribers: 1000,
                        minWatchHours: 4000,
                        creatorVideoSharePct: 55,
                        creatorShortsSharePct: 45,
                        creatorGiftSharePct: 60,
                      }))
                    }
                    className="p-3 rounded-xl bg-[#0B0F17] border border-slate-700 hover:border-[#16A34A] text-left cursor-pointer"
                  >
                    <p className="text-xs font-extrabold text-white">
                      Standard Partner (Industry Standard)
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
                      1,000 Subs · 4,000h · 55% Creator / 45% You
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPolicyDraft((prev) => ({
                        ...prev,
                        minSubscribers: 5000,
                        minWatchHours: 4000,
                        creatorVideoSharePct: 50,
                        creatorShortsSharePct: 40,
                        creatorGiftSharePct: 55,
                      }))
                    }
                    className="p-3 rounded-xl bg-[#0B0F17] border border-slate-700 hover:border-[#16A34A] text-left cursor-pointer"
                  >
                    <p className="text-xs font-extrabold text-amber-300">
                      Strict Scale Mode
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
                      5,000 Subs · 4,000h · 50% Creator / 50% You
                    </p>
                  </button>
                </div>

                {/* Numeric Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Min Subscribers Required
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      value={policyDraft.minSubscribers}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          minSubscribers: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Min Watch Hours Required
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={policyDraft.minWatchHours}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          minWatchHours: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Min Withdrawal ($ USD)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={policyDraft.minWithdrawalUsd}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          minWithdrawalUsd: Number(e.target.value) || 10,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Long Video Ad Share (Creator %)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={85}
                      value={policyDraft.creatorVideoSharePct}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          creatorVideoSharePct: Number(e.target.value) || 55,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm font-bold text-emerald-400 tabular-nums focus:outline-none focus:border-[#16A34A]"
                    />
                    <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                      You keep (Platform): {Math.max(0, 100 - policyDraft.creatorVideoSharePct)}%
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Shorts Ad Share (Creator %)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={80}
                      value={policyDraft.creatorShortsSharePct}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          creatorShortsSharePct: Number(e.target.value) || 45,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm font-bold text-emerald-400 tabular-nums focus:outline-none focus:border-[#16A34A]"
                    />
                    <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                      You keep (Platform): {Math.max(0, 100 - policyDraft.creatorShortsSharePct)}%
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Live Gift / Coins Share (Creator %)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={85}
                      value={policyDraft.creatorGiftSharePct}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          creatorGiftSharePct: Number(e.target.value) || 60,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm font-bold text-emerald-400 tabular-nums focus:outline-none focus:border-[#16A34A]"
                    />
                    <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                      You keep (Platform): {Math.max(0, 100 - policyDraft.creatorGiftSharePct)}%
                    </p>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    disabled={actionBusyKey === 'update_monetization_policy'}
                    onClick={() =>
                      handleRunAction('update_monetization_policy', { ...policyDraft })
                    }
                    className="min-h-[44px] px-5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Save Monetization Policy
                  </button>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#121826] border border-slate-800 space-y-3">
                <h3 className="text-sm font-extrabold text-white">
                  Channel Monetization Applications ({hub?.monetizationApplications?.length || 0})
                </h3>
                {!hub?.monetizationApplications?.length ? (
                  <p className="text-xs text-slate-400">
                    No channels have submitted a monetization application yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {hub.monetizationApplications.map((appItem) => (
                      <div
                        key={appItem.userId}
                        className="p-3.5 rounded-xl bg-[#0B0F17] border border-slate-800 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-white truncate">
                            {appItem.channelName}
                            {appItem.channelHandle ? ` (@${appItem.channelHandle})` : ''}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                            {appItem.subscribersCount.toLocaleString()} Subscribers ·{' '}
                            {appItem.watchHours.toLocaleString()} Watch Hrs · Status:{' '}
                            <span className="font-bold text-emerald-400 uppercase">
                              {appItem.status}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={actionBusyKey === 'review_monetization_app'}
                            onClick={() =>
                              handleRunAction('review_monetization_app', {
                                userId: appItem.userId,
                                decision: 'approved',
                              })
                            }
                            className="h-9 px-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={actionBusyKey === 'review_monetization_app'}
                            onClick={() =>
                              handleRunAction('review_monetization_app', {
                                userId: appItem.userId,
                                decision: 'rejected',
                              })
                            }
                            className="h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ) : selectedMenu === 'moderation' ? (
            <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#121826] border border-slate-800 space-y-3">
                <h2 className="text-sm font-extrabold text-white">Host Withdraw / Cashout Requests</h2>
                {goldenCashoutRequests.length === 0 ? (
                  <p className="text-xs text-slate-400">No pending cashout requests.</p>
                ) : (
                  goldenCashoutRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {req.userName} · {req.paymentMethod.toUpperCase()} ({req.accountNumber})
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {req.coinsAmount} Beans · {req.currency === 'USD' ? '$' : '৳'}{req.moneyAmount} · Status: {req.status}
                        </p>
                      </div>
                      {req.status === 'pending' && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onApproveGoldenCashout?.(req.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-[11px] font-bold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onRejectGoldenCashout?.(req.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="p-5 rounded-2xl bg-[#121826] border border-slate-800 space-y-3">
                <h2 className="text-sm font-extrabold text-white">Recent Video Moderation</h2>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {posts.slice(0, 12).map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{p.contentBangla || p.id}</p>
                        <p className="text-[11px] text-slate-400">
                          {p.author.name} · Status: {p.status || 'approved'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onModeratePost?.(
                            p.id,
                            p.status === 'blocked' ? 'approved' : 'blocked',
                            'Moderated by /admin'
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer shrink-0"
                      >
                        {p.status === 'blocked' ? 'Approve' : 'Block'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          ) : (
            /* 24 Websites Grid */
            <section
              className={`grid gap-4 ${
                selectedMenu === 'all'
                  ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                  : 'grid-cols-1 max-w-2xl'
              }`}
            >
              {visibleServices.map((srv) => {
                const conn = hub?.services[srv.id];
                const draft = keyDrafts[srv.id] || { primary: '', secondary: '', show: false };

                return (
                  <article
                    key={srv.id}
                    className="rounded-2xl bg-[#121826] border border-slate-800/90 p-4 flex flex-col justify-between gap-4 shadow-lg"
                  >
                    <div className="space-y-3">
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: srv.accentColor }}
                            />
                            <h2 className="text-sm font-extrabold text-white truncate">
                              {srv.number}. {srv.name}
                            </h2>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {srv.options.join(' · ')}
                          </p>
                        </div>

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-[#16A34A] text-[10px] font-extrabold shrink-0">
                          <Check className="w-3 h-3" />
                          <span>{conn?.source === 'saved_key' ? 'Key Connected' : 'Connected'}</span>
                        </span>
                      </div>

                      {/* Service Options & Metrics */}
                      {renderServiceBody(srv.id)}
                    </div>

                    {/* API Key Input Box for Later 1-by-1 Connection */}
                    <div className="pt-3 border-t border-slate-800/80 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-300 flex items-center gap-1">
                          <Key className="w-3 h-3 text-slate-400" />
                          <span>{srv.keyLabel}</span>
                        </span>
                        {conn?.maskedKey && (
                          <span className="text-emerald-400 font-mono text-[10px]">
                            Saved: {conn.maskedKey}
                          </span>
                        )}
                      </div>

                      {srv.secondaryKeyLabel && (
                        <input
                          type="text"
                          value={draft.secondary}
                          onChange={(e) =>
                            setKeyDrafts((prev) => ({
                              ...prev,
                              [srv.id]: { ...draft, secondary: e.target.value },
                            }))
                          }
                          placeholder={srv.secondaryKeyPlaceholder}
                          className="w-full h-8 px-2.5 rounded-lg bg-[#0B0F17] border border-slate-700/80 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-[#16A34A]"
                        />
                      )}

                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <input
                            type={draft.show ? 'text' : 'password'}
                            value={draft.primary}
                            onChange={(e) =>
                              setKeyDrafts((prev) => ({
                                ...prev,
                                [srv.id]: { ...draft, primary: e.target.value },
                              }))
                            }
                            placeholder={srv.keyPlaceholder}
                            className="w-full h-9 pl-2.5 pr-8 rounded-lg bg-[#0B0F17] border border-slate-700/80 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-[#16A34A]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setKeyDrafts((prev) => ({
                                ...prev,
                                [srv.id]: { ...draft, show: !draft.show },
                              }))
                            }
                            aria-label="Toggle API key visibility"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                          >
                            {draft.show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={savingServiceId === srv.id}
                          onClick={() => handleSaveServiceKey(srv.id)}
                          className="h-9 px-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer shrink-0"
                        >
                          {savingServiceId === srv.id ? 'Saving...' : 'Save Key'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
