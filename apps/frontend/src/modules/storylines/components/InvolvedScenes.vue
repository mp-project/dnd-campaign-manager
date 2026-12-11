<script setup lang="ts">
/**
 * The scenes a place, person or encounter appears in, as a section of that content's view (dialog,
 * peeks, pinned windows): each scene opening its own view, with its storyline and what the content
 * has to do with it (the scene's place, or the steps naming it). Only for those who read storylines
 * (game master and editors); nothing is shown while there is none.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

import type { StorylineSectionListItem } from "../api";
import { sectionLookOf } from "../model";
import { involvedSectionsQuery } from "../queries";

const props = defineProps<{ campaignId: string; assetId: string }>();

// i18n-dynamic: storylines.kinds.*, storylines.endKinds.*
const { t } = useAppI18n();
const headingId = useId();
const opener = useContentOpener();
const { can } = useCan();

const sections = useQuery(
  computed(() => ({ ...involvedSectionsQuery(props.campaignId, props.assetId), enabled: can("storylines.read") })),
);

/** What the content has to do with a scene (the list only holds scenes naming it). */
function partsOf(section: StorylineSectionListItem): string[] {
  const parts: string[] = [];
  if (section.locationAssetId === props.assetId) parts.push(t("storylines.involved.parts.location"));
  for (const step of section.steps) {
    if ([step.locationAssetId, step.npcAssetId, step.encounterAssetId].includes(props.assetId)) {
      parts.push(t("storylines.involved.parts.step", { title: step.title }));
    }
  }
  return parts;
}

const rows = computed(() =>
  [...(sections.data.value ?? [])]
    .filter((section) => section.status !== "ARCHIVED")
    .sort((left, right) => left.storylineName.localeCompare(right.storylineName) || left.name.localeCompare(right.name))
    .map((section) => ({ section, parts: partsOf(section) })),
);

const kindLabel = (section: StorylineSectionListItem) =>
  section.kind === "END" && section.endKind ? t(`storylines.endKinds.${section.endKind}`) : t(`storylines.kinds.${section.kind}`);
const openerOf = (assetId: string) => {
  const asset = { id: assetId, assetType: "STORYLINE_SECTION" };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};
</script>

<template>
  <section
    v-if="rows.length"
    class="grid gap-2"
    :aria-labelledby="headingId"
  >
    <h3
      :id="headingId"
      class="involved-heading"
    >
      {{ t("storylines.involved.title") }}
    </h3>
    <ul class="grid gap-2">
      <li
        v-for="{ section, parts } in rows"
        :key="section.id"
        class="card-sunk flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2"
      >
        <span class="min-w-0">
          <ReferenceName
            :name="section.name"
            :open="openerOf(section.assetId)"
          />
          <span class="block text-[0.875rem] text-ink-2">
            {{ [t("storylines.involved.inStoryline", { name: section.storylineName }), ...parts].join(" · ") }}
          </span>
        </span>
        <Badge
          :tone="sectionLookOf(section).tone"
          :icon="sectionLookOf(section).icon"
        >
          {{ kindLabel(section) }}
        </Badge>
      </li>
    </ul>
  </section>
</template>

<style scoped>
/* Like the section heads of the content dialogs it sits in. */
.involved-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
