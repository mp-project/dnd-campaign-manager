<script setup lang="ts">
/**
 * The import format, one address per language (`/importformat`, `/en/importformat`): how content
 * comes into a campaign as a JSON file, the AI instruction to copy (without a campaign it asks the
 * AI for the edition), the example adventure, and every kind with the fields naming other entries
 * and its fields. Everything comes from `importGuide.json` (written from the backend's schemas by
 * `npm run api:types`), so the page asks the API nothing and is prerendered like the FAQ.
 */
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import PublicHeader from "@/components/layout/PublicHeader.vue";
import type { MenuChapter } from "@/components/layout/PublicMenu.vue";
import SiteFooter from "@/components/layout/SiteFooter.vue";
import guideData from "@/core/api/generated/importGuide.json";
import { useAppI18n } from "@/core/i18n";
import { localizedPath, useHomePath } from "@/core/i18n/localizedRoutes";
import { usePageMeta } from "@/core/seo/pageMeta";
import { absoluteUrl } from "@/core/seo/site";
import { useToast } from "@/core/ui/toast";

import ImportCampaignGuide from "../components/ImportCampaignGuide.vue";
import ImportFieldList from "../components/ImportFieldList.vue";
import ImportMediaGuide from "../components/ImportMediaGuide.vue";
import { downloadJson, type ImportGuide, importFile, importInstruction } from "../guide";
import { importKindKey, importKindOf } from "../model";

const guide = guideData as unknown as ImportGuide;

const { t } = useAppI18n();
const route = useRoute();
const toast = useToast();
const homePath = useHomePath();

usePageMeta({
  title: () => t("import-export.guide.page.meta.title"),
  description: () => t("import-export.guide.page.meta.description"),
  structuredData: () => {
    const language = route.meta.locale ?? "de";
    return [
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: t("common.publicNav.home"), item: absoluteUrl(localizedPath("", language)) },
          { "@type": "ListItem", position: 2, name: t("import-export.guide.page.breadcrumb"), item: absoluteUrl(localizedPath("importformat", language)) },
        ],
      },
    ];
  },
});

const kindName = (contentType: string) => t(importKindKey(contentType));
const kindId = (contentType: string) => `art-${contentType}`;
// i18n-dynamic: import-export.guide.page.steps.*
const STEPS = ["one", "two", "three"] as const;

const chapters = computed<MenuChapter[]>(() => [
  { section: "import-ki", icon: "ui-sparkle", label: "import-export.guide.page.aiTitle", hint: "import-export.guide.page.aiHint" },
  { section: "import-bilder", icon: "ui-image", label: "import-export.formatInfo.mediaTitle", hint: "import-export.guide.page.mediaHint" },
  { section: "import-kampagne", icon: "nav-abenteuer", label: "import-export.formatInfo.campaignTitle", hint: "import-export.guide.page.campaignHint" },
  ...guide.kinds.map((kind) => ({
    section: kindId(kind.contentType),
    icon: importKindOf(kind.contentType)?.icon ?? "aktion-import",
    label: importKindKey(kind.contentType),
    hint: "import-export.guide.page.kindHint" as const,
  })),
]);

const instruction = computed(() =>
  importInstruction({ guide, kinds: guide.kinds, kindName, edition: null, language: t("import-export.guide.ai.language"), t }),
);
const instructionOpen = ref(false);

