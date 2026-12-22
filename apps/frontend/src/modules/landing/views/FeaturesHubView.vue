<script setup lang="ts">
/**
 * The overview of the feature pages (`/funktionen`, `/en/features`): a morning-light head, the
 * pages grouped by preparing and playing as cards with their head's picture, the areas that have no
 * page yet, and the way into the demo. Prerendered; asks the API nothing.
 */
import { DEFAULT_LOCALE, type Locale } from "@dnd/i18n";
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import PublicHeader from "@/components/layout/PublicHeader.vue";
import PublicPageHead, { type HeadVariant } from "@/components/layout/PublicPageHead.vue";
import SiteFooter from "@/components/layout/SiteFooter.vue";
import { demoUrl } from "@/core/demo";
import { useAppI18n } from "@/core/i18n";
import { localizedRouteName, useHomePath, useLocalizedPage } from "@/core/i18n/localizedRoutes";
import { vReveal } from "@/core/motion/reveal";
import { useSeasonalArt } from "@/core/seasonal/art";
import { usePageMeta } from "@/core/seo/pageMeta";
import { pageAddress, PUBLIC_PAGES } from "@/core/seo/publicPages";
import { absoluteUrl } from "@/core/seo/site";
import GuideClosing from "@/modules/guides/components/GuideClosing.vue";

import { FEATURE_PAGES, FEATURES_ALSO, FEATURES_HUB, featureKey } from "../featurePages";

const { t } = useAppI18n();
const route = useRoute();
const homePath = useHomePath();
const waitlist = useLocalizedPage("auth-waitlist");
const demo = demoUrl();
const language = computed<Locale>(() => (route.meta.locale as Locale | undefined) ?? DEFAULT_LOCALE);
const addressOf = (name: string) => absoluteUrl(pageAddress(PUBLIC_PAGES.find((entry) => entry.name === name)!, language.value));
const hubText = (rest: string) => t(featureKey("hub", rest));
const seasonal = useSeasonalArt();

const GROUPS = ["prepare", "play"] as const;
const DARK_HEADS: readonly HeadVariant[] = ["night", "candle"];

/** Cards alternate sides across both groups, so the pictures face each other down the page. */
const groups = computed(() =>
  GROUPS.map((group) => ({
    id: group,
    title: hubText(group),
    pages: FEATURE_PAGES.filter((entry) => entry.group === group).map((entry) => ({
      ...entry,
      name: t(featureKey(entry.id, "name")),
      card: t(featureKey(entry.id, "card")),
      points: entry.sections.map((section) => t(featureKey(entry.id, `sections.${section.id}.title`))),
      dark: DARK_HEADS.includes(entry.head.variant),
      flipped: FEATURE_PAGES.indexOf(entry) % 2 === 1,
      to: { name: localizedRouteName(entry.route, language.value) },
    })),
  })),
);

const crumbs = computed(() => [
  { label: t("common.publicNav.home"), to: homePath.value, track: "features.breadcrumb.home" },
  { label: t("landing.featurePages.crumb") },
]);

