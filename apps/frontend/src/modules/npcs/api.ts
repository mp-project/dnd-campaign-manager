import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type NpcListItem = ApiData<"listNpcs">["data"][number];
type Npc = ApiData<"getNpc">;
export type NpcRole = NpcListItem["role"];
export type NpcAttitude = Extract<NpcListItem, { view: "FULL" }>["attitude"];
export type NpcLifeStatus = Extract<NpcListItem, { view: "FULL" }>["lifeStatus"];
type NpcRelationship = Npc["relationships"][number];
export type NpcRelationshipKind = NpcRelationship["kind"];

type ListQuery = NonNullable<operations["listNpcs"]["parameters"]["query"]>;

/** Every person the viewer reads in one answer (`archived`: the archived ones instead). */
export function listNpcs(campaignId: string, query: ListQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/npcs", { params: { path: { campaignId }, query } }));
}

export function getNpc(campaignId: string, npcId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/npcs/{npcId}", { params: { path: { campaignId, npcId } } }));
}

/** Archives a person; it can be restored. */
export function archiveNpc(campaignId: string, npcId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/npcs/{npcId}", {
      params: { path: { campaignId, npcId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreNpc(campaignId: string, npcId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/npcs/{npcId}/restore", {
      params: { path: { campaignId, npcId } },
      body: { expectedAssetVersion },
    }),
  );
}
