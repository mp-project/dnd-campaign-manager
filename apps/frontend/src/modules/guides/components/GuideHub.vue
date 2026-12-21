<script setup lang="ts">
/**
 * The overview of the tools, templates or guides (`/werkzeuge`, `/vorlagen`, `/anleitungen`): a navy
 * head and one card per page on parchment, below them pages of the other areas. Like the pages it asks the API nothing and is prerendered.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import PublicHeader from "@/components/layout/PublicHeader.vue";
import SiteFooter from "@/components/layout/SiteFooter.vue";
import { useAppI18n } from "@/core/i18n";
import { localizedRouteName, useHomePath } from "@/core/i18n/localizedRoutes";
import { usePageMeta } from "@/core/seo/pageMeta";
import { pageAddress, PUBLIC_PAGES } from "@/core/seo/publicPages";
import { absoluteUrl } from "@/core/seo/site";

import { type GuideArea, type GuideLink, HUBS, useGuideLinks } from "../guidePages";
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
}>();

const { t } = useAppI18n();
const homePath = useHomePath();
const { language } = useGuideLinks();
const addressOf = (name: string) => absoluteUrl(pageAddress(PUBLIC_PAGES.find((page) => page.name === name)!, language.value));

const hubOf = (area: GuideArea) => ({ name: localizedRouteName(HUBS[area].route, language.value) });

// i18n-dynamic: guides.hub.*, guides.templatesHub.*, guides.articlesHub.*
const text = (rest: "meta.title" | "meta.description" | "eyebrow" | "title" | "lead" | "open") => t(`${props.texts}.${rest}`);
// i18n-dynamic: guides.areas.*
const areaText = (area: GuideArea, rest: "title" | "text" | "all") => t(`guides.areas.${area}.${rest}`);

usePageMeta({
  title: () => text("meta.title"),
  description: () => text("meta.description"),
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
  <div class="flex min-h-dvh flex-col bg-navy-950 text-parchment">
    <PublicHeader />

    <main class="flex-1">
      <section
        class="hub-head relative z-10 overflow-x-clip"
        aria-labelledby="hub-title"
      >
        <div class="hub-glow pointer-events-none absolute inset-0" />
        <div class="relative mx-auto max-w-400 px-4 pt-10 pb-16 md:px-10 md:pt-16 md:pb-24">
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
              <li
                class="flex items-center gap-1"
                aria-current="page"
              >
                <Icon
                  name="ui-chevron-right"
                  :size="16"
                  aria-hidden="true"
                />
                {{ t(HUBS[area].label) }}
              </li>
            </ol>
          </nav>
          <div class="mt-4 max-w-170">
            <p class="eyebrow text-gold-light">
              {{ text("eyebrow") }}
            </p>
            <h1
              id="hub-title"
              class="mt-3 font-display text-[2.125rem] leading-tight font-bold text-parchment md:text-[3rem]"
            >
              {{ text("title") }}
            </h1>
            <p class="mt-5 text-[1.125rem] text-parchment/85">
              {{ text("lead") }}
            </p>
          </div>
        </div>
      </section>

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
                class="hub-card card flex h-full flex-col gap-3 px-5 py-5"
              >
                <span class="flex size-12 items-center justify-center rounded-full border border-gold bg-parchment text-brand shadow-soft">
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
.hub-glow {
  background:
    radial-gradient(ellipse at 85% 30%, color-mix(in srgb, var(--color-gold) 18%, transparent), transparent 55%),
    radial-gradient(ellipse at 10% 100%, color-mix(in srgb, var(--color-brand) 16%, transparent), transparent 50%);
}
.hub-head {
  box-shadow: 0 22px 36px -18px color-mix(in srgb, var(--color-navy-950) 55%, transparent);
}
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
