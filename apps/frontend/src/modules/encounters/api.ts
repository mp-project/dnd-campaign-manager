import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type EncounterListItem = ApiData<"listEncounters">["data"][number];
type Encounter = ApiData<"getEncounter">;
export type FullEncounter = Extract<Encounter, { view: "FULL" }>;
export type EncounterType = EncounterListItem["type"];
export type EncounterState = EncounterListItem["state"];
export type EncounterOutcome = NonNullable<EncounterListItem["outcome"]>;
export type EncounterRef = Encounter["references"][number];
export type EncounterDifficulty = FullEncounter["difficulty"];
export type EncounterRating = NonNullable<EncounterDifficulty["rating"]>;
export type EncounterSide = FullEncounter["npcs"][number]["side"];
export type Battlemap = NonNullable<Encounter["battlemap"]>;
export type EncounterStateAnswer = ApiData<"changeEncounterState">;

type ListQuery = NonNullable<operations["listEncounters"]["parameters"]["query"]>;

/** Every encounter the viewer reads in one answer (`archived`: the archived ones instead). */
export function listEncounters(campaignId: string, query: ListQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/encounters", { params: { path: { campaignId }, query } }));
}

export function getEncounter(campaignId: string, encounterId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/encounters/{encounterId}", { params: { path: { campaignId, encounterId } } }),
  );
}

/** Archives an encounter; it can be restored. */
export function archiveEncounter(campaignId: string, encounterId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/encounters/{encounterId}", {
      params: { path: { campaignId, encounterId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreEncounter(campaignId: string, encounterId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/encounters/{encounterId}/restore", {
      params: { path: { campaignId, encounterId } },
      body: { expectedAssetVersion },
    }),
  );
}

/**
 * Moves the encounter to another state; `COMPLETED` takes its outcome. Reaching or leaving a victory
 * or defeat books or takes back the reputation the reward names.
 */
export function changeEncounterState(
  campaignId: string,
  encounterId: string,
  state: EncounterState,
  outcome: EncounterOutcome | null,
  expectedVersion: number,
) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/encounters/{encounterId}/state", {
      params: { path: { campaignId, encounterId } },
      body: { state, ...(state === "COMPLETED" ? { outcome } : {}), expectedVersion },
    }),
  );
}

/** A planned copy with its pictures (no share, tags or links), under the source's name. */
export function duplicateEncounter(campaignId: string, encounterId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/encounters/{encounterId}/duplicate", {
      params: { path: { campaignId, encounterId } },
      body: {},
    }),
  );
}
