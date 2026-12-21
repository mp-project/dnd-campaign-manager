<script setup lang="ts">
/**
 * The frame of every tool page: navy head with breadcrumb (start page › tools › tool), title,
 * subline and the answer first; then on parchment the tool itself (default slot), how it works,
 * the questions (all in the page, also as `FAQPage` JSON-LD), the way into Questaria, the related
 * tools and, for tools computing with SRD values, the licence note. Sets the page's head.
 */
import { DEFAULT_LOCALE, type Locale } from "@dnd/i18n";
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import PublicHeader from "@/components/layout/PublicHeader.vue";
import SiteFooter from "@/components/layout/SiteFooter.vue";
import { demoUrl } from "@/core/demo";
import { useAppI18n } from "@/core/i18n";
import { localizedRouteName, useHomePath, useLocalizedPage } from "@/core/i18n/localizedRoutes";
import { usePageMeta } from "@/core/seo/pageMeta";
import { pageAddress, PUBLIC_PAGES } from "@/core/seo/publicPages";
import { absoluteUrl } from "@/core/seo/site";

import { RELATED, TOOLS, type ToolId, toolKey } from "../tools/catalog";

const props = defineProps<{
  tool: ToolId;
  /** Keys below `guides.tools.<tool>.how` in reading order. */
  how: readonly string[];
  questions: number;
  /** The page computes with values of the SRD and names its licence. */
  srd?: boolean;
}>();
defineSlots<{ default(): unknown }>();

const { t, locale } = useAppI18n();
const route = useRoute();
const homePath = useHomePath();
const hub = useLocalizedPage("guides");
const waitlist = useLocalizedPage("auth-waitlist");
const demo = demoUrl();
const language = computed<Locale>(() => (route.meta.locale as Locale | undefined) ?? DEFAULT_LOCALE);
const entry = computed(() => TOOLS.find((tool) => tool.id === props.tool)!);

const faq = computed(() =>
  Array.from({ length: props.questions }, (_, index) => ({
    question: t(toolKey(props.tool, `faq.q${index + 1}`)),
    answer: t(toolKey(props.tool, `faq.a${index + 1}`)),
  })),
);
const related = computed(() =>
  RELATED[props.tool].map((id) => {
    const tool = TOOLS.find((candidate) => candidate.id === id)!;
    return { ...tool, to: { name: localizedRouteName(tool.route, language.value) } };
  }),
);

const addressOf = (name: string) => absoluteUrl(pageAddress(PUBLIC_PAGES.find((page) => page.name === name)!, language.value));

