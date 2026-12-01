<script setup lang="ts">
/**
 * The fields of a note, by part: `content` (title, category, status, summary, text), `audience`
 * (who reads it, the selected players, pinning) and `gm` (GM notes). The game master's drawer shows
 * one part per section, the players' editor all of them. Only the author changes the audience;
 * players open notes to others only while the game master allows it (`canShare`).
 */
import { computed } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { useMentionSource } from "@/core/content/mentionSource";
import { VISIBILITY } from "@/core/ui/visibility";

import type { NoteVisibility } from "../api";
import { CATEGORY_ICON, NOTE_CATEGORIES, NOTE_VISIBILITIES, SHARING, VISIBILITY_OF } from "../model";
import type { NoteForm } from "../noteEditing";

export type Reader = { userId: string; displayName: string };

const form = defineModel<NoteForm>("form", { required: true });
const props = defineProps<{
  errors: { name: string; summary: string; visibleTo: string };
  part: "content" | "audience" | "gm" | "all";
  /** Other players who may be named as readers (not the author). */
  players: Reader[];
  /** Every member of the campaign (game master included), to mention with `@`. */
  members?: Reader[];
  /** The viewer wrote the note (or is writing a new one): only then the audience can change. */
  isAuthor: boolean;
  /** Players may share only while the game master allows it; game master and editors always. */
  canShare: boolean;
  withGmNotes: boolean;
  /** Campaign whose content the text mentions (`@`); suggestions come from its search. */
  campaignId: string | null;
}>();

const { t } = useAppI18n();
const show = (part: "content" | "audience" | "gm") => props.part === "all" || props.part === part;

// i18n-dynamic: notes.categories.*
const categoryOptions = computed(() => NOTE_CATEGORIES.map((value) => ({ value, label: t(`notes.categories.${value}`) })));
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
/** A visibility the viewer may pick now; one that is stored already stays selectable. */
const allowed = (value: NoteVisibility) => props.canShare || !SHARING.has(value);
// i18n-dynamic: common.visibility.*
const label = (value: NoteVisibility) => t(`common.visibility.${VISIBILITY_OF[value]}.label`);
const hint = (value: NoteVisibility) => t(`common.visibility.${VISIBILITY_OF[value]}.hint`);

// Mentions: what this member used last, then members and the content kinds; lore first in lore.
const mentions = useMentionSource({
  campaignId: () => props.campaignId,
  members: () => props.members ?? [],
  prefer: () => (form.value.category === "LORE" ? "lore" : "notes"),
});

function toggleReader(userId: string, on: boolean): void {
  form.value.visibleTo = on ? [...form.value.visibleTo, userId] : form.value.visibleTo.filter((id) => id !== userId);
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="show('content')">
      <FormField
        v-slot="f"
        :label="t('notes.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('notes.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('notes.editor.category')"
          name="category"
        >
          <SelectInput
            :id="f.id"
            v-model="form.category"
            :options="categoryOptions"
            :icon="CATEGORY_ICON[form.category]"
          />
        </FormField>
        <FormField
          :label="t('notes.editor.status')"
          name="status"
          :hint="t('notes.editor.statusHint')"
        >
          <SegmentedControl
            v-model="form.status"
            :options="statusOptions"
            :label="t('notes.editor.status')"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('notes.editor.summary')"
        name="summary"
        :hint="t('notes.editor.summaryHint')"
        :error="errors.summary"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('notes.editor.content')"
        name="content"
        :hint="t('notes.editor.contentHint')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.content"
          :placeholder="t('notes.editor.contentPlaceholder')"
          :mentions="campaignId ? mentions : null"
        />
      </FormField>
    </template>

    <template v-if="show('audience')">
      <fieldset class="flex flex-col gap-2">
        <legend class="label mb-1">
          {{ t("notes.editor.visibility") }}
        </legend>
        <InfoNote
          v-if="!isAuthor"
          icon="ui-lock"
        >
          {{ t("notes.editor.authorDecides") }}
        </InfoNote>
        <InfoNote
          v-else-if="!canShare"
          icon="ui-lock"
        >
          {{ t("notes.editor.sharingOff") }}
        </InfoNote>
        <label
          v-for="value in NOTE_VISIBILITIES"
          :key="value"
          class="flex cursor-pointer items-start gap-3 rounded-control border px-3 py-2"
          :class="[
            form.visibility === value ? 'border-primary bg-primary-soft' : 'border-line',
            (!isAuthor || (!allowed(value) && form.visibility !== value)) && 'cursor-not-allowed opacity-60',
          ]"
        >
          <input
            v-model="form.visibility"
            type="radio"
            name="note-visibility"
            :value="value"
            class="mt-1"
            :disabled="!isAuthor || (!allowed(value) && form.visibility !== value)"
          >
          <Icon
            :name="VISIBILITY[VISIBILITY_OF[value]].icon"
            :size="20"
            class="mt-0.5 shrink-0 text-brand"
          />
          <span class="flex flex-col">
            <span class="font-semibold text-heading">{{ label(value) }}</span>
            <span class="meta">{{ hint(value) }}</span>
          </span>
        </label>
      </fieldset>
      <FormField
        v-if="form.visibility === 'SELECTED'"
        :label="t('notes.editor.readers')"
        name="visibleTo"
        :hint="t('notes.editor.readersHint')"
        :error="errors.visibleTo"
      >
        <p
          v-if="players.length === 0"
          class="meta"
        >
          {{ t("notes.editor.noPlayers") }}
        </p>
        <div
          v-else
          class="flex flex-col gap-1"
        >
          <CheckBox
            v-for="player in players"
            :key="player.userId"
            :model-value="form.visibleTo.includes(player.userId)"
            :label="player.displayName"
            :disabled="!isAuthor"
            @update:model-value="toggleReader(player.userId, $event)"
          />
        </div>
      </FormField>
      <ToggleSwitch
        v-model="form.pinned"
        :label="t('notes.editor.pinned')"
        :description="t('notes.editor.pinnedHint')"
      />
    </template>

    <FormField
      v-if="show('gm') && withGmNotes"
      v-slot="f"
      :label="t('notes.editor.gmNotes')"
      name="gmNotes"
      :hint="t('notes.editor.gmNotesHint')"
    >
      <TextArea
        :id="f.id"
        v-model="form.gmNotes"
        :rows="6"
      />
    </FormField>
  </div>
</template>
