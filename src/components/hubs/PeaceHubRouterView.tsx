import React from 'react';
import type { HubPageId } from './hubCatalog';
import { HubLiveHaramView } from './HubLiveHaramView';
import { HubSadaqahView } from './HubSadaqahView';
import { HubTilawatView } from './HubTilawatView';
import { HubNikahView } from './HubNikahView';
import { HubFatwaQariView } from './HubFatwaQariView';
import { HubGlobalAzanView } from './HubGlobalAzanView';
import { HubKidsZoneView } from './HubKidsZoneView';

interface PeaceHubRouterViewProps {
  hubId: HubPageId;
  currentUserId?: string;
  currentUserName?: string;
  onBack: () => void;
  onShareLink?: (title: string, text: string) => void;
}

export const PeaceHubRouterView: React.FC<PeaceHubRouterViewProps> = ({
  hubId,
  currentUserId,
  currentUserName,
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
    default:
      return null;
  }
};
