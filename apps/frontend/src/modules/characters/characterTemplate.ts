import { ABILITIES, type Ability, ALIGNMENTS, CURRENCIES, SKILLS } from "@/core/rules/vocabulary";
import { foldText } from "@/core/search/settledTerm";
import { TICKED } from "@/modules/guides/templates/readTemplate";

import type { CreateCharacterBody } from "./api";
import { MAX_LEVEL } from "./build";

type Alignment = NonNullable<CreateCharacterBody["alignment"]>;
type Currency = (typeof CURRENCIES)[number];
type DetailKey = "age" | "height" | "weight" | "appearance" | "personality" | "ideals" | "bonds" | "flaws" | "backstory";

/**
 * An item as written: `worn` from the page of worn equipment, `place` where it is at hand (empty: at
 * hand without saying where). `counted`: read with the pieces in its name ("Fackel x5").
 */
export type WrittenItem = { name: string; quantity: number; counted: { name: string; quantity: number } | null; place: string | null; note: string | null; worn: boolean; attuned: boolean };
type WrittenSpell = { name: string; level: number; prepared: boolean };

/** What a filled character sheet says, read but not matched with any content yet. */
export type WrittenCharacter = {
  name: string;
  classes: { name: string; level: number }[];
  /** Subclass names, from the field and from brackets behind a class. */
  subclasses: string[];
  species: string;
  background: string;
  alignment: { value: Alignment | null; text: string } | null;
  abilities: Partial<Record<Ability, number>>;
  skills: string[];
  expertise: string[];
  languages: string[];
  experience: number;
  hitPoints: { max: number | null; current: number | null; temporary: number };
  coins: Partial<Record<Currency, number>>;
  details: Partial<Record<DetailKey, string>>;
  items: WrittenItem[];
  spells: WrittenSpell[];
};

/** Alignments as people write them on the German or the English sheet, whatever the app's language is. */
const ALIGNMENT_WORDS: Partial<Record<Alignment, readonly string[]>> = {
  LAWFUL_GOOD: ["rechtschaffen gut", "rg", "lawful good", "lg"],
  NEUTRAL_GOOD: ["neutral gut", "ng", "neutral good"],
  CHAOTIC_GOOD: ["chaotisch gut", "cg", "chaotic good"],
  LAWFUL_NEUTRAL: ["rechtschaffen neutral", "rn", "lawful neutral", "ln"],
  NEUTRAL: ["neutral", "n", "wahrhaft neutral", "absolut neutral", "true neutral"],
  CHAOTIC_NEUTRAL: ["chaotisch neutral", "cn", "chaotic neutral"],
  LAWFUL_EVIL: ["rechtschaffen böse", "rb", "lawful evil", "le"],
  NEUTRAL_EVIL: ["neutral böse", "nb", "neutral evil", "ne"],
  CHAOTIC_EVIL: ["chaotisch böse", "cb", "chaotic evil", "ce"],
  UNALIGNED: ["gesinnungslos", "unaligned"],
};

const COIN_FIELDS: Record<Currency, string> = { CP: "copper", SP: "silver", EP: "electrum", GP: "gold", PP: "platinum" };
const SHORT_TEXT = 60;
const SPELL_LEVELS = 10;

const fold = (text: string) => foldText(text).replace(/\s+/g, " ").trim();

