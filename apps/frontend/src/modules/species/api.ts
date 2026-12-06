import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type SpeciesListItem = ApiData<"listSpeciesCatalog">["data"][number];
export type SpeciesCatalogFilter = Partial<
  Omit<NonNullable<operations["listSpeciesCatalog"]["parameters"]["query"]>, "cursor" | "limit">
>;
export type SpeciesDetail = ApiData<"getCatalogSpecies">;
export type SpeciesVariant = ApiData<"listCatalogSpeciesVariants">["data"][number];
type Paging = { limit: number; cursor?: string };

/** What the campaign may use: global species for its ruleset and its own ones (players: the released ones). */
export function listSpeciesCatalog(campaignId: string, query: SpeciesCatalogFilter & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/species", { params: { path: { campaignId }, query } }));
}

/** The campaign's own species, for the archived ones (the catalog leaves them out). */
export function listCampaignSpecies(campaignId: string, query: Omit<SpeciesCatalogFilter, "scope"> & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/species", { params: { path: { campaignId }, query } }));
}

export function getCatalogSpecies(campaignId: string, speciesId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/species/{speciesId}", { params: { path: { campaignId, speciesId } } }));
}

/** The variants of a species the viewer may read (players: active and released ones). */
export function listCatalogSpeciesVariants(campaignId: string, speciesId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/species/{speciesId}/variants", { params: { path: { campaignId, speciesId } } }),
  );
}

/** Releases a custom species to all players, or withdraws the release. */
export function setSpeciesReleased(
  campaignId: string,
  species: { id: string; version: number; assetVersion: number },
  released: boolean,
) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/species/{speciesId}", {
      params: { path: { campaignId, speciesId: species.id } },
      body: { releasedToPlayers: released, expectedVersion: species.version, expectedAssetVersion: species.assetVersion } as never,
    }),
  );
}

/** Archives a custom species; it can be restored. */
export function archiveSpecies(campaignId: string, speciesId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/species/{speciesId}", {
      params: { path: { campaignId, speciesId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreSpecies(campaignId: string, speciesId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/species/{speciesId}/restore", {
      params: { path: { campaignId, speciesId } },
      body: { expectedAssetVersion },
    }),
  );
}

/** Copies a species of the catalog with its variants into a custom draft of the campaign. */
export function forkSpecies(campaignId: string, speciesId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/catalog/species/{speciesId}/fork", {
      params: { path: { campaignId, speciesId } },
      body: {},
    }),
  );
}

type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type CreateSpeciesBody = BodyOf<"createCampaignSpecies">;
export type UpdateSpeciesBody = BodyOf<"updateCampaignSpecies">;

/** The full view of a species (the editor's source). */
export type FullSpecies = Extract<Awaited<ReturnType<typeof getSpecies>>, { view: "FULL" }>;

/** One of the campaign's own species, in the full view (drafts and archived ones included). */
export function getSpecies(campaignId: string, speciesId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/species/{speciesId}", { params: { path: { campaignId, speciesId } } }));
}

/** Every variant of one of the campaign's own species, archived ones included (full view). */
export function listSpeciesVariants(campaignId: string, speciesId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/species/{speciesId}/variants", { params: { path: { campaignId, speciesId } } }),
  );
}

// The generated bodies hold JSON values (static binding values), which openapi-fetch widens
// differently than `operations` does; the shape is the same.
export function createSpecies(campaignId: string, body: CreateSpeciesBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/species", { params: { path: { campaignId } }, body: body as never }));
}

/** Sends both versions of the last answer: the species' and its asset's. */
export function updateSpecies(campaignId: string, speciesId: string, body: UpdateSpeciesBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/species/{speciesId}", {
      params: { path: { campaignId, speciesId } },
      body: body as never,
    }),
  );
}

export type CreateVariantBody = BodyOf<"createCampaignSpeciesVariant">;
export type UpdateVariantBody = BodyOf<"updateCampaignSpeciesVariant">;
/** A variant in the full view (the variant editor's source). */
export type FullVariant = Extract<Awaited<ReturnType<typeof getSpeciesVariant>>, { view: "FULL" }>;

/** One variant of the campaign's own species, in the full view (drafts and archived ones included). */
export function getSpeciesVariant(campaignId: string, speciesId: string, variantId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/species/{speciesId}/variants/{variantId}", {
      params: { path: { campaignId, speciesId, variantId } },
    }),
  );
}

export function createSpeciesVariant(campaignId: string, speciesId: string, body: CreateVariantBody) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/species/{speciesId}/variants", {
      params: { path: { campaignId, speciesId } },
      body: body as never,
    }),
  );
}

/** Sends both versions of the last answer: the variant's and its asset's. */
export function updateSpeciesVariant(campaignId: string, speciesId: string, variantId: string, body: UpdateVariantBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/species/{speciesId}/variants/{variantId}", {
      params: { path: { campaignId, speciesId, variantId } },
      body: body as never,
    }),
  );
}

/** Archives ("deactivates") a variant of the campaign's own species: nobody can choose it anew; it can be restored. */
export function archiveSpeciesVariant(campaignId: string, speciesId: string, variantId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/species/{speciesId}/variants/{variantId}", {
      params: { path: { campaignId, speciesId, variantId }, query: { expectedAssetVersion } },
    }),
  );
}

/**
 * Deletes a variant of the campaign's own species for good, only while nothing uses or links it
 * (409 with `details.blockingUsages` otherwise).
 */
export function purgeSpeciesVariant(campaignId: string, speciesId: string, variantId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/species/{speciesId}/variants/{variantId}/purge", {
      params: { path: { campaignId, speciesId, variantId } },
      body: { expectedAssetVersion },
    }),
  );
}

export function restoreSpeciesVariant(campaignId: string, speciesId: string, variantId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/species/{speciesId}/variants/{variantId}/restore", {
      params: { path: { campaignId, speciesId, variantId } },
      body: { expectedAssetVersion },
    }),
  );
}
