<script setup lang="ts">
/**
 * The head of a package's page: a tile per kind of content it holds with three fanned pictures
 * (content without a picture shows its kind's sign on a card, so no tile is empty). A tile with
 * pictures opens over the others as a slider of them; a tile without only becomes the chosen one
 * (a second click lets it go). `v-model` is the chosen kind (null: every kind), whose content the
 * dialog lists below.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import MotionPresence from "@/core/motion/MotionPresence.vue";

import type { PackageKind, PackagePart, PackagePicture } from "../api";
import { contentFileIcon } from "../model";
import { usePartLabel } from "../parts";
import PackageGallery from "./PackageGallery.vue";

const open = defineModel<string | null>({ default: null });
const props = defineProps<{ parts: readonly PackagePart[]; pictures: readonly PackagePicture[]; kind: PackageKind }>();

const { t } = useAppI18n();
const partLabel = usePartLabel();

const picturesOf = (file: string) => props.pictures.filter((picture) => picture.file === file);
/** The chosen kind when it has pictures to show over the tiles. */
const openPart = computed(() => props.parts.find((part) => part.file === open.value && picturesOf(part.file).length > 0));

function choose(file: string): void {
  open.value = open.value === file && picturesOf(file).length === 0 ? null : file;
}

/** Three cards per tile: the first pictures, filled up with the kind's sign. */
function fanOf(part: PackagePart): { key: string; url: string | null }[] {
  const shown = Math.min(3, Math.max(part.count, 1));
  const urls = picturesOf(part.file).slice(0, shown).map((picture) => picture.url);
  return Array.from({ length: shown }, (_, index) => ({ key: `${part.file}-${index}`, url: urls[index] ?? null }));
}
</script>

<template>
  <div
    class="categories"
    :class="openPart && 'is-open'"
  >
    <ul
      class="categories-grid"
      :aria-hidden="!!openPart"
    >
      <li
        v-for="part in parts"
        :key="part.file"
        class="flex"
      >
        <button
          type="button"
          class="tile"
          :class="open === part.file && 'is-chosen'"
          :tabindex="openPart ? -1 : 0"
          :aria-pressed="picturesOf(part.file).length ? undefined : open === part.file"
          :aria-label="t('marketplace.categories.open', { name: partLabel(part.file, part.count) })"
          data-track="marketplace.categories.open"
          :data-track-detail="part.file"
          @click="choose(part.file)"
        >
          <span
            class="fan"
            aria-hidden="true"
          >
            <span
              v-for="(card, index) in fanOf(part)"
              :key="card.key"
              class="fan-card"
              :style="{ '--i': index - (fanOf(part).length - 1) / 2 }"
            >
              <img
                v-if="card.url"
                :src="card.url"
                alt=""
                loading="lazy"
              >
              <Icon
                v-else
                :name="contentFileIcon(part.file)"
                :size="24"
              />
            </span>
          </span>
          <span class="tile-title"><Icon
            :name="contentFileIcon(part.file)"
            :size="16"
            class="shrink-0 text-brand"
          /><span class="line-clamp-2">{{ partLabel(part.file, part.count) }}</span></span>
        </button>
      </li>
    </ul>

    <MotionPresence effect="popover">
      <section
        v-if="openPart"
        class="tile-open"
        :aria-label="partLabel(openPart.file, openPart.count)"
      >
        <header class="flex items-center gap-2 px-3 py-2">
          <Icon
            :name="contentFileIcon(openPart.file)"
            :size="20"
            class="text-gold-light"
          />
          <span class="min-w-0 flex-1 truncate font-heading font-bold">{{ partLabel(openPart.file, openPart.count) }}</span>
          <button
            type="button"
            class="tile-close"
            data-track="marketplace.categories.close"
            @click="open = null"
          >
            <Icon
              name="ui-grid"
              :size="16"
            />{{ t("marketplace.categories.all") }}
          </button>
        </header>
        <PackageGallery
          class="flex-1"
          :pictures="picturesOf(openPart.file)"
          :kind="kind"
          :icon="contentFileIcon(openPart.file)"
          :label="partLabel(openPart.file, openPart.count)"
        />
      </section>
    </MotionPresence>
  </div>
</template>

<style scoped>
.categories { position: relative; }
.categories.is-open { min-height: 20rem; }
.categories.is-open .categories-grid { visibility: hidden; }

.categories-grid {
  display: grid;
  grid-auto-rows: 1fr;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.625rem;
}

.tile {
  display: flex;
  height: 100%;
  min-height: 10.5rem;
  width: 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0.75rem;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-card);
  background: var(--color-parchment-card);
  cursor: pointer;
  text-align: center;
  transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
}

.tile:hover,
.tile:focus-visible { border-color: var(--color-gold); transform: translateY(-2px); box-shadow: var(--shadow-soft); }

.tile:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }

.tile.is-chosen { border-color: var(--color-gold); background: var(--color-parchment-sunk); box-shadow: inset 0 0 0 1px var(--color-gold); }

.fan { position: relative; display: block; height: 5.75rem; width: 100%; flex-shrink: 0; }

.fan-card {
  position: absolute;
  bottom: 0;
  left: 50%;
  display: flex;
  height: 5.125rem;
  width: 3.625rem;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 2px solid var(--color-parchment-card);
  border-radius: 4px;
  background: radial-gradient(circle at 50% 40%, var(--color-navy-800), var(--color-navy-950) 80%);
  box-shadow: var(--shadow-soft);
  color: var(--color-gold-light);
  transform: translateX(calc(-50% + var(--i) * 22px)) rotate(calc(var(--i) * 9deg));
  transform-origin: 50% 110%;
  transition: transform 0.2s ease;
}

.fan-card img { height: 100%; width: 100%; object-fit: cover; object-position: 50% 20%; }

.tile:hover .fan-card,
.tile:focus-visible .fan-card { transform: translateX(calc(-50% + var(--i) * 32px)) rotate(calc(var(--i) * 14deg)); }

.tile-title {
  display: flex;
  min-height: 2.5em;
  margin-top: 0.5rem;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  color: var(--color-heading);
  font-family: var(--font-heading);
  font-size: 0.9375rem;
  font-weight: 700;
  line-height: 1.25;
}

.tile-open {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--color-gold);
  border-radius: var(--radius-card);
  background: var(--color-navy-950);
  box-shadow: var(--shadow-drawer);
  color: var(--color-parchment);
}

.tile-open :deep(.gallery) { min-height: 0; flex: 1; border: 0; border-radius: 0; }
.tile-open :deep(.gallery-track) { height: 100%; }
.tile-open :deep(.gallery-picture) { height: 100%; }
.tile-open :deep(.gallery-single) { height: 100%; flex: 1; border-radius: 0; }

.tile-close {
  display: inline-flex;
  min-height: 2.25rem;
  align-items: center;
  gap: 0.375rem;
  padding: 0 0.625rem;
  border: 1px solid var(--color-gold);
  border-radius: 999px;
  color: var(--color-gold-light);
  cursor: pointer;
  font-size: 0.84375rem;
}

.tile-close:hover { background: var(--color-navy-800); }

@media (min-width: 560px) {
  .categories-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

:root[data-reduced-motion] .tile,
:root[data-reduced-motion] .fan-card { transition: none; }
</style>
