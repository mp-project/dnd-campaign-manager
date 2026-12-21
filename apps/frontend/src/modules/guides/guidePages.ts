import { DEFAULT_LOCALE, type Locale } from "@dnd/i18n";
import { computed } from "vue";
import { type RouteLocationRaw, useRoute } from "vue-router";

import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";
import { localizedRouteName } from "@/core/i18n/localizedRoutes";

import { TEMPLATES, type TemplateId, templateKey } from "./templates/catalog";
import { type ToolId, toolKey, TOOLS } from "./tools/catalog";

export type GuideArea = "tools" | "templates";

/** The overview page of each area: its route and its name in the breadcrumb. */
export const HUBS = {
  tools: { route: "guides", label: "guides.breadcrumb" },
  templates: { route: "guides-templates", label: "guides.templatesBreadcrumb" },
} as const;

export type GuideLink = { id: string; name: string; card: string; icon: IconName; route: string; to: RouteLocationRaw };
export type GuideLinks = { title: string; links: readonly GuideLink[] };

/** Links to tool and template pages in the open page's language. */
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
  };
}
