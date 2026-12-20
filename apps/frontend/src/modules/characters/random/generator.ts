import type { QueryClient } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";
import type { Ability } from "@/core/rules/vocabulary";
import { type BackgroundListItem, listBackgroundCatalog } from "@/modules/backgrounds/api";
import { type ClassListItem, listClassCatalog } from "@/modules/classes/api";
import { listFeatCatalog } from "@/modules/feats/api";
import { type ItemCategory, type ItemListItem, listItemCatalog } from "@/modules/items/api";
import { ITEM_CATEGORIES } from "@/modules/items/model";
import { itemQuery } from "@/modules/items/queries";
import { listSpeciesCatalog, type SpeciesListItem } from "@/modules/species/api";
import { listSpellCatalog } from "@/modules/spells/api";

import type { CharacterCasting, CharacterChoice } from "../api";
import { allocate, answerChoice, blankBuild, type Build, newClass, STANDARD_ARRAY, withBackground, withClassSpells, withSpecies } from "../build";
import { type BuildState, isOpen } from "../characterBuild";
import { characterPreviewQuery, classSpellsQuery, startingBackgroundQuery, startingClassQuery } from "../queries";
import { alternativeGroups, type StartingChoice } from "../startingEquipment";
import { randomName } from "./names";
import {
  abilityOrder,
  allocateInOrder,
  isTrained,
  languageWeight,
  misfit,
  OPEN_LANGUAGES,
  pick,
  pickSome,
  type Random,
  scoresInOrder,
  skillOf,
  skillWeight,
  UNTRAINED,
  type Wearer,
} from "./picks";

/** What is fixed beforehand, by asset; the rest is chosen. */
export type RandomWishes = { speciesAssetId: string | null; classAssetId: string | null };
export type RandomCharacter = BuildState & { equipment: StartingChoice; name: string };

const PAGE = 100;
const MAX_PAGES = 5;
/** Species compared by what they give the class; each costs a preview. */
const SPECIES_COMPARED = 3;
/** Answers may ask further questions (a subspecies, a feat); more rounds than this are a loop. */
const MAX_ROUNDS = 8;
/** Spells a spellbook starts with. */
const SPELLBOOK_SPELLS = 6;

type Page<T> = { data: T[]; pageInfo: { nextCursor: string | null } };

/**
 * A character of level 1 at random that makes sense: the standard array on what the class needs,
 * species and background that suit it more often, trained equipment, a damaging spell where there is
 * one. Every choice is answered from what the server offers (`POST …/characters/preview`), so nothing
 * here decides what is allowed; what can't be answered stays open. Nothing is saved.
 */
