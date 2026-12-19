<script setup lang="ts" generic="Row extends { id: string }">
/**
 * One data source, two views: a compact table on desktop and full-width records on mobile.
 * - `rows`: anything with an `id` (the row's key).
 * - `columns`: key, label, `sortable`, cell `class`, `width`. Sorting happens on the server: a
 *   sortable header switches `v-model:sort` ({ key, direction }), the page loads the rows again.
 * - Slots: `cell-<key>` ({ row }) for a desktop cell, `mobile` ({ row }) for a mobile record
 *   (without it, label and value of every column), `actions` ({ row }) at the end of a row
 *   and at the top right of a mobile record (never repeated in `mobile`),
 *   `empty` when there are no rows.
 * - Where the table is wider than its room (tablets, a large text size) the mobile records show
 *   instead, so no column is cut off; a `selectable` table stays one and scrolls.
 * - `loading`: the rows are on their way; after a moment `skeletonRows` placeholder rows in the
 *   table's shape (same rule as `SkeletonSwitch`), the header stays.
 * - `rowTo(row)` makes the row clickable as a shortcut; keep a real link in the row (e.g. the
 *   name) for the keyboard. Clicks on buttons, links and fields inside stay theirs.
 * - The entry whose route is open (the content window beside the list) is marked.
 * - `selectable` instead: a click on the row emits `select` (a preview beside the table shows it),
 *   `selectedId` marks the chosen row; the row's own link or button opens it for the keyboard.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { type RouteLocationRaw, useRoute, useRouter } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import { useAppI18n } from "@/core/i18n";
import { useListMotion } from "@/core/motion/useListMotion";
import { useSkeletonMotion } from "@/core/motion/useSkeletonMotion";
import { useSkeletonPhase } from "@/core/ui/skeleton";

export type TableColumn = { key: string; label: string; sortable?: boolean; class?: string; width?: string };
export type TableSort = { key: string; direction: "asc" | "desc" } | null;

const sort = defineModel<TableSort>("sort", { default: null });
const props = withDefaults(
  defineProps<{
    columns: TableColumn[];
    rows: Row[];
    rowTo?: (row: Row) => RouteLocationRaw;
    selectable?: boolean;
    selectedId?: string | null;
    caption?: string;
    emptyText?: string;
    loading?: boolean;
    skeletonRows?: number;
  }>(),
  { rowTo: undefined, selectedId: null, caption: undefined, emptyText: undefined, skeletonRows: 5 },
);
const emit = defineEmits<{ select: [row: Row] }>();
defineSlots<
  { [key: `cell-${string}`]: (props: { row: Row }) => unknown } & {
    mobile?(props: { row: Row }): unknown;
    actions?(props: { row: Row }): unknown;
    empty?(): unknown;
  }
>();
const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const phase = useSkeletonPhase(() => !!props.loading);
const placeholders = ref<HTMLElement>();
const table = ref<HTMLElement>();
const records = ref<HTMLElement>();
useSkeletonMotion(phase, placeholders);

const frame = ref<HTMLElement>();
const tight = ref(false);
let fittedTo = "";

/** The room and the text size the table was measured in. */
const roomNow = () => `${frame.value?.clientWidth} ${getComputedStyle(document.documentElement).fontSize}`;

/** Shows the records where the table is wider than its room; another room or text size measures again. */
function fit(): void {
  if (tight.value) {
    if (roomNow() !== fittedTo) void remeasure();
    return;
  }
  const box = table.value;
  if (props.selectable || !box || box.scrollWidth <= box.clientWidth + 1) return;
  fittedTo = roomNow();
  tight.value = true;
}

/** Shows the table again and measures it, before anything is painted. */
async function remeasure(): Promise<void> {
  tight.value = false;
  await nextTick();
  fit();
}

const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
watch(frame, (element, before) => {
  if (before) observer?.unobserve(before);
  if (element) observer?.observe(element);
}, { flush: "post" });
watch([() => props.rows, () => props.columns], () => void remeasure(), { flush: "post" });
onMounted(fit);
onBeforeUnmount(() => observer?.disconnect());
useListMotion({ containers: [table, records], selector: "[data-motion-rows] > *", rows: () => props.rows });

/** A cell without its own slot shows the row's field of the column's key, if there is one. */
function valueOf(row: Row, key: string): unknown {
  return (row as Record<string, unknown>)[key];
}

/** Whether the content window shows this row. */
const isOpen = (row: Row) => !!props.rowTo && router.resolve(props.rowTo(row)).path === route.path;

function open(row: Row, event: MouseEvent): void {
  if ((event.target as HTMLElement).closest("button, a, input, select, textarea, label")) return;
  if (props.selectable) emit("select", row);
  else if (props.rowTo) void router.push(props.rowTo(row));
}

function sortBy(column: TableColumn): void {
  sort.value =
    sort.value?.key === column.key
      ? { key: column.key, direction: sort.value.direction === "asc" ? "desc" : "asc" }
      : { key: column.key, direction: "asc" };
}

function ariaSort(column: TableColumn): "ascending" | "descending" | "none" | undefined {
  if (!column.sortable) return undefined;
  if (sort.value?.key !== column.key) return "none";
  return sort.value.direction === "asc" ? "ascending" : "descending";
}
</script>

