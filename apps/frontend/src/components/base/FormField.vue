<script setup lang="ts">
/**
 * Field wrapper: label outside the input, hint and error right at the field.
 * The slot gets `{ id, invalid, describedby, required }` for the aria wiring of the input: bind
 * `required` as `aria-required` (not the native attribute, the form checks itself). Hint and error
 * both stay, and both describe the input.
 * Conflict mark: somebody else changed this field while it was being typed in. A field with a `name`
 * inside a form using `useVersionedForm` marks itself when that name is among its `conflictFields`;
 * `conflict` sets it by hand. A ring in the conflict colour and a short tag on its top left edge,
 * also read out with the field.
 * Instant save: in such a form a field with a `name` among the form's `instant` keys tells beside its
 * label how its save went (`FieldSaveState`).
 */
import { computed, inject, onMounted, useId } from "vue";

import { useAppI18n } from "@/core/i18n";
import { EDITOR_FIELD_FOCUS } from "@/core/ui/editorFocus";
import { VERSIONED_FORM } from "@/core/ui/versionedForm";

import FieldSaveState from "./FieldSaveState.vue";
import Icon from "./Icon.vue";

const props = defineProps<{
  label?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  counter?: string;
  wide?: boolean;
  /** The form field this one edits (key of the `useVersionedForm` form), for the conflict mark. */
  name?: string;
  conflict?: boolean;
}>();
defineSlots<{
  default(props: { id: string; invalid: boolean; describedby: string | undefined; required: boolean }): unknown;
}>();
const id = useId();
const { t } = useAppI18n();
const versioned = inject(VERSIONED_FORM, null);
// In an editor asked to focus this field (a fresh copy's name), its input is reported once it shows.
const editorFocus = inject(EDITOR_FIELD_FOCUS, null);
onMounted(() => {
  if (props.name) editorFocus?.(props.name, () => document.getElementById(id));
});
const inConflict = computed(
  () => props.conflict || (!!props.name && !!versioned?.conflictFields.value.includes(props.name)),
);

const describedby = computed(
  () =>
    [inConflict.value ? `${id}-conflict` : "", props.error ? `${id}-error` : "", props.hint ? `${id}-hint` : ""]
      .filter(Boolean)
      .join(" ") || undefined,
);
</script>
<template>
  <div :class="['flex flex-col gap-1.5', { 'md:col-span-2': wide }]">
    <div
      v-if="label"
      class="flex items-baseline justify-between gap-2"
    >
      <label
        :for="id"
        class="label"
      >{{ label }}<span
        v-if="required"
        class="ml-1 text-brand"
        aria-hidden="true"
      >*</span></label>
      <FieldSaveState
        v-if="name && versioned"
        :name="name"
        class="ml-auto"
      />
      <span
        v-if="counter"
        class="meta num"
      >{{ counter }}</span>
    </div>
    <!-- Always there, so a conflict appearing while typing never remounts the input (focus, editor). -->
    <div :class="{ 'conflict-field': inConflict }">
      <span
        v-if="inConflict"
        :id="`${id}-conflict`"
        class="conflict-tag"
      >{{ t("common.conflict.field") }}</span>
      <slot
        :id="id"
        :invalid="!!error"
        :describedby="describedby"
        :required="!!required"
      />
    </div>
    <p
      v-if="error"
      :id="`${id}-error`"
      class="flex items-center gap-1.5 text-[0.875rem] text-danger"
    >
      <Icon
        name="ui-alert"
        :size="16"
      />{{ error }}
    </p>
    <p
      v-if="hint"
      :id="`${id}-hint`"
      class="meta"
    >
      {{ hint }}
    </p>
  </div>
</template>
