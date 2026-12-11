import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type StorylineListItem = ApiData<"listStorylines">["data"][number];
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

/** Every storyline of the campaign with its acts, connections and scenes (`archived`: the archived ones instead). */
export function listStorylines(campaignId: string, query: { archived?: boolean; assetId?: string } = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/storylines", { params: { path: { campaignId }, query } }));
}

export function getStoryline(campaignId: string, storylineId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/storylines/{storylineId}", { params: { path: { campaignId, storylineId } } }),
  );
}

/** Scenes of the campaign's storylines: one by its asset, or those a place, person or encounter appears in. */
export function listStorylineSections(campaignId: string, query: SectionsQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/storylines/sections", { params: { path: { campaignId }, query } }));
}

export function getStorylineSection(campaignId: string, storylineId: string, sectionId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/storylines/{storylineId}/sections/{sectionId}", {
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
