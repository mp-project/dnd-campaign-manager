import { shallowRef } from "vue";

import type { OfficialContentKind } from "./api";

/** What the dialog choosing single pieces of the official content (`OfficialPickDialog`) is opened for. */
export type OfficialPickRequest = { campaignId: string; kind: OfficialContentKind };

export const officialPickRequest = shallowRef<OfficialPickRequest | null>(null);

export function openOfficialPick(request: OfficialPickRequest): void {
  officialPickRequest.value = request;
}
