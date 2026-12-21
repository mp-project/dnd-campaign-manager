import type { QueryClient } from "@tanstack/vue-query";

import { ABILITIES, type Ability, LANGUAGES } from "@/core/rules/vocabulary";
import { foldText } from "@/core/search/settledTerm";
import { listBackgroundCatalog } from "@/modules/backgrounds/api";
import { listClassCatalog } from "@/modules/classes/api";
import { type ItemListItem, listItemCatalog } from "@/modules/items/api";
import { listSpeciesCatalog } from "@/modules/species/api";

import type { CharacterCasting, CharacterChoice, CharacterSheet } from "./api";
import { answerChoice, blankBuild, type Build, MAX_CLASSES, newClass, withBackground, withClassSpells, withSpecies } from "./build";
import { type BuildState, isOpen } from "./characterBuild";
import { nameForms, onlyNamed, type WrittenCharacter, type WrittenItem } from "./characterTemplate";
import type { CarriedSheet } from "./carriedSheet";
import { characterPreviewQuery, classSpellsQuery, wholeCatalog } from "./queries";
import { skillOf } from "./random/picks";

/** What the import words and what the account may write; a player may lack the inventory or the live state. */
export type TemplateContext = {
  languageName: (code: string) => string;
  skillName: (code: string) => string;
  currencyName: (code: string) => string;
  /** The place of an item at hand that names none. */
  atHand: string;
  mayCarryItems: boolean;
  mayChangeState: boolean;
};

/** Answers may ask further questions (a subclass its own); more rounds than this are a loop. */
const MAX_ROUNDS = 8;
/** Rows the inventory takes at once, each piece one where the item doesn't stack. */
const MAX_ROWS = 200;
/** Worn from the page of worn equipment; the rest there (a rope, rations) only counts as carried. */
const WORN_CATEGORIES: readonly string[] = ["ARMOR", "SHIELD", "WEAPON", "MAGIC_ITEM"];
const COMMON_WORDS = ["handelssprache", "gemeinsprache", "common"];

/**
 * A filled character sheet as the wizard's state. Content is taken over when exactly one entry has
 * the written name; choices are answered as far as the sheet says something about them. The scores
 * come out as written: what the build adds is taken off the base ones. Nothing is saved.
 */