async function copyInstruction(): Promise<void> {
  try {
    await navigator.clipboard.writeText(instruction.value);
    toast.show(t("import-export.guide.copied"), { tone: "ok" });
  } catch {
    // The browser refused the clipboard: said; the instruction stays readable below to copy by hand.
    instructionOpen.value = true;
    toast.show(t("import-export.guide.copyFailed"), { tone: "danger" });
  }
}
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-navy-950 text-parchment">
    <PublicHeader :chapters="chapters" />

    <main class="flex-1">
      <section
        class="relative z-10 overflow-x-clip"
        aria-labelledby="import-format-title"
      >
        <div class="relative mx-auto max-w-400 px-4 pt-10 pb-16 md:px-10 md:pt-16 md:pb-20">
          <nav :aria-label="t('common.shell.breadcrumb')">
            <ol class="flex flex-wrap items-center gap-1 text-[0.875rem] text-parchment/70">
              <li>
                <RouterLink
                  data-track="import-format.breadcrumb.home"
                  :to="homePath"
                  class="inline-flex min-h-11 items-center hover:underline"
                >
                  {{ t("common.publicNav.home") }}
                </RouterLink>
              </li>
              <li
                class="flex items-center gap-1"
                aria-current="page"
              >
                <Icon
                  name="ui-chevron-right"
                  :size="16"
                  aria-hidden="true"
                />
                {{ t("import-export.guide.page.breadcrumb") }}
              </li>
            </ol>
          </nav>
          <div class="mt-4 max-w-170">
            <p class="eyebrow text-gold-light">
              {{ t("import-export.guide.page.eyebrow") }}
            </p>
            <h1
              id="import-format-title"
              class="mt-3 font-display text-[2.125rem] leading-tight font-bold text-parchment md:text-[3rem]"
            >
              {{ t("import-export.guide.page.title") }}
            </h1>
            <p class="mt-5 text-[1.125rem] text-parchment/85">
              {{ t("import-export.guide.page.lead") }}
            </p>
          </div>
        </div>
      </section>

      <section
        class="parchment on-parchment relative text-ink"
        :aria-label="t('import-export.guide.page.title')"
      >
        <div class="mx-auto flex max-w-240 flex-col gap-8 px-4 pt-12 pb-40 md:px-10 md:pt-16 md:pb-56">
          <article class="card px-5 py-5 md:px-7 md:py-6">
            <h2 class="section-title">
              {{ t("import-export.guide.page.stepsTitle") }}
            </h2>
            <ol class="mt-3 flex flex-col gap-2">
              <li
                v-for="(step, index) in STEPS"
                :key="step"
                class="flex items-start gap-3"
              >
                <span class="num flex size-7 shrink-0 items-center justify-center rounded-full border border-gold bg-parchment font-semibold text-brand">
                  {{ index + 1 }}
                </span>
                <span class="pt-0.5">{{ t(`import-export.guide.page.steps.${step}`) }}</span>
              </li>
            </ol>
            <div class="mt-5 flex flex-wrap gap-2">
              <BaseButton
                variant="primary"
                icon="ui-sparkle"
                data-track="import-format.copy-ai"
                @click="copyInstruction"
              >
                {{ t("import-export.guide.copyAi") }}
              </BaseButton>
              <BaseButton
                icon="ui-download"
                data-track="import-format.example"
                @click="downloadJson(t('import-export.guide.exampleFile'), guide.example)"
              >
                {{ t("import-export.guide.example") }}
              </BaseButton>
            </div>
          </article>

          <article
            id="import-ki"
            class="card scroll-mt-24 px-5 py-5 md:px-7 md:py-6"
          >
            <h2 class="section-title">
              {{ t("import-export.guide.page.aiTitle") }}
            </h2>
            <p class="mt-2 text-ink-2">
              {{ t("import-export.guide.page.aiLead") }}
            </p>
            <p class="meta mt-2">
              {{ t("import-export.guide.copyAiHint") }}
            </p>
            <BaseButton
              variant="ghost"
              size="sm"
              :icon="instructionOpen ? 'aktion-einklappen' : 'aktion-ausklappen'"
              class="mt-2 -ms-2"
              :aria-expanded="instructionOpen"
              aria-controls="import-ki-text"
              data-track="import-format.show-ai"
              @click="instructionOpen = !instructionOpen"
            >
              {{ t("import-export.guide.page.showAi") }}
            </BaseButton>
            <!-- Only once opened: the instruction is long and needn't be in the prerendered page. -->
            <pre
              v-if="instructionOpen"
              id="import-ki-text"
              class="mt-2 max-h-120 overflow-auto rounded-card border border-line bg-parchment-sunk p-3 text-[0.8125rem] whitespace-pre-wrap"
            >{{ instruction }}</pre>
          </article>

          <article
            id="import-bilder"
            class="card scroll-mt-24 px-5 py-5 md:px-7 md:py-6"
          >
            <h2 class="section-title mb-2">
              {{ t("import-export.formatInfo.mediaTitle") }}
            </h2>
            <ImportMediaGuide :guide="guide" />
          </article>

          <article
            id="import-kampagne"
            class="card scroll-mt-24 px-5 py-5 md:px-7 md:py-6"
          >
            <h2 class="section-title mb-2">
              {{ t("import-export.formatInfo.campaignTitle") }}
            </h2>
            <ImportCampaignGuide :guide="guide" />
          </article>

          <h2 class="section-title -mb-4">
            {{ t("import-export.guide.page.kindsTitle") }}
          </h2>
          <article
            v-for="kind in guide.kinds"
            :id="kindId(kind.contentType)"
            :key="kind.contentType"
            class="card scroll-mt-24 px-5 py-5 md:px-7 md:py-6"
          >
            <header class="flex flex-wrap items-center justify-between gap-3">
              <h3 class="flex items-center gap-2 font-display text-[1.25rem] font-semibold text-heading">
                <Icon
                  :name="importKindOf(kind.contentType)?.icon ?? 'aktion-import'"
                  :size="24"
                  class="text-brand"
                />
                {{ kindName(kind.contentType) }}
                <code class="text-[0.875rem] font-normal text-ink-3">{{ `files.${kind.contentType}` }}</code>
              </h3>
              <div class="flex flex-wrap gap-2">
                <BaseButton
                  size="sm"
                  icon="ui-download"
                  :data-track="`import-format.example.${kind.contentType}`"
                  @click="downloadJson(`${kind.contentType}.json`, importFile(guide, { [kind.contentType]: kind.example }))"
                >
                  {{ t("import-export.guide.exampleKind", { kind: kindName(kind.contentType) }) }}
                </BaseButton>
                <BaseButton
                  size="sm"
                  variant="ghost"
                  icon="ui-file"
                  :data-track="`import-format.schema.${kind.contentType}`"
                  @click="downloadJson(`${kind.contentType}.schema.json`, kind.schema)"
                >
                  {{ t("import-export.guide.schemaFile") }}
                </BaseButton>
              </div>
            </header>
            <ImportFieldList
              class="mt-4"
              :guide="guide"
              :kind="kind"
              :kind-name="kindName(kind.contentType)"
            />
          </article>
        </div>
      </section>
    </main>

    <SiteFooter heading-id="import-format-cta" />
  </div>
</template>
