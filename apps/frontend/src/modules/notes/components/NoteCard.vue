<script setup lang="ts">
/**
 * One note in the list: category or pin, title, who reads it, the short description, author and
 * when it changed. The card opens the note (`to`); its menu holds the quick actions the page gives.
 * Lists carry no text, so the card shows the short description only.
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { VISIBILITY } from "@/core/ui/visibility";

import type { NoteListItem } from "../api";
import { CATEGORY_ICON, VISIBILITY_OF } from "../model";

const props = defineProps<{
  note: NoteListItem;
  to: RouteLocationRaw;
  /** Display names by account id (members of the campaign). */
  names: ReadonlyMap<string, string>;
  menu?: DropdownItem[];
}>();

const { t } = useAppI18n();
const { relative } = useFormat();

const visibility = computed(() => (props.note.view === "FULL" ? VISIBILITY_OF[props.note.visibility] : null));
const readers = computed(() =>
  props.note.view === "FULL" && props.note.visibility === "SELECTED"
    ? props.note.visibleTo.map((id) => props.names.get(id) ?? t("notes.card.unknownAuthor")).join(", ")
    : "",
);
const author = computed(() => props.names.get(props.note.authorId) ?? t("notes.card.unknownAuthor"));
const status = computed(() => (props.note.view === "FULL" && props.note.status !== "ACTIVE" ? props.note.status : null));
</script>

<template>
  <article class="card relative flex flex-col p-4">
    <header class="flex items-start gap-2">
      <Icon
        :name="note.pinned ? 'ui-pin' : CATEGORY_ICON[note.category]"
        :size="22"
        class="mt-0.5 shrink-0"
        :class="note.pinned ? 'text-brand' : 'text-gold'"
        :aria-label="note.pinned ? t('notes.card.pinned') : undefined"
      />
      <h2 class="min-w-0 flex-1 text-[1.125rem]">
        <RouterLink
          :to="to"
          class="after:absolute after:inset-0 hover:text-brand hover:underline"
        >
          {{ note.name }}
        </RouterLink>
      </h2>
      <DropdownMenu
        v-if="menu?.length"
        :items="menu"
        :label="t('notes.card.actions', { name: note.name })"
        class="relative z-10 -mt-2 -mr-2"
      />
    </header>
    <div class="mt-2 flex flex-wrap items-center gap-2">
      <!-- i18n-dynamic: notes.categories.* -->
      <Badge tone="outline">
        {{ t(`notes.categories.${note.category}`) }}
      </Badge>
      <Badge
        v-if="visibility"
        :tone="VISIBILITY[visibility].tone"
        :icon="VISIBILITY[visibility].icon"
      >
        <!-- i18n-dynamic: common.visibility.* -->
        {{ t(`common.visibility.${visibility}.label`) }}
      </Badge>
      <StatusBadge
        v-if="status"
        :status="status"
      />
      <span
        v-if="readers"
        class="meta"
      >{{ t("notes.card.for", { names: readers }) }}</span>
    </div>
    <p
      v-if="note.summary"
      class="mt-2 flex-1 text-ink-2"
    >
      {{ note.summary }}
    </p>
    <footer class="meta mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2">
      <span class="inline-flex items-center gap-1"><Icon
        name="ui-user"
        :size="16"
      />{{ author }}</span>
      <span class="ml-auto">{{ relative(note.updatedAt) }}</span>
    </footer>
  </article>
</template>
