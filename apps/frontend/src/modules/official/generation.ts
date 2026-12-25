import { listItemCatalog } from "@/modules/items/api";
import { listMonsters } from "@/modules/monsters/api";
import { listCatalogSpellListSpells, listSpellListCatalog } from "@/modules/spells/api";

/** The kinds of official content packages are made of, one or many per package. */
export const GENERATION_KINDS = ["CLASS", "SPECIES", "BACKGROUND", "FEAT", "MONSTER", "ITEM", "SPELL"] as const;
export type GenerationKind = (typeof GENERATION_KINDS)[number];

/** A suggested package: content of one kind sharing a value (a creature type, a category, a spell list). */
export type GenerationGroup = { key: string; label: string; assetIds: string[] };

/** The kinds that suggest groups. */
export const GROUPED_KINDS: ReadonlySet<GenerationKind> = new Set(["MONSTER", "ITEM", "SPELL"]);

const PAGE = 100;

/** Rows grouped by a value, each group named and sorted by its name; rows without a value are left out. */
export function groupRows<Row>(
  rows: readonly Row[],
  keyOf: (row: Row) => string | null,
  assetIdOf: (row: Row) => string,
  labelOf: (key: string) => string,
): GenerationGroup[] {
  const groups = new Map<string, string[]>();

  for (const row of rows) {
    const key = keyOf(row);
    if (key !== null) groups.set(key, [...(groups.get(key) ?? []), assetIdOf(row)]);
  }
  return [...groups]
    .map(([key, assetIds]) => ({ key, label: labelOf(key), assetIds: [...new Set(assetIds)] }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

async function allPages<Row>(load: (cursor: string | undefined) => Promise<{ data: Row[]; pageInfo: { nextCursor: string | null } }>): Promise<Row[]> {
  const rows: Row[] = [];
  let cursor: string | undefined;

  do {
    const page = await load(cursor);
    rows.push(...page.data);
    cursor = page.pageInfo.nextCursor ?? undefined;
  } while (cursor);
  return rows;
}

const paging = (cursor: string | undefined) => ({ limit: PAGE, ...(cursor ? { cursor } : {}) });

/**
 * The groups of a kind in a workbench or the official library: monsters by creature type, items by
 * category, spells by the spell lists holding them. Other kinds have none.
 */
export async function loadGroups(
  campaignId: string,
  kind: GenerationKind,
  labels: { creatureType: (code: string) => string; itemCategory: (code: string) => string },
): Promise<GenerationGroup[]> {
  if (kind === "MONSTER") {
    const monsters = (await listMonsters(campaignId)).data;
    return groupRows(
      monsters,
      (monster) => (monster.view === "FULL" && monster.status === "ACTIVE" ? monster.creatureType : null),
      (monster) => monster.assetId,
      labels.creatureType,
    );
  }
  if (kind === "ITEM") {
    const items = await allPages((cursor) => listItemCatalog(campaignId, paging(cursor)));
    return groupRows(items, (item) => item.category, (item) => item.assetId, labels.itemCategory);
  }
  if (kind === "SPELL") {
    const lists = await allPages((cursor) => listSpellListCatalog(campaignId, paging(cursor)));
    const names = new Map(lists.map((list) => [list.id, list.name]));
    const memberships = (
      await Promise.all(
        lists.map(async (list) =>
          (await allPages((cursor) => listCatalogSpellListSpells(campaignId, list.id, paging(cursor)))).map((spell) => ({
            listId: list.id,
            assetId: spell.assetId,
          })),
        ),
      )
    ).flat();
    return groupRows(memberships, (row) => row.listId, (row) => row.assetId, (id) => names.get(id) ?? id);
  }
  return [];
}
