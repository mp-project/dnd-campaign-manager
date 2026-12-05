<script setup lang="ts">
/**
 * How the instant save of one field went, right at the field: "Speichert …", "Gespeichert ✓" or the
 * error (the value stays, the form's save button sends it again). With `name` it reads the state of
 * that field from the surrounding `useVersionedForm` (`FormField` with a `name` shows it by itself);
 * `state` sets it by hand. Always rendered as a polite live region, so every change is read out;
 * empty while there is nothing to tell.
 */
import { computed, inject } from "vue";

import { useAppI18n } from "@/core/i18n";
import { type FieldSave, VERSIONED_FORM } from "@/core/ui/versionedForm";

import Icon from "./Icon.vue";

const props = defineProps<{ name?: string; state?: FieldSave | null }>();
const { t } = useAppI18n();
const versioned = inject(VERSIONED_FORM, null);
const current = computed(() => props.state ?? (props.name ? versioned?.fieldSaves[props.name] : undefined) ?? null);
</script>

<template>
  <p
    class="flex items-center gap-1.5 text-[0.875rem]"
    :class="current?.status === 'failed' ? 'text-danger' : 'text-ink-2'"
    aria-live="polite"
  >
    <template v-if="current?.status === 'saving'">
      <span
        class="spinner size-3.5"
        aria-hidden="true"
      />{{ t("common.fieldSave.saving") }}
    </template>
    <template v-else-if="current?.status === 'saved'">
      <Icon
        name="ui-check"
        :size="16"
        class="text-ok"
      />{{ t("common.fieldSave.saved") }}
    </template>
    <template v-else-if="current?.status === 'failed'">
      <Icon
        name="ui-alert"
        :size="16"
      />{{ current.message ? t("common.fieldSave.failedWith", { message: current.message }) : t("common.fieldSave.failed") }}
    </template>
  </p>
</template>
