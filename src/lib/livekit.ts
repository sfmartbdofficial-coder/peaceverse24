import {
  ConnectionState,
  Participant,
  RemoteParticipant,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
} from 'livekit-client';

export interface LiveKitTokenResponse {
  ok: boolean;
  configured: boolean;
  reason?: string;
  mode?: string;
  token?: string;
  url?: string;
  roomId: string;
  identity: string;
}

export type LiveKitDataMessage =
  | { type: 'like'; senderId: string; senderName: string; count?: number }
  | { type: 'host-mute'; targetUserId: string; muted: boolean }
  | { type: 'host-remove'; targetUserId: string }
  | {
      type: 'gift';
      senderName: string;
      giftId: string;
      giftName: string;
      giftIcon: string;
      coins: number;
    };

export async function requestLiveKitToken(params: {
  roomId: string;
  participantId: string;
  participantName: string;
  participantAvatar?: string;
  canPublish: boolean;
  role: 'host' | 'guest' | 'viewer';
  authToken?: string;
}): Promise<LiveKitTokenResponse> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (params.authToken) {
      headers.Authorization = `Bearer ${params.authToken}`;
    }

    const res = await fetch('/api/livekit/token', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        roomId: params.roomId,
        participantId: params.participantId,
        participantName: params.participantName,
        participantAvatar: params.participantAvatar || '',
        canPublish: params.canPublish,
        role: params.role,
      }),
    });

    if (!res.ok) {
      return {
        ok: false,
        configured: false,
        roomId: params.roomId,
        identity: params.participantId,
      };
    }

    const data = (await res.json()) as LiveKitTokenResponse;
    return data;
  } catch {
    return {
      ok: false,
      configured: false,
      roomId: params.roomId,
      identity: params.participantId,
    };
  }
}

export async function moderateLiveKitParticipant(params: {
  roomId: string;
  targetIdentity: string;
  action: 'mute' | 'remove';
  muted?: boolean;
  authToken?: string;
}): Promise<boolean> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (params.authToken) {
      headers.Authorization = `Bearer ${params.authToken}`;
    }

    const res = await fetch('/api/livekit/moderate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        roomId: params.roomId,
        targetIdentity: params.targetIdentity,
        action: params.action,
        muted: params.muted ?? true,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function createAndConnectLiveKitRoom(params: {
  url: string;
  token: string;
  onParticipantsChanged: () => void;
  onConnectionChanged: (state: ConnectionState) => void;
  onDataMessage: (msg: LiveKitDataMessage, senderIdentity?: string) => void;
  onDisconnected?: () => void;
}): Promise<Room> {
  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
    videoCaptureDefaults: {
      resolution: VideoPresets.h540.resolution,
    },
  });

  const notify = () => params.onParticipantsChanged();

  room
    .on(RoomEvent.ConnectionStateChanged, (state) => {
      params.onConnectionChanged(state);
      notify();
    })
    .on(RoomEvent.ParticipantConnected, notify)
    .on(RoomEvent.ParticipantDisconnected, notify)
    .on(RoomEvent.TrackSubscribed, notify)
    .on(RoomEvent.TrackUnsubscribed, notify)
    .on(RoomEvent.TrackMuted, notify)
    .on(RoomEvent.TrackUnmuted, notify)
    .on(RoomEvent.LocalTrackPublished, notify)
    .on(RoomEvent.LocalTrackUnpublished, notify)
    .on(RoomEvent.ActiveSpeakersChanged, notify)
    .on(RoomEvent.Disconnected, () => {
      params.onConnectionChanged(ConnectionState.Disconnected);
      params.onDisconnected?.();
    })
    .on(RoomEvent.DataReceived, (payload: Uint8Array, participant?: RemoteParticipant) => {
      try {
        const text = new TextDecoder().decode(payload);
        const parsed = JSON.parse(text) as LiveKitDataMessage;
        if (parsed && typeof parsed.type === 'string') {
          params.onDataMessage(parsed, participant?.identity);
        }
      } catch {
        // Ignore malformed payloads
      }
    });

  await room.connect(params.url, params.token, {
    autoSubscribe: true,
  });

  params.onConnectionChanged(room.state);
  notify();
  return room;
}

export async function publishLiveKitData(
  room: Room | null,
  msg: LiveKitDataMessage
): Promise<void> {
  if (!room || room.state !== ConnectionState.Connected) return;
  try {
    const encoded = new TextEncoder().encode(JSON.stringify(msg));
    await room.localParticipant.publishData(encoded, { reliable: true });
  } catch {
    // Non-fatal if peer hasn't finished data channel setup
  }
}

export async function syncLocalMediaTracks(
  room: Room | null,
  opts: { micOn: boolean; camOn: boolean }
): Promise<{ micOk: boolean; camOk: boolean }> {
  if (!room || room.state !== ConnectionState.Connected) {
    return { micOk: false, camOk: false };
  }
  let micOk = false;
  let camOk = false;

  try {
    await room.localParticipant.setMicrophoneEnabled(opts.micOn);
    micOk = true;
  } catch {
    micOk = false;
  }

  try {
    await room.localParticipant.setCameraEnabled(opts.camOn);
    camOk = true;
  } catch {
    camOk = false;
  }

  return { micOk, camOk };
}

export function findParticipantByIdentity(
  room: Room | null,
  identity?: string
): Participant | null {
  if (!room || !identity) return null;
  if (room.localParticipant.identity === identity) {
    return room.localParticipant;
  }
  return room.remoteParticipants.get(identity) || null;
}

export function getParticipantCameraTrack(participant: Participant | null): Track | null {
  if (!participant) return null;
  const pub = participant.getTrackPublication(Track.Source.Camera);
  if (!pub || pub.isMuted || !pub.track) return null;
  return pub.track;
}

export function getParticipantSpeaking(participant: Participant | null): boolean {
  if (!participant) return false;
  return participant.isSpeaking;
}

export function attachAllRemoteAudioTracks(
  room: Room | null,
  roomMuted: boolean,
  containerEl: HTMLElement | null
): void {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  if (!room || roomMuted) return;

  room.remoteParticipants.forEach((participant) => {
    participant.audioTrackPublications.forEach((pub) => {
      if (pub.track && pub.isSubscribed && !pub.isMuted) {
        const audioEl = pub.track.attach() as HTMLAudioElement;
        audioEl.autoplay = true;
        audioEl.muted = roomMuted;
        containerEl.appendChild(audioEl);
      }
    });
  });
}
