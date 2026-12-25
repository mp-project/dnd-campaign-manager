import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];

export type OfficialRuleset = ApiData<"listOfficialRulesets">["data"][number];
export type OfficialRelease = ApiData<"listOfficialReleases">["data"][number];
export type CreateRulesetBody = BodyOf<"createOfficialRuleset">;
export type UpdateRulesetBody = BodyOf<"updateOfficialRuleset">;
export type OfficialCampaign = ApiData<"listOfficialCampaigns">["data"][number];
export type CreateOfficialCampaignBody = BodyOf<"createOfficialCampaign">;
export type RulesetTables = Pick<ApiData<"getRulesetById">, "levelProgressions" | "spellSlotProgressions">;

/** Every ruleset (archived ones too) with its workbench, newest official version and usage. */
export function listOfficialRulesets() {
  return unwrap(api.GET("/api/v1/official/rulesets"));
}

/** The official library (edition-free official content); `library` null until set up. */
export function getOfficialLibrary() {
  return unwrap(api.GET("/api/v1/official/library"));
}

/** Sets up the official library, kept by every administrator. */
export function setUpOfficialLibrary() {
  return unwrap(api.POST("/api/v1/official/library"));
}

/** The official campaigns (archived ones too) with their ruleset. */
export function listOfficialCampaigns() {
  return unwrap(api.GET("/api/v1/official/campaigns"));
}

/** Creates an official campaign of the system account, which every administrator keeps. */
export function createOfficialCampaign(body: CreateOfficialCampaignBody) {
  return unwrap(api.POST("/api/v1/official/campaigns", { body }));
}

/** Offers an official content package to new campaigns, or stops offering it. */
export function setPackageOffered(packageId: string, offered: boolean) {
  return unwrap(api.PUT("/api/v1/official/packages/{packageId}/offered", { params: { path: { packageId } }, body: { offered } }));
}

export type CreateOfficialPackagesBody = BodyOf<"createOfficialPackages">;

/** One kind of content of a workbench or the official library, each with the official package of its own there. */
export function listOfficialCandidates(campaignId: string, assetType: OfficialCandidateQuery["assetType"]) {
  return unwrap(api.GET("/api/v1/official/packages/candidates", { params: { query: { campaignId, assetType } } }));
}

/** Makes official packages, listed at once: one per piece of content, or one of all of it. */
export function createOfficialPackages(body: CreateOfficialPackagesBody) {
  return unwrap(api.POST("/api/v1/official/packages", { body }));
}

type OfficialCandidateQuery = operations["listOfficialPackageCandidates"]["parameters"]["query"];

/** Sets up the ruleset's workbench, which takes over its official content as it is. */
export function setUpWorkbench(rulesetId: string) {
  return unwrap(api.POST("/api/v1/official/workbenches", { body: { rulesetId } }));
}

export function listOfficialReleases(rulesetId: string) {
  return unwrap(api.GET("/api/v1/official/rulesets/{rulesetId}/releases", { params: { path: { rulesetId } } }));
}

/** What a new version would change, compared with the newest one. */
export function getOfficialChanges(rulesetId: string) {
  return unwrap(api.GET("/api/v1/official/rulesets/{rulesetId}/changes", { params: { path: { rulesetId } } }));
}

/** Freezes the workbench's content as a new official version and offers it to the campaigns. */
export function releaseOfficialVersion(rulesetId: string, body: BodyOf<"createOfficialRelease">) {
  return unwrap(api.POST("/api/v1/official/rulesets/{rulesetId}/releases", { params: { path: { rulesetId } }, body }));
}

/** Downloads a version's file through the API. */
export async function downloadOfficialRelease(release: Pick<OfficialRelease, "id" | "label">, code: string): Promise<void> {
  const blob = await unwrap(
    api.GET("/api/v1/official/releases/{releaseId}/file", { params: { path: { releaseId: release.id } }, parseAs: "blob" }) as Promise<{
      data?: Blob;
      error?: unknown;
      response: Response;
    }>,
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `${code} ${release.label}.zip`;
  link.click();
  // Firefox and Safari read the address only after the click returned: it goes a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A ruleset's level and spell slot tables, to start a new one from. */
export async function loadRulesetTables(rulesetId: string): Promise<RulesetTables> {
  const ruleset = await unwrap(api.GET("/api/v1/ruleset/{rulesetId}", { params: { path: { rulesetId } } }));

  return { levelProgressions: ruleset.levelProgressions, spellSlotProgressions: ruleset.spellSlotProgressions };
}

export function createRuleset(body: CreateRulesetBody) {
  return unwrap(api.POST("/api/v1/official/rulesets", { body }));
}

export function updateRuleset(rulesetId: string, body: UpdateRulesetBody) {
  return unwrap(api.PATCH("/api/v1/official/rulesets/{rulesetId}", { params: { path: { rulesetId } }, body }));
}

/** Deletes an unused ruleset with its workbench. */
export function deleteRuleset(rulesetId: string) {
  return unwrap(api.DELETE("/api/v1/official/rulesets/{rulesetId}", { params: { path: { rulesetId } } }));
}
