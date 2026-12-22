import { DEFAULT_LOCALE, type Locale } from "@dnd/i18n";
import { computed } from "vue";
import { type RouteLocationRaw, useRoute } from "vue-router";

import type { IconName } from "@/components/base/iconNames";
import type { HeadPicture } from "@/components/layout/PublicPageHead.vue";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { localizedRouteName } from "@/core/i18n/localizedRoutes";

import { articlePicture } from "./articles/articles";
import { type ArticleId, articleKey, ARTICLES } from "./articles/catalog";
import articlesHead from "./assets/heads/articles.webp";
import templatesHead from "./assets/heads/templates.webp";
import toolsHead from "./assets/heads/tools.webp";
import { TEMPLATES, type TemplateId, templateKey } from "./templates/catalog";
import { type ToolId, toolKey, TOOLS } from "./tools/catalog";

export type GuideArea = "tools" | "templates" | "articles";

/** The overview page of each area: its route and its name in the breadcrumb. */
export const HUBS = {
  tools: { route: "guides", label: "guides.breadcrumb" },
  templates: { route: "guides-templates", label: "guides.templatesBreadcrumb" },
  articles: { route: "guides-articles", label: "guides.articlesBreadcrumb" },
} as const;

/** The head of every page of an area: a single tool, template or guide takes its overview's. */
export const HEADS: Readonly<Record<GuideArea, HeadPicture>> = {
  tools: { variant: "candle", image: toolsHead, indoor: true },
  templates: { variant: "parchment", image: templatesHead },
  articles: { variant: "morning", image: articlesHead, art: "headArticles" },
};

/**
 * The feature pages of the `landing` module, by the id their texts sit under
 * (`landing.featurePages.<id>`); a tool, template or guide names the one its way into Questaria
 * leads to.
 */
export const FEATURE_ROUTES = {
  storylines: "landing-feature-storylines",
  maps: "landing-feature-maps",
  encounters: "landing-feature-encounters",
  marketplace: "landing-feature-marketplace",
  characterSheet: "landing-feature-character-sheet",
  sessions: "landing-feature-sessions",
} as const;
export type FeatureId = keyof typeof FEATURE_ROUTES;

/** The feature page each tool, template and guide leads to, where one fits. */
export const FEATURE_OF: {
  tools: Partial<Record<ToolId, FeatureId>>;
  templates: Partial<Record<TemplateId, FeatureId>>;
  articles: Partial<Record<ArticleId, FeatureId>>;
} = {
  tools: { encounter: "encounters", xp: "characterSheet", pointBuy: "characterSheet", dice: "characterSheet" },
  templates: { characterSheet: "characterSheet", sessionZero: "sessions", sessionNotes: "sessions", campaign: "maps", backstory: "characterSheet" },
  articles: { campaign: "storylines", encounters: "encounters", sessionZero: "sessions", firstSession: "sessions", closing: "sessions", threads: "storylines", schedule: "sessions" },
};

/** A page to go to; `picture` is the address of its title picture, where it has one. */
export type GuideLink = { id: string; name: string; card: string; icon: IconName; route: string; to: RouteLocationRaw; picture?: string };
export type GuideLinks = { title: string; links: readonly GuideLink[] };

/** The texts of the frame every tool, template and guide page shares. */
export type GuideContent = {
  name: string;
  /** Its name in the breadcrumb where the title is too long for it. */
  crumb?: string;
  subline: string;
  lead: string;
  bridge: string;
  meta: { title: string; description: string };
  faq: readonly { question: string; answer: string }[];
};

/** The frame's texts of a page whose messages lie below `prefix`, with its number of questions. */
export function useGuideContent(prefix: () => string, questions: () => number) {
  const { t } = useAppI18n();
  // i18n-dynamic: guides.tools.*, guides.templates.*
  const text = (rest: string) => t(`${prefix()}.${rest}` as MessageKey);
  return computed<GuideContent>(() => ({
    name: text("name"),
    subline: text("subline"),
    lead: text("lead"),
    bridge: text("bridge"),
    meta: { title: text("meta.title"), description: text("meta.description") },
    faq: Array.from({ length: questions() }, (_, index) => ({ question: text(`faq.q${index + 1}`), answer: text(`faq.a${index + 1}`) })),
  }));
}

/** Links to tool, template and guide pages in the open page's language. */
export function useGuideLinks() {
  const { t } = useAppI18n();
  const route = useRoute();
  const language = computed<Locale>(() => (route.meta.locale as Locale | undefined) ?? DEFAULT_LOCALE);
  const to = (name: string) => ({ name: localizedRouteName(name, language.value) });

  return {
    language,
    toolLinks: (ids: readonly ToolId[] = TOOLS.map((tool) => tool.id)): GuideLink[] =>
      ids.map((id) => {
        const { icon, route: name } = TOOLS.find((tool) => tool.id === id)!;
        return { id, icon, route: name, name: t(toolKey(id, "name")), card: t(toolKey(id, "card")), to: to(name) };
      }),
    templateLinks: (ids: readonly TemplateId[] = TEMPLATES.map((template) => template.id)): GuideLink[] =>
      ids.map((id) => {
        const { icon, route: name } = TEMPLATES.find((template) => template.id === id)!;
        return { id, icon, route: name, name: t(templateKey(id, "name")), card: t(templateKey(id, "card")), to: to(name) };
      }),
    articleLinks: (ids: readonly ArticleId[] = ARTICLES.map((article) => article.id)): GuideLink[] =>
      ids.map((id) => {
        const { icon, route: name, picture } = ARTICLES.find((article) => article.id === id)!;
        const shown = articlePicture(picture);
        return { id, icon, route: name, name: t(articleKey(id, "name")), card: t(articleKey(id, "card")), to: to(name), ...(shown ? { picture: shown } : {}) };
      }),
  };
}
