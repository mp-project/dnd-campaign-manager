<script setup lang="ts">
/**
 * Traits and actions of a stat block, grouped by kind in the stat block's order (traits, actions,
 * bonus actions, reactions, legendary and lair actions), each with its use limit, attack and text.
 * Used by the full stat block and by what players read of it.
 */
import { computed, useId } from "vue";

import SafeHtml from "@/components/content/SafeHtml.vue";
import { useAppI18n } from "@/core/i18n";

import { useStatBlockFormat } from "../format";
import { type StatBlockTrait, TRAIT_KINDS } from "../model";

const props = defineProps<{
  traits: readonly (Omit<StatBlockTrait, "descriptionHtml"> & { descriptionHtml?: string })[];
  /** Legendary actions per round, said before them. */
  legendaryActions?: number | null;
  /** Leave out the heading of the plain traits (they follow the values directly). */
  plainTraits?: boolean;
}>();

// i18n-dynamic: actors.traitKinds.*
const { t } = useAppI18n();
const statFormat = useStatBlockFormat();
const id = useId();

const groups = computed(() =>
  TRAIT_KINDS.map((kind) => ({ kind, traits: props.traits.filter((trait) => trait.kind === kind) })).filter(
    (group) => group.traits.length > 0,
  ),
);
</script>

<template>
  <div class="grid gap-4">
    <section
      v-for="group in groups"
      :key="group.kind"
      class="grid gap-2"
      :aria-labelledby="group.kind === 'TRAIT' && plainTraits ? undefined : `${id}-${group.kind}`"
      :aria-label="group.kind === 'TRAIT' && plainTraits ? t('actors.traitKinds.TRAIT') : undefined"
    >
      <h4
        v-if="group.kind !== 'TRAIT' || !plainTraits"
        :id="`${id}-${group.kind}`"
        class="statblock-heading"
      >
        {{ t(`actors.traitKinds.${group.kind}`) }}
      </h4>
      <p
        v-if="group.kind === 'LEGENDARY' && legendaryActions"
        class="text-[0.9375rem] text-ink-2"
      >
        {{ t("actors.statBlock.legendaryIntro", legendaryActions, { count: legendaryActions }) }}
      </p>
      <div
        v-for="trait in group.traits"
        :key="trait.key"
        class="grid gap-1"
      >
        <p>
          <span class="font-semibold italic">{{ trait.name }}</span>
          <span
            v-if="statFormat.usage(trait)"
            class="text-ink-2"
          > ({{ statFormat.usage(trait) }})</span><span class="font-semibold italic">.</span>
          <template v-if="trait.attack">
            {{ " " }}{{ statFormat.attack(trait.attack) }}
          </template>
        </p>
        <SafeHtml
          v-if="trait.descriptionHtml"
          :html="trait.descriptionHtml"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
.statblock-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.125rem;
  font-family: var(--font-heading);
  font-size: 1rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
