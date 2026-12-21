<script setup lang="ts">
/**
 * The tools overview (`/werkzeuge`, `/en/tools`): a navy head and one card per tool on
 * parchment. Like every tool page it asks the API nothing and is prerendered.
 */
import { DEFAULT_LOCALE, type Locale } from "@dnd/i18n";
import { computed } from "vue";
import { useRoute } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import PublicHeader from "@/components/layout/PublicHeader.vue";
import SiteFooter from "@/components/layout/SiteFooter.vue";
import { useAppI18n } from "@/core/i18n";
import { localizedRouteName, useHomePath } from "@/core/i18n/localizedRoutes";
import { usePageMeta } from "@/core/seo/pageMeta";
import { pageAddress, PUBLIC_PAGES } from "@/core/seo/publicPages";
import { absoluteUrl } from "@/core/seo/site";

import { TOOLS, toolKey } from "../tools/catalog";

const { t } = useAppI18n();
const route = useRoute();
const homePath = useHomePath();
const language = computed<Locale>(() => (route.meta.locale as Locale | undefined) ?? DEFAULT_LOCALE);
const addressOf = (name: string) => absoluteUrl(pageAddress(PUBLIC_PAGES.find((page) => page.name === name)!, language.value));

const cards = computed(() => TOOLS.map((tool) => ({ ...tool, to: { name: localizedRouteName(tool.route, language.value) } })));

usePageMeta({
  title: () => t("guides.hub.meta.title"),
  description: () => t("guides.hub.meta.description"),
  structuredData: () => [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: t("common.publicNav.home"), item: addressOf("landing") },
        { "@type": "ListItem", position: 2, name: t("guides.breadcrumb"), item: addressOf("guides") },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: TOOLS.map((tool, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: t(toolKey(tool.id, "name")),
        url: addressOf(tool.route),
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
        aria-labelledby="tools-title"
      >
        <div class="hub-glow pointer-events-none absolute inset-0" />
        <div class="relative mx-auto max-w-400 px-4 pt-10 pb-16 md:px-10 md:pt-16 md:pb-24">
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
              <li
                class="flex items-center gap-1"
                aria-current="page"
              >
                <Icon
                  name="ui-chevron-right"
                  :size="16"
                  aria-hidden="true"
                />
                {{ t("guides.breadcrumb") }}
              </li>
            </ol>
          </nav>
          <div class="mt-4 max-w-170">
            <p class="eyebrow text-gold-light">
              {{ t("guides.hub.eyebrow") }}
            </p>
            <h1
              id="tools-title"
              class="mt-3 font-display text-[2.125rem] leading-tight font-bold text-parchment md:text-[3rem]"
            >
              {{ t("guides.hub.title") }}
            </h1>
            <p class="mt-5 text-[1.125rem] text-parchment/85">
              {{ t("guides.hub.lead") }}
            </p>
          </div>
        </div>
      </section>

      <section
        class="parchment on-parchment relative text-ink"
        :aria-label="t('guides.hub.title')"
      >
        <ul class="mx-auto grid max-w-300 gap-5 px-4 pt-12 pb-40 sm:grid-cols-2 md:px-10 md:pt-16 md:pb-56 lg:grid-cols-3">
          <li
            v-for="tool in cards"
            :key="tool.id"
          >
            <RouterLink
              data-track="tools.hub.card"
              :data-track-detail="tool.id"
              :to="tool.to"
              class="tool-card card flex h-full flex-col gap-3 px-5 py-5"
            >
              <span class="flex size-12 items-center justify-center rounded-full border border-gold bg-parchment text-brand shadow-soft">
                <Icon
                  :name="tool.icon"
                  :size="24"
                />
              </span>
              <h2 class="font-heading text-[1.25rem] font-bold text-heading">
                {{ t(toolKey(tool.id, "name")) }}
              </h2>
              <p class="flex-1 text-ink-2">
                {{ t(toolKey(tool.id, "card")) }}
              </p>
              <span class="inline-flex items-center gap-1 font-semibold text-brand">
                {{ t("guides.hub.open") }}
                <Icon
                  name="aktion-weiter"
                  :size="16"
                />
              </span>
            </RouterLink>
          </li>
        </ul>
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
.tool-card {
  transition:
    border-color var(--motion-duration-fast) var(--motion-ease-standard),
    transform var(--motion-duration-fast) var(--motion-ease-standard);
}
.tool-card:hover,
.tool-card:focus-visible {
  border-color: var(--color-gold);
  transform: translateY(-2px);
}
:root[data-reduced-motion] .tool-card:hover,
:root[data-reduced-motion] .tool-card:focus-visible {
  transform: none;
}
</style>
