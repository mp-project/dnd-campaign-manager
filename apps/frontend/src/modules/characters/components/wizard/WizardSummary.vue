<script setup lang="ts">
/** Everything chosen in the wizard before the character is created, each step with what it still lacks and a way back. */
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import type { Missing, WizardStep } from "../../wizardSteps";

defineProps<{ rows: readonly { id: WizardStep; label: string; value: string; missing: readonly Missing[] }[] }>();
const emit = defineEmits<{ go: [step: WizardStep] }>();

const { t } = useAppI18n();
</script>

<template>
  <ul class="card flex flex-col divide-y divide-line px-4">
    <li
      v-for="row in rows"
      :key="row.id"
      class="flex items-start gap-3 py-3"
    >
      <Icon
        :name="row.missing.length ? 'ui-alert' : 'ui-check-circle'"
        :size="20"
        class="mt-0.5 shrink-0"
        :class="row.missing.length ? 'text-warn' : 'text-ok'"
      />
      <div class="min-w-0 flex-1">
        <p class="text-[0.875rem] text-ink-2">
          {{ row.label }}
        </p>
        <p class="font-semibold">
          {{ row.value }}
        </p>
        <p
          v-if="row.missing.length"
          class="text-[0.875rem] text-warn"
        >
          {{ t("characters.guide.stillOpen", { what: row.missing.map((entry) => entry.label).join(", ") }) }}
        </p>
      </div>
      <BaseButton
        variant="ghost"
        size="sm"
        :aria-label="t('characters.guide.changeStep', { step: row.label })"
        @click="emit('go', row.id)"
      >
        {{ t("characters.guide.change") }}
      </BaseButton>
    </li>
  </ul>
</template>
