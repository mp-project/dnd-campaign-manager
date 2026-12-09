<script setup lang="ts">
/**
 * The first stat block section of a person's editor: whether the person has a stat block, its level
 * (for the proficiency bonus), taking over the values of a monster once (a copy: later changes of
 * the monster don't reach the person) and the stat block's base values. Switching it off on a
 * person that has one says that saving removes it for good.
 */
import { ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import StatBlockBasicsFields from "@/modules/actors/components/StatBlockBasicsFields.vue";
import type { Derived } from "@/modules/actors/model";
import { statBlockFormOf } from "@/modules/actors/statBlockEditing";
import { getFullMonster, listMonsters } from "@/modules/monsters/api";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { NpcForm } from "../npcEditing";

const form = defineModel<NpcForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  /** Whether the stored person has a stat block (switching it off then removes it). */
  stored: boolean;
  levelError: string;
  errors: Record<string, string>;
  derived: Derived;
}>();

const { t } = useAppI18n();
const monsterAssetId = ref<string | null>(null);
const copying = ref(false);
/** What happened to the last copy: the monster's name, or why it failed. */
const copied = ref<{ tone: "ok" | "danger"; text: string } | null>(null);

/** Copies the chosen monster's stat block into the form (only the stat block; saving stores it). */
async function copyFromMonster(): Promise<void> {
  const assetId = monsterAssetId.value;
  if (!assetId) return;
  copying.value = true;
  copied.value = null;
  try {
    const found = (await listMonsters(props.campaignId, { assetId })).data[0];
    const monster = found ? await getFullMonster(props.campaignId, found.id) : null;
    if (!monster) throw new Error("monster not readable");
    Object.assign(form.value, statBlockFormOf(monster.statBlock));
    copied.value = { tone: "ok", text: t("npcs.editor.statBlock.copied", { name: monster.name }) };
    monsterAssetId.value = null;
  } catch (error) {
    copied.value = { tone: "danger", text: t(errorMessageKey(error)) };
  } finally {
    copying.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <ToggleSwitch
      v-model="form.hasStatBlock"
      :label="t('npcs.editor.statBlock.use')"
      :description="t('npcs.editor.statBlock.useHint')"
    />
    <InfoNote
      v-if="stored && !form.hasStatBlock"
      tone="warn"
    >
      {{ t("npcs.editor.statBlock.removeNote") }}
    </InfoNote>

    <template v-if="form.hasStatBlock">
      <FormField
        v-slot="f"
        :label="t('npcs.editor.statBlock.level')"
        name="level"
        :hint="t('npcs.editor.statBlock.levelHint', { bonus: derived.proficiencyBonus })"
        :error="levelError"
        class="md:max-w-xs"
      >
        <TextInput
          :id="f.id"
          v-model="form.level"
          inputmode="numeric"
          placeholder="1"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>

      <fieldset class="card-sunk flex flex-col gap-3 p-3">
        <legend class="sr-only">
          {{ t("npcs.editor.statBlock.copyLegend") }}
        </legend>
        <FormField
          :label="t('npcs.editor.statBlock.copyLabel')"
          :hint="t('npcs.editor.statBlock.copyHint')"
        >
          <ContentReferenceInput
            id="npc-stat-block-monster"
            v-model="monsterAssetId"
            :campaign-id="campaignId"
            :types="['MONSTER']"
            icon="nav-monster"
            :hint="t('npcs.editor.statBlock.copySearch')"
          />
        </FormField>
        <BaseButton
          icon="orig-buecher"
          size="sm"
          class="self-start"
          :disabled="!monsterAssetId"
          :loading="copying"
          @click="copyFromMonster"
        >
          {{ t("npcs.editor.statBlock.copy") }}
        </BaseButton>
        <InfoNote
          v-if="copied"
          :tone="copied.tone"
          announce
        >
          {{ copied.text }}
        </InfoNote>
      </fieldset>

      <StatBlockBasicsFields
        v-model:form="form"
        :errors="errors"
        :derived="derived"
      />
    </template>
  </div>
</template>
