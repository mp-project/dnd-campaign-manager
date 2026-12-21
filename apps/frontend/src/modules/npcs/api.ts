import { api, type ApiData, unwrap, originalApi } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type NpcListItem = ApiData<"listNpcs">["data"][number];
export type Npc = ApiData<"getNpc">;
export type FullNpc = Extract<Npc, { view: "FULL" }>;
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

export function getNpc(campaignId: string, npcId: string, client = api) {
  return unwrap(client.GET("/api/v1/campaigns/{campaignId}/npcs/{npcId}", { params: { path: { campaignId, npcId } } }));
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

type BodyOf<Operation extends keyof operations> = NonNullable<
  operations[Operation]["requestBody"]
>["content"]["application/json"];
export type CreateNpcBody = BodyOf<"createNpc">;
export type UpdateNpcBody = BodyOf<"updateNpc">;

/** The full view of a person for the editor (game master and editors); null otherwise. */
export async function getFullNpc(campaignId: string, npcId: string): Promise<FullNpc | null> {
  const npc = await getNpc(campaignId, npcId, originalApi);
  return npc.view === "FULL" ? npc : null;
}

export function createNpc(campaignId: string, body: CreateNpcBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/npcs", { params: { path: { campaignId } }, body }));
}

/** Sends both versions of the last answer: the person's and its asset's. */
export function updateNpc(campaignId: string, npcId: string, body: UpdateNpcBody) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/npcs/{npcId}", { params: { path: { campaignId, npcId } }, body }));
}

/** The relation of person relationships among the asset links. */
const RELATIONSHIP = "NPC_RELATIONSHIP";

type AssetLink = Extract<ApiData<"listAssetLinks">["data"][number], { view: "FULL" }>;
/** A relationship of the person to another one (its own, so it can change it), with the link's version. */
export type OwnRelationship = AssetLink & { metadata: { kind: NpcRelationshipKind } };

/** The person's own relationships (it is their source); those of others to it are changed at the others. */
export async function listOwnRelationships(campaignId: string, assetId: string): Promise<OwnRelationship[]> {
  const page = await unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/assets/{assetId}/links", {
      params: { path: { campaignId, assetId }, query: { direction: "outgoing", relationType: RELATIONSHIP, limit: 100 } },
    }),
  );
  return page.data.filter((link): link is OwnRelationship => link.view === "FULL");
}

export function createRelationship(campaignId: string, assetId: string, targetAssetId: string, kind: NpcRelationshipKind) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/assets/{assetId}/links", {
      params: { path: { campaignId, assetId } },
      body: { targetAssetId, relationType: RELATIONSHIP, metadata: { kind } },
    }),
  );
}

/** Changes the kind of a relationship; `version` is the link's. */
export function updateRelationship(campaignId: string, assetId: string, link: { id: string; version: number }, kind: NpcRelationshipKind) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/assets/{assetId}/links/{linkId}", {
      params: { path: { campaignId, assetId, linkId: link.id } },
      body: { metadata: { kind }, expectedVersion: link.version },
    }),
  );
}

export function removeRelationship(campaignId: string, assetId: string, linkId: string) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/assets/{assetId}/links/{linkId}", {
      params: { path: { campaignId, assetId, linkId } },
    }),
  );
}
