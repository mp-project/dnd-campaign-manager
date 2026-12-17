import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type MarketplacePackage = ApiData<"listMarketplacePackages">["data"][number];
export type PackageKind = MarketplacePackage["kind"];
export type PackageLanguage = MarketplacePackage["language"];

type ListQuery = NonNullable<operations["listMarketplacePackages"]["parameters"]["query"]>;
/** The list's search, filters and order; paging is the query's. */
export type MarketplaceFilter = Omit<ListQuery, "limit" | "cursor">;
export type MarketplaceSort = NonNullable<ListQuery["sort"]>;

type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type ReportPackageBody = BodyOf<"reportMarketplacePackage">;
export type ReportReason = ReportPackageBody["reason"];

/** A page of the packages others may adopt. */
export function listMarketplacePackages(query: ListQuery) {
  return unwrap(api.GET("/api/v1/marketplace/packages", { params: { query } }));
}

/** A package's page with its listed version's contents; 404 for packages the viewer can't see. */
export function getMarketplacePackage(packageId: string) {
  return unwrap(api.GET("/api/v1/marketplace/packages/{packageId}", { params: { path: { packageId } } }));
}

/** Tells the reviewers about a problem with a package, once per account. */
export function reportMarketplacePackage(packageId: string, body: ReportPackageBody) {
  return unwrap(api.POST("/api/v1/marketplace/packages/{packageId}/reports", { params: { path: { packageId } }, body }));
}

/** Adopts a content package into a campaign: an import the worker checks, confirmed in the campaign's import drawer. */
export function adoptIntoCampaign(campaignId: string, packageId: string) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/marketplace/adoptions", { params: { path: { campaignId } }, body: { packageId } }));
}

/** Adopts a campaign package as a new campaign: an import of the account, confirmed with name and ruleset. */
export function adoptAsCampaign(packageId: string) {
  return unwrap(api.POST("/api/v1/marketplace/packages/{packageId}/adoptions", { params: { path: { packageId } } }));
}

export type OwnPackage = ApiData<"listOwnMarketplacePackages">["data"][number];
export type PackageCover = MarketplacePackage["cover"];
export type PackageDetail = ApiData<"getMarketplacePackage">;
/** A picture of content a package holds, in the author's order. */
export type PackagePicture = PackageDetail["pictures"][number];
/** One kind of content a package holds, with its first names. */
export type PackagePart = PackageDetail["version"]["contents"][number];
/** One piece of content with its values, as the page previews it. */
export type PackageEntry = PackagePart["entries"][number];
export type PackageOverview = NonNullable<PackageDetail["version"]["overview"]>;
export type SubmitPackageBody = BodyOf<"submitMarketplacePackage">;
export type PackageSelection = ApiData<"previewMarketplaceSelection">;

/** The account's packages with every version, and how many the plan allows. */
export function listOwnPackages() {
  return unwrap(api.GET("/api/v1/me/marketplace/packages"));
}

/** What a content package of this content would hold: what it names comes along, official content is described. */
export function previewSelection(campaignId: string, assetIds: string[]) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/marketplace/selection", { params: { path: { campaignId } }, body: { assetIds } }));
}

/** Submits a new package or, with `packageId`, a new version for review; the worker builds its file. */
export function submitPackage(campaignId: string, body: SubmitPackageBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/marketplace/packages", { params: { path: { campaignId } }, body }));
}

/** Deletes an own package or library entry for good, with every version. */
export function deletePackage(packageId: string) {
  return unwrap(api.DELETE("/api/v1/marketplace/packages/{packageId}", { params: { path: { packageId } } }));
}

export type CampaignImage = Extract<ApiData<"listMedia">["data"][number], { view: "FULL" }>;

/** The campaign's pictures (newest first, the first hundred) to choose a cover from. */
export async function listCampaignImages(campaignId: string): Promise<CampaignImage[]> {
  const answer = await unwrap(api.GET("/api/v1/campaigns/{campaignId}/media", { params: { path: { campaignId }, query: { kind: "image", limit: 100 } } }));

  return answer.data.filter((file): file is CampaignImage => file.view === "FULL");
}

/** Copies library content (or a library entry's content) into the campaign; `PREPARING` while its entry is built. */
export function copyFromLibrary(campaignId: string, body: { assetIds: string[] } | { packageId: string }) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/marketplace/library-copies", { params: { path: { campaignId } }, body }));
}

/** Copies campaign content into the account's library: an import there. */
export function saveToLibrary(campaignId: string, assetIds: string[]) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/marketplace/library-saves", { params: { path: { campaignId } }, body: { assetIds } }));
}
