<script setup lang="ts">
/**
 * Pictures of what a package holds as a slider: swiping or the arrows turn the page, the diamonds
 * (a counter from nine pictures on) jump; each picture names its content. Fewer than two pictures
 * show the one picture, else the crest of `icon`, so there is never an empty area.
 */
import { ref } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";

import type { PackageKind, PackagePicture } from "../api";
import PackageCover from "./PackageCover.vue";

const props = defineProps<{ pictures: readonly PackagePicture[]; kind: PackageKind; icon?: IconName | undefined; label: string }>();

const { t } = useAppI18n();
const track = ref<HTMLElement>();
const active = ref(0);

function go(index: number): void {
  const count = props.pictures.length;
  active.value = (index + count) % count;
  track.value?.children[active.value]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
}

function onScroll(): void {
  if (track.value) active.value = Math.round(track.value.scrollLeft / track.value.clientWidth);
}
</script>

<template>
  <PackageCover
    v-if="pictures.length < 2"
    class="gallery-single"
    :cover="pictures[0]"
    :kind="kind"
    :icon="icon"
    :icon-size="56"
    :alt="pictures[0]?.name ?? ''"
  />
  <div
    v-else
    class="gallery"
    role="group"
    :aria-label="label"
  >
    <div
      ref="track"
      class="gallery-track"
      @scroll.passive="onScroll"
    >
      <figure
        v-for="(picture, index) in pictures"
        :key="picture.url"
        class="gallery-picture"
        :aria-label="t('marketplace.gallery.picture', { index: index + 1, count: pictures.length })"
      >
        <img
          :src="picture.url"
          :alt="picture.name"
          loading="lazy"
        >
        <figcaption class="gallery-caption">
          {{ picture.name }}
        </figcaption>
      </figure>
    </div>
    <button
      type="button"
      class="gallery-arrow left-1"
      :aria-label="t('marketplace.gallery.previous')"
      data-track="marketplace.gallery.previous"
      @click="go(active - 1)"
    >
      <Icon
        name="ui-chevron-left"
        :size="20"
      />
    </button>
    <button
      type="button"
      class="gallery-arrow right-1"
      :aria-label="t('marketplace.gallery.next')"
      data-track="marketplace.gallery.next"
      @click="go(active + 1)"
    >
      <Icon
        name="ui-chevron-right"
        :size="20"
      />
    </button>
    <div
      v-if="pictures.length <= 8"
      class="gallery-dots"
    >
      <button
        v-for="(picture, index) in pictures"
        :key="picture.url"
        type="button"
        class="gallery-dot"
        :class="index === active && 'is-active'"
        :aria-label="t('marketplace.gallery.picture', { index: index + 1, count: pictures.length })"
        :aria-current="index === active || undefined"
        data-track="marketplace.gallery.dot"
        @click="go(index)"
      />
    </div>
    <span
      v-else
      class="gallery-counter num"
      aria-live="polite"
    >{{ active + 1 }} / {{ pictures.length }}</span>
  </div>
</template>

<style scoped>
.gallery-single { height: 11rem; width: 100%; }

.gallery {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--color-gold-soft);
  border-radius: var(--radius-control);
  background: var(--color-navy-950);
}

.gallery-track {
  display: flex;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}

.gallery-picture {
  position: relative;
  flex: 0 0 100%;
  height: 15rem;
  margin: 0;
  scroll-snap-align: start;
}

.gallery-picture img { height: 100%; width: 100%; object-fit: contain; }

.gallery-caption {
  position: absolute;
  bottom: 2.25rem;
  left: 50%;
  max-width: 80%;
  transform: translateX(-50%);
  padding: 0.25rem 0.75rem;
  border-radius: var(--radius-control);
  background: color-mix(in srgb, var(--color-navy-950) 72%, transparent);
  color: var(--color-parchment);
  font-family: var(--font-heading);
  font-weight: 700;
  line-height: 1.25;
  text-align: center;
}

.gallery-arrow {
  position: absolute;
  top: 50%;
  display: flex;
  height: 2.5rem;
  width: 2.5rem;
  align-items: center;
  justify-content: center;
  transform: translateY(-50%);
  border: 1px solid var(--color-gold);
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-navy-950) 70%, transparent);
  color: var(--color-gold-light);
  cursor: pointer;
  transition: background 0.15s ease;
}

.gallery-arrow:hover { background: var(--color-navy-950); }

.gallery-arrow:focus-visible,
.gallery-dot:focus-visible { outline: 2px solid var(--color-gold-light); outline-offset: 2px; }

.gallery-dots {
  position: absolute;
  bottom: 0.5rem;
  left: 50%;
  display: flex;
  gap: 0.375rem;
  transform: translateX(-50%);
  padding: 0.25rem 0.5rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-navy-950) 45%, transparent);
}

.gallery-dot {
  height: 0.5rem;
  width: 0.5rem;
  transform: rotate(45deg);
  background: var(--color-parchment);
  opacity: 0.6;
  cursor: pointer;
}

.gallery-dot.is-active { background: var(--color-gold-light); opacity: 1; }

.gallery-counter {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  padding: 0.125rem 0.625rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-navy-950) 70%, transparent);
  color: var(--color-parchment);
  font-size: 0.8125rem;
}

@media (min-width: 768px) {
  .gallery-picture { height: 18rem; }
  .gallery-single { height: 15rem; }
}

:root[data-reduced-motion] .gallery-arrow { transition: none; }
</style>