/** The first whole number of a text, thousands separators read over ("2.700 EP"); null without one. */
export function numberIn(text: string): number | null {
  const found = /\d{1,3}(?:[.,' ]\d{3})+(?!\d)|\d+/.exec(text);
  return found ? Number(found[0].replace(/\D/g, "")) : null;
}

/**
 * The names a written one may stand for: itself, without what is in brackets, and the plain form of
 * a German feminine one ("Schurkin" for "Schurke"), all folded, the closest first.
 */
export function nameForms(text: string): string[] {
  const whole = fold(text);
  const plain = fold(text.replace(/\([^)]*\)/g, " "));
  const forms = [whole, plain];
  const stem = plain.slice(0, -2);
  if (plain.endsWith("in")) forms.push(stem, `${stem}e`, `${stem}er`);
  if (plain.endsWith("e")) forms.push(plain.slice(0, -1));
  return [...new Set(forms.filter((form) => form.length > 1))];
}

/** The words of a name without endings and order: "Leichte Armbrust" is "Armbrust (leicht)", "Fackeln" is "Fackel". */
const wordKey = (name: string) =>
  fold(name)
    .split(/[^\p{L}\p{N}+]+/u)
    .filter(Boolean)
    .map((word) => (word.length > 4 ? word.slice(0, 4) + word.slice(4).replace(/(?:e[mnrs]?|n|s)+$/, "") : word))
    .sort()
    .join(" ");

/** The one entry the written name stands for, the closest kind of match first; null for none or several. */
export function onlyNamed<T extends { name: string }>(entries: readonly T[], written: string): T | null {
  for (const form of nameForms(written)) {
    const matches = entries.filter((entry) => fold(entry.name) === form);
    if (matches.length) return matches.length === 1 ? matches[0]! : null;
  }
  const key = wordKey(written);
  const alike = key ? entries.filter((entry) => wordKey(entry.name) === key) : [];
  return alike.length === 1 ? alike[0]! : null;
}

/** "Kämpfer (Champion) 3 / Magier 2" as classes with their levels; the sheet's level fills the one left out. */
function classesOf(text: string, levelField: string): Pick<WrittenCharacter, "classes" | "subclasses"> {
  const subclasses: string[] = [];
  const parts = text
    .replace(/[*:_/]in(?:nen)?\b/gi, "")
    .replace(/\(([^)]*)\)/g, (_, inner: string) => {
      if (numberIn(inner) === null) subclasses.push(inner.trim());
      return numberIn(inner) === null ? " " : ` ${inner} `;
    })
    .split(/[/,;+&\n]|\s(?:und|and)\s/i)
    .map((part) => ({ name: part.replace(/\b(?:stufe|level|lvl|st)\b\.?|\d+\.?/gi, " ").replace(/\s+/g, " ").trim(), level: numberIn(part) }))
    .filter((part) => part.name);

  const total = Math.min(MAX_LEVEL, numberIn(levelField) ?? 0);
  const known = parts.reduce((sum, part) => sum + (part.level ?? 0), 0);
  let left = MAX_LEVEL;
  const unnamed = parts.filter((part) => part.level === null).length;
  const classes = parts.map((part) => {
    const level = Math.min(left, Math.max(1, part.level ?? (unnamed === 1 ? total - known : 1)));
    left -= level;
    return { name: part.name, level };
  });
  return { classes: classes.filter((entry) => entry.level > 0), subclasses: subclasses.filter(Boolean) };
}

function countedName(name: string): WrittenItem["counted"] {
  const before = /^(\d+)\s*[x×]?\s+(\D.*)$/i.exec(name);
  if (before) return { name: before[2]!, quantity: Math.max(1, Number(before[1])) };
  const after = /^(.*\S)\s*[x×]\s*(\d+)$/i.exec(name);
  return after ? { name: after[1]!, quantity: Math.max(1, Number(after[2])) } : null;
}

const listOf = (text: string) =>
  text
    .split(/[,;•\n/]|\s(?:und|and)\s/i)
    .map((entry) => entry.trim())
    .filter(Boolean);

