import { api, type ApiData, unwrap, originalApi } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type QuestListItem = ApiData<"listQuests">["data"][number];
export type Quest = ApiData<"getQuest">;
export type FullQuest = Extract<Quest, { view: "FULL" }>;
export type QuestType = QuestListItem["type"];
export type QuestState = QuestListItem["state"];
export type QuestRef = Quest["references"][number];
export type QuestItemRole = Quest["items"][number]["role"];
export type QuestPrerequisite = FullQuest["prerequisites"][number];
export type QuestStateAnswer = ApiData<"changeQuestState">;

type ListQuery = NonNullable<operations["listQuests"]["parameters"]["query"]>;
type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type UpdateQuestBody = BodyOf<"updateQuest">;
export type CreateQuestBody = BodyOf<"createQuest">;

/** Every quest the viewer reads in one answer (`archived`: the archived ones instead). */
export function listQuests(campaignId: string, query: ListQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/quests", { params: { path: { campaignId }, query } }));
}

export function getQuest(campaignId: string, questId: string, client = api) {
  return unwrap(client.GET("/api/v1/campaigns/{campaignId}/quests/{questId}", { params: { path: { campaignId, questId } } }));
}

/** Archives a quest; it can be restored. */
export function archiveQuest(campaignId: string, questId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/quests/{questId}", {
      params: { path: { campaignId, questId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreQuest(campaignId: string, questId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/quests/{questId}/restore", {
      params: { path: { campaignId, questId } },
      body: { expectedAssetVersion },
    }),
  );
}

export function createQuest(campaignId: string, body: CreateQuestBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/quests", { params: { path: { campaignId } }, body }));
}

/** The full view of a quest for the editor (game master and editors); null otherwise. */
export async function getFullQuest(campaignId: string, questId: string): Promise<FullQuest | null> {
  const quest = await getQuest(campaignId, questId, originalApi);
  return quest.view === "FULL" ? quest : null;
}

/** Sends both versions of the last answer: the quest's and its asset's. */
export function updateQuest(campaignId: string, questId: string, body: UpdateQuestBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/quests/{questId}", { params: { path: { campaignId, questId } }, body }),
  );
}

/** Moves the quest to another state; reaching or leaving an outcome books or takes back reputation. */
export function changeQuestState(campaignId: string, questId: string, state: QuestState, expectedVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/quests/{questId}/state", {
      params: { path: { campaignId, questId } },
      body: { state, expectedVersion },
    }),
  );
}

/** Offers a finished repeatable quest again: the next run, every goal open. */
export function rerunQuest(campaignId: string, questId: string, expectedVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/quests/{questId}/rerun", {
      params: { path: { campaignId, questId } },
      body: { expectedVersion },
    }),
  );
}
