import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type SpellListItem = ApiData<"listSpellCatalog">["data"][number];
export type SpellSchool = SpellListItem["school"];
export type SpellCatalogFilter = Partial<
  Omit<NonNullable<operations["listSpellCatalog"]["parameters"]["query"]>, "cursor" | "limit">
>;
type Paging = { limit: number; cursor?: string };

/** What the campaign may use: global spells for its ruleset and its own ones (players: the released ones). */
export function listSpellCatalog(campaignId: string, query: SpellCatalogFilter & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/spells", { params: { path: { campaignId }, query } }));
}

/** The campaign's own spells, for the archived ones (the catalog leaves them out). */
export function listCampaignSpells(campaignId: string, query: Omit<SpellCatalogFilter, "scope" | "list" | "class"> & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/spells", { params: { path: { campaignId }, query } }));
}

export function getCatalogSpell(campaignId: string, spellId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/spells/{spellId}", { params: { path: { campaignId, spellId } } }),
  );
}

/** The spell lists the spell belongs to that the viewer may read. */
export function getCatalogSpellLists(campaignId: string, spellId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/spells/{spellId}/lists", { params: { path: { campaignId, spellId } } }),
  );
}

/** The spell lists of the catalog (for the list filter). */
export function listSpellListCatalog(campaignId: string, query: SpellListFilter & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/spell-lists", { params: { path: { campaignId }, query } }));
}

/** Releases a custom spell to all players, or withdraws the release. */
export function setSpellReleased(campaignId: string, spell: { id: string; version: number; assetVersion: number }, released: boolean) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/spells/{spellId}", {
      params: { path: { campaignId, spellId: spell.id } },
      body: { releasedToPlayers: released, expectedVersion: spell.version, expectedAssetVersion: spell.assetVersion } as never,
    }),
  );
}

/** Archives a custom spell; it can be restored. */
export function archiveSpell(campaignId: string, spellId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/spells/{spellId}", {
      params: { path: { campaignId, spellId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreSpell(campaignId: string, spellId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/spells/{spellId}/restore", {
      params: { path: { campaignId, spellId } },
      body: { expectedAssetVersion },
    }),
  );
}

/** Copies a spell of the catalog into a custom draft of the campaign. */
export function forkSpell(campaignId: string, spellId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/catalog/spells/{spellId}/fork", {
      params: { path: { campaignId, spellId } },
      body: {},
    }),
  );
}

type BodyOf<Operation extends keyof operations> = NonNullable<
  operations[Operation]["requestBody"]
>["content"]["application/json"];
export type CreateSpellBody = BodyOf<"createCampaignSpell">;
export type UpdateSpellBody = BodyOf<"updateCampaignSpell">;

/** The full view of a spell (the editor's source). */
export type FullSpell = Extract<Awaited<ReturnType<typeof getSpell>>, { view: "FULL" }>;

/** One of the campaign's own spells, in the full view (drafts and archived ones included). */
export function getSpell(campaignId: string, spellId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/spells/{spellId}", { params: { path: { campaignId, spellId } } }));
}

// Like items, the generated bodies hold recursive JSON values (effect payloads), which
// openapi-fetch widens differently than `operations` does; the shape is the same.
export function createSpell(campaignId: string, body: CreateSpellBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/spells", { params: { path: { campaignId } }, body: body as never }));
}

/** Sends both versions of the last answer: the spell's and its asset's. */
export function updateSpell(campaignId: string, spellId: string, body: UpdateSpellBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/spells/{spellId}", { params: { path: { campaignId, spellId } }, body: body as never }),
  );
}

// Spell lists ---------------------------------------------------------------------------------------

export type SpellListListItem = ApiData<"listSpellListCatalog">["data"][number];
export type SpellListFilter = Partial<Omit<NonNullable<operations["listSpellListCatalog"]["parameters"]["query"]>, "cursor" | "limit">>;
export type CreateSpellListBody = BodyOf<"createCampaignSpellList">;
export type UpdateSpellListBody = BodyOf<"updateCampaignSpellList">;
export type FullSpellList = Extract<Awaited<ReturnType<typeof getSpellList>>, { view: "FULL" }>;

/** The campaign's own spell lists, for the archived ones (the catalog leaves them out). */
export function listCampaignSpellLists(campaignId: string, query: Omit<SpellListFilter, "scope"> & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/spell-lists", { params: { path: { campaignId }, query } }));
}

export function getCatalogSpellList(campaignId: string, spellListId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/spell-lists/{spellListId}", { params: { path: { campaignId, spellListId } } }),
  );
}

/** One of the campaign's own lists for the editor (drafts and archived ones included). */
/** The spells of a list the viewer may read, by level and code. */
export function listCatalogSpellListSpells(campaignId: string, spellListId: string, query: Paging) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/spell-lists/{spellListId}/spells", {
      params: { path: { campaignId, spellListId }, query },
    }),
  );
}

export function getSpellList(campaignId: string, spellListId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/spell-lists/{spellListId}", { params: { path: { campaignId, spellListId } } }));
}

export function createSpellList(campaignId: string, body: CreateSpellListBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/spell-lists", { params: { path: { campaignId } }, body: body as never }));
}

export function updateSpellList(campaignId: string, spellListId: string, body: UpdateSpellListBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/spell-lists/{spellListId}", { params: { path: { campaignId, spellListId } }, body: body as never }),
  );
}

/** Archives a custom list; it can be restored. */
export function archiveSpellList(campaignId: string, spellListId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/spell-lists/{spellListId}", {
      params: { path: { campaignId, spellListId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreSpellList(campaignId: string, spellListId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/spell-lists/{spellListId}/restore", {
      params: { path: { campaignId, spellListId } },
      body: { expectedAssetVersion },
    }),
  );
}
