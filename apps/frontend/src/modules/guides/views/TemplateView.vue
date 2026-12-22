<script setup lang="ts">
/**
 * The page of a template (`/vorlagen/<name>`, `/en/templates/<name>`): preview and download of the
 * PDF, what the sheet asks for, a filled-in example and how to use it. The DM screen comes per
 * rules edition and shows its whole text instead of an example. The files are made by the build
 * (`scripts/template-pdfs.ts`) from the same definitions.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import { useAppI18n, useEditionI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import RuleText from "@/modules/ruleset/components/RuleText.vue";

import { TEMPLATE_ARTICLES } from "../articles/catalog";
import GuidePage from "../components/GuidePage.vue";
import { type GuideLinks, useGuideContent, useGuideLinks } from "../guidePages";
import { TEMPLATE_EDITIONS, TEMPLATE_RELATED, type TemplateEdition, templateFile, type TemplateId, templateKey, templateOf } from "../templates/catalog";
import { sectionsOf, type SheetSection, SHEETS } from "../templates/sheets";

const props = defineProps<{ template: TemplateId }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const { language, toolLinks, templateLinks, articleLinks } = useGuideLinks();

const edition = ref<TemplateEdition>("2024");
const { t: ruleText } = useEditionI18n(() => edition.value);
const editions = TEMPLATE_EDITIONS.map((value) => ({ value, label: value }));

const entry = computed(() => templateOf(props.template));
const sheet = computed(() => SHEETS[props.template]);
const file = computed(() => templateFile(props.template, language.value, edition.value));
const text = (rest: string) => t(templateKey(props.template, rest));
const numbered = (count: number, prefix: string) => Array.from({ length: count }, (_, index) => text(`${prefix}${index + 1}`));

const steps = computed(() => numbered(entry.value.steps, "steps.s"));
const examples = computed(() => {
  const values = numbered(entry.value.examples, "example.t");
  return numbered(entry.value.examples, "example.l").map((label, index) => ({ label, value: values[index]! }));
});
const comparison = [1, 2, 3, 4] as const;

function labelsOf(section: SheetSection): string[] {
  if (section.kind === "fields") return section.fields.map((field) => text(`sheet.${section.id}.fields.${field.id}`));
  if (section.kind !== "table" && section.kind !== "spells") return [];
  if ("names" in section && section.names === "abilities") return section.rows.map(rules.ability);
  if ("names" in section && section.names === "skills") return section.rows.map(rules.skill);
  return section.columns.map((column) => text(`sheet.${section.id}.fields.${column.id}`));
}
const outline = computed(() => sectionsOf(sheet.value).map((section) => ({ id: section.id, title: text(`sheet.${section.id}.title`), labels: labelsOf(section) })));

// i18n-dynamic: ruleset.sections.*, ruleset.conditions.*
const ruleEntries = computed(() =>
  sectionsOf(sheet.value).flatMap((section) => {
    if (section.kind === "rules") {
      return section.entries.map((id) => ({ id, title: ruleText(`ruleset.sections.${id}.title` as MessageKey), text: ruleText(`ruleset.sections.${id}.text` as MessageKey) }));
    }
    if (section.kind === "conditions") {
      return section.entries.map((id) => ({ id, title: rules.condition(id), text: ruleText(`ruleset.conditions.${id}` as MessageKey) }));
    }
    return [];
  }),
);

const content = useGuideContent(
  () => `guides.templates.${props.template}`,
  () => entry.value.questions,
);
const related = computed<GuideLinks[]>(() => [
  { title: t("guides.templatePage.related"), links: templateLinks(TEMPLATE_RELATED[props.template].templates) },
  { title: t("guides.templatePage.tools"), links: toolLinks(TEMPLATE_RELATED[props.template].tools) },
  { title: t("guides.page.relatedArticles"), links: articleLinks(TEMPLATE_ARTICLES[props.template]) },
]);
</script>

<template>
  <GuidePage
    :id="template"
    area="templates"
    :content="content"
    :page="entry.route"
    :related="related"
    :image="file"
    :srd="entry.editions"
  >
    <article class="card grid items-center gap-6 px-5 py-5 md:grid-cols-2 md:gap-8 md:px-7 md:py-7">
      <a
        data-track="templates.preview"
        :data-track-detail="file"
        :href="`/downloads/${file}.pdf`"
        target="_blank"
        rel="noopener"
        class="preview block overflow-hidden rounded-card border border-line shadow-soft"
      >
        <img
          :src="`/downloads/${file}.jpg`"
          :alt="t('guides.templatePage.preview', { name: text('name') })"
          :width="sheet.landscape ? 1123 : 794"
          :height="sheet.landscape ? 794 : 1123"
          class="h-auto w-full"
        >
      </a>
      <div class="flex flex-col items-start gap-5">
        <SegmentedControl
          v-if="entry.editions"
          v-model="edition"
          data-track="templates.edition"
          :options="editions"
          :label="t('guides.templatePage.edition')"
        />
        <BaseButton
          data-track="templates.download"
          :data-track-detail="file"
          as="a"
          :href="`/downloads/${file}.pdf`"
          :download="`${file}.pdf`"
          variant="primary"
          icon="ui-download"
        >
          {{ t("guides.templatePage.download") }}
        </BaseButton>
        <p class="text-ink-2">
          {{ t("guides.templatePage.hint") }}
        </p>
      </div>
    </article>

    <article
      v-if="entry.examples"
      class="card px-5 py-5 md:px-7 md:py-6"
    >
      <h2 class="section-title">
        {{ t("guides.templatePage.example") }}
      </h2>
      <p class="mt-3 text-ink-2">
        {{ text("example.intro") }}
      </p>
      <dl class="mt-3 flex flex-col divide-y divide-line">
        <div
          v-for="item in examples"
          :key="item.label"
          class="grid gap-1 py-3 md:grid-cols-[12rem_1fr] md:gap-4"
        >
          <dt class="font-semibold text-heading">
            {{ item.label }}
          </dt>
          <dd class="text-ink-2">
            {{ item.value }}
          </dd>
        </div>
      </dl>
    </article>

    <article
      v-if="template === 'dmScreen'"
      class="card px-5 py-5 md:px-7 md:py-6"
    >
      <h2 class="section-title">
        {{ t("guides.templates.dmScreen.compare.title") }}
      </h2>
      <div class="mt-3 overflow-x-auto">
        <table class="w-full min-w-120 text-left">
          <thead>
            <tr class="border-b border-line text-heading">
              <th
                scope="col"
                class="py-2 pr-4"
              >
                {{ t("guides.templates.dmScreen.compare.rule") }}
              </th>
              <th
                v-for="option in editions"
                :key="option.value"
                scope="col"
                class="py-2 pr-4"
              >
                {{ option.label }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line text-ink-2">
            <tr
              v-for="row in comparison"
              :key="row"
            >
              <th
                scope="row"
                class="py-2.5 pr-4 align-top font-semibold text-heading"
              >
                {{ text(`compare.n${row}`) }}
              </th>
              <td class="py-2.5 pr-4 align-top">
                {{ text(`compare.a${row}`) }}
              </td>
              <td class="py-2.5 align-top">
                {{ text(`compare.b${row}`) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>

    <article class="card px-5 py-5 md:px-7 md:py-6">
      <h2 class="section-title">
        {{ entry.editions ? t("guides.templatePage.print") : t("guides.templatePage.steps") }}
      </h2>
      <ol class="mt-3 flex list-decimal flex-col gap-2 pl-6 text-ink-2">
        <li
          v-for="step in steps"
          :key="step"
        >
          {{ step }}
        </li>
      </ol>
    </article>

    <article class="card px-5 py-5 md:px-7 md:py-6">
      <h2 class="section-title">
        {{ t("guides.templatePage.content") }}
      </h2>
      <div
        v-if="ruleEntries.length"
        class="mt-4 gap-8 md:columns-2"
      >
        <section
          v-for="rule in ruleEntries"
          :key="rule.id"
          class="mb-5 break-inside-avoid"
        >
          <h3 class="font-heading text-[1.0625rem] text-heading">
            {{ rule.title }}
          </h3>
          <RuleText
            class="mt-1 text-ink-2"
            :text="rule.text"
          />
        </section>
      </div>
      <div
        v-else
        class="mt-4 grid gap-5 sm:grid-cols-2"
      >
        <section
          v-for="section in outline"
          :key="section.id"
        >
          <h3 class="font-heading text-[1.0625rem] text-heading">
            {{ section.title }}
          </h3>
          <ul class="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-ink-2">
            <li
              v-for="label in section.labels"
              :key="label"
            >
              {{ label }}
            </li>
          </ul>
        </section>
      </div>
    </article>
  </GuidePage>
</template>

<style scoped>
.preview {
  transition: border-color var(--motion-duration-fast) var(--motion-ease-standard);
}
.preview:hover,
.preview:focus-visible {
  border-color: var(--color-gold);
}
</style>
