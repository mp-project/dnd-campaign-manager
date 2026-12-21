import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

/** A story flag of the campaign ("Story-Merker"): a named yes/no the game master sets in play. */
export type CampaignFlag = ApiData<"listCampaignFlags">["data"][number];

type BodyOf<Operation extends keyof operations> = NonNullable<
  operations[Operation]["requestBody"]
>["content"]["application/json"];
export type CreateCampaignFlagBody = BodyOf<"createCampaignFlag">;
export type UpdateCampaignFlagBody = BodyOf<"updateCampaignFlag">;

/** Every flag of the campaign by name (game master and editors only). */
export async function listCampaignFlags(campaignId: string): Promise<CampaignFlag[]> {
  return (await unwrap(api.GET("/api/v1/campaigns/{campaignId}/flags", { params: { path: { campaignId } } }))).data;
}

/** A new flag; a name another flag has (any case) is 409 `nameTaken`. */
export function createCampaignFlag(campaignId: string, body: CreateCampaignFlagBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/flags", { params: { path: { campaignId } }, body }));
}

/** Renames, describes, sets or unsets a flag at its current version (412 otherwise). */
export function updateCampaignFlag(campaignId: string, flagId: string, body: UpdateCampaignFlagBody) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/flags/{flagId}", { params: { path: { campaignId, flagId } }, body }));
}

/** Deletes a flag at its version; while a storyline names it 409 `flagInUse` with `usages`. */
export function deleteCampaignFlag(campaignId: string, flagId: string, expectedVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/flags/{flagId}", { params: { path: { campaignId, flagId }, query: { expectedVersion } } }),
  );
}