export async function characterFromTemplate(
  queryClient: QueryClient,
  campaignId: string,
  written: WrittenCharacter,
  context: TemplateContext,
): Promise<{ state: BuildState; carried: CarriedSheet }> {
  const previewOf = (build: Build) => queryClient.fetchQuery(characterPreviewQuery(campaignId, build, null));
  const [species, classes, backgrounds, items] = await Promise.all([
    wholeCatalog(queryClient, campaignId, "species", (paging) => listSpeciesCatalog(campaignId, paging)),
    wholeCatalog(queryClient, campaignId, "classes", (paging) => listClassCatalog(campaignId, paging)),
    wholeCatalog(queryClient, campaignId, "backgrounds", (paging) => listBackgroundCatalog(campaignId, paging)),
    written.items.length ? wholeCatalog(queryClient, campaignId, "items", (paging) => listItemCatalog(campaignId, paging)) : [],
  ]);
  const open: CarriedSheet["open"] = [];

  let build: Build = { ...blankBuild(), abilities: { ...blankBuild().abilities, ...written.abilities } };
  for (const entry of written.classes) {
    const found = onlyNamed(classes, entry.name);
    const taken = found && build.classes.some((row) => row.classAssetId === found.assetId);
    if (found && !taken && build.classes.length < MAX_CLASSES) build = { ...build, classes: [...build.classes, newClass(build, found.assetId, entry.level)] };
    else open.push({ field: "class", text: `${entry.name} ${entry.level}` });
  }
  const background = written.background ? onlyNamed(backgrounds, written.background) : null;
  if (background) build = withBackground(build, background.assetId);
  else if (written.background) open.push({ field: "background", text: written.background });

  if (written.species) {
    const found = onlyNamed(species, written.species);
    build = found ? withSpecies(build, found.assetId) : await speciesOfVariant(build);
    if (!build.species) open.push({ field: "species", text: written.species });
  }

  /** A variant written without its species ("Waldelf"): the species it ends with, if that one has the variant. */
  async function speciesOfVariant(current: Build): Promise<Build> {
    const words = foldText(written.species).split(/[^\p{L}\p{N}]+/u);
    const candidates = species.filter((entry) => words.some((word) => word.endsWith(foldText(entry.name))));
    for (const candidate of candidates) {
      const next = withSpecies(current, candidate.assetId);
      const { choices } = await previewOf(next);
      if (choices.some((choice) => choice.kind === "VARIANTS" && labelled(choice, speciesNames()).length)) return next;
    }
    return current;
  }
  function speciesNames(): string[] {
    const inner = [...written.species.matchAll(/\(([^)]*)\)/g)].map((match) => match[1]!);
    return [written.species, ...inner, ...written.species.split(/[,/(–-]/)].filter((name) => name.trim());
  }

  const languageOf = (name: string) =>
    LANGUAGES.find((code) => [context.languageName(code), code, ...(code === "common" ? COMMON_WORDS : [])].some((word) => foldText(word) === foldText(name)));
  const languages = written.languages.flatMap((name) => languageOf(name) ?? []);

  function answersFor(choice: CharacterChoice, sheet: CharacterSheet, given: ReadonlySet<string>): string[] {
    if (choice.allocation) return [];
    if (choice.kind === "VARIANTS") return labelled(choice, speciesNames());
    if (choice.kind === "SUBCLASS") return labelled(choice, written.subclasses);
    if (choice.choiceType === "LANGUAGE") {
      const offered = choice.options.map((option) => option.value);
      return languages.filter((code) => (!offered.length || offered.includes(code)) && !sheet.proficiencies.languages.includes(code) && !given.has(code));
    }
    const known = (level: string[]) => sheet.skills.filter((row) => level.includes(row.proficiency)).map((row) => row.skill as string);
    const expert = choice.choiceType === "EXPERTISE";
    const wanted = expert ? written.expertise : written.skills;
    const had = new Set(expert ? known(["EXPERTISE"]) : known(["PROFICIENT", "EXPERTISE"]));
    return choice.options.flatMap(({ value }) => {
      const skill = skillOf(value);
      return skill && wanted.includes(skill) && !had.has(skill) && !given.has(expert ? `expert.${skill}` : skill) ? [value] : [];
    });
  }

  let preview = await previewOf(build);
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const given = new Set<string>();
    let next = build;
    for (const choice of [...preview.choices].sort((left, right) => left.options.length - right.options.length)) {
      if (!isOpen(next, choice)) continue;
      const values = answersFor(choice, preview.computed.sheet, given).slice(0, choice.maximum);
      if (!values.length) continue;
      for (const value of values) given.add(choice.choiceType === "EXPERTISE" ? `expert.${skillOf(value)}` : (skillOf(value) ?? value));
      next = answerChoice(next, choice, values);
    }
    if (JSON.stringify(next) === JSON.stringify(build)) break;
    build = next;
    preview = await previewOf(build);
  }

  const subclassTaken = build.classes.some((row) => row.subclassAssetId);
  if (written.subclasses.length && !subclassTaken) open.push({ field: "subclass", text: written.subclasses.join(", ") });

  for (let round = 0; round < 2; round += 1) {
    const abilities = scoresWithout(preview.computed.sheet, written.abilities, build.abilities);
    if (ABILITIES.every((ability) => abilities[ability] === build.abilities[ability])) break;
    build = { ...build, abilities };
    preview = await previewOf(build);
  }
  const { max } = written.hitPoints;
  if (max !== null && max !== preview.computed.sheet.hitPoints.max.value) build = { ...build, overrides: { ...build.overrides, maxHitPoints: Math.min(9_999, max) } };

  const have = new Set(preview.computed.sheet.skills.filter((row) => row.proficiency !== "NONE").map((row) => row.skill as string));
  const missingSkills = written.skills.filter((skill) => !have.has(skill));
  if (missingSkills.length) open.push({ field: "skills", text: missingSkills.map(context.skillName).join(", ") });
  const spoken = preview.computed.sheet.proficiencies.languages;
  const missingLanguages = written.languages.filter((name) => !spoken.includes(languageOf(name) ?? ""));
  if (missingLanguages.length) open.push({ field: "languages", text: missingLanguages.join(", ") });
  if (written.alignment && !written.alignment.value) open.push({ field: "alignment", text: written.alignment.text });

  const spells = await spellsOf(build, preview.computed.spellcasting);

  async function spellsOf(current: Build, castings: readonly CharacterCasting[]) {
    const prepared: CarriedSheet["prepared"] = [];
    const granted = new Set(preview.computed.spells.map((spell) => foldText(spell.name)));
    const lost: string[] = [];
    const lists = await Promise.all(
      castings.map(async (casting) => ({
        casting,
        spells: casting.spellListId && written.spells.length ? await queryClient.fetchQuery(classSpellsQuery(campaignId, casting.spellListId, Math.max(0, casting.maxSpellLevel))) : [],
      })),
    );
    for (const spell of written.spells) {
      if (nameForms(spell.name).some((form) => granted.has(form))) continue;
      let placed = false;
      for (const { casting, spells: list } of lists) {
        const row = current.classes.find((entry) => entry.key === casting.classKey);
        const found = onlyNamed(list.filter((entry) => entry.selectable), spell.name);
        if (!row || !found) continue;
        const field = found.level === 0 ? "cantrips" : "spells";
        if (field === "cantrips" || casting.preparationMode !== "PREPARED") {
          if ((row[field] ?? []).includes(found.assetId)) {
            placed = true;
            break;
          }
          const limit = field === "cantrips" ? (casting.cantripsKnown ?? 0) : casting.preparationMode === "KNOWN" ? (casting.spellsKnown ?? Infinity) : Infinity;
          if ((row[field] ?? []).length >= limit) continue;
          current = withClassSpells(current, casting.classKey, field, [...(row[field] ?? []), found.assetId]);
        }
        if (field === "spells" && spell.prepared) prepared.push({ classAssetId: row.classAssetId, spellAssetId: found.assetId, level: found.level });
        placed = true;
        break;
      }
      if (!placed) lost.push(spell.name);
    }
    return { build: current, prepared, lost };
  }

  const inventory = context.mayCarryItems ? itemsFor(written.items, items, context.atHand) : { items: [], lost: written.items.map(lineOf) };
  const purse = Object.entries(written.coins).map(([currency, amount]) => `${amount} ${context.currencyName(currency)}`);

  return {
    state: { build: spells.build, method: "FREE", pool: [] },
    carried: {
      details: { ...written.details, ...(written.alignment?.value ? { alignment: written.alignment.value } : {}) },
      items: inventory.items,
      coins: context.mayChangeState ? written.coins : {},
      experience: written.experience,
      hitPoints: context.mayChangeState ? { current: written.hitPoints.current, temporary: written.hitPoints.temporary } : { current: null, temporary: 0 },
      prepared: context.mayChangeState ? spells.prepared : [],
      open,
      classes: written.classes.length,
      lostItems: [...inventory.lost, ...(context.mayChangeState || !purse.length ? [] : [purse.join(", ")])],
      lostSpells: spells.lost,
    },
  };
}

