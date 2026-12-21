<script setup lang="ts">
/**
 * The plain fields of a monster, one part per editor section: `basics` (name, epithet for players,
 * summary, challenge rating with its experience, habitats, status), `knowledge` (what players know
 * of a shared monster, the stat block areas revealed at full knowledge, and a short list of what
 * players see at the chosen level) and `texts` (description, the game master's notes).
 */
import { computed } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { CHALLENGE_RATING_CODES } from "@/core/rules/vocabulary";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import type { MonsterHabitat, RevealedSection } from "../api";
import { MONSTER_HABITATS, MONSTER_KNOWLEDGE_LEVELS, REVEALED_SECTIONS } from "../model";
import { challengeOf, type MonsterForm } from "../monsterEditing";

const form = defineModel<MonsterForm>("form", { required: true });
const props = defineProps<{
  errors: Record<string, string>;
  part: "basics" | "knowledge" | "texts";
}>();

// i18n-dynamic: monsters.habitats.*, monsters.knowledge.*, monsters.sections.*, monsters.editor.knowledgeHints.*, monsters.editor.seen.*
const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const format = useFormat();
const error = (path: string) => props.errors[path] ?? "";

const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
const challengeOptions = computed(() =>
  CHALLENGE_RATING_CODES.map((value) => ({
    value,
    label: t("monsters.editor.challengeOption", { rating: value, experience: format.number(challengeOf(value).experience) }),
  })),
);
const knowledgeOptions = computed(() => MONSTER_KNOWLEDGE_LEVELS.map((value) => ({ value, label: t(`monsters.knowledge.${value}`) })));

function toggle<T extends string>(list: T[], value: T, on: boolean, order: readonly T[]): T[] {
  return order.filter((entry) => (entry === value ? on : list.includes(entry)));
}
const setHabitat = (habitat: MonsterHabitat, on: boolean) => (form.value.habitats = toggle(form.value.habitats, habitat, on, MONSTER_HABITATS));
const setSection = (section: RevealedSection, on: boolean) =>
  (form.value.revealedSections = toggle(form.value.revealedSections, section, on, REVEALED_SECTIONS));

/** What players see of the monster at the chosen level, and what they don't (as the API's player view decides). */
const seen = computed(() => {
  const level = form.value.knowledge;
  const always = ["name", "epithet", "summary", "description", "picture", "sizeType"];
  const known = level === "APPEARANCE" ? [] : ["alignment", "challenge", "habitats", "languages"];
  const revealed = level === "FULL" ? form.value.revealedSections : [];
  const hidden = REVEALED_SECTIONS.filter((section) => !revealed.includes(section));
  return {
    shown: format.list([...[...always, ...known].map((key) => t(`monsters.editor.seen.${key}` as never)), ...revealed.map((section) => t(`monsters.sections.${section}`))]),
    hidden: format.list([
      ...(level === "APPEARANCE" ? ["alignment", "challenge", "habitats", "languages"].map((key) => t(`monsters.editor.seen.${key}` as never)) : []),
      ...hidden.map((section) => t(`monsters.sections.${section}`)),
      ...["hitPoints", "abilities", "loot", "gmNotes"].map((key) => t(`monsters.editor.seen.${key}` as never)),
    ]),
  };
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('monsters.editor.name')"
        name="name"
        required
        :error="error('name')"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('monsters.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('monsters.editor.epithet')"
        name="epithet"
        :hint="t('monsters.editor.epithetHint')"
        :error="error('epithet')"
      >
        <TextInput
          :id="f.id"
          v-model="form.epithet"
          :placeholder="t('monsters.editor.epithetPlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('monsters.editor.summary')"
        name="summary"
        :hint="t('monsters.editor.summaryHint')"
        :error="error('summary')"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('monsters.editor.challenge')"
          name="challengeRating"
          :hint="t('monsters.editor.challengeHint')"
        >
          <SelectInput
            :id="f.id"
            v-model="form.challengeRating"
            :options="challengeOptions"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('monsters.editor.experience')"
          name="experiencePoints"
          :hint="t('monsters.editor.experienceHint', { value: format.number(challengeOf(form.challengeRating).experience) })"
          :error="error('experiencePoints')"
        >
          <TextInput
            :id="f.id"
            v-model="form.experiencePoints"
            inputmode="numeric"
            :placeholder="format.number(challengeOf(form.challengeRating).experience)"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <fieldset class="flex flex-col gap-1">
        <legend class="text-sm font-semibold text-ink">
          {{ t("monsters.editor.habitats") }}
        </legend>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-x-4">
          <CheckBox
            v-for="habitat in MONSTER_HABITATS"
            :key="habitat"
            :model-value="form.habitats.includes(habitat)"
            :label="t(`monsters.habitats.${habitat}`)"
            @update:model-value="(on: boolean) => setHabitat(habitat, on)"
          />
        </div>
      </fieldset>
      <FormField
        :label="t('monsters.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('monsters.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('monsters.editor.status')"
        />
      </FormField>
    </template>

    <template v-else-if="part === 'knowledge'">
      <FormField
        :label="t('monsters.editor.knowledge')"
        name="knowledge"
        :hint="t(`monsters.editor.knowledgeHints.${form.knowledge}`)"
      >
        <SegmentedControl
          v-model="form.knowledge"
          :options="knowledgeOptions"
          :label="t('monsters.editor.knowledge')"
        />
      </FormField>
      <fieldset class="flex flex-col gap-1">
        <legend class="text-sm font-semibold text-ink">
          {{ t("monsters.editor.revealed") }}
        </legend>
        <p class="meta">
          {{ form.knowledge === "FULL" ? t("monsters.editor.revealedHint") : t("monsters.editor.revealedOnlyFull") }}
        </p>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-x-4">
          <CheckBox
            v-for="section in REVEALED_SECTIONS"
            :key="section"
            :model-value="form.revealedSections.includes(section)"
            :label="t(`monsters.sections.${section}`)"
            @update:model-value="(on: boolean) => setSection(section, on)"
          />
        </div>
      </fieldset>
      <InfoNote>
        <p v-if="form.audience === 'GM' || form.status === 'DRAFT'">
          {{ t("monsters.editor.seenNotShared") }}
        </p>
        <p>{{ t("monsters.editor.seenShown", { list: seen.shown }) }}</p>
        <p>{{ t("monsters.editor.seenHidden", { list: seen.hidden }) }}</p>
      </InfoNote>
    </template>

    <template v-else>
      <FormField
        v-slot="f"
        :label="t('monsters.editor.description')"
        name="description"
        :hint="t('monsters.editor.descriptionHint')"
        :error="error('description')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.description"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('monsters.editor.gmNotes')"
        name="gmNotes"
        :hint="t('monsters.editor.gmNotesHint')"
        :error="error('gmNotes')"
      >
        <TextArea
          :id="f.id"
          v-model="form.gmNotes"
          :rows="4"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </template>
  </div>
</template>
