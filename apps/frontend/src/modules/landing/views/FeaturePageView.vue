<script setup lang="ts">
/**
 * One feature page (`/funktionen/<feature>`, `/en/features/<feature>`): the page's head in its
 * variant, three sections with a screenshot of the app or a moving stage of the start page, what
 * the players see on a navy band, then questions, the way into the demo and the tools, templates
 * and guides that fit. Like every public page it asks the API nothing and is prerendered.
 */
import { DEFAULT_LOCALE, type Locale } from "@dnd/i18n";
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import PublicHeader from "@/components/layout/PublicHeader.vue";
import PublicPageHead from "@/components/layout/PublicPageHead.vue";
import SiteFooter from "@/components/layout/SiteFooter.vue";
import TornEdge from "@/components/layout/TornEdge.vue";
import { demoUrl } from "@/core/demo";
import { useSignUpLink } from "@/core/auth/signUpLink";
import { useAppI18n } from "@/core/i18n";
import { useHomePath, useLocalizedPage } from "@/core/i18n/localizedRoutes";
import { vReveal } from "@/core/motion/reveal";
import { usePageMeta } from "@/core/seo/pageMeta";
import { pageAddress, PUBLIC_PAGES } from "@/core/seo/publicPages";
import { absoluteUrl } from "@/core/seo/site";
import GuideClosing from "@/modules/guides/components/GuideClosing.vue";
import { type FeatureId, type GuideLinks, useGuideLinks } from "@/modules/guides/guidePages";

import FeatureRow, { type FeatureRowData } from "../components/FeatureRow.vue";
import LazyShowcase from "../components/LazyShowcase.vue";
import ScreenFrame from "../components/ScreenFrame.vue";
import RowDivider from "../components/RowDivider.vue";
import ScreenSlider from "../components/ScreenSlider.vue";
import { FEATURE_PAGES, featureKey } from "../featurePages";
import type { Screen } from "../screens";
import { SHOWCASES } from "../showcases";

const props = defineProps<{ feature: FeatureId }>();

const { t, locale } = useAppI18n();
const route = useRoute();
const homePath = useHomePath();
const hub = useLocalizedPage("landing-features");
const signUp = useSignUpLink();
const demo = demoUrl();
const { articleLinks, templateLinks, toolLinks } = useGuideLinks();
const language = computed<Locale>(() => (route.meta.locale as Locale | undefined) ?? DEFAULT_LOCALE);
const page = computed(() => FEATURE_PAGES.find((entry) => entry.id === props.feature)!);
const text = (rest: string) => t(featureKey(props.feature, rest));

/** Rows alternate their picture's side; a moving stage runs across the page as a band. */
const rows = computed(() => {
  let side = 0;
  return page.value.sections.map((section) => {
    const key = (rest: string) => featureKey(props.feature, `sections.${section.id}.${rest}`);
    const wide = section.showcase === "storylineTour" || section.showcase === "characterSheet";
    const layout: FeatureRowData["layout"] = wide ? "wide" : side++ % 2 === 0 ? "left" : "right";
    const row: FeatureRowData = {
      id: `${props.feature}-${section.id}`,
      icon: section.icon,
      title: key("title"),
      text: key("text"),
      points: [key("point1"), key("point2"), key("point3")],
      layout,
      ...(section.showcase === "storylineTour" ? { band: "navy" as const, landscape: "etchedHills" as const } : {}),
      ...(section.showcase === "characterSheet" ? { band: "parchment" as const } : {}),
    };
    const screen: Screen | undefined = section.screen
      ? { src: section.screen.src, alt: key("alt"), demoPath: section.screen.demoPath }
      : undefined;
    const slides = section.slides?.map((slide) => ({
      id: slide.id,
      caption: key(`slides.${slide.id}.caption`),
      screen: { src: slide.src, alt: key(`slides.${slide.id}.alt`), demoPath: slide.demoPath } satisfies Screen,
    }));
    return { section, row, screen, slides };
  });
});

const crumbs = computed(() => [
  { label: t("common.publicNav.home"), to: homePath.value, track: "features.breadcrumb.home" },
  { label: t("landing.featurePages.crumb"), to: hub.value, track: "features.breadcrumb.hub" },
  { label: text("name") },
]);

const faq = computed(() =>
  Array.from({ length: page.value.questions }, (_, index) => ({ question: text(`faq.q${index + 1}`), answer: text(`faq.a${index + 1}`) })),
);

const related = computed<GuideLinks[]>(() =>
  [
    { title: t("landing.featurePages.articles"), links: articleLinks(page.value.related.articles) },
    { title: t("landing.featurePages.templates"), links: templateLinks(page.value.related.templates) },
    { title: t("landing.featurePages.tools"), links: toolLinks(page.value.related.tools) },
  ].filter((list) => list.links.length > 0),
);

const addressOf = (name: string) => absoluteUrl(pageAddress(PUBLIC_PAGES.find((entry) => entry.name === name)!, language.value));

usePageMeta({
  title: () => text("meta.title"),
  description: () => text("meta.description"),
  structuredData: () => {
    const url = addressOf(page.value.route);
    return [
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        url,
        name: text("title"),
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
          { "@type": "ListItem", position: 2, name: t("landing.featurePages.crumb"), item: addressOf("landing-features") },
          { "@type": "ListItem", position: 3, name: text("name"), item: url },
        ],
      },
    ];
  },
});
</script>

