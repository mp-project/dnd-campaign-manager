<script setup lang="ts">
/** The page of a tool: the tool itself (default slot) and how it works, in the shared `GuidePage`. */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";

import { TOOL_ARTICLES } from "../articles/catalog";
import { type GuideLinks, useGuideContent, useGuideLinks } from "../guidePages";
import { RELATED, RELATED_TEMPLATES, type ToolId, toolKey, TOOLS } from "../tools/catalog";
import GuidePage from "./GuidePage.vue";

const props = defineProps<{
  tool: ToolId;
  /** Keys below `guides.tools.<tool>.how` in reading order. */
  how: readonly string[];
  questions: number;
  /** The page computes with values of the SRD and names its licence. */
  srd?: boolean;
}>();
defineSlots<{ default(): unknown }>();

const { t } = useAppI18n();
const { toolLinks, templateLinks, articleLinks } = useGuideLinks();
const page = computed(() => TOOLS.find((tool) => tool.id === props.tool)!.route);
const content = useGuideContent(
  () => `guides.tools.${props.tool}`,
  () => props.questions,
);
const related = computed<GuideLinks[]>(() => [
  { title: t("guides.page.related"), links: toolLinks(RELATED[props.tool]) },
  { title: t("guides.page.relatedTemplates"), links: templateLinks(RELATED_TEMPLATES[props.tool]) },
  { title: t("guides.page.relatedArticles"), links: articleLinks(TOOL_ARTICLES[props.tool]) },
]);
</script>

<template>
  <GuidePage
    :id="tool"
    area="tools"
    :content="content"
    :page="page"
    :related="related"
    :srd="srd"
  >
    <slot />

    <article class="card px-5 py-5 md:px-7 md:py-6">
      <h2 class="section-title">
        {{ t("guides.page.howItWorks") }}
      </h2>
      <p
        v-for="key in how"
        :key="key"
        class="mt-3 text-ink-2"
      >
        {{ t(toolKey(tool, `how.${key}`)) }}
      </p>
    </article>
  </GuidePage>
</template>
