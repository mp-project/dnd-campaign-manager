import { keepPreviousData, type QueryClient, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getCatalogBackground, listBackgroundCatalog } from "@/modules/backgrounds/api";
import { getCatalogClass, listClassCatalog } from "@/modules/classes/api";
import { listSpellCatalog, type SpellListItem } from "@/modules/spells/api";

import { getCharacter, listCharacters, previewCharacter } from "./api";
import type { Build } from "./build";

/** The campaign's characters (`archived`: the archived ones instead). */
export function charactersQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "characters", "list", { archived }),
    queryFn: async () => (await listCharacters(campaignId, archived ? { archived: true } : {})).data,
    ...cachePolicy("content"),
  });
}

/** One character: the whole sheet for its player, game master and editors, else the group view. */
export function characterQuery(campaignId: string, characterId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "characters", "detail", characterId),
    queryFn: () => getCharacter(campaignId, characterId),
    ...cachePolicy("content"),
  });
}

/**
 * A build computed by the server without storing it (the wizard). The last answer stays shown
 * while the next one loads, so the steps don't flicker while choosing.
 */
export function characterPreviewQuery(campaignId: string, build: Build, characterId: string | null) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "characters", "preview", characterId, build),
    queryFn: () => previewCharacter(campaignId, { ...build, ...(characterId ? { characterId } : {}) }),
    placeholderData: keepPreviousData,
    ...cachePolicy("private"),
  });
}

const CATALOG_PAGE = 100;
/** Pages of one kind read at once; more than this is a loop. */
const CATALOG_PAGES = 20;

/** Everything of one kind the campaign offers to choose, all pages; `key` tells filtered lists apart. */
export function wholeCatalog<T extends { selectable: boolean }>(
  queryClient: QueryClient,
  campaignId: string,
  module: string,
  load: (paging: { limit: number; cursor?: string }) => Promise<{ data: T[]; pageInfo: { nextCursor: string | null } }>,
  ...key: unknown[]
): Promise<T[]> {
  return queryClient.fetchQuery<T[]>({
    queryKey: campaignKey(campaignId, module, "all", ...key),
    queryFn: async () => {
      const rows: T[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < CATALOG_PAGES; page += 1) {
        const answer = await load({ limit: CATALOG_PAGE, ...(cursor ? { cursor } : {}) });
        rows.push(...answer.data.filter((row) => row.selectable));
        cursor = answer.pageInfo.nextCursor ?? undefined;
        if (!cursor) break;
      }
      return rows;
    },
    ...cachePolicy("list"),
  });
}

/** Pages of a class list read at once; a list holds a few hundred spells at most. */
const CLASS_SPELL_PAGES = 6;

/**
 * Every spell of a class's spell list up to a level (cantrips included), for choosing and
 * preparing. Below the spells' key, so changed spells reload it.
 */
export function classSpellsQuery(campaignId: string, spellListId: string, maxLevel: number) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "spells", "class-list", spellListId, maxLevel),
    queryFn: async () => {
      const spells: SpellListItem[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < CLASS_SPELL_PAGES; page += 1) {
        const answer = await listSpellCatalog(campaignId, { list: [spellListId], maxLevel, limit: 100, ...(cursor ? { cursor } : {}) });
        spells.push(...answer.data);
        cursor = answer.pageInfo.nextCursor ?? undefined;
        if (!cursor) break;
      }
      return spells;
    },
    ...cachePolicy("list"),
  });
}

/** The starting class's equipment options, found by its asset (the build names assets). */
export function startingClassQuery(campaignId: string, classAssetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "classes", "by-asset", classAssetId),
    queryFn: async () => {
      const found = (await listClassCatalog(campaignId, { assetId: classAssetId, limit: 1 })).data[0];
      return found ? getCatalogClass(campaignId, found.id) : null;
    },
    ...cachePolicy("content"),
  });
}

/** The background's equipment options, found by its asset. */
export function startingBackgroundQuery(campaignId: string, backgroundAssetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "backgrounds", "by-asset", backgroundAssetId),
    queryFn: async () => {
      const found = (await listBackgroundCatalog(campaignId, { assetId: backgroundAssetId, limit: 1 })).data[0];
      return found ? getCatalogBackground(campaignId, found.id) : null;
    },
    ...cachePolicy("content"),
  });
}
