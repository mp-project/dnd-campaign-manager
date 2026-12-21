<script setup lang="ts">
/**
 * One feature of the sheet: name, where it comes from, its kind, what is left of its resource and
 * its short text. A click unfolds the rules text in place, loaded only then.
 */
import { computed, ref, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import Skeleton from "@/components/base/Skeleton.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { featureQuery } from "@/modules/features/queries";

import type { SheetFeature } from "../sheetFeatures";

const props = defineProps<{ campaignId: string; row: SheetFeature; active?: boolean; name: string; sourceName: string }>();

const { t } = useAppI18n();
const SOURCE_ICONS: Record<SheetFeature["source"], IconName> = {
  CLASS: "nav-klassen",
  SUBCLASS: "orig-krone",
  SPECIES: "nav-spezies",
  BACKGROUND: "nav-hintergruende",
  FEAT: "nav-talente",
  ITEM: "nav-gegenstaende",
};
const textId = useId();
const open = ref(false);
const feature = computed(() => props.row.feature);
const detail = useCampaignQuery(
  () => (open.value && feature.value ? props.campaignId : null),
  (id) => featureQuery(id, feature.value?.id ?? ""),
);
const sections = computed(() => [...(detail.data.value?.sections ?? [])].sort((a, b) => a.displayOrder - b.displayOrder));
const hasText = computed(() => !!detail.data.value?.descriptionHtml || sections.value.length > 0);
const origin = computed(() =>
  [props.sourceName, props.row.level ? t("characters.choices.level", { level: props.row.level }) : null].filter(Boolean).join(" · "),
);
</script>

<template>
  <li
    class="card overflow-hidden motion-safe:transition-shadow"
    :class="[active && 'border-gold', feature && 'hover:shadow-soft']"
  >
    <component
      :is="feature ? 'button' : 'div'"
      :type="feature ? 'button' : undefined"
      class="flex w-full flex-wrap items-start gap-x-3 gap-y-1 px-3 py-3 text-left"
      :class="feature && 'cursor-pointer'"
      :aria-expanded="feature ? open : undefined"
      :aria-controls="feature && open ? textId : undefined"
      @click="feature && (open = !open)"
    >
      <span
        class="flex size-10 shrink-0 items-center justify-center rounded-control border border-gold"
        :class="active ? 'bg-primary text-gold-light' : 'bg-parchment-sunk text-brand'"
      >
        <Icon
          :name="SOURCE_ICONS[row.source]"
          :size="22"
        />
      </span>
      <span class="flex min-w-0 flex-1 flex-col">
        <span class="font-semibold">{{ name }}</span>
        <span class="meta">{{ origin }}</span>
      </span>
      <span class="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        <Badge
          v-for="resource in row.resources"
          :key="resource.id"
          tone="gold"
        >
          {{ t("characters.state.left", { left: resource.max - resource.spent, max: resource.max }) }}
        </Badge>
        <!-- i18n-dynamic: features.types.* -->
        <Badge
          v-if="feature"
          tone="sand"
        >
          {{ t(`features.types.${feature.featureType}`) }}
        </Badge>
        <Icon
          v-if="feature"
          name="ui-chevron-down"
          :size="18"
          class="text-ink-2 motion-safe:transition-transform"
          :class="open && 'rotate-180'"
        />
      </span>
      <span
        v-if="feature?.summary"
        class="basis-full text-ink-2"
      >{{ feature.summary }}</span>
    </component>
    <div
      v-if="open"
      :id="textId"
      class="flex flex-col gap-3 border-t border-line bg-parchment px-4 py-3"
    >
      <p
        v-if="detail.isError.value"
        class="text-danger"
      >
        {{ t(errorMessageKey(detail.error.value)) }}
      </p>
      <Skeleton
        v-else-if="!detail.data.value"
        shape="text"
        :lines="2"
      />
      <p
        v-else-if="!hasText"
        class="text-ink-2"
      >
        {{ t("features.dialog.noDescription") }}
      </p>
      <template v-else>
        <SafeHtml
          v-if="detail.data.value.descriptionHtml"
          :html="detail.data.value.descriptionHtml"
        />
        <section
          v-for="entry in sections"
          :key="entry.key"
        >
          <h4
            v-if="sections.length > 1 || detail.data.value.descriptionHtml"
            class="font-semibold"
          >
            {{ entry.title }}
          </h4>
          <SafeHtml :html="entry.contentHtml" />
        </section>
      </template>
    </div>
  </li>
</template>
