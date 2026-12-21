<script setup lang="ts">
/**
 * The classes of a build with their levels, further ones (multiclassing) behind a button. `cap` is the
 * highest level altogether. `further`: only the classes after the starting one, which the wizard
 * chooses from pictures.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import NumberStepper from "@/components/base/NumberStepper.vue";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { MAX_CLASSES, MAX_LEVEL, newClass, totalLevel, withClass, withoutClass } from "../build";
import type { CharacterBuilder } from "../characterBuild";

const props = defineProps<{ builder: CharacterBuilder; campaignId: string; cap?: number | null; further?: boolean }>();

const { t } = useAppI18n();
const rows = computed(() => {
  const classes = props.builder.build.classes.map((row, index) => ({ row, index }));
  if (props.further) return classes.slice(1);
  return classes.length ? classes : [{ row: null, index: 0 }];
});
const levels = computed(() => totalLevel(props.builder.build));
const capped = computed(() => typeof props.cap === "number");
const levelCap = computed(() => props.cap ?? MAX_LEVEL);
const levelMax = (index: number) => levelCap.value - levels.value + (props.builder.build.classes[index]?.level ?? 0);
const canAddClass = computed(() => {
  const count = props.builder.build.classes.length;
  return count > 0 && count < MAX_CLASSES && levels.value < levelCap.value;
});
const chosenClasses = computed(() => props.builder.build.classes.map((row) => row.classAssetId));

function setClass(index: number, classAssetId: string | null): void {
  const { build } = props.builder;
  if (!classAssetId) props.builder.change(withoutClass(build, index));
  else if (index >= build.classes.length) props.builder.change({ ...build, classes: [...build.classes, newClass(build, classAssetId)] });
  else props.builder.change(withClass(build, index, { classAssetId }));
}
function setLevel(index: number, level: number): void {
  props.builder.change(withClass(props.builder.build, index, { level }));
}

const addingClass = ref(false);
function addClass(classAssetId: string | null): void {
  if (!classAssetId) return;
  setClass(props.builder.build.classes.length, classAssetId);
  addingClass.value = false;
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div
      v-for="{ row, index } in rows"
      :key="row?.key ?? 'new'"
      class="grid items-end gap-3 md:grid-cols-[1fr_auto_auto]"
    >
      <FormField :label="index === 0 ? t('characters.wizard.startingClass') : t('characters.wizard.furtherClass')">
        <template #default="{ id }">
          <ContentReferenceInput
            :id="id"
            :model-value="row?.classAssetId ?? null"
            :campaign-id="campaignId"
            :types="['CLASS']"
            icon="nav-klassen"
            :exclude="chosenClasses.filter((entry) => entry !== row?.classAssetId)"
            hide-remove
            @update:model-value="setClass(index, $event)"
          />
        </template>
      </FormField>
      <div
        v-if="row"
        class="flex flex-col gap-1.5"
      >
        <span
          aria-hidden="true"
          class="text-[0.875rem] font-semibold"
        >{{ t("characters.sheet.level") }}</span>
        <NumberStepper
          :label="t('characters.sheet.level')"
          :model-value="row.level"
          :min="1"
          :max="levelMax(index)"
          @update:model-value="setLevel(index, $event)"
        />
      </div>
      <IconButton
        v-if="row"
        icon="aktion-loeschen"
        :label="t('characters.wizard.removeClass')"
        @click="setClass(index, null)"
      />
    </div>
    <p
      v-if="capped && levels >= levelCap"
      class="text-[0.875rem] text-ink-2"
    >
      {{ t("characters.wizard.levelCapped") }}
    </p>
    <BaseButton
      v-if="canAddClass && !addingClass"
      icon="ui-plus"
      class="self-start"
      @click="addingClass = true"
    >
      {{ t("characters.wizard.addClass") }}
    </BaseButton>
    <FormField
      v-if="canAddClass && addingClass"
      :label="t('characters.wizard.addClass')"
      :hint="t('characters.wizard.multiclassHint')"
    >
      <template #default="{ id }">
        <ContentReferenceInput
          :id="id"
          :key="builder.build.classes.length"
          :model-value="null"
          :campaign-id="campaignId"
          :types="['CLASS']"
          icon="nav-klassen"
          :exclude="chosenClasses"
          @update:model-value="addClass($event)"
        />
      </template>
    </FormField>
  </div>
</template>
