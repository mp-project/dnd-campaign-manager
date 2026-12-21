import { DEFAULT_LOCALE, type Locale } from "@dnd/i18n";
import { computed } from "vue";
import { type RouteLocationRaw, useRoute } from "vue-router";

import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { localizedRouteName } from "@/core/i18n/localizedRoutes";

import { type ArticleId, articleKey, ARTICLES } from "./articles/catalog";
import { TEMPLATES, type TemplateId, templateKey } from "./templates/catalog";
import { type ToolId, toolKey, TOOLS } from "./tools/catalog";

export type GuideArea = "tools" | "templates" | "articles";

/** The overview page of each area: its route and its name in the breadcrumb. */
export const HUBS = {
  tools: { route: "guides", label: "guides.breadcrumb" },
  templates: { route: "guides-templates", label: "guides.templatesBreadcrumb" },
  articles: { route: "guides-articles", label: "guides.articlesBreadcrumb" },
} as const;

export type GuideLink = { id: string; name: string; card: string; icon: IconName; route: string; to: RouteLocationRaw };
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
        const { icon, route: name } = ARTICLES.find((article) => article.id === id)!;
        return { id, icon, route: name, name: t(articleKey(id, "name")), card: t(articleKey(id, "card")), to: to(name) };
      }),
  };
}
