<script setup lang="ts">
/**
 * How far a character has come, on the dark banner: its level as a seal whose ring fills and, by the campaign's setting, its experience towards
 * the next level or the level released by milestone. "Stufe aufsteigen" opens the level-up once a
 * level is available (game master and editors always); they also give or take experience here.
 */
import { computed, ref } from "vue";
import type { RouteLocationRaw } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useFormat } from "@/core/i18n/format";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import { editValues } from "@/core/ui/valueEditor";

import type { FullCharacter } from "../api";
import type { useCharacterProgress } from "../progressEditing";
import LevelUpDialog from "./LevelUpDialog.vue";

const props = defineProps<{
  campaignId: string;
  character: FullCharacter;
  progress: ReturnType<typeof useCharacterProgress>;
  choicesTo: RouteLocationRaw;
  /** A lower row with icon buttons (game table). */
  compact?: boolean;
}>();

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const levelingUp = ref(false);

const state = computed(() => props.character.progress);
/** Share of the way from this level's threshold to the next one's, 0..1. */
const share = computed(() => {
  const next = state.value.nextLevelAt;
  if (state.value.mode !== "XP" || next === null || next <= 0) return null;
  return Math.max(0, Math.min(1, state.value.experience / next));
});
/** Length of the ring around the seal (radius 27 of a 64 canvas). */
const RING = 2 * Math.PI * 27;
const line = computed(() => {
  const value = state.value;
  if (value.mode === "MILESTONE") {
    return value.canLevelUp
      ? t("characters.progress.milestoneReady", { level: value.availableLevel })
      : t("characters.progress.milestoneWaiting");
  }
  return value.nextLevelAt === null
    ? t("characters.progress.experienceOnly", { experience: format.number(value.experience) })
    : t("characters.progress.experienceOf", { experience: format.number(value.experience), next: format.number(value.nextLevelAt) });
});

function award(anchor: HTMLElement): void {
  editValues(anchor, {
    title: t("characters.progress.award"),
    hint: t("characters.progress.awardHint"),
    fields: [{ key: "amount", label: t("characters.progress.amount"), type: "number", value: 0 }],
    onSave: async (values) => {
      const amount = Math.trunc(Number(values.amount));
      if (!amount) return;
      try {
        await props.progress.award(amount);
        toast.show(t(amount > 0 ? "characters.progress.awarded" : "characters.progress.takenBack", { amount: format.number(Math.abs(amount)) }));
      } catch (error) {
        toast.show(t(errorMessageKey(error)), { tone: "danger" });
      }
    },
  });
}
</script>

<template>
  <section
    class="flex flex-wrap items-center gap-x-4 gap-y-2"
    :aria-label="t('characters.progress.title')"
  >
    <div class="flex min-w-40 flex-1 items-center gap-3">
      <span
        class="relative flex shrink-0 items-center justify-center"
        :class="[compact ? 'size-12' : 'size-16', state.canLevelUp && 'ready']"
      >
        <svg
          viewBox="0 0 64 64"
          class="absolute inset-0 size-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="32"
            cy="32"
            r="22"
            fill="var(--color-primary)"
            stroke="var(--color-gold)"
            stroke-width="1"
          />
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="var(--color-navy-700)"
            stroke-width="4"
          />
          <circle
            class="ring"
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="var(--color-gold-light)"
            stroke-width="4"
            stroke-linecap="round"
            :stroke-dasharray="RING"
            :stroke-dashoffset="RING * (1 - (state.canLevelUp ? 1 : (share ?? 0)))"
            :stroke-opacity="state.canLevelUp || share ? 1 : 0"
          />
        </svg>
        <span
          class="relative font-display leading-none text-parchment-card"
          :class="compact ? 'text-[1.125rem]' : 'text-[1.375rem]'"
          aria-hidden="true"
        >{{ state.level }}</span>
      </span>
      <div class="min-w-0 flex-1">
        <p class="font-semibold text-parchment-card">
          {{ t("characters.sheet.levelOf", { level: state.level }) }}
        </p>
        <p
          class="text-[0.9375rem] text-parchment/80 tabular-nums"
          :role="share === null ? undefined : 'progressbar'"
          :aria-valuenow="share === null ? undefined : Math.round(share * 100)"
          :aria-valuemin="share === null ? undefined : 0"
          :aria-valuemax="share === null ? undefined : 100"
          :aria-label="share === null ? undefined : t('characters.progress.towardsNext')"
        >
          {{ line }}
        </p>
        <p
          v-if="state.canLevelUp"
          class="text-[0.9375rem] font-semibold text-gold-light"
        >
          {{ t("characters.progress.ready", { level: state.availableLevel }) }}
        </p>
      </div>
    </div>
    <div
      v-if="progress.writable.value"
      class="flex flex-wrap gap-2"
    >
      <BaseButton
        v-if="progress.awards.value && state.mode === 'XP'"
        size="sm"
        :icon-only="compact"
        icon="ui-plus"
        variant="dark"
        :disabled="progress.busy.value"
        :aria-label="t('characters.progress.award')"
        :title="t('characters.progress.award')"
        @click="award($event.currentTarget as HTMLElement)"
      >
        <template v-if="!compact">
          {{ t("characters.progress.award") }}
        </template>
      </BaseButton>
      <BaseButton
        v-if="progress.canLevelUp.value && state.level < 20"
        size="sm"
        :icon-only="compact"
        :variant="state.canLevelUp ? 'primary' : 'dark'"
        icon="ui-star"
        :disabled="progress.busy.value"
        :aria-label="t('characters.progress.levelUp')"
        :title="t('characters.progress.levelUp')"
        @click="levelingUp = true"
      >
        <template v-if="!compact">
          {{ t("characters.progress.levelUp") }}
        </template>
      </BaseButton>
    </div>
    <LevelUpDialog
      v-if="levelingUp"
      :campaign-id="campaignId"
      :character="character"
      :progress="progress"
      :choices-to="choicesTo"
      @close="levelingUp = false"
    />
  </section>
</template>

<style scoped>
.ring {
  transition: stroke-dashoffset var(--motion-duration-reveal) var(--motion-ease-out);
}
.ready {
  border-radius: 9999px;
  box-shadow: 0 0 1.25rem color-mix(in srgb, var(--color-gold-bright) 65%, transparent);
}
</style>