/** Options of a choice named by one of the written names, no more than it takes. */
function labelled(choice: CharacterChoice, names: readonly string[]): string[] {
  const options = choice.options.map((option) => ({ name: option.label ?? "", value: option.value }));
  return [...new Set(names.flatMap((name) => onlyNamed(options, name)?.value ?? []))].slice(0, choice.maximum);
}

/** Base scores that end at the written ones with what the build adds. */
export function scoresWithout(sheet: Pick<CharacterSheet, "abilities">, written: Partial<Record<Ability, number>>, base: Build["abilities"]): Build["abilities"] {
  const increases = new Map(sheet.abilities.map((row) => [row.ability, row.increase]));
  return Object.fromEntries(
    ABILITIES.map((ability) => {
      const score = written[ability];
      return [ability, score === undefined ? base[ability] : Math.min(30, Math.max(1, score - (increases.get(ability) ?? 0)))];
    }),
  ) as Build["abilities"];
}

/** An item nothing fits, as one line: "Zunderkästchen × 2 (Gürtel): trocken halten". */
function lineOf(item: WrittenItem): string {
  return `${item.name}${item.quantity > 1 ? ` × ${item.quantity}` : ""}${item.place ? ` (${item.place})` : ""}${item.note ? `: ${item.note}` : ""}`;
}

/** The written items the compendium has, equal ones added up, and the lines of the rest. */
export function itemsFor(
  written: readonly WrittenItem[],
  offered: readonly Pick<ItemListItem, "assetId" | "name" | "category" | "isStackable">[],
  atHand: string,
): { items: CarriedSheet["items"]; lost: string[] } {
  const items: CarriedSheet["items"] = [];
  const lost: string[] = [];
  let rows = 0;
  const bundles = offered.flatMap((entry) => {
    const [, name, size] = /^(.+?)\s*\((\d+)\)$/.exec(entry.name) ?? [];
    return name ? [{ ...entry, name, size: Number(size) }] : [];
  });
  /** Pieces the compendium has only by the bundle ("Pfeile (20)"), where they make whole bundles. */
  const bundled = (item: WrittenItem, name: string, quantity: number) => {
    const found = onlyNamed(bundles, name);
    if (!found) return null;
    if (quantity === 1 && !item.counted) return { found, quantity };
    return quantity % found.size === 0 ? { found, quantity: quantity / found.size } : null;
  };
  const matched = (item: WrittenItem, name: string, quantity: number) => {
    const found = onlyNamed(offered, name);
    return found ? { found, quantity } : bundled(item, name, quantity);
  };
  for (const item of written) {
    const match = matched(item, item.name, item.quantity) ?? (item.counted && matched(item, item.counted.name, item.counted.quantity));
    const found = match?.found;
    const quantity = Math.min(1_000_000, match?.quantity ?? 1);
    const more = found?.isStackable ? 1 : quantity;
    if (!found || rows + more > MAX_ROWS) {
      lost.push(lineOf(item));
      continue;
    }
    const worn = item.worn && WORN_CATEGORIES.includes(found.category);
    const place = item.place === null ? null : item.place || atHand;
    const same = found.isStackable && items.find((entry) => entry.itemAssetId === found.assetId && entry.quickAccess === place && entry.equipped === worn && !entry.attuned && !item.attuned);
    if (same) same.quantity = (same.quantity ?? 1) + quantity;
    else {
      items.push({ itemAssetId: found.assetId, quantity, quickAccess: place, equipped: worn, attuned: item.attuned });
      rows += more;
    }
  }
  return { items, lost };
}