usePageMeta({
  title: () => hubText("meta.title"),
  description: () => hubText("meta.description"),
  structuredData: () => [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: t("common.publicNav.home"), item: addressOf("landing") },
        { "@type": "ListItem", position: 2, name: t("landing.featurePages.crumb"), item: addressOf("landing-features") },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: FEATURE_PAGES.map((entry, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: t(featureKey(entry.id, "name")),
        url: addressOf(entry.route),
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
        :variant="FEATURES_HUB.head.variant"
        :image="FEATURES_HUB.head.image"
        :art="FEATURES_HUB.head.art"
        :crumbs="crumbs"
        :eyebrow="hubText('eyebrow')"
        :title="hubText('title')"
        :lead="hubText('lead')"
        title-id="features-title"
      >
        <template #actions>
          <BaseButton
            v-if="demo"
            data-track="features.hub.demo"
            as="a"
            :href="demo"
            target="_blank"
            rel="noopener"
            variant="primary"
            icon="aktion-ansehen"
          >
            {{ t("landing.featurePages.demo") }}
          </BaseButton>
          <BaseButton
            data-track="features.hub.waitlist"
            :to="waitlist"
            :variant="demo ? 'secondary' : 'primary'"
          >
            {{ t("landing.featurePages.waitlist") }}
          </BaseButton>
        </template>
      </PublicPageHead>

      <section
        class="parchment on-parchment relative text-ink"
        :aria-label="hubText('title')"
      >
        <div class="relative mx-auto max-w-300 px-4 pt-12 pb-40 md:px-10 md:pt-16 md:pb-56">
          <img
            v-for="(prop, index) in FEATURES_HUB.props"
            :key="prop.name"
            :src="prop.src"
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            class="hub-prop"
            :class="`hub-prop-${index + 1}`"
          >

          <nav
            v-for="group in groups"
            :key="group.id"
            class="relative mt-12 first:mt-0"
            :aria-labelledby="`features-${group.id}`"
          >
            <h2
              :id="`features-${group.id}`"
              class="page-title"
            >
              {{ group.title }}
            </h2>
            <ul class="mt-6 flex flex-col gap-8">
              <li
                v-for="entry in group.pages"
                :key="entry.id"
                v-reveal="{ from: 'below' }"
              >
                <RouterLink
                  data-track="features.hub.card"
                  :data-track-detail="entry.id"
                  :to="entry.to"
                  class="feature-card card"
                  :class="[`tone-${entry.head.variant}`, { 'is-flipped': entry.flipped, parchment: !entry.dark }]"
                >
                  <span class="feature-card-art">
                    <img
                      :src="entry.head.art ? seasonal(entry.head.art, entry.head.image) : entry.head.image"
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      decoding="async"
                    >
                  </span>
                  <span class="feature-card-body">
                    <span class="flex items-center gap-3">
                      <span
                        class="flex size-11 shrink-0 items-center justify-center rounded-full"
                        :class="entry.dark ? 'bg-gold-light text-navy-950' : 'bg-navy-950 text-gold-light'"
                      >
                        <Icon
                          :name="entry.icon"
                          :size="24"
                        />
                      </span>
                      <span
                        class="font-heading text-[1.5rem] font-bold"
                        :class="entry.dark ? 'text-parchment-card' : 'text-heading'"
                      >{{ entry.name }}</span>
                    </span>
                    <span :class="entry.dark ? 'text-parchment/85' : 'text-ink-2'">{{ entry.card }}</span>
                    <span
                      class="flex flex-col gap-1.5"
                      role="list"
                    >
                      <span
                        v-for="point in entry.points"
                        :key="point"
                        role="listitem"
                        class="flex items-start gap-2"
                        :class="entry.dark ? 'text-parchment' : 'text-ink'"
                      >
                        <Icon
                          name="ui-check"
                          :size="16"
                          class="mt-1 shrink-0"
                          :class="entry.dark ? 'text-gold-light' : 'text-brand'"
                        />
                        {{ point }}
                      </span>
                    </span>
                    <span
                      class="mt-1 inline-flex items-center gap-1 font-semibold"
                      :class="entry.dark ? 'text-gold-light' : 'text-brand'"
                    >
                      {{ t("landing.featurePages.more") }}
                      <Icon
                        name="aktion-weiter"
                        :size="16"
                      />
                    </span>
                  </span>
                </RouterLink>
              </li>
            </ul>
          </nav>

          <section
            class="relative mt-16"
            aria-labelledby="features-also"
          >
            <h2
              id="features-also"
              class="section-title"
            >
              {{ hubText("alsoTitle") }}
            </h2>
            <p class="mt-2 max-w-170 text-ink-2">
              {{ hubText("alsoHint") }}
            </p>
            <ul class="mt-5 flex flex-wrap gap-2">
              <li
                v-for="item in FEATURES_ALSO"
                :key="item.id"
                class="inline-flex items-center gap-2 rounded-full border border-gold bg-parchment-card px-4 py-2"
              >
                <Icon
                  :name="item.icon"
                  :size="20"
                  class="shrink-0 text-brand"
                />
                {{ hubText(`also.${item.id}`) }}
              </li>
            </ul>
          </section>

          <div class="relative mt-16 flex max-w-240 flex-col gap-8">
            <GuideClosing
              id="hub"
              area="features"
              :faq="[]"
              :faq-title="t('landing.featurePages.faq')"
              :bridge-title="t('landing.featurePages.bridgeTitle')"
              :bridge="hubText('bridge')"
              :related="[]"
            />
          </div>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.feature-card {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--card-colour);
  transition:
    border-color var(--motion-duration-fast) var(--motion-ease-standard),
    transform var(--motion-duration-fast) var(--motion-ease-standard);
}
.tone-night {
  --card-colour: var(--color-navy-950);
}
.tone-candle {
  --card-colour: var(--color-candle-950);
}
.tone-parchment,
.tone-morning {
  --card-colour: var(--color-parchment);
}
.feature-card:hover,
.feature-card:focus-visible {
  border-color: var(--color-gold);
  transform: translateY(-3px);
}
:root[data-reduced-motion] .feature-card:hover,
:root[data-reduced-motion] .feature-card:focus-visible {
  transform: none;
}
.feature-card-art {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
}
.feature-card-art img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 85% center;
  transition: scale var(--motion-duration-slow) var(--motion-ease-standard);
}
.tone-parchment .feature-card-art img {
  mix-blend-mode: multiply;
}
.is-flipped .feature-card-art img {
  transform: scaleX(-1);
}
.feature-card:hover .feature-card-art img {
  scale: 1.04;
}
:root[data-reduced-motion] .feature-card:hover .feature-card-art img {
  scale: none;
}
.feature-card-art::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(to bottom, transparent 55%, var(--card-colour));
}
.feature-card-body {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  padding: 0.5rem 1.5rem 1.5rem;
}

/* From md the picture fills the card and the text stands on its empty side. */
@media (min-width: 768px) {
  .feature-card {
    min-height: 24rem;
    justify-content: center;
  }
  .feature-card-art {
    position: absolute;
    inset: 0;
    aspect-ratio: auto;
  }
  .feature-card-art img {
    object-position: right center;
  }
  .feature-card-art::after {
    background: linear-gradient(to right, var(--card-colour) 30%, transparent 62%);
  }
  .is-flipped .feature-card-art::after {
    background: linear-gradient(to left, var(--card-colour) 30%, transparent 62%);
  }
  .feature-card-body {
    width: min(50%, 32rem);
    padding: 2.5rem;
  }
  .is-flipped .feature-card-body {
    margin-left: auto;
  }
}

/* One prop of each page, scattered at the column's edges; only where there is room. */
.hub-prop {
  position: absolute;
  display: none;
  height: 8rem;
  width: auto;
  max-width: none;
  pointer-events: none;
  filter: drop-shadow(0 10px 14px color-mix(in srgb, var(--color-navy-950) 30%, transparent));
}
@media (min-width: 1280px) {
  .hub-prop {
    display: block;
  }
}
.hub-prop-1 {
  top: 1rem;
  right: -5rem;
  transform: rotate(10deg);
}
.hub-prop-2 {
  top: 32rem;
  left: -6rem;
  transform: rotate(-12deg);
}
.hub-prop-3 {
  top: 58rem;
  right: -6rem;
  transform: rotate(-8deg);
}
.hub-prop-4 {
  bottom: 12rem;
  left: -5rem;
  transform: rotate(6deg);
}
</style>
