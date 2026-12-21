import type { IconName } from "@/components/base/iconNames";
import type { MessageKey } from "@/core/i18n/keys";

import type { ToolId } from "../tools/catalog";

type TemplateEntry = {
  id: string;
  route: string;
  icon: IconName;
  /** File name of the PDF per language, without `.pdf` (and, for a sheet per edition, without the year). */
  files: { de: string; en: string };
  /** The sheet exists once per rules edition. */
  editions?: true;
  /** How many texts the page has below `example`, `steps` and `faq`. */
  examples: number;
  steps: number;
  questions: number;
};

/** The public templates, in the order the overview shows them. */
export const TEMPLATES = [
  { id: "characterSheet", route: "guides-template-character-sheet", icon: "orig-person", files: { de: "dnd-charakterbogen", en: "dnd-character-sheet" }, examples: 6, steps: 5, questions: 5 },
  { id: "sessionZero", route: "guides-template-session-zero", icon: "ui-users", files: { de: "session-zero-vorlage", en: "session-zero-template" }, examples: 6, steps: 5, questions: 4 },
  { id: "sessionNotes", route: "guides-template-session-notes", icon: "ui-scroll", files: { de: "dnd-sessionprotokoll", en: "dnd-session-notes" }, examples: 4, steps: 4, questions: 3 },
  { id: "npc", route: "guides-template-npc", icon: "orig-krone", files: { de: "npc-steckbrief", en: "npc-template" }, examples: 7, steps: 5, questions: 3 },
  { id: "campaign", route: "guides-template-campaign", icon: "ui-compass", files: { de: "dnd-kampagnenplanung", en: "dnd-campaign-planner" }, examples: 4, steps: 5, questions: 3 },
  { id: "encounter", route: "guides-template-encounter", icon: "nav-encounter", files: { de: "encounter-planer", en: "encounter-planner" }, examples: 6, steps: 5, questions: 3 },
  { id: "backstory", route: "guides-template-backstory", icon: "orig-buch", files: { de: "charakter-hintergrund", en: "character-backstory" }, examples: 6, steps: 5, questions: 3 },
  { id: "dmScreen", route: "guides-template-dm-screen", icon: "ui-shield", files: { de: "spielleiterschirm", en: "dm-screen" }, editions: true, examples: 0, steps: 3, questions: 4 },
] as const satisfies readonly TemplateEntry[];

export type TemplateId = (typeof TEMPLATES)[number]["id"];

export const TEMPLATE_EDITIONS = ["2014", "2024"] as const;
export type TemplateEdition = (typeof TEMPLATE_EDITIONS)[number];

export const templateOf = (id: TemplateId): TemplateEntry => TEMPLATES.find((template) => template.id === id)!;

/** File name of a template's PDF and pictures without extension; the build writes them to `/downloads`. */
export function templateFile(id: TemplateId, locale: "de" | "en", edition: TemplateEdition): string {
  const { files, editions } = templateOf(id);
  return editions ? `${files[locale]}-${edition}` : files[locale];
}

/** The other templates and the tools a template page links to. */
export const TEMPLATE_RELATED: Record<TemplateId, { templates: readonly TemplateId[]; tools: readonly ToolId[] }> = {
  characterSheet: { templates: ["backstory", "sessionZero"], tools: ["pointBuy", "dice"] },
  sessionZero: { templates: ["backstory", "campaign"], tools: ["pointBuy"] },
  sessionNotes: { templates: ["encounter", "npc"], tools: ["xp"] },
  npc: { templates: ["campaign", "encounter"], tools: ["names"] },
  campaign: { templates: ["sessionZero", "npc"], tools: ["names", "encounter"] },
  encounter: { templates: ["dmScreen", "sessionNotes"], tools: ["encounter", "dice"] },
  backstory: { templates: ["characterSheet", "sessionZero"], tools: ["pointBuy", "names"] },
  dmScreen: { templates: ["encounter", "sessionNotes"], tools: ["dice", "encounter"] },
};

// i18n-dynamic: guides.templates.*
export const templateKey = (id: TemplateId, rest: string) => `guides.templates.${id}.${rest}` as MessageKey;
