<script setup lang="ts">
/**
 * One level more for a character: which class grows (one it has, or a new class, the exception),
 * then the new level's hit points: the class's fixed value, or (where the campaign allows it) rolled
 * by the app or at the table and typed. Choices the new level brings are answered afterwards in the
 * build; the dialog says how many there are and leads there.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRouter, type RouteLocationRaw } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useToast } from "@/core/ui/toast";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { FullCharacter } from "../api";
import { buildOf, newClass } from "../build";
import { levelUpErrorKey, type useCharacterProgress } from "../progressEditing";
import { characterPreviewQuery, startingClassQuery } from "../queries";
import { facesOf } from "../stateEditing";

const MAX_LEVEL = 20;
const MAX_CLASSES = 4;

const props = defineProps<{
  campaignId: string;
  character: FullCharacter;
  progress: ReturnType<typeof useCharacterProgress>;
  /** Where the new level's open choices are answered. */
  choicesTo: RouteLocationRaw;
}>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const toast = useToast();
const router = useRouter();
const open = ref(true);
const failure = ref<string | null>(null);

const level = computed(() => props.character.classes.reduce((sum, row) => sum + row.level, 0));
const rollAllowed = computed(() => props.character.progress.rollHitPoints);

/** The class that grows: the key of a class the character has, or "new". */
const grows = ref<string>(props.character.classes[0]?.key ?? "new");
const newClassId = ref<string | null>(null);
const mode = ref<"FIXED" | "ROLL" | "TYPED">("FIXED");
const typed = ref<string | number>("");

const canAddClass = computed(() => props.character.classes.length < MAX_CLASSES);
const classesAfter = computed(() => {
  const build = buildOf(props.character);
  if (grows.value !== "new") return build.classes.map((row) => (row.key === grows.value ? { ...row, level: row.level + 1 } : row));
  return newClassId.value ? [...build.classes, newClass(build, newClassId.value)] : null;
});
/** A new class is read from the catalog; a class the character has comes with its sheet (players may not read it there). */
const newClassQuery = useQuery(
  computed(() => ({ ...startingClassQuery(props.campaignId, newClassId.value ?? ""), enabled: grows.value === "new" && !!newClassId.value })),
);
const grownClass = computed(() => {
  if (grows.value !== "new") {
    const row = props.character.progress.classes.find((entry) => entry.key === grows.value);
    return row ? { hitDie: row.hitDie, fixed: row.fixedHitPoints } : null;
  }
  const found = newClassQuery.data.value;
  return found ? { hitDie: found.hitDie, fixed: found.fixedHitPointsPerLevel } : null;
});
const faces = computed(() => facesOf(grownClass.value?.hitDie ?? ""));
const fixed = computed(() => grownClass.value?.fixed ?? null);
/** The very first level of a character takes the class's first-level hit points; nothing to choose. */
const firstLevel = computed(() => level.value === 0);

const preview = useQuery(
  computed(() => {
    const classes = classesAfter.value;
    return {
      ...characterPreviewQuery(props.campaignId, { ...buildOf(props.character), classes: classes ?? [] }, props.character.id),
      enabled: !!classes,
    };
  }),
);
const openNow = computed(() => props.character.choices.filter((choice) => choice.open).length);
const newChoices = computed(() => Math.max(0, (preview.data.value?.choices.filter((choice) => choice.open).length ?? openNow.value) - openNow.value));
const hitPointsNow = computed(() => props.character.computed.sheet.hitPoints.max.computed);

const typedValid = computed(() => {
  const value = Number(String(typed.value).trim() || NaN);
  return Number.isInteger(value) && value >= 1 && value <= faces.value;
});
const ready = computed(
  () => !!classesAfter.value && level.value < MAX_LEVEL && !!grownClass.value && (mode.value !== "TYPED" || firstLevel.value || typedValid.value),
);

const classOptions = computed(() =>
  props.character.classes.map((row, index) => {
    const named = props.character.named.classes[index];
    return { key: row.key, label: t("characters.levelUp.classOption", { name: named?.class?.name ?? t("characters.unknownClass"), level: row.level + 1 }) };
  }),
);
const dieName = computed(() => (faces.value ? rules.dice(1, String(faces.value)) : ""));

function close(): void {
  open.value = false;
  emit("close");
}

