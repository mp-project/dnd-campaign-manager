import type { IconName } from "@/components/base/iconNames";
import { CONDITIONS } from "@/core/rules/vocabulary";
import { foldText } from "@/core/search/settledTerm";

/**
 * The chapters of the rules lookup and their sections, in reading order. Texts are messages of this
 * module (`ruleset.sections.<id>.title|text`, `ruleset.conditions.<CODE>`), worded per edition
 * through `ruleset.editions.<edition>.*`; `slug` is how the page's address names them
 * (`?kapitel=<chapter>&abschnitt=<section>`). Conditions are the vocabulary's; the table rules are
 * the campaign's and come from its settings.
 */
export const SECTION_IDS = {
  basics: ["d20Test", "advantage", "proficiency", "difficulty", "inspiration"],
  abilities: ["modifiers", "skills", "passive", "hiding"],
  combat: ["initiative", "turn", "actions", "attack", "cover", "opportunity", "damage", "zeroHitPoints"],
  spellcasting: ["spellSlots", "casting", "concentration", "rituals"],
  resting: ["shortRest", "longRest"],
} as const;

export type TextChapterId = keyof typeof SECTION_IDS;
export type ChapterId = TextChapterId | "conditions" | "tableRules";
export type Condition = (typeof CONDITIONS)[number];

export type Chapter = { id: ChapterId; slug: string; icon: IconName };

export const CHAPTERS: readonly Chapter[] = [
  { id: "basics", slug: "grundlagen", icon: "orig-buch" },
  { id: "abilities", slug: "attribute", icon: "orig-wuerfel" },
  { id: "combat", slug: "kampf", icon: "orig-schwerter" },
  { id: "spellcasting", slug: "zauber", icon: "nav-zauber" },
  { id: "resting", slug: "rasten", icon: "ui-hourglass" },
  { id: "conditions", slug: "zustaende", icon: "ui-shield" },
  { id: "tableRules", slug: "tischregeln", icon: "ui-users" },
];

export const chapterOfSlug = (slug: unknown): Chapter | null => CHAPTERS.find((chapter) => chapter.slug === slug) ?? null;
export const chapterOf = (id: ChapterId): Chapter => CHAPTERS.find((chapter) => chapter.id === id)!;

/** Where a section or condition lives: its chapter and its anchor (`regel-<id>`). */
export function chapterOfEntry(entry: string): Chapter | null {
  if ((CONDITIONS as readonly string[]).includes(entry)) return chapterOf("conditions");
  const found = (Object.keys(SECTION_IDS) as TextChapterId[]).find((id) => (SECTION_IDS[id] as readonly string[]).includes(entry));
  return found ? chapterOf(found) : null;
}

export const anchorOf = (entry: string) => `regel-${entry}`;

/** A text of the rules split for showing: paragraphs, and lists where every line starts with "- ". */
export type TextBlock = { kind: "paragraph"; text: string } | { kind: "list"; items: string[] };

export function blocksOf(text: string): TextBlock[] {
  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split("\n");
      return lines.every((line) => line.startsWith("- "))
        ? { kind: "list" as const, items: lines.map((line) => line.slice(2).trim()) }
        : { kind: "paragraph" as const, text: lines.join(" ") };
    });
}

/** `text` in parts, those matching `term` (ignoring case and accents) marked; no term, one part. */
export function highlightParts(text: string, term: string): { text: string; hit: boolean }[] {
  const needle = foldText(term.trim());
  if (!needle) return [{ text, hit: false }];
  // Fold character by character, remembering where each folded character came from.
  let folded = "";
  const origin: number[] = [];
  for (let index = 0; index < text.length; index++) {
    const piece = foldText(text[index]!);
    folded += piece;
    for (let count = 0; count < piece.length; count++) origin.push(index);
  }
  const parts: { text: string; hit: boolean }[] = [];
  let from = 0;
  let at = folded.indexOf(needle);
  while (at !== -1) {
    const start = origin[at]!;
    const end = (origin[at + needle.length - 1] ?? text.length - 1) + 1;
    if (start > from) parts.push({ text: text.slice(from, start), hit: false });
    parts.push({ text: text.slice(start, end), hit: true });
    from = end;
    at = folded.indexOf(needle, at + needle.length);
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false });
  return parts;
}

export const matches = (text: string, term: string) => foldText(text).includes(foldText(term.trim()));