/** Reads the values of our filled character sheet (`readTemplate`); what the app computes itself is left out. */
export function writtenCharacter(values: ReadonlyMap<string, string>): WrittenCharacter {
  const text = (name: string) => values.get(name) ?? "";
  const ticked = (name: string) => values.get(name) === TICKED;
  const rows = (section: string) => {
    const found = [...values.keys()].flatMap((name) => {
      const [at, row, column] = name.split(".");
      return at === section && column === "name" ? [Number(row)] : [];
    });
    return found.sort((left, right) => left - right).map((row) => `${section}.${row}`);
  };
  const item = (row: string, more: Partial<WrittenItem>): WrittenItem => ({
    name: text(`${row}.name`),
    quantity: Math.max(1, numberIn(text(`${row}.count`)) ?? 1),
    counted: text(`${row}.count`) ? null : countedName(text(`${row}.name`)),
    place: null,
    note: null,
    worn: false,
    attuned: false,
    ...more,
  });

  const { classes, subclasses } = classesOf(text("basics.class"), text("basics.level"));
  const alignment = text("basics.alignment");
  const alignmentValue = ALIGNMENTS.find((value) => (ALIGNMENT_WORDS[value] ?? []).some((word) => fold(word) === fold(alignment))) ?? null;
  const details: WrittenCharacter["details"] = {
    age: text("appearance.age").slice(0, SHORT_TEXT),
    height: text("appearance.height").slice(0, SHORT_TEXT),
    weight: text("appearance.weight").slice(0, SHORT_TEXT),
    appearance: paragraphs(text("appearance.looks")),
    personality: paragraphs(text("personality.traits")),
    ideals: paragraphs(text("personality.ideals")),
    bonds: paragraphs(text("personality.bonds")),
    flaws: paragraphs(text("personality.flaws")),
    backstory: paragraphs(text("backstory.text")),
  };

  return {
    name: text("basics.name"),
    classes,
    subclasses: [...(text("basics.subclass") ? listOf(text("basics.subclass")) : []), ...subclasses],
    species: text("basics.species"),
    background: text("basics.background"),
    alignment: alignment ? { value: alignmentValue, text: alignment } : null,
    abilities: Object.fromEntries(
      ABILITIES.flatMap((ability) => {
        const score = numberIn(text(`abilities.${ability}.score`));
        return score === null || score < 1 ? [] : [[ability, Math.min(30, score)]];
      }),
    ),
    skills: SKILLS.filter((skill) => ticked(`skills.${skill}.proficient`) || ticked(`skills.${skill}.expertise`)),
    expertise: SKILLS.filter((skill) => ticked(`skills.${skill}.expertise`)),
    languages: listOf(text("languages.text")),
    experience: Math.min(10_000_000, numberIn(text("basics.experience")) ?? 0),
    hitPoints: {
      max: numberIn(text("combat.hitPointsMax")) || null,
      current: numberIn(text("combat.hitPointsCurrent")),
      temporary: Math.min(9_999, numberIn(text("combat.hitPointsTemporary")) ?? 0),
    },
    coins: Object.fromEntries(
      CURRENCIES.flatMap((currency) => {
        const amount = numberIn(text(`coins.${COIN_FIELDS[currency]}`));
        return amount ? [[currency, Math.min(1_000_000, amount)]] : [];
      }),
    ),
    details: Object.fromEntries(Object.entries(details).filter(([, value]) => value)),
    items: [
      ...rows("equipment").map((row) => item(row, { worn: true, attuned: ticked(`${row}.attuned`) })),
      ...rows("quickAccess").map((row) => item(row, { place: text(`${row}.place`).slice(0, SHORT_TEXT), note: text(`${row}.note`) || null })),
      ...rows("inventory").map((row) => item(row, {})),
    ],
    spells: Array.from({ length: SPELL_LEVELS }, (_, level) => level).flatMap((level) =>
      [...values].flatMap(([name, spell]) => {
        const [section, at, row, column] = name.split(".");
        return section === "spells" && at === String(level) && column === "name"
          ? [{ name: spell, level, prepared: ticked(`spells.${level}.${row}.prepared`) }]
          : [];
      }),
    ),
  };
}

/** Typed lines as Markdown, where a single line break would run them together. */
const paragraphs = (text: string) => text.replace(/\n+/g, "\n\n");
