import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

type ReputationAccount = ApiData<"getReputationAccount">;
export type ReputationAccountItem = ApiData<"listReputationAccounts">["data"][number];
export type ReputationEntry = ReputationAccount["entries"][number];
export type ReputationSubject = ReputationAccountItem["subject"];
export type ReputationTier = ReputationAccountItem["tier"];

type BodyOf<Operation extends keyof operations> = NonNullable<
  operations[Operation]["requestBody"]
>["content"]["application/json"];

/** Every account of the campaign, or the one of a subject (`subjectAssetId`). */
export function listReputationAccounts(campaignId: string, query: { subjectAssetId?: string } = {}) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/reputation/accounts", { params: { path: { campaignId }, query } }),
  );
}

export function getReputationAccount(campaignId: string, accountId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/reputation/accounts/{accountId}", {
      params: { path: { campaignId, accountId } },
    }),
  );
}

export function listRecentReputationEntries(campaignId: string, limit = 5) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/reputation/entries", { params: { path: { campaignId }, query: { limit } } }),
  );
}

export function createReputationAccount(campaignId: string, body: BodyOf<"createReputationAccount">) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/reputation/accounts", { params: { path: { campaignId } }, body }));
}

/** A change by hand, always with a note. */
export function adjustReputation(campaignId: string, accountId: string, body: BodyOf<"adjustReputation">) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/reputation/accounts/{accountId}/adjust", {
      params: { path: { campaignId, accountId } },
      body,
    }),
  );
}

/** Takes a change back with the opposite change. */
export function reverseReputationEntry(campaignId: string, accountId: string, entryId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/reputation/accounts/{accountId}/entries/{entryId}/reverse", {
      params: { path: { campaignId, accountId, entryId } },
      body: {},
    }),
  );
}