<template>
  <div class="flex min-h-dvh flex-col overflow-x-clip bg-navy-950 text-parchment">
    <PublicHeader />

    <main class="flex-1">
      <PublicPageHead
        :variant="page.head.variant"
        :image="page.head.image"
        :art="page.head.art"
        :indoor="page.head.indoor"
        :crumbs="crumbs"
        :eyebrow="text('eyebrow')"
        :title="text('title')"
        :lead="text('lead')"
        title-id="feature-title"
      >
        <template #actions>
          <BaseButton
            v-if="demo"
            data-track="features.head.demo"
            :data-track-detail="feature"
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
            data-track="features.head.signUp"
            :data-track-detail="feature"
            :to="signUp.to"
            :variant="demo ? (page.head.variant === 'night' || page.head.variant === 'candle' ? 'outline-gold' : 'secondary') : 'primary'"
          >
            {{ signUp.label }}
          </BaseButton>
        </template>
      </PublicPageHead>

      <section
        class="parchment on-parchment relative pt-6 pb-20 text-ink md:pt-10 md:pb-28"
        :aria-label="text('name')"
      >
        <template
          v-for="{ section, row, screen, slides } in rows"
          :key="row.id"
        >
          <FeatureRow
            :feature="row"
            heading="h2"
          >
            <LazyShowcase
              v-if="section.showcase"
              :load="SHOWCASES[section.showcase].load"
              :height="SHOWCASES[section.showcase].height"
            />
            <ScreenSlider
              v-else-if="slides"
              :slides="slides"
              :label="t(row.title)"
            />
            <ScreenFrame
              v-else-if="screen"
              :screen="screen"
            />
            <template
              v-if="section.prop"
              #decor
            >
              <img
                :src="section.prop.src"
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                class="prop"
                :class="[`prop-${section.prop.name}`, `prop-${row.layout}`]"
              >
            </template>
          </FeatureRow>
          <RowDivider v-if="slides" />
        </template>
      </section>

      <section
        class="relative z-10 bg-navy-950 text-parchment"
        aria-labelledby="feature-players"
      >
        <TornEdge
          tone="navy"
          at="above"
        />
        <div class="players-glow pointer-events-none absolute inset-0" />
        <div class="relative mx-auto max-w-200 px-4 pt-36 pb-24 md:px-10 md:pt-44 md:pb-28">
          <article
            v-reveal="{ from: 'zoom' }"
            class="players-card card relative px-6 pt-8 pb-7 text-ink shadow-soft md:px-10"
          >
            <img
              v-if="page.companion.kind === 'figure'"
              :src="page.companion.figure.src"
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              class="players-figure pointer-events-none absolute max-w-none"
              :style="{ '--lean': page.companion.figure.lean }"
            >
            <img
              v-else
              :src="page.companion.src"
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              class="players-prop pointer-events-none absolute max-w-none"
              :class="{ 'is-standing': page.companion.stands }"
            >
            <span class="flex size-14 items-center justify-center rounded-full border border-gold bg-parchment text-brand">
              <Icon
                name="ui-users"
                :size="32"
              />
            </span>
            <h2
              id="feature-players"
              class="section-title mt-4 text-[1.5rem]"
            >
              {{ t("landing.featurePages.playersTitle") }}
            </h2>
            <p class="mt-3 max-w-150 text-[1.0625rem] text-ink-2">
              {{ text("players") }}
            </p>
          </article>
        </div>
        <TornEdge
          tone="navy"
          at="below"
          flip
        />
      </section>

      <section
        class="parchment on-parchment relative text-ink"
        :aria-label="t('landing.featurePages.faq')"
      >
        <div class="mx-auto flex max-w-240 flex-col gap-8 px-4 pt-28 pb-40 md:px-10 md:pt-36 md:pb-56">
          <GuideClosing
            :id="feature"
            area="features"
            :faq="faq"
            :faq-title="t('landing.featurePages.faq')"
            :bridge-title="t('landing.featurePages.bridgeTitle')"
            :bridge="text('bridge')"
            :related="related"
          />
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.players-glow {
  background: radial-gradient(ellipse at 50% 40%, color-mix(in srgb, var(--color-gold) 16%, transparent), transparent 60%);
}

/* The card is the container its figure is measured against (`cqw` for the height above it). */
.players-card {
  container-type: inline-size;
}
/* The card's top edge runs along the figure's cut, so the forearms rest on it and the hands hang over. */
.players-figure {
  --figure-width: 40cqw;
  right: 4%;
  top: calc(var(--figure-width) * var(--lean) * -1);
  width: var(--figure-width);
  height: auto;
}
.players-prop {
  right: 1.5rem;
  top: -6rem;
  height: 8.5rem;
  width: auto;
  transform: rotate(8deg);
  filter: drop-shadow(0 10px 14px color-mix(in srgb, var(--color-navy-950) 40%, transparent));
}
/* A creature on its base stands upright on the card's top edge. */
.players-prop.is-standing {
  top: -9.25rem;
  height: 9.75rem;
  transform: none;
}
@media (min-width: 768px) {
  .players-prop.is-standing {
    top: -11.25rem;
    height: 11.75rem;
  }
}
@media (min-width: 768px) {
  .players-figure {
    --figure-width: 34cqw;
  }
}

/* Props from the adventurer's pack beside the rows' text; only where there is room. */
.prop {
  position: absolute;
  display: none;
  height: 8.5rem;
  width: auto;
  max-width: none;
  pointer-events: none;
  filter: drop-shadow(0 10px 14px color-mix(in srgb, var(--color-navy-950) 30%, transparent));
}
@media (min-width: 1024px) {
  .prop {
    display: block;
  }
}
.prop-left {
  right: 2rem;
  bottom: -4.5rem;
  transform: rotate(-8deg);
}
.prop-right {
  left: 2rem;
  bottom: -4.5rem;
  transform: rotate(8deg);
}
.prop-wide {
  top: -6.5rem;
  right: 2.5rem;
  transform: rotate(-10deg);
}
.prop-hourglass,
.prop-keys {
  height: 7.5rem;
}
</style>
