<script setup lang="ts">
/**
 * The traits and actions of a stat block in an editor, grouped by kind in the order a stat block
 * prints them; each group adds its own kind. A new row opens, so does one with an issue; the order
 * inside a group is the printed order.
 */
import { computed, reactive, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import { useAppI18n } from "@/core/i18n";

import { STAT_BLOCK_LIST_MAX, TRAIT_KINDS } from "../model";
import { blankTrait, type StatBlockForm } from "../statBlockEditing";
import StatBlockTraitRow from "./StatBlockTraitRow.vue";

type Kind = (typeof TRAIT_KINDS)[number];

const form = defineModel<StatBlockForm>("form", { required: true });
const props = defineProps<{ errors: Record<string, string> }>();

// i18n-dynamic: actors.traitKinds.*, actors.editor.addKind.*
const { t } = useAppI18n();

/** Open rows by key. */
const opened = reactive(new Set<string>());
// A row the check refused opens, so its issue can be seen.
watch(
  () => Object.keys(props.errors),
  (paths) => {
    for (const path of paths) {
      const key = /^traits\.([^.]+)\./.exec(path)?.[1];
      if (key) opened.add(key);
    }
  },
);

const groups = computed(() =>
  TRAIT_KINDS.map((kind) => ({ kind, rows: form.value.traits.filter((row) => row.kind === kind) })),
);
const full = computed(() => form.value.traits.length >= STAT_BLOCK_LIST_MAX);

function add(kind: Kind): void {
  const row = blankTrait(kind, form.value.traits);
  // After the last one of its kind, so the printed order stays.
  const lastIndex = form.value.traits.map((entry) => entry.kind).lastIndexOf(kind);
  const traits = [...form.value.traits];
  traits.splice(lastIndex === -1 ? traits.length : lastIndex + 1, 0, row);
  form.value.traits = traits;
  opened.add(row.key);
}

function remove(key: string): void {
  form.value.traits = form.value.traits.filter((row) => row.key !== key);
  opened.delete(key);
}

/** Swaps a row with its neighbour of the same kind. */
function move(key: string, by: -1 | 1): void {
  const traits = [...form.value.traits];
  const index = traits.findIndex((row) => row.key === key);
  const kind = traits[index]?.kind;
  let other = index + by;
  while (other >= 0 && other < traits.length && traits[other]?.kind !== kind) other += by;
  if (index === -1 || other < 0 || other >= traits.length) return;
  [traits[index], traits[other]] = [traits[other]!, traits[index]!];
  form.value.traits = traits;
}

function setOpen(key: string, value: boolean): void {
  if (value) opened.add(key);
  else opened.delete(key);
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <p
      v-if="errors.traits"
      class="text-danger"
      role="alert"
    >
      {{ errors.traits }}
    </p>
    <section
      v-for="group in groups"
      :key="group.kind"
      class="flex flex-col gap-2"
    >
      <h3 class="text-sm font-semibold text-ink">
        {{ t(`actors.traitKinds.${group.kind}`) }}
      </h3>
      <p
        v-if="group.kind === 'LEGENDARY' && group.rows.length && !form.combat.legendaryActions.trim()"
        class="meta"
      >
        {{ t("actors.editor.legendaryCountMissing") }}
      </p>
      <StatBlockTraitRow
        v-for="(row, index) in group.rows"
        :key="row.key"
        :model-value="row"
        :open="opened.has(row.key)"
        :errors="errors"
        :first="index === 0"
        :last="index === group.rows.length - 1"
        @update:model-value="(next: typeof row) => (form.traits = form.traits.map((entry) => (entry.key === row.key ? next : entry)))"
        @update:open="(value: boolean) => setOpen(row.key, value)"
        @remove="remove(row.key)"
        @move="(by: -1 | 1) => move(row.key, by)"
      />
      <BaseButton
        icon="aktion-hinzufuegen"
        size="sm"
        class="self-start"
        :disabled="full"
        @click="add(group.kind)"
      >
        {{ t(`actors.editor.addKind.${group.kind}`) }}
      </BaseButton>
    </section>
  </div>
</template>
