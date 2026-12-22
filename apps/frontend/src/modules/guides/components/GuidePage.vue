<script setup lang="ts">
/**
 * The frame of every tool, template and guide page: the head of its area (`HEADS`) with breadcrumb
 * (start page › overview › page), title, subline and the answer first; then on parchment the
 * page's own content (default slot), the questions (all in the page, also as `FAQPage` JSON-LD),
 * the way into Questaria (with the feature page that fits, `FEATURE_OF`), the related pages and,
 * for pages with SRD values, the licence note. Sets the page's head.
 */
import { DEFAULT_LOCALE, type Locale } from "@dnd/i18n";
import { computed } from "vue";
import { useRoute } from "vue-router";

import PublicHeader from "@/components/layout/PublicHeader.vue";
import type { MenuChapter } from "@/components/layout/PublicMenu.vue";
import PublicPageHead from "@/components/layout/PublicPageHead.vue";
import SiteFooter from "@/components/layout/SiteFooter.vue";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { localizedRouteName, useHomePath, useLocalizedPage } from "@/core/i18n/localizedRoutes";
import { usePageMeta } from "@/core/seo/pageMeta";
import { pageAddress, PUBLIC_PAGES } from "@/core/seo/publicPages";
import { absoluteUrl } from "@/core/seo/site";

import { FEATURE_OF, FEATURE_ROUTES, type GuideArea, type GuideContent, type GuideLinks, HEADS, HUBS } from "../guidePages";
import GuideClosing from "./GuideClosing.vue";

const props = defineProps<{
  area: GuideArea;
  /** The page's id, named in its tracking marks. */
  id: string;
  content: GuideContent;
  /** Base name of the page's route. */
  page: string;
  /** Lists of pages to go on with, each under its own heading. */
  related: readonly GuideLinks[];
  /** Name of the link preview's picture in `/downloads`, else the site's own. */
  image?: string;
  /** Address of the link preview's picture where it isn't in `/downloads`. */
  preview?: string;
  /** JSON-LD of the page beyond its questions and breadcrumb. */
  structuredData?: readonly object[];
  /** The page's sections as chapters of the phone menu. */
  chapters?: readonly MenuChapter[];
  /** The page shows values of the SRD and names its licence. */
  srd?: boolean;
}>();
defineSlots<{ default(): unknown }>();

const { t, locale } = useAppI18n();
const route = useRoute();
const homePath = useHomePath();
const hub = useLocalizedPage(HUBS[props.area].route);
const language = computed<Locale>(() => (route.meta.locale as Locale | undefined) ?? DEFAULT_LOCALE);
const crumbs = computed(() => [
  { label: t("common.publicNav.home"), to: homePath.value, track: `${props.area}.breadcrumb.home` },
  { label: t(HUBS[props.area].label), to: hub.value, track: `${props.area}.breadcrumb.hub` },
  { label: props.content.crumb ?? props.content.name },
]);
const feature = computed(() => {
  const id = (FEATURE_OF[props.area] as Partial<Record<string, keyof typeof FEATURE_ROUTES>>)[props.id];
  if (!id) return undefined;
  // i18n-dynamic: landing.featurePages.*
  const name = t(`landing.featurePages.${id}.name` as MessageKey);
  return { to: { name: localizedRouteName(FEATURE_ROUTES[id], language.value) }, label: t("guides.page.feature", { name }) };
});
const addressOf = (name: string) => absoluteUrl(pageAddress(PUBLIC_PAGES.find((page) => page.name === name)!, language.value));

usePageMeta({
  title: () => props.content.meta.title,
  description: () => props.content.meta.description,
  image: () => props.preview ?? (props.image ? `/downloads/${props.image}-og.jpg` : undefined),
  structuredData: () => {
    const url = addressOf(props.page);
    return [
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        url,
        name: props.content.name,
        inLanguage: String(locale.value),
        mainEntity: props.content.faq.map((item) => ({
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
          { "@type": "ListItem", position: 3, name: props.content.crumb ?? props.content.name, item: url },
        ],
      },
      ...(props.structuredData ?? []),
    ];
  },
});
</script>

<template>
  <div class="flex min-h-dvh flex-col overflow-x-clip bg-navy-950 text-parchment">
    <PublicHeader :chapters="chapters" />

    <main class="flex-1">
      <PublicPageHead
        :variant="HEADS[area].variant"
        :image="HEADS[area].image"
        :art="HEADS[area].art"
        :indoor="HEADS[area].indoor"
        :crumbs="crumbs"
        :eyebrow="content.subline"
        :title="content.name"
        :lead="content.lead"
        title-id="guide-title"
      />

      <section
        class="parchment on-parchment relative text-ink"
        :aria-label="content.name"
      >
        <div class="mx-auto flex max-w-240 flex-col gap-8 px-4 pt-12 pb-40 md:px-10 md:pt-16 md:pb-56">
          <slot />

          <GuideClosing
            :id="id"
            :area="area"
            :faq="content.faq"
            :faq-title="t('guides.page.faq')"
            :bridge-title="t('guides.page.bridgeTitle')"
            :bridge="content.bridge"
            :related="related"
            :feature="feature"
          />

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
