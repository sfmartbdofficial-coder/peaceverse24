import React from 'react';
import type { HubPageId } from './hubCatalog';
import { HubLiveHaramView } from './HubLiveHaramView';
import { HubSadaqahView } from './HubSadaqahView';
import { HubTilawatView } from './HubTilawatView';
import { HubNikahView } from './HubNikahView';
import { HubFatwaQariView } from './HubFatwaQariView';
import { HubGlobalAzanView } from './HubGlobalAzanView';
import { HubKidsZoneView } from './HubKidsZoneView';
import { HubQuranTeacherView } from './HubQuranTeacherView';

interface PeaceHubRouterViewProps {
  hubId: HubPageId;
  currentUserId?: string;
  currentUserName?: string;
  currentUserAvatar?: string;
  peaceCoins?: number;
  onEarnPeaceCoins?: (amount: number) => void;
  onBack: () => void;
  onShareLink?: (title: string, text: string) => void;
}

export const PeaceHubRouterView: React.FC<PeaceHubRouterViewProps> = ({
  hubId,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  peaceCoins,
  onEarnPeaceCoins,
  onBack,
  onShareLink,
}) => {
  switch (hubId) {
    case 'live_haram':
      return (
        <HubLiveHaramView
          currentUserName={currentUserName}
          onBack={onBack}
          onShareLink={onShareLink}
        />
      );
    case 'sadaqah':
      return (
        <HubSadaqahView
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          onBack={onBack}
        />
      );
    case 'tilawat':
      return (
        <HubTilawatView
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          onBack={onBack}
        />
      );
    case 'nikah':
      return (
        <HubNikahView
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          onBack={onBack}
        />
      );
    case 'fatwa_qari':
      return (
        <HubFatwaQariView
          currentUserName={currentUserName}
          onBack={onBack}
        />
      );
    case 'global_azan':
      return (
        <HubGlobalAzanView
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          onBack={onBack}
        />
      );
    case 'kids_zone':
      return (
        <HubKidsZoneView
          currentUserName={currentUserName}
          onBack={onBack}
        />
      );
    case 'quran_teacher':
      return (
        <HubQuranTeacherView
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          currentUserAvatar={currentUserAvatar}
          peaceCoins={peaceCoins}
          onEarnPeaceCoins={onEarnPeaceCoins}
          onBack={onBack}
          onShareCertificate={onShareLink}
        />
      );
    default:
      return null;
  }
};
