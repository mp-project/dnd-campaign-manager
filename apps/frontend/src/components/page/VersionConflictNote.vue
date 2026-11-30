<script setup lang="ts">
/**
 * Somebody else saved the same content meanwhile (412). The input is still in the form; the note
 * says so and offers both ways: reload (drop one's own input, take the new version) or keep (save
 * one's own changes over the new version). Read out when it appears. See `useVersionedForm`.
 * Both buttons are secondary: the form's own save stays the one primary action.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

defineProps<{ busy?: boolean }>();
const emit = defineEmits<{ reload: []; keep: [] }>();
const { t } = useAppI18n();
</script>

<template>
  <div
    role="alert"
    class="flex flex-col gap-3 rounded-control bg-warn-soft px-4 py-3 text-[0.9375rem] text-warn"
  >
    <p class="flex items-start gap-3">
      <Icon
        name="ui-alert"
        :size="20"
        class="mt-0.5 shrink-0"
      />
      <span>
        <strong class="block">{{ t("common.conflict.title") }}</strong>
        {{ t("common.conflict.body") }} {{ t("common.conflict.keptHint") }}
      </span>
    </p>
    <div class="flex flex-col gap-2 sm:flex-row sm:justify-end">
      <BaseButton
        size="sm"
        :disabled="busy"
        @click="emit('reload')"
      >
        {{ t("common.conflict.reload") }}
      </BaseButton>
      <BaseButton
        size="sm"
        icon="aktion-speichern"
        :disabled="busy"
        @click="emit('keep')"
      >
        {{ t("common.conflict.keepMine") }}
      </BaseButton>
    </div>
  </div>
</template>
