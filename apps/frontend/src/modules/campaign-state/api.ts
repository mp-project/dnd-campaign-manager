import { api, type ApiData, unwrap } from "@/core/api/client";

/** A story flag of the campaign ("Story-Merker"): a named yes/no the game master sets in play. */
export type CampaignFlag = ApiData<"listCampaignFlags">["data"][number];

/** Every flag of the campaign by name (game master and editors only). */
export async function listCampaignFlags(campaignId: string): Promise<CampaignFlag[]> {
  return (await unwrap(api.GET("/api/v1/campaigns/{campaignId}/flags", { params: { path: { campaignId } } }))).data;
}