usePageMeta({
  title: () => t(toolKey(props.tool, "meta.title")),
  description: () => t(toolKey(props.tool, "meta.description")),
  structuredData: () => {
    const url = addressOf(entry.value.route);
    return [
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        url,
        name: t(toolKey(props.tool, "name")),
        inLanguage: String(locale.value),
        mainEntity: faq.value.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: t("common.publicNav.home"), item: addressOf("landing") },
          { "@type": "ListItem", position: 2, name: t("guides.breadcrumb"), item: addressOf("guides") },
          { "@type": "ListItem", position: 3, name: t(toolKey(props.tool, "name")), item: url },
        ],
      },
    ];
  },
});
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-navy-950 text-parchment">
    <PublicHeader />

    <main class="flex-1">
      <section
        class="tool-head relative z-10 overflow-x-clip"
        aria-labelledby="tool-title"
      >
        <div class="tool-glow pointer-events-none absolute inset-0" />
        <div class="relative mx-auto max-w-400 px-4 pt-10 pb-14 md:px-10 md:pt-14 md:pb-20">
          <nav :aria-label="t('common.shell.breadcrumb')">
            <ol class="flex flex-wrap items-center gap-1 text-[0.875rem] text-parchment/70">
              <li>
                <RouterLink
                  data-track="tools.breadcrumb.home"
                  :to="homePath"
                  class="inline-flex min-h-11 items-center hover:underline"
                >
                  {{ t("common.publicNav.home") }}
                </RouterLink>
              </li>
              <li class="flex items-center gap-1">
                <Icon
                  name="ui-chevron-right"
                  :size="16"
                  aria-hidden="true"
                />
                <RouterLink
                  data-track="tools.breadcrumb.hub"
                  :to="hub"
                  class="inline-flex min-h-11 items-center hover:underline"
                >
                  {{ t("guides.breadcrumb") }}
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
                {{ t(toolKey(tool, "name")) }}
              </li>
            </ol>
          </nav>
          <div class="mt-4 max-w-170">
            <p class="eyebrow text-gold-light">
              {{ t(toolKey(tool, "subline")) }}
            </p>
            <h1
              id="tool-title"
              class="mt-3 font-display text-[2.125rem] leading-tight font-bold text-parchment md:text-[3rem]"
            >
              {{ t(toolKey(tool, "name")) }}
            </h1>
            <p class="mt-5 text-[1.125rem] text-parchment/85">
              {{ t(toolKey(tool, "lead")) }}
            </p>
          </div>
        </div>
      </section>

      <section
        class="parchment on-parchment relative text-ink"
        :aria-label="t(toolKey(tool, 'name'))"
      >
        <div class="mx-auto flex max-w-240 flex-col gap-8 px-4 pt-12 pb-40 md:px-10 md:pt-16 md:pb-56">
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

          <article
            id="faq"
            class="card scroll-mt-24 px-5 py-5 md:px-7 md:py-6"
          >
            <h2 class="section-title">
              {{ t("guides.page.faq") }}
            </h2>
            <dl class="mt-2 flex flex-col divide-y divide-line">
              <div
                v-for="item in faq"
                :key="item.question"
                class="py-4"
              >
                <dt class="font-heading text-[1.0625rem] text-heading">
                  {{ item.question }}
                </dt>
                <dd class="mt-1.5 text-ink-2">
                  {{ item.answer }}
                </dd>
              </div>
            </dl>
          </article>

          <article class="bridge card px-5 py-5 md:px-7 md:py-6">
            <h2 class="section-title">
              {{ t("guides.page.bridgeTitle") }}
            </h2>
            <p class="mt-3 text-ink-2">
              {{ t(toolKey(tool, "bridge")) }}
            </p>
            <div class="mt-5 flex flex-wrap gap-2">
              <BaseButton
                v-if="demo"
                data-track="tools.bridge.demo"
                :data-track-detail="tool"
                as="a"
                :href="demo"
                target="_blank"
                rel="noopener"
                variant="primary"
                icon="aktion-ansehen"
              >
                {{ t("guides.page.demo") }}
              </BaseButton>
              <BaseButton
                data-track="tools.bridge.waitlist"
                :data-track-detail="tool"
                :to="waitlist"
                :variant="demo ? 'secondary' : 'primary'"
              >
                {{ t("guides.page.waitlist") }}
              </BaseButton>
            </div>
          </article>

          <nav :aria-label="t('guides.page.related')">
            <h2 class="section-title">
              {{ t("guides.page.related") }}
            </h2>
            <ul class="mt-3 grid gap-3 sm:grid-cols-2">
              <li
                v-for="other in related"
                :key="other.id"
              >
                <RouterLink
                  data-track="tools.related"
                  :data-track-detail="other.id"
                  :to="other.to"
                  class="tool-link card flex items-center gap-3 px-4 py-3"
                >
                  <span class="flex size-10 shrink-0 items-center justify-center rounded-full border border-gold bg-parchment text-brand">
                    <Icon
                      :name="other.icon"
                      :size="20"
                    />
                  </span>
                  <span class="font-heading text-[1.0625rem] text-heading">{{ t(toolKey(other.id, "name")) }}</span>
                </RouterLink>
              </li>
            </ul>
          </nav>

          <aside
            v-if="srd"
            class="text-[0.8125rem] text-ink-3"
          >
            <p class="font-semibold">
              {{ t("guides.page.source") }}
            </p>
            <p class="mt-1">
              {{ t("common.license.srd.SRD_5_1") }}
            </p>
            <p class="mt-1">
              {{ t("common.license.srd.SRD_5_2_1") }}
            </p>
          </aside>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.tool-glow {
  background:
    radial-gradient(ellipse at 85% 30%, color-mix(in srgb, var(--color-gold) 18%, transparent), transparent 55%),
    radial-gradient(ellipse at 10% 100%, color-mix(in srgb, var(--color-brand) 16%, transparent), transparent 50%);
}
.tool-head {
  box-shadow: 0 22px 36px -18px color-mix(in srgb, var(--color-navy-950) 55%, transparent);
}
.tool-link {
  transition: border-color var(--motion-duration-fast) var(--motion-ease-standard);
}
.tool-link:hover,
.tool-link:focus-visible {
  border-color: var(--color-gold);
}
</style>
