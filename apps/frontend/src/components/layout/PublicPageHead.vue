<script setup lang="ts">
/**
 * The head of a public content page (features, tools, templates, guides): breadcrumb, eyebrow,
 * title, lead and actions (slot) on the calm left side of a painted picture. Four variants keep
 * the pages from all starting alike: `night` (navy, like the start page), `candle` (a warm room),
 * `morning` (a bright landscape) and `parchment` (a watercolour on the page's paper; the picture's
 * white is multiplied into it). From lg the picture fills the head and fades into its colour
 * behind the text; below, it stands under the text, cut to its right part. Light heads hang a
 * navy torn edge from the header bar, dark and bright ones end in a parchment edge, so the
 * parchment section that follows rises into them.
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import { type SeasonalArt, useSeasonalArt } from "@/core/seasonal/art";
import SeasonalDecor from "@/core/seasonal/SeasonalDecor.vue";

import TornEdge from "./TornEdge.vue";

export type HeadVariant = "night" | "candle" | "morning" | "parchment";
/**
 * A head's look: its variant, its picture, the name of the picture's seasonal version, if any, and
 * whether the picture shows a room (`indoor`), where no snow falls.
 */
export type HeadPicture = { variant: HeadVariant; image: string; art?: SeasonalArt; indoor?: boolean };
/** One step of the breadcrumb; the last one is the page itself and has no `to`. */
type HeadCrumb = { label: string; to?: RouteLocationRaw; track?: string };

const props = defineProps<{
  variant: HeadVariant;
  image: string;
  /** The seasonal version of `image`, shown while a season runs. */
  art?: SeasonalArt;
  /** The picture shows a room: the season's snow doesn't fall over it. */
  indoor?: boolean;
  crumbs: readonly HeadCrumb[];
  eyebrow: string;
  title: string;
  lead: string;
  /** Element id of the title, for the section's `aria-labelledby`. */
  titleId: string;
}>();
defineSlots<{ actions?(): unknown }>();

const { t } = useAppI18n();
const dark = props.variant === "night" || props.variant === "candle";
const seasonal = useSeasonalArt();
const picture = computed(() => (props.art ? seasonal(props.art, props.image) : props.image));
const TONE = {
  night: "bg-navy-950",
  candle: "bg-candle-950",
  morning: "bg-dawn",
  parchment: "parchment",
} as const satisfies Record<HeadVariant, string>;
</script>

<template>
  <section
    class="page-head relative overflow-x-clip"
    :class="[TONE[variant], `is-${variant}`, dark ? 'text-parchment' : 'text-ink']"
    :aria-labelledby="titleId"
  >
    <div
      v-if="!dark"
      class="absolute inset-x-0 top-0 h-0"
    >
      <TornEdge
        tone="navy"
        at="below"
      />
    </div>
    <img
      :src="picture"
      alt=""
      aria-hidden="true"
      decoding="async"
      fetchpriority="high"
      class="page-head-art pointer-events-none absolute inset-0 hidden size-full object-cover lg:block"
    >
    <div class="page-head-shade pointer-events-none absolute inset-0 hidden lg:block" />
    <SeasonalDecor
      v-if="!indoor"
      :spot="dark ? 'hero' : 'heroLight'"
    />
    <div
      class="relative mx-auto max-w-400 px-4 pt-10 md:px-10 md:pt-14 lg:pb-40"
      :class="!dark && 'pt-16 md:pt-20'"
    >
      <nav :aria-label="t('common.shell.breadcrumb')">
        <ol
          class="flex flex-wrap items-center gap-1 text-[0.875rem]"
          :class="dark ? 'text-parchment/70' : 'text-ink-2'"
        >
          <li
            v-for="(crumb, index) in crumbs"
            :key="crumb.label"
            class="flex items-center gap-1"
            :aria-current="crumb.to ? undefined : 'page'"
          >
            <Icon
              v-if="index > 0"
              name="ui-chevron-right"
              :size="16"
              aria-hidden="true"
            />
            <RouterLink
              v-if="crumb.to"
              :data-track="crumb.track"
              :to="crumb.to"
              class="inline-flex min-h-11 items-center hover:underline"
            >
              {{ crumb.label }}
            </RouterLink>
            <template v-else>
              {{ crumb.label }}
            </template>
          </li>
        </ol>
      </nav>
      <div class="mt-4 max-w-170 lg:max-w-[min(42.5rem,48%)]">
        <p
          class="eyebrow"
          :class="dark ? 'text-gold-light' : 'text-brand'"
        >
          {{ eyebrow }}
        </p>
        <h1
          :id="titleId"
          class="mt-3 font-display text-[2.125rem] leading-tight font-bold md:text-[3rem]"
          :class="dark ? 'text-parchment' : 'text-heading'"
        >
          {{ title }}
        </h1>
        <p
          class="mt-5 text-[1.125rem]"
          :class="dark ? 'text-parchment/85' : 'text-ink-2'"
        >
          {{ lead }}
        </p>
        <div
          v-if="$slots.actions"
          class="mt-8 flex flex-wrap gap-3"
        >
          <slot name="actions" />
        </div>
      </div>
    </div>
    <div class="page-head-picture relative mt-8 overflow-hidden lg:hidden">
      <img
        :src="picture"
        alt=""
        aria-hidden="true"
        decoding="async"
        class="page-head-picture-art block h-auto max-w-none"
      >
    </div>
    <div
      v-if="variant !== 'parchment'"
      class="absolute inset-x-0 bottom-0 h-0"
    >
      <TornEdge
        tone="parchment"
        at="above"
        flip
      />
    </div>
  </section>
</template>

<style scoped>
.page-head {
  --head-colour: var(--color-navy-950);
}
.is-candle {
  --head-colour: var(--color-candle-950);
}
.is-morning {
  --head-colour: var(--color-dawn);
}
.is-parchment {
  --head-colour: var(--color-parchment);
}

/* The picture's quiet left half carries the text; the shade makes sure it stays quiet on wide screens. */
.page-head-art {
  object-position: right center;
}
.page-head-shade {
  background: linear-gradient(
    to right,
    var(--head-colour) 0%,
    color-mix(in srgb, var(--head-colour) 85%, transparent) 30%,
    transparent 58%
  );
}
@media (min-width: 1024px) {
  .page-head {
    min-height: min(38rem, 56.25vw);
  }
}

/* Phones and tablets: the picture's right part, below the text, fading in from the head's colour. */
.page-head-picture-art {
  width: 165%;
  transform: translateX(-39%);
  mask-image: linear-gradient(to bottom, transparent, black 30%);
}

.is-parchment .page-head-art,
.is-parchment .page-head-picture-art {
  mix-blend-mode: multiply;
}
</style>
