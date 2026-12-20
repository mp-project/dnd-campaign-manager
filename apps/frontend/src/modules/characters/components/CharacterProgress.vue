<script setup lang="ts">
/**
 * How far a character has come: its level and, by the campaign's setting, its experience towards
 * the next level or the level released by milestone. "Stufe aufsteigen" opens the level-up once a
 * level is available (game master and editors always); they also give or take experience here.
 */
import { computed, ref } from "vue";
import type { RouteLocationRaw } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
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
    class="card flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
    :aria-label="t('characters.progress.title')"
  >
    <div class="flex min-w-48 flex-1 items-center gap-3">
      <Icon
        name="ui-star"
        :size="24"
        class="shrink-0 text-gold"
      />
      <div class="min-w-0 flex-1">
        <p class="font-semibold">
          {{ t("characters.sheet.levelOf", { level: state.level }) }}
          <span class="ml-2 font-normal text-ink-2">{{ line }}</span>
        </p>
        <div
          v-if="share !== null"
          class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-parchment-sunk"
          role="progressbar"
          :aria-valuenow="Math.round(share * 100)"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="t('characters.progress.towardsNext')"
        >
          <div
            class="h-full rounded-full bg-gold transition-[width]"
            :style="{ width: `${share * 100}%` }"
          />
        </div>
        <p
          v-if="state.canLevelUp"
          class="mt-1 text-[0.875rem] text-ok"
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
        icon="ui-plus"
        :disabled="progress.busy.value"
        @click="award($event.currentTarget as HTMLElement)"
      >
        {{ t("characters.progress.award") }}
      </BaseButton>
      <BaseButton
        v-if="progress.canLevelUp.value && state.level < 20"
        size="sm"
        :variant="state.canLevelUp ? 'primary' : 'secondary'"
        icon="ui-star"
        :disabled="progress.busy.value"
        @click="levelingUp = true"
      >
        {{ t("characters.progress.levelUp") }}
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
