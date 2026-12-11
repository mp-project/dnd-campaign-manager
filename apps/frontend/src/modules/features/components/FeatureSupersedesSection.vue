<script setup lang="ts">
/**
 * Features this one improves or replaces once gained (an improved Extra Attack): `UPGRADE` drops
 * the target's effects but keeps its choices and resources, `REPLACE` drops the target.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { FeatureForm } from "../featureEditing";
import { blankSupersede, SUPERSEDE_MODES } from "../featureParts";

const form = defineModel<FeatureForm>("form", { required: true });
const props = defineProps<{ campaignId: string; assetId: string; partErrors: Record<string, string> }>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: features.editor.supersedeModes.*
const modeOptions = computed(() => SUPERSEDE_MODES.map((value) => ({ value, label: t(`features.editor.supersedeModes.${value}`) })));
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("features.editor.supersedesHint") }}
    </p>
    <p
      v-if="!form.supersedes.length"
      class="text-ink-2"
    >
      {{ t("features.editor.noSupersedes") }}
    </p>
    <div
      v-for="(row, index) in form.supersedes"
      :key="row.key"
      class="card-sunk flex items-start gap-3 p-4"
    >
      <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('features.editor.supersedeTarget')"
          required
          :error="error(`supersedes.${index}.targetAssetId`)"
        >
          <ContentReferenceInput
            :id="f.id"
            v-model="row.targetAssetId"
            hide-remove
            :campaign-id="campaignId"
            :types="['FEATURE']"
            icon="nav-regelwerk"
            :exclude="[assetId]"
            :invalid="f.invalid"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('features.editor.supersedeMode')"
        >
          <SelectInput
            :id="f.id"
            v-model="row.mode"
            :options="modeOptions"
          />
        </FormField>
      </div>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="mt-7"
        :label="t('features.editor.removeSupersede', { n: index + 1 })"
        @click="form.supersedes.splice(index, 1)"
      />
    </div>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.supersedes.length >= 20"
        @click="form.supersedes.push(blankSupersede(form.supersedes))"
      >
        {{ t("features.editor.addSupersede") }}
      </BaseButton>
    </div>
  </div>
</template>
