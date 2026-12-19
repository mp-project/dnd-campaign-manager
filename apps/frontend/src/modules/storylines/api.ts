import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type StorylineListItem = ApiData<"listStorylines">["data"][number];
export type Storyline = ApiData<"getStoryline">;
export type StorylineSectionSummary = StorylineListItem["sections"][number];
export type StorylineSection = ApiData<"getStorylineSection">;
export type StorylineSectionListItem = ApiData<"listStorylineSections">["data"][number];
export type StorylineAct = StorylineListItem["acts"][number];
export type StorylineStructure = StorylineListItem["structure"];
export type StorylineState = StorylineListItem["state"];
export type StorylineSectionKind = StorylineSectionSummary["kind"];
export type StorylineEndKind = NonNullable<StorylineSectionSummary["endKind"]>;
export type StorylineStepType = StorylineSection["steps"][number]["type"];

type SectionsQuery = NonNullable<operations["listStorylineSections"]["parameters"]["query"]>;
type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type CreateStorylineBody = BodyOf<"createStoryline">;
export type UpdateStorylineBody = BodyOf<"updateStoryline">;
export type CreateStorylineSectionBody = BodyOf<"createStorylineSection">;
export type UpdateStorylineSectionBody = BodyOf<"updateStorylineSection">;

/** Every storyline of the campaign with its acts, connections and scenes (`archived`: the archived ones instead). */
export function listStorylines(campaignId: string, query: { archived?: boolean; assetId?: string } = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/storylines", { params: { path: { campaignId }, query } }));
}

export function getStoryline(campaignId: string, storylineId: string, client = api) {
  return unwrap(
    client.GET("/api/v1/campaigns/{campaignId}/storylines/{storylineId}", { params: { path: { campaignId, storylineId } } }),
  );
}

/** Scenes of the campaign's storylines: one by its asset, or those a place, person or encounter appears in. */
export function listStorylineSections(campaignId: string, query: SectionsQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/storylines/sections", { params: { path: { campaignId }, query } }));
}

export function getStorylineSection(campaignId: string, storylineId: string, sectionId: string, client = api) {
  return unwrap(
    client.GET("/api/v1/campaigns/{campaignId}/storylines/{storylineId}/sections/{sectionId}", {
      params: { path: { campaignId, storylineId, sectionId } },
    }),
  );
}

/** Archives a storyline with its active scenes; restoring brings exactly those back. */
export function archiveStoryline(campaignId: string, storylineId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/storylines/{storylineId}", {
      params: { path: { campaignId, storylineId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreStoryline(campaignId: string, storylineId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/storylines/{storylineId}/restore", {
      params: { path: { campaignId, storylineId } },
      body: { expectedAssetVersion },
    }),
  );
}

/** Creates a storyline with its acts; scenes and connections follow. */
export function createStoryline(campaignId: string, body: CreateStorylineBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/storylines", { params: { path: { campaignId } }, body }));
}

/** Sends both versions of the last answer; acts and connections go whole. */
export function updateStoryline(campaignId: string, storylineId: string, body: UpdateStorylineBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/storylines/{storylineId}", { params: { path: { campaignId, storylineId } }, body }),
  );
}

export function createStorylineSection(campaignId: string, storylineId: string, body: CreateStorylineSectionBody) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/storylines/{storylineId}/sections", { params: { path: { campaignId, storylineId } }, body }),
  );
}

/** Sends both versions of the last answer: the scene's and its asset's. */
export function updateStorylineSection(campaignId: string, storylineId: string, sectionId: string, body: UpdateStorylineSectionBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/storylines/{storylineId}/sections/{sectionId}", {
      params: { path: { campaignId, storylineId, sectionId } },
      body,
    }),
  );
}

/** Archives one scene; refused (409 `sectionConnected`) while a connection leads to or from it. */
export function archiveStorylineSection(campaignId: string, storylineId: string, sectionId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/storylines/{storylineId}/sections/{sectionId}", {
      params: { path: { campaignId, storylineId, sectionId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreStorylineSection(campaignId: string, storylineId: string, sectionId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/storylines/{storylineId}/sections/{sectionId}/restore", {
      params: { path: { campaignId, storylineId, sectionId } },
      body: { expectedAssetVersion },
    }),
  );
}

/** Deletes a scene for good, only while nothing connects, uses or links it. */
export function purgeStorylineSection(campaignId: string, storylineId: string, sectionId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/storylines/{storylineId}/sections/{sectionId}/purge", {
      params: { path: { campaignId, storylineId, sectionId } },
      body: { expectedAssetVersion },
    }),
  );
}

export type SaveStorylinePositionsBody = BodyOf<"saveStorylinePositions">;

/** Stores where moved scenes lie on one canvas; layout only, the last write wins. Answers the positions of both canvases. */
export function saveStorylinePositions(campaignId: string, storylineId: string, body: SaveStorylinePositionsBody) {
  return unwrap(
    api.PUT("/api/v1/campaigns/{campaignId}/storylines/{storylineId}/positions", {
      params: { path: { campaignId, storylineId } },
      body,
    }),
  );
}
