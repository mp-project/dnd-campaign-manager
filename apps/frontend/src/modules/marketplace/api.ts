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
