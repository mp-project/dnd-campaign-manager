<script setup lang="ts">
/**
 * The frame of every tool and template page: navy head with breadcrumb (start page › overview ›
 * page), title, subline and the answer first; then on parchment the page's own content (default
 * slot), the questions (all in the page, also as `FAQPage` JSON-LD), the way into Questaria, the
 * related pages and, for pages with SRD values, the licence note. Texts lie below `texts`
 * (`name`, `subline`, `lead`, `meta`, `faq`, `bridge`). Sets the page's head.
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
import type { MessageKey } from "@/core/i18n/keys";
import { useHomePath, useLocalizedPage } from "@/core/i18n/localizedRoutes";
import { usePageMeta } from "@/core/seo/pageMeta";
import { pageAddress, PUBLIC_PAGES } from "@/core/seo/publicPages";
import { absoluteUrl } from "@/core/seo/site";

import { type GuideArea, type GuideLinks, HUBS } from "../guidePages";

const props = defineProps<{
  area: GuideArea;
  /** The page's id, named in its tracking marks. */
  id: string;
  /** Key prefix of the page's texts. */
  texts: string;
  /** Base name of the page's route. */
  page: string;
  questions: number;
  /** Lists of pages to go on with, each under its own heading. */
  related: readonly GuideLinks[];
  /** Name of the link preview's picture in `/downloads`, else the site's own. */
  image?: string;
  /** The page shows values of the SRD and names its licence. */
  srd?: boolean;
}>();
defineSlots<{ default(): unknown }>();

const { t, locale } = useAppI18n();
const route = useRoute();
const homePath = useHomePath();
const hub = useLocalizedPage(HUBS[props.area].route);
const waitlist = useLocalizedPage("auth-waitlist");
const demo = demoUrl();
const language = computed<Locale>(() => (route.meta.locale as Locale | undefined) ?? DEFAULT_LOCALE);
// i18n-dynamic: guides.tools.*, guides.templates.*
const text = (rest: string) => t(`${props.texts}.${rest}` as MessageKey);

const faq = computed(() =>
  Array.from({ length: props.questions }, (_, index) => ({
    question: text(`faq.q${index + 1}`),
    answer: text(`faq.a${index + 1}`),
  })),
);
const addressOf = (name: string) => absoluteUrl(pageAddress(PUBLIC_PAGES.find((page) => page.name === name)!, language.value));

usePageMeta({
  title: () => text("meta.title"),
  description: () => text("meta.description"),
  image: () => (props.image ? `/downloads/${props.image}-og.jpg` : undefined),
  structuredData: () => {
    const url = addressOf(props.page);
    return [
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        url,
        name: text("name"),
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
          { "@type": "ListItem", position: 2, name: t(HUBS[props.area].label), item: addressOf(HUBS[props.area].route) },
          { "@type": "ListItem", position: 3, name: text("name"), item: url },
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
        class="guide-head relative z-10 overflow-x-clip"
        aria-labelledby="guide-title"
      >
        <div class="guide-glow pointer-events-none absolute inset-0" />
        <div class="relative mx-auto max-w-400 px-4 pt-10 pb-14 md:px-10 md:pt-14 md:pb-20">
          <nav :aria-label="t('common.shell.breadcrumb')">
            <ol class="flex flex-wrap items-center gap-1 text-[0.875rem] text-parchment/70">
              <li>
                <RouterLink
                  :data-track="`${area}.breadcrumb.home`"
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
                  :data-track="`${area}.breadcrumb.hub`"
                  :to="hub"
                  class="inline-flex min-h-11 items-center hover:underline"
                >
                  {{ t(HUBS[area].label) }}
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
                {{ text("name") }}
              </li>
            </ol>
          </nav>
          <div class="mt-4 max-w-170">
            <p class="eyebrow text-gold-light">
              {{ text("subline") }}
            </p>
            <h1
              id="guide-title"
              class="mt-3 font-display text-[2.125rem] leading-tight font-bold text-parchment md:text-[3rem]"
            >
              {{ text("name") }}
            </h1>
            <p class="mt-5 text-[1.125rem] text-parchment/85">
              {{ text("lead") }}
            </p>
          </div>
        </div>
      </section>

      <section
        class="parchment on-parchment relative text-ink"
        :aria-label="text('name')"
      >
        <div class="mx-auto flex max-w-240 flex-col gap-8 px-4 pt-12 pb-40 md:px-10 md:pt-16 md:pb-56">
          <slot />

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
              {{ text("bridge") }}
            </p>
            <div class="mt-5 flex flex-wrap gap-2">
              <BaseButton
                v-if="demo"
                :data-track="`${area}.bridge.demo`"
                :data-track-detail="id"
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
                :data-track="`${area}.bridge.waitlist`"
                :data-track-detail="id"
                :to="waitlist"
                :variant="demo ? 'secondary' : 'primary'"
              >
                {{ t("guides.page.waitlist") }}
              </BaseButton>
            </div>
          </article>

          <nav
            v-for="list in related"
            :key="list.title"
            :aria-label="list.title"
          >
            <h2 class="section-title">
              {{ list.title }}
            </h2>
            <ul class="mt-3 grid gap-3 sm:grid-cols-2">
              <li
                v-for="other in list.links"
                :key="other.id"
              >
                <RouterLink
                  :data-track="`${area}.related`"
                  :data-track-detail="other.id"
                  :to="other.to"
                  class="guide-link card flex items-center gap-3 px-4 py-3"
                >
                  <span class="flex size-10 shrink-0 items-center justify-center rounded-full border border-gold bg-parchment text-brand">
                    <Icon
                      :name="other.icon"
                      :size="20"
                    />
                  </span>
                  <span class="font-heading text-[1.0625rem] text-heading">{{ other.name }}</span>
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
.guide-glow {
  background:
    radial-gradient(ellipse at 85% 30%, color-mix(in srgb, var(--color-gold) 18%, transparent), transparent 55%),
    radial-gradient(ellipse at 10% 100%, color-mix(in srgb, var(--color-brand) 16%, transparent), transparent 50%);
}
.guide-head {
  box-shadow: 0 22px 36px -18px color-mix(in srgb, var(--color-navy-950) 55%, transparent);
}
.guide-link {
  transition: border-color var(--motion-duration-fast) var(--motion-ease-standard);
}
.guide-link:hover,
.guide-link:focus-visible {
  border-color: var(--color-gold);
}
</style>
