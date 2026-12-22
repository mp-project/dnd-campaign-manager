<script setup lang="ts">
/**
 * The end of a public content page (tool, template, guide, feature): its questions, the way into
 * Questaria (demo, pre-registration and, where one fits, the feature page) and the related pages,
 * each list under its own heading. Tracking marks read `<area>.bridge.*` and `<area>.related`.
 */
import type { RouteLocationRaw } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import { demoUrl } from "@/core/demo";
import { useAppI18n } from "@/core/i18n";
import { useLocalizedPage } from "@/core/i18n/localizedRoutes";

import type { GuideContent, GuideLinks } from "../guidePages";
import GuideLinkCard from "./GuideLinkCard.vue";

defineProps<{
  /** First part of the tracking marks. */
  area: string;
  /** The page's id, the marks' detail. */
  id: string;
  faq: GuideContent["faq"];
  faqTitle: string;
  bridgeTitle: string;
  bridge: string;
  related: readonly GuideLinks[];
  /** The feature page this page leads on to. */
  feature?: { to: RouteLocationRaw; label: string };
}>();

const { t } = useAppI18n();
const waitlist = useLocalizedPage("auth-waitlist");
const demo = demoUrl();
</script>

<template>
  <article
    v-if="faq.length"
    id="faq"
    class="card scroll-mt-24 px-5 py-5 md:px-7 md:py-6"
  >
    <h2 class="section-title">
      {{ faqTitle }}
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

  <article class="card px-5 py-5 md:px-7 md:py-6">
    <h2 class="section-title">
      {{ bridgeTitle }}
    </h2>
    <p class="mt-3 text-ink-2">
      {{ bridge }}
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
      <BaseButton
        v-if="feature"
        :data-track="`${area}.bridge.feature`"
        :data-track-detail="id"
        :to="feature.to"
        variant="ghost"
        icon-right="aktion-weiter"
      >
        {{ feature.label }}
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
        <GuideLinkCard
          :data-track="`${area}.related`"
          :data-track-detail="other.id"
          :link="other"
        />
      </li>
    </ul>
  </nav>
</template>