export async function generateCharacter(
  queryClient: QueryClient,
  campaignId: string,
  wishes: RandomWishes,
  random: Random = Math.random,
): Promise<RandomCharacter | null> {
  function all<T extends { selectable: boolean }>(module: string, load: (paging: { limit: number; cursor?: string }) => Promise<Page<T>>, ...key: unknown[]): Promise<T[]> {
    return queryClient.fetchQuery<T[]>({
      queryKey: campaignKey(campaignId, module, "all", ...key),
      queryFn: async () => {
        const rows: T[] = [];
        let cursor: string | undefined;
        for (let page = 0; page < MAX_PAGES; page += 1) {
          const answer = await load({ limit: PAGE, ...(cursor ? { cursor } : {}) });
          rows.push(...answer.data.filter((row) => row.selectable));
          cursor = answer.pageInfo.nextCursor ?? undefined;
          if (!cursor) break;
        }
        return rows;
      },
      ...cachePolicy("list"),
    });
  }
  const previewOf = (build: Build) => queryClient.fetchQuery(characterPreviewQuery(campaignId, build, null));

  const [species, classes, backgrounds] = await Promise.all([
    all<SpeciesListItem>("species", (paging) => listSpeciesCatalog(campaignId, paging)),
    all<ClassListItem>("classes", (paging) => listClassCatalog(campaignId, paging)),
    all<BackgroundListItem>("backgrounds", (paging) => listBackgroundCatalog(campaignId, paging)),
  ]);
  const chosenClass = classes.find((row) => row.assetId === wishes.classAssetId) ?? pick(classes, random);
  if (!chosenClass || !species.length) return null;
  const order = abilityOrder(chosenClass.primaryAbilities, random);

  let build: Build = { ...blankBuild(), abilities: scoresInOrder(order) };
  build = { ...build, classes: [newClass(build, chosenClass.assetId)] };

  const chosenSpecies = species.find((row) => row.assetId === wishes.speciesAssetId) ?? (await suitingSpecies());
  build = withSpecies(build, chosenSpecies.assetId);
  const background = pick(backgrounds, random, backgroundWeight);
  if (background) build = withBackground(build, background.assetId);

  async function suitingSpecies(): Promise<SpeciesListItem> {
    const compared = await Promise.all(
      pickSome(species, SPECIES_COMPARED, random).map(async (row) => {
        const { sheet } = (await previewOf(withSpecies(build, row.assetId))).computed;
        const increase = (ability: Ability | undefined) => sheet.abilities.find((entry) => entry.ability === ability)?.increase ?? 0;
        return { row, weight: 1 + 2 * increase(order[0]) + increase(order[1]) };
      }),
    );
    return pick(compared, random, (entry) => entry.weight)!.row;
  }

  function backgroundWeight(row: BackgroundListItem): number {
    const important = order.slice(0, 2) as string[];
    const given = row.abilities.filter((ability) => important.includes(ability)).length;
    const skills = row.skills.filter((skill) => skillWeight(skill, order) >= order.length - 1).length;
    return 1 + 2 * given + skills;
  }

  async function offeredValues(choice: CharacterChoice): Promise<string[]> {
    if (choice.options.length) return choice.options.map((option) => option.value);
    if (choice.assetTypes.includes("FEAT")) {
      const feats = await all("feats", (paging) => listFeatCatalog(campaignId, paging));
      return feats
        .filter((feat) => !feat.hasPrerequisites && (!choice.featCategories.length || choice.featCategories.includes(feat.category)))
        .map((feat) => feat.assetId);
    }
    if (choice.assetTypes.includes("ITEM")) return (await items(["TOOL"])).map((item) => item.assetId);
    return choice.choiceType === "LANGUAGE" ? [...OPEN_LANGUAGES] : [];
  }

  /** Answers what a preview leaves open, one choice after the other so none gives what another gave. */
  async function answered(current: Build, preview: Awaited<ReturnType<typeof previewOf>>): Promise<Build> {
    const { sheet } = preview.computed;
    const known = new Set<string>([
      ...sheet.skills.filter((row) => row.proficiency !== "NONE").map((row) => row.skill),
      ...sheet.proficiencies.languages,
      ...sheet.proficiencies.tools.flatMap((tool) => tool.assetId ?? tool.code ?? []),
    ]);
    let next = current;
    for (const choice of preview.choices) {
      if (!isOpen(next, choice)) continue;
      if (choice.allocation) {
        next = allocate(next, choice, allocateInOrder(choice.options.map((option) => option.value), choice.allocation, order));
        continue;
      }
      const offered = await offeredValues(choice);
      const fresh = offered.filter((value) => !known.has(skillOf(value) ?? value));
      const values = pickSome(fresh.length >= choice.minimum ? fresh : offered, choice.minimum, random, (value) => weightOf(choice, value));
      if (values.length < choice.minimum) continue;
      for (const value of values) known.add(skillOf(value) ?? value);
      next = answerChoice(next, choice, values);
    }
    return next;
  }

  function weightOf(choice: CharacterChoice, value: string): number {
    if (skillOf(value)) return skillWeight(value, order);
    if (choice.choiceType === "LANGUAGE") return languageWeight(value);
    const rank = order.indexOf(value as Ability);
    if (rank >= 0) return 10 ** (order.length - rank);
    if (choice.choiceType === "FIGHTING_STYLE" && value === "archery") return order[0] === "dex" ? 3 : 0;
    return 1;
  }

  let preview = await previewOf(build);
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const next = await answered(build, preview);
    if (next === build) break;
    build = next;
    preview = await previewOf(build);
  }

  for (const casting of preview.computed.spellcasting) build = await withSpells(build, casting);

  async function withSpells(current: Build, casting: CharacterCasting): Promise<Build> {
    const list = casting.spellListId;
    if (!list) return current;
    const maxLevel = Math.max(0, casting.maxSpellLevel);
    const [spells, damaging] = await Promise.all([
      queryClient.fetchQuery(classSpellsQuery(campaignId, list, maxLevel)),
      all("spells", (paging) => listSpellCatalog(campaignId, { list: [list], maxLevel, effect: "DAMAGE", ...paging }), "damage", list, maxLevel),
    ]);
    const hurts = new Set(damaging.map((spell) => spell.assetId));
    const some = (count: number, level: (value: number) => boolean) => {
      const offered = spells.filter((spell) => spell.selectable && level(spell.level)).map((spell) => spell.assetId);
      const first = count ? pickSome(offered.filter((id) => hurts.has(id)), 1, random) : [];
      return [...first, ...pickSome(offered.filter((id) => !first.includes(id)), count - first.length, random)];
    };
    const kept = casting.preparationMode === "KNOWN" ? (casting.spellsKnown ?? 0) : casting.preparationMode === "SPELLBOOK" ? SPELLBOOK_SPELLS : 0;
    const withCantrips = withClassSpells(current, casting.classKey, "cantrips", some(casting.cantripsKnown ?? 0, (level) => level === 0));
    return withClassSpells(withCantrips, casting.classKey, "spells", some(kept, (level) => level > 0));
  }

  const { sheet } = preview.computed;
  const wearer: Wearer = {
    scores: Object.fromEntries(sheet.abilities.map((row) => [row.ability, row.score])) as Wearer["scores"],
    small: preview.computed.size === "SMALL",
    trained: new Set([...sheet.proficiencies.armor, ...sheet.proficiencies.weapons].flatMap((entry) => entry.assetId ?? entry.code?.toLowerCase() ?? [])),
  };

  function items(categories: readonly ItemCategory[]) {
    return all("items", (paging) => listItemCatalog(campaignId, { category: [...categories], magical: false, ...paging }), ...categories);
  }
  /** Lists already tell armor and untrained weapons apart; only a weapon it can use needs its details. */
  async function misfitOf(row: ItemListItem, shield: boolean): Promise<number> {
    if (row.category !== "WEAPON") return misfit({ ...row, ...NO_WEAPON }, wearer);
    if (!isTrained(row, wearer)) return UNTRAINED;
    const detail = await queryClient.fetchQuery(itemQuery(campaignId, row.id));
    return misfit(detail, wearer) + (shield && detail.weaponProperties.includes("TWO_HANDED") ? 1 : 0);
  }

  type Filter = { categories: readonly string[]; codes: readonly string[]; tool: boolean };
  /** An item the filter allows, the best fitting of those looked at. */
  async function fittingItem({ categories, codes, tool }: Filter, taken: readonly string[], shield: boolean): Promise<{ assetId: string; misfit: number } | null> {
    const itemCategories = categories.filter(isItemCategory);
    const toolCategories = categories.filter((entry) => !isItemCategory(entry));
    const rows = (await items([...new Set<ItemCategory>([...itemCategories, ...(tool || toolCategories.length ? (["TOOL"] as const) : [])])])).filter(
      (row) => (!codes.length || codes.includes(row.code)) && !taken.includes(row.assetId),
    );
    let best: { assetId: string; misfit: number } | null = null;
    for (const row of pickSome(rows, rows.length, random)) {
      if (toolCategories.length && row.category === "TOOL" && !(itemCategories as string[]).includes("TOOL")) {
        const { toolCategory } = await queryClient.fetchQuery(itemQuery(campaignId, row.id));
        if (!toolCategories.includes(toolCategory ?? "")) continue;
      }
      const value = await misfitOf(row, shield);
      if (!best || value < best.misfit) best = { assetId: row.assetId, misfit: value };
      if (value === 0) break;
    }
    return best;
  }

  async function classEquipment(): Promise<StartingChoice["class"]> {
    const options = (await queryClient.fetchQuery(startingClassQuery(campaignId, chosenClass!.assetId)))?.startingEquipment ?? [];
    if (!options.length) return null;
    const gear = new Map((await items(["ARMOR", "SHIELD", "WEAPON"])).map((row) => [row.assetId, row]));
    type Entry = (typeof options)[number]["entries"][number];

    async function judge(entry: Entry, shield: boolean): Promise<{ cost: number; ids: string[] | null }> {
      if (entry.entryType === "FIXED_ITEM") {
        const row = gear.get(entry.itemAssetId ?? "");
        return { cost: row ? await misfitOf(row, shield) : 0, ids: null };
      }
      const filter = { categories: entry.typedFilter?.categories ?? [], codes: entry.typedFilter?.codes ?? [], tool: entry.entryType === "TOOL_CHOICE" };
      const ids: string[] = [];
      let cost = 0;
      for (let slot = 0; slot < (entry.choiceCount ?? 1); slot += 1) {
        const found = await fittingItem(filter, ids, shield);
        if (found) ids.push(found.assetId);
        cost += found?.misfit ?? UNANSWERED;
      }
      return { cost, ids };
    }

    const judged = [];
    for (const option of options.filter((entry) => entry.entries.length)) {
      const first: Awaited<ReturnType<typeof judge>>[] = [];
      for (const entry of option.entries) first.push(await judge(entry, false));
      const groups = alternativeGroups(option);
      const alternatives = Object.fromEntries(
        groups.map(({ group, members }) => {
          const least = Math.min(...members.map((member) => first[member.index]!.cost));
          return [group, pick(members.filter((member) => first[member.index]!.cost === least), random)!.index];
        }),
      );
      const grouped = new Set(groups.map((row) => row.group));
      const taken = [...option.entries.entries()].filter(
        ([index, entry]) => !entry.choiceGroup || !grouped.has(entry.choiceGroup) || alternatives[entry.choiceGroup] === index,
      );
      const shield = taken.some(([, entry]) => gear.get(entry.itemAssetId ?? "")?.category === "SHIELD");
      const picks: Record<string, string[]> = {};
      let cost = 0;
      for (const [index, entry] of taken) {
        const result = shield ? await judge(entry, true) : first[index]!;
        if (result.ids) picks[String(index)] = result.ids;
        cost += result.cost;
      }
      judged.push({ cost, choice: { optionCode: option.code, alternatives, picks } });
    }
    const least = Math.min(...judged.map((entry) => entry.cost));
    return least < UNANSWERED ? pick(judged.filter((entry) => entry.cost === least), random)!.choice : null;
  }

  async function backgroundEquipment(): Promise<StartingChoice["background"]> {
    if (!background) return null;
    const options = (await queryClient.fetchQuery(startingBackgroundQuery(campaignId, background.assetId)))?.equipmentOptions ?? [];
    const option = pick(options.filter((entry) => entry.entries.length), random);
    if (!option) return null;
    const itemChoices: Record<string, string> = {};
    for (const entry of option.entries) {
      if (entry.itemAssetId || !entry.choiceFilter) continue;
      const { itemAssetIds, categories, toolCategories } = entry.choiceFilter;
      const found = pick(itemAssetIds, random) ?? (await fittingItem({ categories: [...categories, ...toolCategories], codes: [], tool: false }, [], false))?.assetId;
      if (!found) return null;
      itemChoices[entry.key] = found;
    }
    return { optionCode: option.code, itemChoices };
  }

  const equipment: StartingChoice = { class: await classEquipment(), background: await backgroundEquipment() };

  return { build, method: "STANDARD_ARRAY", pool: [...STANDARD_ARRAY], equipment, name: randomName(chosenSpecies.code, random) };
}

/** The cost of an equipment choice nothing fits: the option isn't taken. */
const UNANSWERED = 100;
const NO_WEAPON = { weaponCombatType: null, weaponProperties: [], damageDiceCount: null };
const isItemCategory = (value: string): value is ItemCategory => (ITEM_CATEGORIES as string[]).includes(value);
