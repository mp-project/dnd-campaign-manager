import { readonly, ref } from "vue";

const connected = ref(false);
const joinedCampaign = ref<string | null>(null);
/** Connected once since the channel was opened; a loss after that is worth a "reconnecting" note. */
const wasConnected = ref(false);

/**
 * Whether the realtime channel is connected, and which campaign it joined (the gateway accepted
 * the join for the viewer's role). Kept apart from the connection code, so checks that only run
 * without it (the minute check of the open campaign) don't load Socket.IO.
 */
export const realtimeConnected = readonly(connected);
export const realtimeCampaign = readonly(joinedCampaign);
export const realtimeWasConnected = readonly(wasConnected);

export function setRealtimeConnected(value: boolean): void {
  connected.value = value;
  if (value) wasConnected.value = true;
  else joinedCampaign.value = null;
}

/** The channel was closed on purpose (left the app area, session ended): nothing to reconnect. */
export function setRealtimeClosed(): void {
  setRealtimeConnected(false);
  wasConnected.value = false;
}

export function setRealtimeCampaign(campaignId: string | null): void {
  joinedCampaign.value = campaignId;
}
