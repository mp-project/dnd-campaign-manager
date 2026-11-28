import { api, type ApiData, unwrap } from "@/core/api/client";

export type CampaignSettings = ApiData<"getCampaignSettings">;
export type TableRules = CampaignSettings["tableRules"];
export type SafetyTool = TableRules["safetyTools"][number];

export function getCampaignSettings(campaignId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/settings", { params: { path: { campaignId } } }));
}

/** Changes the sent parts; `expectedVersion` is the settings' version (0 while nothing was stored). */
export function updateTableRules(
  campaignId: string,
  body: Partial<Omit<TableRules, "houseRulesHtml">> & { expectedVersion: number },
) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/settings/table-rules", { params: { path: { campaignId } }, body }),
  );
}
