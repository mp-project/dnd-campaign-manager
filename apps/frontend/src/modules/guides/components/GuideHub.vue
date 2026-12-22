<script setup lang="ts">
/**
 * The overview of the tools, templates or guides (`/werkzeuge`, `/vorlagen`, `/anleitungen`): the
 * area's head (`HEADS`) and one card per page on parchment, below them pages of the other areas. Like the pages it asks the API nothing and is prerendered.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import PublicHeader from "@/components/layout/PublicHeader.vue";
import PublicPageHead from "@/components/layout/PublicPageHead.vue";
import SiteFooter from "@/components/layout/SiteFooter.vue";
import { useAppI18n } from "@/core/i18n";
import { localizedRouteName, useHomePath } from "@/core/i18n/localizedRoutes";
import { usePageMeta } from "@/core/seo/pageMeta";
import { pageAddress, PUBLIC_PAGES } from "@/core/seo/publicPages";
import { absoluteUrl } from "@/core/seo/site";

import { type GuideArea, type GuideLink, HEADS, HUBS, useGuideLinks } from "../guidePages";
import GuideLinkCard from "./GuideLinkCard.vue";

const props = defineProps<{
  area: GuideArea;
  /** Key prefix of the overview's texts. */
  texts: "guides.hub" | "guides.templatesHub" | "guides.articlesHub";
  cards: readonly GuideLink[];
  /** Pages of the other areas. */
  others: readonly { area: GuideArea; links: readonly GuideLink[] }[];
  /** The cards are best read in their order and show it. */
  numbered?: boolean;
  /** Address of the link preview's picture, else the site's own. */
  preview?: string;
}>();

const { t } = useAppI18n();
const homePath = useHomePath();
const { language } = useGuideLinks();
const addressOf = (name: string) => absoluteUrl(pageAddress(PUBLIC_PAGES.find((page) => page.name === name)!, language.value));

const crumbs = computed(() => [
  { label: t("common.publicNav.home"), to: homePath.value, track: `${props.area}.breadcrumb.home` },
  { label: t(HUBS[props.area].label) },
]);
const hubOf = (area: GuideArea) => ({ name: localizedRouteName(HUBS[area].route, language.value) });

// i18n-dynamic: guides.hub.*, guides.templatesHub.*, guides.articlesHub.*
const text = (rest: "meta.title" | "meta.description" | "eyebrow" | "title" | "lead" | "open") => t(`${props.texts}.${rest}`);
// i18n-dynamic: guides.areas.*
const areaText = (area: GuideArea, rest: "title" | "text" | "all") => t(`guides.areas.${area}.${rest}`);

usePageMeta({
  title: () => text("meta.title"),
  description: () => text("meta.description"),
  image: () => props.preview,
  structuredData: () => [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: t("common.publicNav.home"), item: addressOf("landing") },
        { "@type": "ListItem", position: 2, name: t(HUBS[props.area].label), item: addressOf(HUBS[props.area].route) },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: props.cards.map((card, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: card.name,
        url: addressOf(card.route),
      })),
    },
  ],
});
</script>

<template>
  <div class="flex min-h-dvh flex-col overflow-x-clip bg-navy-950 text-parchment">
    <PublicHeader />

    <main class="flex-1">
      <PublicPageHead
        :variant="HEADS[area].variant"
        :image="HEADS[area].image"
        :art="HEADS[area].art"
        :indoor="HEADS[area].indoor"
        :crumbs="crumbs"
        :eyebrow="text('eyebrow')"
        :title="text('title')"
        :lead="text('lead')"
        title-id="hub-title"
      />

      <section
        class="parchment on-parchment relative text-ink"
        :aria-label="text('title')"
      >
        <div class="mx-auto max-w-300 px-4 pt-12 pb-40 md:px-10 md:pt-16 md:pb-56">
          <ul
            class="grid gap-5 sm:grid-cols-2"
            :class="numbered ? 'lg:grid-cols-4' : 'lg:grid-cols-3'"
          >
            <li
              v-for="(card, index) in cards"
              :key="card.id"
            >
              <RouterLink
                :data-track="`${area}.hub.card`"
                :data-track-detail="card.id"
                :to="card.to"
                class="hub-card card flex h-full flex-col gap-3 overflow-hidden px-5 py-5"
              >
                <img
                  v-if="card.picture"
                  :src="card.picture"
                  alt=""
                  width="1600"
                  height="900"
                  loading="lazy"
                  decoding="async"
                  class="-mx-5 -mt-5 mb-[-2.25rem] aspect-video w-[calc(100%+2.5rem)] max-w-none border-b border-gold object-cover"
                >
                <span class="relative flex size-12 items-center justify-center rounded-full border border-gold bg-parchment text-brand shadow-soft">
                  <span
                    v-if="numbered"
                    class="font-heading text-[1.25rem] font-bold"
                  >{{ index + 1 }}</span>
                  <Icon
                    v-else
                    :name="card.icon"
                    :size="24"
                  />
                </span>
                <h2 class="font-heading text-[1.25rem] font-bold text-heading">
                  {{ card.name }}
                </h2>
                <p class="flex-1 text-ink-2">
                  {{ card.card }}
                </p>
                <span class="inline-flex items-center gap-1 font-semibold text-brand">
                  {{ text("open") }}
                  <Icon
                    name="aktion-weiter"
                    :size="16"
                  />
                </span>
              </RouterLink>
            </li>
          </ul>

          <nav
            v-for="other in others"
            :key="other.area"
            class="mt-14"
            :aria-labelledby="`hub-${other.area}`"
          >
            <h2
              :id="`hub-${other.area}`"
              class="section-title"
            >
              {{ areaText(other.area, "title") }}
            </h2>
            <p class="mt-2 max-w-170 text-ink-2">
              {{ areaText(other.area, "text") }}
            </p>
            <ul class="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <li
                v-for="link in other.links"
                :key="link.id"
              >
                <GuideLinkCard
                  :data-track="`${area}.hub.other`"
                  :data-track-detail="link.id"
                  :link="link"
                />
              </li>
            </ul>
            <BaseButton
              :data-track="`${area}.hub.otherAll`"
              :data-track-detail="other.area"
              :to="hubOf(other.area)"
              variant="secondary"
              icon-right="aktion-weiter"
              class="mt-6"
            >
              {{ areaText(other.area, "all") }}
            </BaseButton>
          </nav>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.hub-card {
  transition:
    border-color var(--motion-duration-fast) var(--motion-ease-standard),
    transform var(--motion-duration-fast) var(--motion-ease-standard);
}
.hub-card:hover,
.hub-card:focus-visible {
  border-color: var(--color-gold);
  transform: translateY(-2px);
}
:root[data-reduced-motion] .hub-card:hover,
:root[data-reduced-motion] .hub-card:focus-visible {
  transform: none;
}
</style>
