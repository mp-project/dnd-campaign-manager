import { api, type ApiData, unwrap } from "@/core/api/client";

export type Ruleset = ApiData<"listRulesets">["data"][number];
export type CampaignListItem = ApiData<"listCampaigns">["data"][number];
export type CampaignSearchMatch = NonNullable<CampaignListItem["searchMatch"]>;

export function createCampaign(body: { name: string; rulesetId: string; description?: string }) {
  return unwrap(api.POST("/api/v1/campaigns", { body }));
}

/** The rulesets a new campaign can use (active ones). */
export function listRulesets() {
  return unwrap(api.GET("/api/v1/ruleset", { params: { query: { status: "ACTIVE" } } }));
}

export type CampaignStatus = ApiData<"getCampaignById">["status"];

/** Name, description or the game state; `expectedVersion` is the campaign's (412 when it changed). */
export function updateCampaign(
  campaignId: string,
  body: { name?: string; description?: string | null; status?: CampaignStatus; expectedVersion: number },
) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}", { params: { path: { campaignId } }, body }));
}

/** Out of the lists and read-only until restored; its game state stays. */
export function archiveCampaign(campaignId: string) {
  return unwrap(api.DELETE("/api/v1/campaigns/{campaignId}", { params: { path: { campaignId } } }));
}

export function restoreCampaign(campaignId: string) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/restore", { params: { path: { campaignId } } }));
}

/** Deletes the campaign for good; `confirmName` must be its current name. */
export function purgeCampaign(campaignId: string, confirmName: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/purge", {
      params: { path: { campaignId } },
      body: { confirmName },
    }),
  );
}

/** The account's archived campaigns, to bring them back. */
export function listArchivedCampaigns() {
  return unwrap(api.GET("/api/v1/campaigns", { params: { query: { archived: true, limit: 100 } } }));
}

/** The account's campaigns that fit `search`: by name, or a member (game master included). */
export function searchMyCampaigns(search: string) {
  return unwrap(api.GET("/api/v1/campaigns", { params: { query: { search, limit: 100 } } }));
}