async function confirm(): Promise<void> {
  const classes = classesAfter.value;
  if (!classes || !ready.value) return;
  failure.value = null;
  // The answer replaces the cached sheet (and so these props) before the toast is written.
  const levelBefore = level.value;
  const hitPointsBefore = hitPointsNow.value;
  const openBefore = openNow.value;
  try {
    const hitPoints =
      firstLevel.value || mode.value === "FIXED"
        ? ({ mode: "FIXED" } as const)
        : mode.value === "ROLL"
          ? ({ mode: "ROLL" } as const)
          : ({ mode: "TYPED", value: Number(typed.value) } as const);
    const answer = await props.progress.levelUp({
      classes,
      hitPoints,
      expectedVersion: props.character.version,
      expectedAssetVersion: props.character.assetVersion,
    });
    if (!answer) return;
    const gained = answer.computed.sheet.hitPoints.max.computed - hitPointsBefore;
    const open = answer.choices.filter((choice) => choice.open).length;
    toast.show(t("characters.levelUp.done", { level: levelBefore + 1, gained }), {
      ...(open > openBefore ? { action: { label: t("characters.levelUp.answerChoices"), run: () => void router.push(props.choicesTo) } } : {}),
    });
    close();
  } catch (error) {
    failure.value = t(levelUpErrorKey(error));
  }
}
</script>

<template>
  <ModalDialog
    :model-value="open"
    :title="t('characters.levelUp.title', { level: level + 1 })"
    :busy="progress.busy.value"
    width="520px"
    @update:model-value="!$event && close()"
  >
    <div class="flex flex-col gap-4">
      <InfoNote
        v-if="!character.progress.canLevelUp"
        tone="warn"
      >
        {{ t("characters.levelUp.beyondAvailable") }}
      </InfoNote>
      <fieldset class="flex flex-col gap-2">
        <legend class="mb-2 font-semibold">
          {{ t("characters.levelUp.whichClass") }}
        </legend>
        <RadioCard
          v-for="option in classOptions"
          :key="option.key"
          v-model="grows"
          :value="option.key"
          name="grows"
          :label="option.label"
        />
        <RadioCard
          v-if="canAddClass"
          v-model="grows"
          value="new"
          name="grows"
          :label="t('characters.levelUp.newClass')"
          :description="t('characters.levelUp.newClassHint')"
        />
        <FormField
          v-if="grows === 'new'"
          v-slot="field"
          :label="t('characters.levelUp.newClassPick')"
        >
          <ContentReferenceInput
            :id="field.id"
            v-model="newClassId"
            :campaign-id="campaignId"
            :types="['CLASS']"
            icon="nav-klassen"
            :exclude="character.classes.map((row) => row.classAssetId)"
          />
        </FormField>
      </fieldset>
      <fieldset
        v-if="!firstLevel && grownClass"
        class="flex flex-col gap-2"
      >
        <legend class="mb-2 font-semibold">
          {{ t("characters.levelUp.hitPoints", { die: dieName }) }}
        </legend>
        <RadioCard
          v-model="mode"
          value="FIXED"
          name="hit-points"
          :label="t('characters.levelUp.fixed', { value: fixed ?? 0 })"
        />
        <template v-if="rollAllowed">
          <RadioCard
            v-model="mode"
            value="ROLL"
            name="hit-points"
            :label="t('characters.levelUp.roll', { die: dieName })"
          />
          <RadioCard
            v-model="mode"
            value="TYPED"
            name="hit-points"
            :label="t('characters.levelUp.typed')"
          />
          <FormField
            v-if="mode === 'TYPED'"
            v-slot="field"
            :label="t('characters.levelUp.typedValue', { die: dieName })"
            :error="typed !== '' && !typedValid ? t('characters.levelUp.typedInvalid', { faces }) : undefined"
          >
            <TextInput
              :id="field.id"
              v-model="typed"
              type="number"
              inputmode="numeric"
              class="w-24"
              :aria-describedby="field.describedby"
              :invalid="typed !== '' && !typedValid"
            />
          </FormField>
        </template>
        <p class="text-[0.875rem] text-ink-2">
          {{ t("characters.levelUp.constitution") }}
        </p>
      </fieldset>
      <p
        v-if="newChoices > 0"
        class="text-ink-2"
      >
        {{ t("characters.levelUp.newChoices", newChoices, { count: newChoices }) }}
      </p>
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </div>
    <template #footer>
      <BaseButton
        :disabled="progress.busy.value"
        @click="close"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="ui-star"
        :loading="progress.busy.value"
        :disabled="!ready"
        @click="confirm"
      >
        {{ t("characters.levelUp.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
