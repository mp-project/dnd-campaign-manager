import { api, type ApiData, unwrap } from "@/core/api/client";

export type CampaignSettings = ApiData<"getCampaignSettings">;
export type TableRules = CampaignSettings["tableRules"];
export type SafetyTool = TableRules["safetyTools"][number];
export type PlayerRights = CampaignSettings["playerRights"];
export type Units = CampaignSettings["units"];
export type GameTableSettings = CampaignSettings["gameTable"];
export type ReputationSettings = CampaignSettings["reputation"];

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

/** Changes the sent player rights (game master); `expectedVersion` as for the table rules. */
export function updatePlayerRights(campaignId: string, body: Partial<PlayerRights> & { expectedVersion: number }) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/settings/player-rights", { params: { path: { campaignId } }, body }),
  );
}

/** Changes the units distances are shown in (game master); `expectedVersion` as for the table rules. */
export function updateUnits(campaignId: string, body: Partial<Units> & { expectedVersion: number }) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/settings/units", { params: { path: { campaignId } }, body }));
}

/** Chooses how the game table looks (game master); `expectedVersion` as for the table rules. */
export function updateGameTableSettings(campaignId: string, body: Partial<GameTableSettings> & { expectedVersion: number }) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/settings/game-table", { params: { path: { campaignId } }, body }));
}

/** Chooses the language content lists and pickers start with (game master), null for every one; `expectedVersion` as for the table rules. */
export function updateContentFilter(campaignId: string, body: CampaignSettings["contentFilter"] & { expectedVersion: number }) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/settings/content-filter", { params: { path: { campaignId } }, body }));
}

/** Switches the group's reputation on or off (game master); `expectedVersion` as for the table rules. */
export function updateReputationSettings(campaignId: string, body: Partial<ReputationSettings> & { expectedVersion: number }) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/settings/reputation", { params: { path: { campaignId } }, body }),
  );
}

export type PartySettings = CampaignSettings["party"];
export type ProgressionSettings = CampaignSettings["progression"];

/** Changes how characters advance (game master); `expectedVersion` as for the table rules. */
export function updateProgressionSettings(campaignId: string, body: Partial<ProgressionSettings> & { expectedVersion: number }) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/settings/progression", { params: { path: { campaignId } }, body }));
}

/** Changes the group encounters are planned for (game master); `expectedVersion` as for the table rules. */
export function updatePartySettings(campaignId: string, body: Partial<PartySettings> & { expectedVersion: number }) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/settings/party", { params: { path: { campaignId } }, body }));
}

/** The languages stated for content the viewer reads in the campaign. */
export function listContentLanguages(campaignId: string): Promise<ApiData<"listContentLanguages">> {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/content-languages", { params: { path: { campaignId } } }));
}
