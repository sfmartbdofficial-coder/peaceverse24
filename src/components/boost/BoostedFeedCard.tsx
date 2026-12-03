import React, { useEffect, useRef } from 'react';
import { ArrowUpRight, Check, Play, ShieldCheck, TrendingUp, Tv, UserPlus } from 'lucide-react';
import { BoostCampaignRecord } from '../../types';
import { useResolvedMediaUrl } from '../../lib/mediaStorage';

interface BoostedFeedCardProps {
  campaign: BoostCampaignRecord;
  variant?: 'feed' | 'watch';
  isChannelFollowed?: boolean;
  onOpenPost?: (postId: string) => void;
  onWatchCampaign?: (campaign: BoostCampaignRecord) => void;
  onOpenChannel?: (campaign: BoostCampaignRecord) => void;
  onFollowChannel?: (campaign: BoostCampaignRecord) => void;
  onOpenBoostModal?: () => void;
}

function getSafeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export const BoostedFeedCard: React.FC<BoostedFeedCardProps> = ({
  campaign,
  variant = 'feed',
  isChannelFollowed = false,
  onOpenPost,
  onWatchCampaign,
  onOpenChannel,
  onFollowChannel,
  onOpenBoostModal,
}) => {
  const impressionSentRef = useRef(false);
  const resolvedThumb = useResolvedMediaUrl(campaign.thumbnailUrl);
  const resolvedMedia = useResolvedMediaUrl(campaign.mediaUrl);

  useEffect(() => {
    if (impressionSentRef.current || !campaign.id) return;
    impressionSentRef.current = true;
    let uniqueViewer = true;
    try {
      const key = `pv_boost_seen_${campaign.id}`;
      if (window.sessionStorage.getItem(key)) {
        uniqueViewer = false;
      } else {
        window.sessionStorage.setItem(key, '1');
      }
    } catch {
      uniqueViewer = true;
    }
    fetch(`/api/boosts/${encodeURIComponent(campaign.id)}/impression`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uniqueViewer }),
    }).catch(() => {});
  }, [campaign.id]);

  const handleOpenBoostTarget = () => {
    fetch(`/api/boosts/${encodeURIComponent(campaign.id)}/click`, {
      method: 'POST',
    }).catch(() => {});

    const safeUrl = getSafeExternalUrl(campaign.ctaUrl);
    if (safeUrl) {
      const a = document.createElement('a');
      a.href = safeUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      return;
    }

    if (campaign.promotionType === 'channel' && onOpenChannel) {
      onOpenChannel(campaign);
      return;
    }

    if (campaign.postId && onOpenPost) {
      onOpenPost(campaign.postId);
      return;
    }

    if (onWatchCampaign && (campaign.mediaUrl || campaign.thumbnailUrl)) {
      onWatchCampaign(campaign);
      return;
    }

    onOpenBoostModal?.();
  };

  const isChannelPromo = campaign.promotionType === 'channel';

  const isFeed = variant === 'feed';
  const showImage = Boolean(
    campaign.mediaType === 'image' ? resolvedMedia || resolvedThumb : resolvedThumb
  );
  const imgSrc =
    campaign.mediaType === 'image' ? resolvedMedia || resolvedThumb : resolvedThumb;

  return (
    <article
      className={`bg-white flex flex-col overflow-hidden ${
        isFeed
          ? 'border-b sm:border sm:border-zinc-200 sm:rounded-2xl'
          : 'border-y border-zinc-200'
      }`}
    >
      <button
        type="button"
        onClick={handleOpenBoostTarget}
        className="relative w-full aspect-[4/3] sm:aspect-video bg-zinc-950 overflow-hidden block cursor-pointer group text-left"
      >
        {showImage && imgSrc ? (
          <img
            src={imgSrc}
            alt={campaign.title}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            loading="lazy"
          />
        ) : campaign.mediaType === 'video' && resolvedMedia ? (
          <video
            src={resolvedMedia}
            muted
            playsInline
            preload="metadata"
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            src="/assets/halal_sponsor_banner.jpg"
            alt={campaign.title}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-bold inline-flex items-center gap-1">
          {isChannelPromo ? (
            <Tv className="w-3 h-3 text-[#16A34A]" />
          ) : (
            <ShieldCheck className="w-3 h-3 text-[#16A34A]" />
          )}
          <span>{isChannelPromo ? 'Promoted Channel' : 'Sponsored'}</span>
        </span>

        {campaign.mediaType === 'video' && (
          <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="w-12 h-12 rounded-full bg-black/65 text-white flex items-center justify-center shadow-lg">
              <Play className="w-5 h-5 fill-white ml-0.5" />
            </span>
          </span>
        )}

        <span
          aria-hidden="true"
          className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-black/75 text-white flex items-center justify-center shadow-md group-hover:bg-[#16A34A] transition-colors"
        >
          <ArrowUpRight className="w-4 h-4" />
        </span>

        <div className="absolute bottom-3 left-3 right-14">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-extrabold shadow-sm">
            <span>{campaign.ctaLabel || (isChannelPromo ? 'Visit Channel' : 'Watch Now')}</span>
          </span>
        </div>
      </button>

      <div className="px-3.5 py-3 flex items-start gap-3 bg-white">
        <img
          src={campaign.advertiserAvatar || '/icon-192.png'}
          alt={campaign.advertiserName}
          className="w-10 h-10 rounded-xl object-cover border border-zinc-200 shrink-0"
        />
        <div className="flex-1 min-w-0">
          <button
            type="button"
            onClick={handleOpenBoostTarget}
            className="text-left w-full cursor-pointer"
          >
            <h3 className="text-[15px] font-bold text-zinc-950 leading-snug line-clamp-2 hover:text-[#16A34A] transition-colors">
              {campaign.title}
            </h3>
          </button>
          <p className="text-xs text-zinc-600 mt-0.5 truncate">
            {isChannelPromo && campaign.channelHandle
              ? `@${campaign.channelHandle} · ${campaign.channelCategory || 'Channel'} · ${campaign.targetRegion}`
              : `${campaign.advertiserName} · Promoted in ${campaign.targetRegion}`}
          </p>
          <p className="text-xs font-extrabold text-zinc-900 mt-0.5">
            Sponsored ·{' '}
            {isChannelPromo
              ? 'Channel Promotion'
              : campaign.hasChannel
              ? 'Creator Post'
              : 'Promoted Post'}
          </p>
        </div>

        {isChannelPromo && onFollowChannel ? (
          <button
            type="button"
            onClick={() => onFollowChannel(campaign)}
            className={`min-h-[36px] px-3 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
              isChannelFollowed
                ? 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
            }`}
          >
            {isChannelFollowed ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>Following</span>
              </>
            ) : (
              <>
                <UserPlus className="w-3.5 h-3.5" />
                <span>Follow</span>
              </>
            )}
          </button>
        ) : (
          onOpenBoostModal && (
            <button
              type="button"
              onClick={onOpenBoostModal}
              className="min-h-[36px] px-2.5 rounded-lg bg-zinc-100 hover:bg-emerald-50 text-zinc-700 hover:text-[#16A34A] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              title="Boost your own post"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Boost</span>
            </button>
          )
        )}
      </div>
    </article>
  );
};
