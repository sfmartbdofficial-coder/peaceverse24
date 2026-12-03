import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  TrendingUp,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Globe,
  CreditCard,
  Eye,
  MousePointerClick,
  BarChart3,
  Image as ImageIcon,
  Video,
  Link as LinkIcon,
  ShieldCheck,
  Users,
  ArrowRight,
  Clock,
  RefreshCw,
  Pause,
  Play,
  Heart,
  MessageCircle,
  Share2,
  UserPlus,
  Tv,
} from 'lucide-react';
import {
  BoostCampaignRecord,
  BoostGoalType,
  PostItem,
  UserProfile,
} from '../../types';
import {
  SERVER_BOOST_PLANS,
  ServerBoostCatalogItem,
  computeLocalPrice,
} from '../../data/paymentCatalog';
import { useGeoPayment } from '../../utils/geoPayment';
import { uploadMediaFile, useResolvedMediaUrl } from '../../lib/mediaStorage';
import { sanitizeInput } from '../../utils/security';

interface BoostPostModalProps {
  isOpen: boolean;
  initialPost?: PostItem | null;
  initialMode?: 'upload' | 'existing' | 'channel';
  triggeredFromUpload?: boolean;
  userProfile: UserProfile;
  availablePosts: PostItem[];
  onClose: () => void;
  onBoostActivated: (campaign: BoostCampaignRecord) => void;
  onCampaignStatusChange?: () => void;
}

interface PendingBoostSandbox {
  gateway: 'aamarpay' | 'paddle';
  tranId: string;
  previewToken: string;
  planTitle: string;
  formattedAmount: string;
  currency: string;
  countryName: string;
}

const TARGET_REGIONS = [
  { id: 'Worldwide', label: 'Worldwide (সারা বিশ্ব)' },
  { id: 'Bangladesh Only', label: 'Bangladesh Only (শুধু বাংলাদেশ)' },
  { id: 'South Asia (BD, IN, PK)', label: 'South Asia (BD · IN · PK)' },
  { id: 'Middle East (SA, AE, QA, KW)', label: 'Middle East (Saudi · UAE · Qatar)' },
  { id: 'West (US, UK, EU, CA, AU)', label: 'USA · UK · Europe · Canada' },
];

const BOOST_GOALS: { id: BoostGoalType; label: string; ctaDefault: string }[] = [
  { id: 'views', label: 'More Video & Photo Views', ctaDefault: 'Watch Now' },
  { id: 'followers', label: 'Followers & Profile Visits', ctaDefault: 'Follow / Visit' },
  { id: 'website', label: 'Shop / Website Traffic', ctaDefault: 'Visit Website' },
  { id: 'whatsapp', label: 'WhatsApp / Direct Contact', ctaDefault: 'Message Now' },
];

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

