import type { IconName } from "@/components/base/iconNames";
import type { MessageKey } from "@/core/i18n/keys";

import type { TemplateId } from "../templates/catalog";
import type { ToolId } from "../tools/catalog";

type ArticleEntry = {
  id: string;
  route: string;
  icon: IconName;
  /** Its title picture in `pictures`, without `.webp`; the page does without until the file exists. */
  picture: string;
  /** Days the text was first published and last changed, for readers and search engines. */
  published: string;
  modified: string;
  /** The text names values of the SRD. */
  srd?: true;
};

/** The guides for game masters, in the order they are best read. Their texts are `<language>/<id>.md`. */
export const ARTICLES = [
  { id: "campaign", route: "guides-article-campaign", icon: "ui-compass", picture: "kampagne-planen-titel", published: "2026-12-21", modified: "2026-12-21" },
  { id: "sessionZero", route: "guides-article-session-zero", icon: "ui-users", picture: "session-zero-titel", published: "2026-12-21", modified: "2026-12-21" },
  { id: "firstSession", route: "guides-article-first-session", icon: "orig-wuerfel", picture: "erste-session-titel", published: "2026-12-21", modified: "2026-12-21", srd: true },
  { id: "npcs", route: "guides-article-npcs", icon: "orig-person", picture: "npcs-schreiben-titel", published: "2026-12-21", modified: "2026-12-21" },
  { id: "encounters", route: "guides-article-encounters", icon: "nav-encounter", picture: "encounter-ausbalancieren-titel", published: "2026-12-21", modified: "2026-12-21", srd: true },
  { id: "closing", route: "guides-article-closing", icon: "ui-scroll", picture: "session-abschliessen-titel", published: "2026-12-21", modified: "2026-12-21" },
  { id: "threads", route: "guides-article-threads", icon: "nav-storylines", picture: "handlungsfaeden-titel", published: "2026-12-21", modified: "2026-12-21" },
  { id: "schedule", route: "guides-article-schedule", icon: "ui-calendar", picture: "termine-titel", published: "2026-12-21", modified: "2026-12-21" },
] as const satisfies readonly ArticleEntry[];

export type ArticleId = (typeof ARTICLES)[number]["id"];

export const articleOf = (id: ArticleId): ArticleEntry => ARTICLES.find((article) => article.id === id)!;

/** The other guides, the templates and the tools a guide links to at its end. */
export const ARTICLE_RELATED: Record<ArticleId, { articles: readonly ArticleId[]; templates: readonly TemplateId[]; tools: readonly ToolId[] }> = {
  campaign: { articles: ["sessionZero", "npcs", "threads"], templates: ["campaign", "npc"], tools: ["names", "encounter"] },
  sessionZero: { articles: ["firstSession", "campaign", "schedule"], templates: ["sessionZero", "backstory"], tools: ["pointBuy", "dice"] },
  firstSession: { articles: ["npcs", "encounters", "closing"], templates: ["dmScreen", "sessionNotes"], tools: ["encounter", "names"] },
  npcs: { articles: ["campaign", "firstSession", "threads"], templates: ["npc", "campaign"], tools: ["names", "dice"] },
  encounters: { articles: ["firstSession", "closing", "threads"], templates: ["encounter", "dmScreen"], tools: ["encounter", "dice"] },
  closing: { articles: ["threads", "firstSession", "schedule"], templates: ["sessionNotes", "campaign"], tools: ["xp", "names"] },
  threads: { articles: ["campaign", "npcs", "closing"], templates: ["campaign", "backstory"], tools: ["names", "encounter"] },
  schedule: { articles: ["sessionZero", "closing", "firstSession"], templates: ["sessionZero", "sessionNotes"], tools: ["dice", "pointBuy"] },
};

/** The guides a tool page links to. */
export const TOOL_ARTICLES: Record<ToolId, readonly ArticleId[]> = {
  encounter: ["encounters", "firstSession"],
  xp: ["closing", "encounters"],
  pointBuy: ["sessionZero"],
  dice: ["firstSession", "encounters"],
  names: ["npcs", "firstSession"],
};

/** The guides a template page links to. */
export const TEMPLATE_ARTICLES: Record<TemplateId, readonly ArticleId[]> = {
  characterSheet: ["sessionZero"],
  sessionZero: ["sessionZero", "schedule"],
  sessionNotes: ["closing", "threads"],
  npc: ["npcs", "campaign"],
  campaign: ["campaign", "threads"],
  encounter: ["encounters", "firstSession"],
  backstory: ["sessionZero", "threads"],
  dmScreen: ["firstSession", "encounters"],
};

// i18n-dynamic: guides.articles.*
export const articleKey = (id: ArticleId, rest: "name" | "card") => `guides.articles.${id}.${rest}` as MessageKey;