<template>
  <div
    v-if="phase !== 'content'"
    ref="placeholders"
    :aria-busy="true"
  >
    <span
      class="sr-only"
      role="status"
    >{{ t("common.states.loading") }}</span>
    <template v-if="phase === 'skeleton'">
      <div class="relative hidden overflow-hidden rounded-card border border-line bg-parchment-card/70 md:block">
        <table class="table">
          <thead>
            <tr>
              <th
                v-for="column in columns"
                :key="column.key"
                :style="column.width ? { width: column.width } : undefined"
              >
                {{ column.label }}
              </th>
              <th v-if="$slots.actions" />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="index in skeletonRows"
              :key="index"
            >
              <td
                v-for="(column, columnIndex) in columns"
                :key="column.key"
              >
                <Skeleton :width="columnIndex === 0 ? '70%' : '50%'" />
              </td>
              <td v-if="$slots.actions">
                <Skeleton
                  shape="circle"
                  size="1.75rem"
                  class="ml-auto"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <ul class="-mx-4 border-t border-line md:hidden">
        <li
          v-for="index in skeletonRows"
          :key="index"
          class="border-b border-line px-4 py-3.5"
        >
          <Skeleton
            :lines="2"
            width="80%"
          />
        </li>
      </ul>
    </template>
  </div>
  <div
    v-else
    ref="frame"
  >
    <p
      v-if="rows.length === 0"
      class="rounded-card border border-line bg-parchment-card/70 px-4 py-6 text-center text-ink-2"
    >
      <slot name="empty">
        {{ emptyText ?? t("common.states.empty") }}
      </slot>
    </p>
    <template v-else>
      <div
        ref="table"
        class="scroll-thin-light relative hidden overflow-x-auto rounded-card border border-line bg-parchment-card/70"
        :class="!tight && 'md:block'"
      >
        <table class="table">
          <caption
            v-if="caption"
            class="sr-only"
          >
            {{ caption }}
          </caption>
          <thead>
            <tr>
              <th
                v-for="column in columns"
                :key="column.key"
                scope="col"
                :class="column.class"
                :style="column.width ? { width: column.width } : undefined"
                :aria-sort="ariaSort(column)"
              >
                <button
                  v-if="column.sortable"
                  type="button"
                  class="inline-flex items-center gap-1.5 font-semibold"
                  @click="sortBy(column)"
                >
                  {{ column.label }}
                  <Icon
                    :name="sort?.key === column.key ? (sort.direction === 'asc' ? 'ui-chevron-up' : 'ui-chevron-down') : 'ui-sort'"
                    :size="15"
                  />
                </button>
                <template v-else>
                  {{ column.label }}
                </template>
              </th>
              <th
                v-if="$slots.actions"
                scope="col"
                class="w-14"
              >
                <span class="sr-only">{{ t("common.list.actions") }}</span>
              </th>
            </tr>
          </thead>
          <tbody data-motion-rows>
            <tr
              v-for="row in rows"
              :key="row.id"
              :class="[(rowTo || selectable) && 'cursor-pointer', selectable && row.id === selectedId && '!bg-parchment-sunk', isOpen(row) && 'row-open']"
              :aria-current="isOpen(row) || undefined"
              :aria-selected="selectable ? row.id === selectedId : undefined"
              @click="open(row, $event)"
            >
              <td
                v-for="column in columns"
                :key="column.key"
                :class="column.class"
              >
                <slot
                  :name="`cell-${column.key}`"
                  :row="row"
                >
                  {{ valueOf(row, column.key) }}
                </slot>
              </td>
              <td
                v-if="$slots.actions"
                class="text-right"
              >
                <slot
                  name="actions"
                  :row="row"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        ref="records"
        class="relative -mx-4"
        :class="!tight && 'md:hidden'"
      >
        <ul
          class="border-t border-line"
          data-motion-rows
        >
          <li
            v-for="row in rows"
            :key="row.id"
            class="border-b border-line px-4 py-3.5"
            :class="[rowTo && 'cursor-pointer active:bg-parchment-sunk', isOpen(row) && 'row-open']"
            :aria-current="isOpen(row) || undefined"
            @click="open(row, $event)"
          >
            <div class="flex items-start gap-2">
              <div class="min-w-0 flex-1">
                <slot
                  name="mobile"
                  :row="row"
                >
                  <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                    <template
                      v-for="column in columns"
                      :key="column.key"
                    >
                      <dt class="meta">
                        {{ column.label }}
                      </dt>
                      <dd>
                        <slot
                          :name="`cell-${column.key}`"
                          :row="row"
                        >
                          {{ valueOf(row, column.key) }}
                        </slot>
                      </dd>
                    </template>
                  </dl>
                </slot>
              </div>
              <div
                v-if="$slots.actions"
                class="-mt-2 -mr-2 shrink-0"
              >
                <slot
                  name="actions"
                  :row="row"
                />
              </div>
            </div>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* The row the content window shows. */
.row-open,
.row-open > td {
  background: var(--color-parchment-sunk);
}
li.row-open,
tr.row-open > td:first-child {
  box-shadow: inset 4px 0 0 var(--color-primary);
}
</style>
