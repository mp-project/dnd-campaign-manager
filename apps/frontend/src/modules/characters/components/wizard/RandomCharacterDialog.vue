<script setup lang="ts">
/** What a random character should be, species and class at choice, before it is rolled. */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";

import type { RandomWishes } from "../../random/generator";
import type { BuildOption } from "../../wizardOptions";

const props = defineProps<{
  species: readonly BuildOption[];
  classes: readonly BuildOption[];
  speciesTerm: string;
  /** Something was chosen already, which the roll replaces. */
  replaces: boolean;
  busy: boolean;
  failure: string;
}>();
const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ roll: [wishes: RandomWishes] }>();

const { t } = useAppI18n();
const speciesAssetId = ref("");
const classAssetId = ref("");
const optionsOf = (list: readonly BuildOption[]) => [
  { value: "", label: t("characters.random.any") },
  ...list.map((option) => ({ value: option.assetId, label: option.name })),
];
const speciesOptions = computed(() => optionsOf(props.species));
const classOptions = computed(() => optionsOf(props.classes));
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('characters.random.title')"
    width="480px"
  >
    <div class="flex flex-col gap-4">
      <p>{{ t("characters.random.text") }}</p>
      <FormField :label="speciesTerm">
        <template #default="{ id }">
          <SelectInput
            :id="id"
            v-model="speciesAssetId"
            :options="speciesOptions"
          />
        </template>
      </FormField>
      <FormField :label="t('characters.guide.class')">
        <template #default="{ id }">
          <SelectInput
            :id="id"
            v-model="classAssetId"
            :options="classOptions"
          />
        </template>
      </FormField>
      <InfoNote v-if="replaces">
        {{ t("characters.random.replaces") }}
      </InfoNote>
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
        :disabled="busy"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-wuerfeln"
        :loading="busy"
        @click="emit('roll', { speciesAssetId: speciesAssetId || null, classAssetId: classAssetId || null })"
      >
        {{ t("characters.random.roll") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
