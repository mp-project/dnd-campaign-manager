import { api, type ApiData, unwrap, originalApi } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type MonsterListItem = ApiData<"listMonsters">["data"][number];
export type Monster = ApiData<"getMonster">;
export type FullMonster = Extract<Monster, { view: "FULL" }>;
export type MonsterHabitat = FullMonster["habitats"][number];
export type MonsterKnowledge = FullMonster["knowledge"];
export type RevealedSection = FullMonster["revealedSections"][number];
export type ChallengeRating = FullMonster["challengeRating"];

type ListQuery = NonNullable<operations["listMonsters"]["parameters"]["query"]>;

/** Every monster the viewer reads in one answer (`archived`: the archived ones instead). */
export function listMonsters(campaignId: string, query: ListQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/monsters", { params: { path: { campaignId }, query } }));
}

export function getMonster(campaignId: string, monsterId: string, client = api) {
  return unwrap(
    client.GET("/api/v1/campaigns/{campaignId}/monsters/{monsterId}", { params: { path: { campaignId, monsterId } } }),
  );
}

/** Archives a monster; it can be restored. */
export function archiveMonster(campaignId: string, monsterId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/monsters/{monsterId}", {
      params: { path: { campaignId, monsterId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreMonster(campaignId: string, monsterId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/monsters/{monsterId}/restore", {
      params: { path: { campaignId, monsterId } },
      body: { expectedAssetVersion },
    }),
  );
}

type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type CreateMonsterBody = BodyOf<"createMonster">;
export type UpdateMonsterBody = BodyOf<"updateMonster">;

/** The full view of a monster for the editor (game master and editors); null otherwise. */
export async function getFullMonster(campaignId: string, monsterId: string): Promise<FullMonster | null> {
  const monster = await getMonster(campaignId, monsterId, originalApi);
  return monster.view === "FULL" ? monster : null;
}

export function createMonster(campaignId: string, body: CreateMonsterBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/monsters", { params: { path: { campaignId } }, body }));
}

/** Sends the monster's and its asset's version, and the stat block's inside `statBlock`. */
export function updateMonster(campaignId: string, monsterId: string, body: UpdateMonsterBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/monsters/{monsterId}", { params: { path: { campaignId, monsterId } }, body }),
  );
}

/** A copy with stat block, loot and pictures (no share, tags or links), under the source's name. */
export function duplicateMonster(campaignId: string, monsterId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/monsters/{monsterId}/duplicate", {
      params: { path: { campaignId, monsterId } },
      body: {},
    }),
  );
}
