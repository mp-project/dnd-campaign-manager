<script setup lang="ts">
/**
 * Picks content to link: a search field and the hits below it, arrow keys and Enter or a click
 * pick one (`pick`), Esc empties the field. The page searches (`v-model:term`, `hits`,
 * `searching`); hits already linked are left out by the page. Opens as a panel where the page puts
 * it, e.g. below the "Verknüpfen" button. The slot `footer` holds what the page offers instead
 * (e.g. "Neues Merkmal anlegen").
 */
import { computed, onMounted, ref } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";

export type LinkCandidate = { id: string; name: string; detail?: string; icon?: IconName };

const term = defineModel<string>("term", { default: "" });
const props = withDefaults(
  defineProps<{
    id?: string;
    hits?: LinkCandidate[];
    searching?: boolean;
    /** Focus the search field when shown. */
    autofocus?: boolean;
    /** Shown before anything is typed, instead of asking for two letters (pickers that list at once). */
    hint?: string;
  }>(),
  { id: "link-picker", hits: () => [] },
);
const emit = defineEmits<{ pick: [candidate: LinkCandidate] }>();
const { t } = useAppI18n();

const active = ref(0);
const root = ref<HTMLElement>();
const listId = computed(() => `${props.id}-hits`);
const typed = computed(() => term.value.trim().length >= 2);

onMounted(() => {
  if (props.autofocus) root.value?.querySelector("input")?.focus({ preventScroll: true });
});

function onKeydown(event: KeyboardEvent): void {
  const count = props.hits.length;
  if ((event.key === "ArrowDown" || event.key === "ArrowUp") && count) {
    event.preventDefault();
    active.value = (active.value + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
  } else if (event.key === "Enter" && count) {
    event.preventDefault();
    emit("pick", props.hits[Math.min(active.value, count - 1)]!);
  } else if (event.key === "Escape" && term.value) {
    event.preventDefault();
    event.stopPropagation();
    term.value = "";
  }
}
</script>

<template>
  <div
    ref="root"
    class="flex flex-col gap-2"
    @keydown="onKeydown"
  >
    <label
      :for="`${id}-input`"
      class="sr-only"
    >{{ t("common.links.search") }}</label>
    <TextInput
      :id="`${id}-input`"
      v-model="term"
      type="search"
      icon="aktion-suchen"
      :placeholder="t('common.links.placeholder')"
      role="combobox"
      :aria-controls="listId"
      :aria-expanded="hits.length > 0"
      :aria-activedescendant="hits[active] ? `${listId}-${active}` : undefined"
      autocomplete="off"
      @update:model-value="active = 0"
    />
    <ul
      :id="listId"
      role="listbox"
      :aria-label="t('common.links.hits')"
      class="flex max-h-64 flex-col overflow-y-auto"
    >
      <li
        v-for="(hit, index) in hits"
        :id="`${listId}-${index}`"
        :key="hit.id"
        role="option"
        :aria-selected="index === active"
        class="flex cursor-pointer items-center gap-2 rounded-control px-2 py-2"
        :class="index === active ? 'bg-primary-soft' : 'hover:bg-parchment-sunk'"
        @mouseenter="active = index"
        @click="emit('pick', hit)"
      >
        <Icon
          :name="hit.icon ?? 'ui-link'"
          :size="18"
          class="shrink-0 text-brand"
        />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-heading">{{ hit.name }}</span>
          <span
            v-if="hit.detail"
            class="meta block truncate"
          >{{ hit.detail }}</span>
        </span>
      </li>
    </ul>
    <p
      v-if="!typed"
      class="meta"
    >
      {{ hint ?? t("common.links.hint") }}
    </p>
    <SkeletonSwitch
      v-else-if="searching && !hits.length"
      loading
    >
      <template #skeleton>
        <ListSkeleton
          :rows="2"
          no-chip
        />
      </template>
    </SkeletonSwitch>
    <p
      v-else-if="!hits.length"
      class="meta"
      aria-live="polite"
    >
      {{ t("common.links.empty") }}
    </p>
    <slot name="footer" />
  </div>
</template>
