import { api, type ApiData, unwrap, originalApi } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type FactionListItem = ApiData<"listFactions">["data"][number];
export type Faction = ApiData<"getFaction">;
export type FactionType = FactionListItem["type"];
export type FactionState = Extract<FactionListItem, { view: "FULL" }>["state"];
export type FullFaction = Extract<Faction, { view: "FULL" }>;
export type FactionRelationshipKind = Faction["relationships"][number]["kind"];
export type FactionMemberRole = Faction["members"][number]["role"];

type ListQuery = NonNullable<operations["listFactions"]["parameters"]["query"]>;

/** Every faction the viewer reads in one answer (`archived`: the archived ones instead, `memberAssetId`: a person's). */
export function listFactions(campaignId: string, query: ListQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/factions", { params: { path: { campaignId }, query } }));
}

export function getFaction(campaignId: string, factionId: string, client = api) {
  return unwrap(
    client.GET("/api/v1/campaigns/{campaignId}/factions/{factionId}", { params: { path: { campaignId, factionId } } }),
  );
}

/** Archives a faction; it can be restored. */
export function archiveFaction(campaignId: string, factionId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/factions/{factionId}", {
      params: { path: { campaignId, factionId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreFaction(campaignId: string, factionId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/factions/{factionId}/restore", {
      params: { path: { campaignId, factionId } },
      body: { expectedAssetVersion },
    }),
  );
}

type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type CreateFactionBody = BodyOf<"createFaction">;
export type UpdateFactionBody = BodyOf<"updateFaction">;

/** The full view of a faction for the editor (game master and editors); null otherwise. */
export async function getFullFaction(campaignId: string, factionId: string): Promise<FullFaction | null> {
  const faction = await getFaction(campaignId, factionId, originalApi);
  return faction.view === "FULL" ? faction : null;
}

export function createFaction(campaignId: string, body: CreateFactionBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/factions", { params: { path: { campaignId } }, body }));
}

/** Sends both versions of the last answer: the faction's and its asset's. */
export function updateFaction(campaignId: string, factionId: string, body: UpdateFactionBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/factions/{factionId}", { params: { path: { campaignId, factionId } }, body }),
  );
}

/** Memberships are links of the relation `MEMBER_OF` from the person to the faction. */
const MEMBER_OF = "MEMBER_OF";
/** Relationships between factions: links of `FACTION_RELATIONSHIP`, stored once whichever faction is the source. */
const FACTION_RELATIONSHIP = "FACTION_RELATIONSHIP";

type AssetLink = Extract<ApiData<"listAssetLinks">["data"][number], { view: "FULL" }>;
/** A membership with the link's version; `relatedAsset` is the other end (the faction or the person). */
export type MembershipLink = AssetLink & { metadata: { role: FactionMemberRole } };
/** A relationship with the link's version; `relatedAsset` is the other faction, `direction` the side it is stored on. */
export type RelationshipLink = AssetLink & { metadata: { kind: FactionRelationshipKind } };

async function listLinks(campaignId: string, assetId: string, relationType: string, direction?: "outgoing" | "incoming") {
  const page = await unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/assets/{assetId}/links", {
      params: { path: { campaignId, assetId }, query: { relationType, limit: 100, ...(direction ? { direction } : {}) } },
    }),
  );
  return page.data.filter((link) => link.view === "FULL");
}

/** The memberships of a faction (`incoming`, from its members) or of a person (`outgoing`, to its factions). */
export async function listMemberships(campaignId: string, assetId: string, side: "faction" | "person"): Promise<MembershipLink[]> {
  return (await listLinks(campaignId, assetId, MEMBER_OF, side === "faction" ? "incoming" : "outgoing")) as MembershipLink[];
}

/** Makes the person a member of the faction; the link starts at the person. */
export function createMembership(campaignId: string, personAssetId: string, factionAssetId: string, role: FactionMemberRole) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/assets/{assetId}/links", {
      params: { path: { campaignId, assetId: personAssetId } },
      body: { targetAssetId: factionAssetId, relationType: MEMBER_OF, metadata: { role } },
    }),
  );
}

/** Changes a link's metadata; `sourceAssetId` is the asset it is stored at, `version` the link's. */
function updateLinkMetadata(campaignId: string, sourceAssetId: string, link: { id: string; version: number }, metadata: Record<string, string>) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/assets/{assetId}/links/{linkId}", {
      params: { path: { campaignId, assetId: sourceAssetId, linkId: link.id } },
      body: { metadata, expectedVersion: link.version },
    }),
  );
}

/** Removes a link at the asset it is stored at (a membership at the person). */
export function removeLink(campaignId: string, sourceAssetId: string, linkId: string) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/assets/{assetId}/links/{linkId}", {
      params: { path: { campaignId, assetId: sourceAssetId, linkId } },
    }),
  );
}

export function updateMembershipRole(campaignId: string, link: MembershipLink, role: FactionMemberRole) {
  return updateLinkMetadata(campaignId, link.sourceAssetId, link, { role });
}

/** Every relationship of a faction, whichever side it is stored on. */
export async function listRelationshipLinks(campaignId: string, factionAssetId: string): Promise<RelationshipLink[]> {
  return (await listLinks(campaignId, factionAssetId, FACTION_RELATIONSHIP)) as RelationshipLink[];
}

export function createRelationship(campaignId: string, factionAssetId: string, otherAssetId: string, kind: FactionRelationshipKind) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/assets/{assetId}/links", {
      params: { path: { campaignId, assetId: factionAssetId } },
      body: { targetAssetId: otherAssetId, relationType: FACTION_RELATIONSHIP, metadata: { kind } },
    }),
  );
}

export function updateRelationshipKind(campaignId: string, link: RelationshipLink, kind: FactionRelationshipKind) {
  return updateLinkMetadata(campaignId, link.sourceAssetId, link, { kind });
}
