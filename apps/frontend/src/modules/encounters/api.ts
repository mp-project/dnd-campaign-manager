import { api, type ApiData, unwrap, originalApi } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type EncounterListItem = ApiData<"listEncounters">["data"][number];
export type Encounter = ApiData<"getEncounter">;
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
export type EncounterTrigger = NonNullable<FullEncounter["triggerTiming"]>;
export type EncounterAlignment = NonNullable<FullEncounter["opposingAlignment"]>;
export type EncounterDifficultyLevel = NonNullable<FullEncounter["difficultyOverride"]>;

type ListQuery = NonNullable<operations["listEncounters"]["parameters"]["query"]>;
type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type CreateEncounterBody = BodyOf<"createEncounter">;
export type UpdateEncounterBody = BodyOf<"updateEncounter">;

/** Every encounter the viewer reads in one answer (`archived`: the archived ones instead). */
export function listEncounters(campaignId: string, query: ListQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/encounters", { params: { path: { campaignId }, query } }));
}

export function getEncounter(campaignId: string, encounterId: string, client = api) {
  return unwrap(
    client.GET("/api/v1/campaigns/{campaignId}/encounters/{encounterId}", { params: { path: { campaignId, encounterId } } }),
  );
}

/** One encounter in the full view (its editor); null when the viewer gets only the player view. */
export async function getFullEncounter(campaignId: string, encounterId: string): Promise<FullEncounter | null> {
  const encounter = await getEncounter(campaignId, encounterId, originalApi);
  return encounter.view === "FULL" ? encounter : null;
}

/** Creates a planned encounter; the state changes through its own route. */
export function createEncounter(campaignId: string, body: CreateEncounterBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/encounters", { params: { path: { campaignId } }, body }));
}

/** Sends both versions of the last answer: the encounter's and its asset's. */
export function updateEncounter(campaignId: string, encounterId: string, body: UpdateEncounterBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/encounters/{encounterId}", { params: { path: { campaignId, encounterId } }, body }),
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
