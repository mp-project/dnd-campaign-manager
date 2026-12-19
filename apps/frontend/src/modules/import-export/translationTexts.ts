import type { ContentTranslation } from "./api";

export type TranslatableText = ContentTranslation["texts"][number];

/** The last part of a text's `pattern` that has a name of its own (`common.contentLanguage.fields.*`). */
const NAMED_TEXTS: ReadonlySet<string> = new Set([
  "title", "summary", "name", "label", "description", "higherLevelDescription", "content", "text", "note", "notes", "gmNotes", "secret", "epithet",
  "readAloud", "epilogue", "appearance", "personality", "ideals", "bonds", "flaws", "backstory", "voice", "motto", "emblem", "goals", "purpose",
  "protocol", "recap", "agenda", "announcement", "invitationMessage", "place", "age", "height", "weight", "roleLabel", "creatureSubtype",
  "armorClassNote", "alignment", "senses", "communication", "toolUses", "trigger", "triggerText", "castingTrigger", "attunementPrerequisite",
  "accessCondition", "conflict", "details", "message", "other", "speciesText", "target", "unit", "value",
]);

/** The key naming a text, after what it is; texts without a name of their own are just a text. */
export function textNameOf(text: Pick<TranslatableText, "pattern">): string {
  const last = text.pattern.split(".").at(-1) ?? "";
  return NAMED_TEXTS.has(last) ? last : "text";
}

/** The texts as the dialog lists them: the content's own first, then by the part they lie in. */
export function textGroupsOf(texts: readonly TranslatableText[]): { title: string; texts: TranslatableText[] }[] {
  const groups = new Map<string, TranslatableText[]>();
  for (const text of texts) {
    const title = text.within.join(" · ");
    groups.set(title, [...(groups.get(title) ?? []), text]);
  }
  return [...groups].map(([title, own]) => ({ title, texts: own })).sort((a, b) => Number(!!a.title) - Number(!!b.title));
}

/** The translation to store: what is filled in; empty texts show the original. */
export function textsToStore(form: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(form).flatMap(([path, text]) => (text.trim() ? [[path, text.trim()]] : [])));
}
