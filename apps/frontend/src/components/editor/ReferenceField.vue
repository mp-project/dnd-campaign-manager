<script setup lang="ts">
/**
 * A field that refers to one piece of content (a granted feature, a spell): shows the chosen one
 * with its current name, a warning when it can't be followed any longer (`UnavailableNote`), and a
 * `LinkPicker` to choose or change it. The page looks names up and searches (`useReferences`,
 * `useReferenceSearch` from `@/core/content/references`); this only shows and emits.
 */
import { ref } from "vue";

import IconButton from "@/components/base/IconButton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import Skeleton from "@/components/base/Skeleton.vue";
import UnavailableNote from "@/components/content/UnavailableNote.vue";
import LinkPicker, { type LinkCandidate } from "@/components/editor/LinkPicker.vue";
import type { UnavailableReason } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";

const open = defineModel<boolean>("open", { default: false });
const term = defineModel<string>("term", { default: "" });
const props = defineProps<{
  id: string;
  /** Id of the chosen content, or null. */
  value: string | null;
  /** How the chosen content shows; `undefined` while its name loads, null when there is none to show. */
  reference?: { name: string; detail?: string } | null;
  /** Why the chosen content can't be followed (any longer). */
  warning?: UnavailableReason | null;
  icon: IconName;
  hits?: LinkCandidate[];
  searching?: boolean;
  /** Before anything is typed, e.g. "Merkmale der Kampagne und des Regelwerks". */
  hint?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** Leaves out the field's own remove button, for rows that remove themselves beside it. */
  hideRemove?: boolean;
}>();
const emit = defineEmits<{ pick: [candidate: LinkCandidate]; clear: [] }>();
const { t } = useAppI18n();

const change = ref<{ $el?: HTMLElement } | null>(null);
/** Esc in an opened picker (an empty search) closes the picker, not the dialog or drawer around it. */
function closeOnEscape(event: KeyboardEvent): void {
  if (event.key !== "Escape" || event.defaultPrevented || term.value || !open.value || !props.value) return;
  event.preventDefault();
  event.stopPropagation();
  open.value = false;
  (change.value?.$el ?? null)?.focus({ preventScroll: true });
}

function pick(candidate: LinkCandidate): void {
  emit("pick", candidate);
  open.value = false;
  term.value = "";
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <div
      v-if="props.value"
      class="flex items-center gap-3 rounded-control border bg-parchment-card px-3 py-2"
      :class="invalid || warning ? 'border-danger' : 'border-line-strong'"
    >
      <Icon
        :name="icon"
        :size="20"
        class="shrink-0 text-brand"
      />
      <span class="min-w-0 flex-1">
        <Skeleton
          v-if="reference === undefined"
          shape="text"
          width="10rem"
        />
        <template v-else>
          <span
            class="block truncate text-heading"
            :class="{ 'line-through': warning && warning !== 'ARCHIVED' }"
          >{{ reference?.name ?? t("common.reference.unknown") }}</span>
          <span
            v-if="reference?.detail"
            class="meta block truncate"
          >{{ reference.detail }}</span>
        </template>
      </span>
      <IconButton
        ref="change"
        icon="aktion-bearbeiten"
        size="sm"
        :label="t('common.reference.change')"
        :aria-expanded="open"
        :disabled="disabled"
        @click="open = !open"
      />
      <IconButton
        v-if="!hideRemove"
        icon="aktion-loeschen"
        size="sm"
        :label="t('common.reference.remove')"
        :disabled="disabled"
        @click="emit('clear')"
      />
    </div>
    <UnavailableNote
      v-if="props.value && warning"
      :reason="warning"
    />
    <LinkPicker
      v-if="!props.value || open"
      :id="id"
      v-model:term="term"
      :hits="hits ?? []"
      :searching="searching"
      :hint="hint ?? t('common.reference.hint')"
      :autofocus="open"
      @pick="pick"
      @keydown="closeOnEscape"
    >
      <template
        v-if="$slots.create"
        #footer
      >
        <slot
          name="create"
          :term="term"
        />
      </template>
    </LinkPicker>
  </div>
</template>