function getOrCreateStableAdvertiserId(userProfile: UserProfile): string {
  if (userProfile.id && !userProfile.id.startsWith('guest')) {
    return userProfile.id;
  }
  try {
    const key = 'peaceverse_advertiser_guest_id';
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const generated = `guest_adv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    window.localStorage.setItem(key, generated);
    return generated;
  } catch {
    return userProfile.id || 'guest-advertiser';
  }
}

export const BoostPostModal: React.FC<BoostPostModalProps> = ({
  isOpen,
  initialPost,
  initialMode,
  triggeredFromUpload = false,
  userProfile,
  availablePosts,
  onClose,
  onBoostActivated,
  onCampaignStatusChange,
}) => {
  const {
    region,
    countryCode,
    countryProfile,
    countries,
    setCountryCode,
  } = useGeoPayment();

  const [tab, setTab] = useState<'create' | 'campaigns'>('create');
  const [selectedPlan, setSelectedPlan] = useState<ServerBoostCatalogItem>(SERVER_BOOST_PLANS[1]);
  const [sourceMode, setSourceMode] = useState<'existing' | 'upload' | 'channel'>('upload');
  const [selectedPostId, setSelectedPostId] = useState<string>('');
  const [customTitle, setCustomTitle] = useState<string>('');
  const [advertiserName, setAdvertiserName] = useState<string>('');
  const [channelHandle, setChannelHandle] = useState<string>('');
  const [channelCategory, setChannelCategory] = useState<string>('Islamic Education');
  const [customMediaFile, setCustomMediaFile] = useState<File | null>(null);
  const [customMediaType, setCustomMediaType] = useState<'video' | 'image'>('image');
  const [customPreviewUrl, setCustomPreviewUrl] = useState<string>('');
  const [targetRegion, setTargetRegion] = useState<string>('Worldwide');
  const [goal, setGoal] = useState<BoostGoalType>('views');
  const [ctaLabel, setCtaLabel] = useState<string>('Watch Now');
  const [ctaUrl, setCtaUrl] = useState<string>('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pendingSandbox, setPendingSandbox] = useState<PendingBoostSandbox | null>(null);

  const [myCampaigns, setMyCampaigns] = useState<BoostCampaignRecord[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  const [togglingCampaignId, setTogglingCampaignId] = useState<string | null>(null);

  const stableUserId = useMemo(
    () => getOrCreateStableAdvertiserId(userProfile),
    [userProfile]
  );

  const insightsTotals = useMemo(() => {
    let reach = 0;
    let impressions = 0;
    let views = 0;
    let clicks = 0;
    let engagement = 0;
    for (const c of myCampaigns) {
      const cImpressions = c.impressions || 0;
      const cReach = c.reach ?? cImpressions;
      const cViews = c.videoViews ?? c.clicks ?? 0;
      const cClicks = c.clicks || 0;
      const cEngage =
        (c.likes || 0) +
        (c.comments || 0) +
        (c.shares || 0) +
        (c.follows || 0) +
        cClicks;
      reach += cReach;
      impressions += cImpressions;
      views += cViews;
      clicks += cClicks;
      engagement += cEngage;
    }
    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(1) : '0.0';
    return { reach, impressions, views, clicks, engagement, ctr };
  }, [myCampaigns]);

  const selectedPost = useMemo(
    () => availablePosts.find((p) => p.id === selectedPostId) || null,
    [availablePosts, selectedPostId]
  );

  const resolvedSelectedThumb = useResolvedMediaUrl(
    selectedPost?.thumbnailUrl ||
      (selectedPost?.mediaType === 'image' ? selectedPost?.mediaUrl : undefined)
  );
  const resolvedSelectedMedia = useResolvedMediaUrl(selectedPost?.mediaUrl);

  const loadMyCampaigns = React.useCallback(async () => {
    setLoadingCampaigns(true);
    try {
      const res = await fetch(
        `/api/boosts/mine?userId=${encodeURIComponent(stableUserId)}`,
        { cache: 'no-store' }
      );
      const data: any = await res.json().catch(() => null);
      if (data?.ok && Array.isArray(data.campaigns)) {
        setMyCampaigns(data.campaigns);
      }
    } catch {
      // ignore network error
    } finally {
      setLoadingCampaigns(false);
    }
  }, [stableUserId]);

  useEffect(() => {
    if (!isOpen) return;
    setTab('create');
    setErrorMsg(null);
    setSuccessMsg(null);
    setPendingSandbox(null);

    const defaultAdvertiser =
      userProfile.channelName ||
      (userProfile.name && userProfile.name !== 'Member' ? userProfile.name : 'Peaceverse24 Sponsor');
    setAdvertiserName(defaultAdvertiser);
    setChannelHandle(
      (userProfile.channelHandle || userProfile.username || defaultAdvertiser)
        .replace(/^@+/, '')
        .replace(/\s+/g, '')
        .toLowerCase()
    );
    setChannelCategory(userProfile.channelCategory || 'Islamic Education');

    if (initialMode === 'channel') {
      setSourceMode('channel');
      setCustomTitle(
        userProfile.bio?.trim() ||
          `${defaultAdvertiser} — চ্যানেলটি ফলো করুন ও নতুন ভিডিও দেখুন`
      );
      setCustomMediaType('image');
      setTargetRegion(countryCode === 'BD' ? 'Bangladesh Only' : 'Worldwide');
      setGoal('followers');
      setCtaLabel('Visit Channel');
    } else if (initialPost) {
      setSourceMode('existing');
      setSelectedPostId(initialPost.id);
      setCustomTitle(initialPost.contentBangla || '');
      setCustomMediaType(initialPost.mediaType === 'image' ? 'image' : 'video');
      setTargetRegion(countryCode === 'BD' ? 'Bangladesh Only' : 'Worldwide');
      setGoal('views');
      setCtaLabel(initialPost.mediaType === 'image' ? 'Learn More' : 'Watch Now');
    } else if (availablePosts.length > 0 && !userProfile.isCreator) {
      // Allow non-channel users to either upload fresh photo/video right away or pick any post
      setSourceMode('upload');
      setSelectedPostId(availablePosts[0].id);
      setCustomTitle('');
      setTargetRegion(countryCode === 'BD' ? 'Bangladesh Only' : 'Worldwide');
    } else if (availablePosts.length > 0) {
      setSourceMode('existing');
      setSelectedPostId(availablePosts[0].id);
      setCustomTitle(availablePosts[0].contentBangla || '');
      setTargetRegion(countryCode === 'BD' ? 'Bangladesh Only' : 'Worldwide');
    } else {
      setSourceMode('upload');
      setSelectedPostId('');
    }
    void loadMyCampaigns();
  }, [isOpen, initialPost, initialMode, userProfile, availablePosts, countryCode, loadMyCampaigns]);

  const localizedPlans = useMemo(
    () =>
      SERVER_BOOST_PLANS.map((plan) => ({
        ...plan,
        price: computeLocalPrice(plan.bdt, plan.usd, countryProfile),
      })),
    [countryProfile]
  );

  if (!isOpen) return null;

  const isBD = region === 'BD' || countryCode === 'BD';
  const activePricing =
    localizedPlans.find((p) => p.id === selectedPlan.id)?.price ||
    computeLocalPrice(selectedPlan.bdt, selectedPlan.usd, countryProfile);

  const handlePickCustomFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) {
      setErrorMsg('অনুগ্রহ করে সঠিক ছবি (JPG, PNG, WebP) অথবা ভিডিও (MP4, MOV) সিলেক্ট করুন।');
      return;
    }
    if (customPreviewUrl && customPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customPreviewUrl);
    }
    setCustomMediaType(isImage ? 'image' : 'video');
    setCustomMediaFile(file);
    setCustomPreviewUrl(URL.createObjectURL(file));
    if (!customTitle.trim()) {
      setCustomTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 90));
    }
  };

  const claimAndFinishBoost = async (tranId: string, gatewayLabel: string) => {
    const verifyRes = await fetch(`/api/payments/verify?tran_id=${encodeURIComponent(tranId)}`, {
      cache: 'no-store',
    });
    const verifyData: any = await verifyRes.json().catch(() => null);
    if (!verifyRes.ok || !verifyData?.ok || !verifyData?.paid || !verifyData?.boostCampaign) {
      throw new Error(verifyData?.error || 'Boost payment verification failed.');
    }
    const campaign = verifyData.boostCampaign as BoostCampaignRecord;
    setPendingSandbox(null);
    setSuccessMsg(
      `অভিনন্দন! আপনার পোস্ট বুস্ট চালু হয়েছে (${selectedPlan.durationDays} দিন · ${verifyData.formattedAmount} · ${gatewayLabel})।`
    );
    onBoostActivated(campaign);
    await loadMyCampaigns();
    setTab('campaigns');
  };

  const handleToggleCampaignStatus = async (camp: BoostCampaignRecord) => {
    if (camp.status === 'ended' || togglingCampaignId) return;
    const nextStatus: 'active' | 'paused' = camp.status === 'active' ? 'paused' : 'active';
    setErrorMsg(null);
    setTogglingCampaignId(camp.id);
    try {
      const res = await fetch(`/api/boosts/${encodeURIComponent(camp.id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: stableUserId, status: nextStatus }),
      });
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.campaign) {
        throw new Error(data?.error || 'Could not update boost status.');
      }
      setMyCampaigns((prev) =>
        prev.map((item) => (item.id === camp.id ? data.campaign : item))
      );
      onCampaignStatusChange?.();
    } catch (err: any) {
      setErrorMsg(err?.message || 'বুস্ট স্ট্যাটাস পরিবর্তন করা যায়নি।');
    } finally {
      setTogglingCampaignId(null);
    }
  };

  const handleStartBoostCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedTitle = sanitizeInput(
      (customTitle || selectedPost?.contentBangla || '').trim(),
      140
    );
    if (!trimmedTitle) {
      setErrorMsg('পোস্ট বুস্ট করার জন্য একটি টাইটেল বা ক্যাপশন লিখুন।');
      return;
    }

    if (sourceMode === 'upload' && !customMediaFile) {
      setErrorMsg('বুস্ট করার জন্য আপনার ফোনের গ্যালারি থেকে একটি ছবি বা ভিডিও সিলেক্ট করুন।');
      return;
    }

    const trimmedUrl = ctaUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setErrorMsg('লিংক দিলে অবশ্যই https:// দিয়ে শুরু সঠিক ওয়েবসাইট বা WhatsApp লিংক দিন।');
      return;
    }

    setBusy(true);
    try {
      let mediaUrl: string | undefined;
      let thumbnailUrl: string | undefined;
      let mediaType: 'video' | 'image' = customMediaType;
      let postId: string | undefined;

      if (sourceMode === 'channel') {
        if (customMediaFile) {
          mediaUrl = await uploadMediaFile(customMediaFile, {
            mimeType: customMediaFile.type || (mediaType === 'image' ? 'image/jpeg' : 'video/mp4'),
            fileName: trimmedTitle,
          });
          if (mediaType === 'image') {
            thumbnailUrl = mediaUrl;
          }
        } else {
          mediaType = 'image';
          thumbnailUrl =
            userProfile.coverPhoto ||
            userProfile.channelAvatar ||
            userProfile.avatar ||
            '/assets/halal_sponsor_banner.jpg';
          mediaUrl = thumbnailUrl;
        }
      } else if (sourceMode === 'upload' && customMediaFile) {
        mediaUrl = await uploadMediaFile(customMediaFile, {
          mimeType: customMediaFile.type || (mediaType === 'image' ? 'image/jpeg' : 'video/mp4'),
          fileName: trimmedTitle,
        });
        if (mediaType === 'image') {
          thumbnailUrl = mediaUrl;
        }
      } else if (selectedPost) {
        postId = selectedPost.id;
        mediaType = selectedPost.mediaType === 'image' ? 'image' : 'video';
        mediaUrl = selectedPost.mediaUrl;
        thumbnailUrl =
          selectedPost.thumbnailUrl ||
          (selectedPost.mediaType === 'image' ? selectedPost.mediaUrl : undefined) ||
          (selectedPost.youtubeId
            ? `https://i.ytimg.com/vi/${selectedPost.youtubeId}/hqdefault.jpg`
            : undefined);
      }

      const boostDraft = {
        postId,
        promotionType: (sourceMode === 'channel' ? 'channel' : 'post') as 'post' | 'channel',
        channelHandle: sourceMode === 'channel' ? sanitizeInput(channelHandle.trim(), 50) : undefined,
        channelCategory:
          sourceMode === 'channel' ? sanitizeInput(channelCategory.trim(), 40) : undefined,
        title: trimmedTitle,
        mediaType,
        mediaUrl,
        thumbnailUrl,
        advertiserName: sanitizeInput(advertiserName.trim() || 'Peaceverse24 Sponsor', 80),
        advertiserAvatar: userProfile.channelAvatar || userProfile.avatar,
        hasChannel: Boolean(userProfile.isCreator || sourceMode === 'channel'),
        targetRegion,
        goal,
        ctaLabel: sanitizeInput(
          ctaLabel.trim() || (sourceMode === 'channel' ? 'Visit Channel' : 'Watch Now'),
          32
        ),
        ctaUrl: trimmedUrl || undefined,
      };

      if (isBD) {
        const res = await fetch('/api/payments/aamarpay/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            countryCode: 'BD',
            itemId: selectedPlan.id,
            userId: stableUserId,
            userName: boostDraft.advertiserName,
            userEmail: userProfile.email,
            boostDraft,
          }),
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || 'aamarPay বুস্ট পেমেন্ট শুরু করা যায়নি।');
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
            planTitle: selectedPlan.titleBn,
            formattedAmount: data.formattedAmount || activePricing.formattedDisplay,
            currency: 'BDT',
            countryName: 'Bangladesh',
          });
          return;
        }
      } else {
        const res = await fetch('/api/payments/paddle/create-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            countryCode: countryProfile.code,
            itemId: selectedPlan.id,
            userId: stableUserId,
            userName: boostDraft.advertiserName,
            userEmail: userProfile.email,
            boostDraft,
          }),
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || 'Paddle বুস্ট পেমেন্ট শুরু করা যায়নি।');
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
                        await claimAndFinishBoost(data.tranId, `Paddle (${data.displayCurrency})`);
                      } catch (err: any) {
                        setErrorMsg(err?.message || 'Paddle পেমেন্ট ভেরিফিকেশন ব্যর্থ হয়েছে।');
                      }
                    }
                  },
                });
                Paddle.Checkout.open({ transactionId: data.transactionId });
                return;
              }
            } catch {
              // Fallback to checkout URL below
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
            planTitle: selectedPlan.title,
            formattedAmount: data.formattedDisplay || activePricing.formattedDisplay,
            currency: data.displayCurrency || countryProfile.currency,
            countryName: countryProfile.name,
          });
          return;
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'বুস্ট পেমেন্ট শুরু করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSandboxBoost = async () => {
    if (!pendingSandbox) return;
    setBusy(true);
    setErrorMsg(null);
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
        throw new Error(data?.error || 'টেস্ট পেমেন্ট কনফার্ম হয়নি।');
      }
      const label =
        pendingSandbox.gateway === 'aamarpay'
          ? 'aamarPay (BDT)'
          : `Paddle (${pendingSandbox.currency})`;
      await claimAndFinishBoost(pendingSandbox.tranId, label);
    } catch (err: any) {
      setErrorMsg(err?.message || 'পেমেন্ট যাচাই করা যায়নি।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-3xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-[#16A34A] text-white flex items-center justify-center shrink-0 shadow-xs">
              <TrendingUp className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 truncate">
                Boost Post &amp; Promote
              </h2>
              <p className="text-xs text-zinc-600 truncate">
                চ্যানেল ছাড়াই যেকোনো ভিডিও বা ছবি বুস্ট করুন · দেশ অনুযায়ী লোকাল কারেন্সি
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {triggeredFromUpload && (
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-3.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold cursor-pointer"
              >
                Skip to Feed
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close boost modal"
              className="w-11 h-11 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Post-Upload Confirmation Notice */}
        {triggeredFromUpload && (
          <div className="px-4 sm:px-6 py-3 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
              <p className="text-xs font-bold text-emerald-950">
                আপনার ভিডিও/ছবি পাবলিশ হয়েছে! আরও বেশি দর্শকের কাছে পৌঁছাতে এখনই Boost করুন।
              </p>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-zinc-200 bg-zinc-50 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              tab === 'create'
                ? 'bg-zinc-950 text-white'
                : 'bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-100'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Create Boost</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('campaigns');
              void loadMyCampaigns();
            }}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              tab === 'campaigns'
                ? 'bg-zinc-950 text-white'
                : 'bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-100'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Insights &amp; Campaigns ({myCampaigns.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-xs font-bold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {tab === 'create' ? (
            <form onSubmit={handleStartBoostCheckout} className="space-y-5">
              {/* 1. No-Channel Notice & Media Source Toggle */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-zinc-950">
                    1. Select or Upload Video / Photo
                  </h3>
                  <span className="text-xs text-zinc-500">
                    {userProfile.isCreator
                      ? `Channel: ${userProfile.channelName || userProfile.name}`
                      : 'Channel ছাড়াই Boost চালু করতে পারবেন'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-zinc-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSourceMode('upload')}
                    className={`min-h-[44px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      sourceMode === 'upload'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    <Upload className="w-4 h-4 text-[#16A34A]" />
                    <span>Upload Photo/Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceMode('existing')}
                    disabled={availablePosts.length === 0}
                    className={`min-h-[44px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                      sourceMode === 'existing'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    <Video className="w-4 h-4 text-[#DC2626]" />
                    <span>Pick Uploaded Post</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSourceMode('channel');
                      setGoal('followers');
                      setCtaLabel('Visit Channel');
                      if (!customTitle.trim()) {
                        setCustomTitle(
                          userProfile.bio?.trim() ||
                            `${advertiserName || userProfile.channelName || 'My Channel'} — চ্যানেলটি ফলো করুন ও নতুন ভিডিও দেখুন`
                        );
                      }
                    }}
                    className={`min-h-[44px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      sourceMode === 'channel'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    <Tv className="w-4 h-4 text-[#16A34A]" />
                    <span>Promote Channel</span>
                  </button>
                </div>

                {sourceMode === 'channel' ? (
                  <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={userProfile.channelAvatar || userProfile.avatar || '/icon-192.png'}
                        alt={advertiserName || 'Channel'}
                        className="w-12 h-12 rounded-2xl object-cover border border-emerald-300 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold text-zinc-950 truncate">
                          {advertiserName || userProfile.channelName || 'Your Channel Promotion'}
                        </p>
                        <p className="text-xs text-emerald-900 truncate">
                          @{channelHandle || 'peacecreator'} · {channelCategory || 'Creator Channel'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1">
                          Channel @Handle
                        </label>
                        <input
                          type="text"
                          value={channelHandle}
                          onChange={(e) => setChannelHandle(e.target.value)}
                          placeholder="yourchannel"
                          maxLength={50}
                          className="w-full h-10 px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-900 focus:outline-none focus:border-[#16A34A]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1">
                          Channel Category (ক্যাটাগরি)
                        </label>
                        <input
                          type="text"
                          value={channelCategory}
                          onChange={(e) => setChannelCategory(e.target.value)}
                          placeholder="Islamic Education / Nasheed / Vlog"
                          maxLength={40}
                          className="w-full h-10 px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-900 focus:outline-none focus:border-[#16A34A]"
                        />
                      </div>
                    </div>

                    <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-dashed border-emerald-300 bg-white cursor-pointer hover:border-[#16A34A]">
                      <input
                        type="file"
                        accept="image/*,video/*"
                        onChange={handlePickCustomFile}
                        disabled={busy}
                        className="hidden"
                      />
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ImageIcon className="w-4 h-4 text-[#16A34A] shrink-0" />
                        <span className="text-xs font-bold text-zinc-800 truncate">
                          {customMediaFile
                            ? `Selected: ${customMediaFile.name}`
                            : 'Optional: Upload Channel Cover / Intro Video (নতুবা চ্যানেল কভার অটো-ইউজ হবে)'}
                        </span>
                      </div>
                      <span className="text-xs font-extrabold text-[#16A34A] shrink-0">Choose</span>
                    </label>
                  </div>
                ) : sourceMode === 'upload' ? (
                  <label className="block border-2 border-dashed border-zinc-300 hover:border-[#16A34A] rounded-2xl p-4 bg-zinc-50 cursor-pointer transition-colors text-center">
                    <input
                      type="file"
                      accept="image/*,video/*"
                      onChange={handlePickCustomFile}
                      disabled={busy}
                      className="hidden"
                    />
                    {customPreviewUrl ? (
                      <div className="space-y-2">
                        {customMediaType === 'image' ? (
                          <img
                            src={customPreviewUrl}
                            alt="Selected boost photo"
                            className="w-full max-h-52 rounded-xl object-contain bg-zinc-950 mx-auto"
                          />
                        ) : (
                          <video
                            src={customPreviewUrl}
                            controls
                            className="w-full max-h-48 rounded-xl bg-black mx-auto"
                          />
                        )}
                        <p className="text-xs font-bold text-[#16A34A] inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{customMediaFile?.name} (Click to change)</span>
                        </p>
                      </div>
                    ) : (
                      <div className="py-4 space-y-1.5">
                        <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-[#16A34A] flex items-center justify-center mx-auto">
                          <ImageIcon className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-extrabold text-zinc-950">
                          নতুন ছবি বা ভিডিও আপলোড করে বুস্ট করুন
                        </p>
                        <p className="text-xs text-zinc-500">
                          চ্যানেল খোলা না থাকলেও সরাসরি JPG, PNG, MP4, MOV দিয়ে বুস্ট করতে পারবেন
                        </p>
                      </div>
                    )}
                  </label>
                ) : (
                  <div className="space-y-3">
                    <select
                      value={selectedPostId}
                      onChange={(e) => {
                        const chosen = availablePosts.find((p) => p.id === e.target.value);
                        setSelectedPostId(e.target.value);
                        if (chosen) {
                          setCustomTitle(chosen.contentBangla || '');
                        }
                      }}
                      className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 bg-white text-sm font-semibold text-zinc-900 focus:outline-none focus:border-[#16A34A]"
                    >
                      {availablePosts.slice(0, 30).map((p) => (
                        <option key={p.id} value={p.id}>
                          {(p.mediaType === 'image' ? 'Photo: ' : 'Video: ') +
                            (p.contentBangla || p.author.name).slice(0, 70)}
                        </option>
                      ))}
                    </select>

                    {selectedPost && (
                      <div className="flex items-center gap-3 p-3 rounded-2xl border border-zinc-200 bg-zinc-50">
                        <div className="w-24 aspect-video rounded-xl overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
                          {resolvedSelectedThumb ? (
                            <img
                              src={resolvedSelectedThumb}
                              alt={selectedPost.contentBangla}
                              className="w-full h-full object-cover"
                            />
                          ) : resolvedSelectedMedia ? (
                            <video
                              src={resolvedSelectedMedia}
                              muted
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Video className="w-5 h-5 text-white/70" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-zinc-950 line-clamp-2">
                            {selectedPost.contentBangla}
                          </p>
                          <p className="text-xs text-zinc-500 mt-1 truncate">
                            {selectedPost.author.name} ·{' '}
                            {selectedPost.mediaType === 'image' ? 'Photo Post' : 'Video Post'}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Title & Advertiser Display Name */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Ad Headline / Post Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="আপনার ভিডিও বা ছবির আকর্ষণীয় শিরোনাম..."
                      maxLength={140}
                      className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Sponsor / Promoter Name
                    </label>
                    <input
                      type="text"
                      value={advertiserName}
                      onChange={(e) => setAdvertiserName(e.target.value)}
                      placeholder="আপনার নাম বা ব্যবসার নাম"
                      maxLength={80}
                      className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Target Audience, Goal & Action Link */}
              <div className="pt-2 border-t border-zinc-200 space-y-3">
                <h3 className="text-sm font-extrabold text-zinc-950 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#16A34A]" />
                  <span>2. Audience, Goal &amp; Action Button</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Target Region (টার্গেট এলাকা)
                    </label>
                    <select
                      value={targetRegion}
                      onChange={(e) => setTargetRegion(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-900 focus:outline-none focus:border-[#16A34A]"
                    >
                      {TARGET_REGIONS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Campaign Goal (উদ্দেশ্য)
                    </label>
                    <select
                      value={goal}
                      onChange={(e) => {
                        const nextGoal = e.target.value as BoostGoalType;
                        setGoal(nextGoal);
                        const found = BOOST_GOALS.find((g) => g.id === nextGoal);
                        if (found) setCtaLabel(found.ctaDefault);
                      }}
                      className="w-full h-11 px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-900 focus:outline-none focus:border-[#16A34A]"
                    >
                      {BOOST_GOALS.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Button Label
                    </label>
                    <input
                      type="text"
                      value={ctaLabel}
                      onChange={(e) => setCtaLabel(e.target.value)}
                      placeholder="Watch Now / Shop Now"
                      maxLength={32}
                      className="w-full h-11 px-3.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-900 focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Action Link (Optional https:// URL)
                    </label>
                    <div className="flex items-center h-11 px-3 rounded-xl border border-zinc-200 focus-within:border-[#16A34A]">
                      <LinkIcon className="w-4 h-4 text-zinc-400 mr-2 shrink-0" />
                      <input
                        type="url"
                        value={ctaUrl}
                        onChange={(e) => setCtaUrl(e.target.value)}
                        placeholder="https://wa.me/... or https://yourshop.com"
                        className="w-full bg-transparent text-xs text-zinc-900 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Country Selector + Localized Currency Boost Packages */}
              <div className="pt-2 border-t border-zinc-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-zinc-950 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#16A34A]" />
                    <span>3. Country &amp; Local Currency Budget</span>
                  </h3>
                  <select
                    value={countryProfile.code}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Select country currency"
                    className="h-10 px-3 rounded-xl border border-zinc-200 bg-zinc-50 text-xs font-bold text-zinc-900 focus:outline-none focus:border-[#16A34A] cursor-pointer"
                  >
                    {countries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.name} ({c.currency})
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-xs text-zinc-600">
                  {isBD
                    ? 'Bangladesh: aamarPay (bKash · Nagad · Rocket · Upay · Cards) — BDT ৳'
                    : `${countryProfile.flag} ${countryProfile.name}: ${countryProfile.localMethodsLabel}`}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {localizedPlans.map((plan) => {
                    const active = selectedPlan.id === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedPlan(plan)}
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 min-h-[76px] ${
                          active
                            ? 'border-[#16A34A] bg-emerald-50/70 ring-1 ring-[#16A34A]/30'
                            : 'border-zinc-200 bg-white hover:border-zinc-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-zinc-950">
                            {plan.titleBn}
                          </p>
                          <p className="text-xs text-zinc-600 mt-0.5 tabular-nums">
                            Est. {plan.estimatedReachMin.toLocaleString()}–
                            {plan.estimatedReachMax.toLocaleString()} Reach · {plan.durationDays} Days
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-base font-extrabold text-[#16A34A] tabular-nums">
                            {plan.price.formattedDisplay}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {countryProfile.currency}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sandbox Confirmation Card or Checkout CTA */}
              {pendingSandbox ? (
                <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-amber-950">
                        {pendingSandbox.gateway === 'aamarpay'
                          ? 'aamarPay Sandbox Test Checkout'
                          : `Paddle ${pendingSandbox.currency} Sandbox Test Checkout`}
                      </p>
                      <p className="text-xs text-amber-900 mt-0.5">
                        Plan: {pendingSandbox.planTitle} · Amount: {pendingSandbox.formattedAmount} (
                        {pendingSandbox.countryName})
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConfirmSandboxBoost}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Confirm Boost Payment ({pendingSandbox.formattedAmount})</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPendingSandbox(null)}
                      className="min-h-[44px] px-4 rounded-xl bg-white border border-zinc-300 text-zinc-800 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-5 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer transition-colors"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Starting Checkout...</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      <span className="tabular-nums">
                        Pay {activePricing.formattedDisplay} via{' '}
                        {isBD ? 'aamarPay (bKash/Nagad)' : `Paddle (${countryProfile.currency})`} &amp;
                        Boost Now
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}
            </form>
          ) : (
            /* Full Boost Insights & Campaigns Dashboard */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-zinc-950">
                    Boost Insights &amp; Performance (লাইভ ফলাফল)
                  </h3>
                  <p className="text-xs text-zinc-500">
                    রিচ, ভিউ, ক্লিক, CTR এবং লাইক/কমেন্ট/শেয়ার এনগেজমেন্ট এক জায়গায় দেখুন
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadMyCampaigns()}
                  disabled={loadingCampaigns}
                  className="min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingCampaigns ? 'animate-spin' : ''}`} />
                  <span>Refresh Insights</span>
                </button>
              </div>

              {myCampaigns.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50">
                    <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide">
                      Total Reach
                    </p>
                    <p className="text-lg font-extrabold text-zinc-950 tabular-nums mt-0.5">
                      {insightsTotals.reach.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {insightsTotals.impressions.toLocaleString()} Impressions
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50">
                    <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide">
                      Post / Video Views
                    </p>
                    <p className="text-lg font-extrabold text-zinc-950 tabular-nums mt-0.5">
                      {insightsTotals.views.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-zinc-500">Active plays &amp; opens</p>
                  </div>

                  <div className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50">
                    <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide">
                      Link &amp; Ad Clicks
                    </p>
                    <p className="text-lg font-extrabold text-[#16A34A] tabular-nums mt-0.5">
                      {insightsTotals.clicks.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-zinc-600 font-semibold tabular-nums">
                      {insightsTotals.ctr}% Avg CTR
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50">
                    <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide">
                      Total Engagement
                    </p>
                    <p className="text-lg font-extrabold text-zinc-950 tabular-nums mt-0.5">
                      {insightsTotals.engagement.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-zinc-500">Likes · Comments · Shares</p>
                  </div>
                </div>
              )}

              {loadingCampaigns && myCampaigns.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#16A34A]" />
                  <span>Loading boost insights...</span>
                </div>
              ) : myCampaigns.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <TrendingUp className="w-9 h-9 text-zinc-300 mx-auto" />
                  <p className="text-sm font-extrabold text-zinc-900">
                    এখনো কোনো Boost Campaign চালু করা হয়নি
                  </p>
                  <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                    চ্যানেল ছাড়াই আপনার যেকোনো ছবি বা ভিডিও বুস্ট করে রিচ, ক্লিক ও এনগেজমেন্ট লাইভ দেখুন।
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('create')}
                    className="min-h-[44px] px-5 rounded-xl bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Create First Boost
                  </button>
                </div>
              ) : (
                myCampaigns.map((camp) => {
                  const daysLeft = Math.max(
                    0,
                    Math.ceil((Date.parse(camp.expiresAt) - Date.now()) / (24 * 60 * 60 * 1000))
                  );
                  const impressions = camp.impressions || 0;
                  const reach = camp.reach ?? impressions;
                  const clicks = camp.clicks || 0;
                  const videoViews = camp.videoViews ?? clicks;
                  const likes = camp.likes || 0;
                  const comments = camp.comments || 0;
                  const shares = camp.shares || 0;
                  const follows = camp.follows || 0;
                  const engagementTotal = likes + comments + shares + follows + clicks;
                  const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(1) : '0.0';
                  const planMeta = SERVER_BOOST_PLANS.find((p) => p.id === camp.planId);
                  const reachGoalMax =
                    camp.estimatedReachMax || planMeta?.estimatedReachMax || 5000;
                  const reachPct = Math.min(100, Math.round((reach / reachGoalMax) * 100));
                  const cpcValue =
                    clicks > 0 && camp.amountPaid > 0
                      ? (camp.amountPaid / clicks).toFixed(2)
                      : null;
                  const statusColor =
                    camp.status === 'active'
                      ? 'text-[#16A34A]'
                      : camp.status === 'paused'
                      ? 'text-amber-700'
                      : 'text-zinc-500';
                  const statusLabel =
                    camp.status === 'active'
                      ? 'Active'
                      : camp.status === 'paused'
                      ? 'Paused'
                      : 'Ended';

                  return (
                    <div
                      key={camp.id}
                      className="p-4 rounded-2xl border border-zinc-200 bg-white space-y-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="text-sm font-extrabold text-zinc-950 truncate">
                            {camp.title}
                          </h4>
                          <p className="text-xs text-zinc-600 mt-0.5 truncate">
                            {camp.advertiserName} · {camp.targetRegion} ·{' '}
                            {camp.promotionType === 'channel'
                              ? 'Channel Promotion'
                              : camp.hasChannel
                              ? 'Channel Post'
                              : 'Direct Boost'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className={`text-xs font-extrabold ${statusColor}`}>
                            {statusLabel}
                          </span>
                          <p className="text-xs font-extrabold text-zinc-900 tabular-nums">
                            {camp.formattedAmount}
                          </p>
                        </div>
                      </div>

                      {/* Target Reach Progress Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-600 tabular-nums">
                          <span>
                            Reach Progress: {reach.toLocaleString()} /{' '}
                            {reachGoalMax.toLocaleString()} Est. Goal
                          </span>
                          <span className="text-zinc-900 font-bold">{reachPct}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-zinc-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#16A34A] transition-all duration-300"
                            style={{ width: `${Math.max(reach > 0 ? 3 : 0, reachPct)}%` }}
                          />
                        </div>
                      </div>

                      {/* 6-Metric Insights Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                        <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                          <p className="text-[11px] text-zinc-500 font-semibold flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-[#16A34A]" />
                            <span>People Reached</span>
                          </p>
                          <p className="text-sm font-extrabold text-zinc-950 tabular-nums mt-0.5">
                            {reach.toLocaleString()}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                          <p className="text-[11px] text-zinc-500 font-semibold flex items-center gap-1">
                            <Eye className="w-3.5 h-3.5 text-zinc-600" />
                            <span>Impressions</span>
                          </p>
                          <p className="text-sm font-extrabold text-zinc-950 tabular-nums mt-0.5">
                            {impressions.toLocaleString()}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                          <p className="text-[11px] text-zinc-500 font-semibold flex items-center gap-1">
                            <Video className="w-3.5 h-3.5 text-[#DC2626]" />
                            <span>Post / Video Views</span>
                          </p>
                          <p className="text-sm font-extrabold text-zinc-950 tabular-nums mt-0.5">
                            {videoViews.toLocaleString()}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                          <p className="text-[11px] text-zinc-500 font-semibold flex items-center gap-1">
                            <MousePointerClick className="w-3.5 h-3.5 text-[#16A34A]" />
                            <span>Clicks · CTR</span>
                          </p>
                          <p className="text-sm font-extrabold text-zinc-950 tabular-nums mt-0.5">
                            {clicks.toLocaleString()} · {ctr}%
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                          <p className="text-[11px] text-zinc-500 font-semibold flex items-center gap-1">
                            <TrendingUp className="w-3.5 h-3.5 text-[#16A34A]" />
                            <span>Engagement</span>
                          </p>
                          <p className="text-sm font-extrabold text-zinc-950 tabular-nums mt-0.5">
                            {engagementTotal.toLocaleString()}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                          <p className="text-[11px] text-zinc-500 font-semibold flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-zinc-600" />
                            <span>Cost/Click · Left</span>
                          </p>
                          <p className="text-sm font-extrabold text-zinc-950 tabular-nums mt-0.5">
                            {cpcValue ? `${cpcValue} ${camp.currency}` : '—'} · {daysLeft}d
                          </p>
                        </div>
                      </div>

                      {/* Engagement Breakdown + Pause/Resume Control */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100">
                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5 text-[#DC2626]" />
                            <span>{likes.toLocaleString()} Likes</span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="w-3.5 h-3.5 text-zinc-500" />
                            <span>{comments.toLocaleString()} Comments</span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Share2 className="w-3.5 h-3.5 text-zinc-500" />
                            <span>{shares.toLocaleString()} Shares</span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <UserPlus className="w-3.5 h-3.5 text-[#16A34A]" />
                            <span>{follows.toLocaleString()} Follows</span>
                          </span>
                        </div>

                        {camp.status !== 'ended' && (
                          <button
                            type="button"
                            disabled={togglingCampaignId === camp.id}
                            onClick={() => void handleToggleCampaignStatus(camp)}
                            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 ${
                              camp.status === 'active'
                                ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-900'
                                : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                            }`}
                          >
                            {togglingCampaignId === camp.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : camp.status === 'active' ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {camp.status === 'active' ? 'Pause Boost' : 'Resume Boost'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
