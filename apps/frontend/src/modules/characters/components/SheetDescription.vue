<script setup lang="ts">
/**
 * Who the character is: alignment, age, size and weight, appearance, personality, ideals, bonds,
 * flaws and backstory; game master and editors also their notes. With `editable` each value opens
 * the value editor; appearance and backstory are Markdown, shown as the server renders them and
 * edited in place.
 */
import { computed, toRef } from "vue";

import EditableValue from "@/components/base/EditableValue.vue";
import RichTextField from "@/components/editor/RichTextField.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ALIGNMENTS } from "@/core/rules/vocabulary";
import { editValues } from "@/core/ui/valueEditor";

import type { FullCharacter } from "../api";
import { useCharacterPatch } from "../sheetEditing";
import SheetHeading from "./SheetHeading.vue";

const props = defineProps<{ character: FullCharacter; editable: boolean; seesGmNotes: boolean }>();
const { t } = useAppI18n();
const rules = useRuleLabels();
const { campaignId } = useCurrentCampaign();
const editing = useCharacterPatch(campaignId, toRef(props, "character") as never);

type TextKey = "age" | "height" | "weight" | "personality" | "ideals" | "bonds" | "flaws" | "gmNotes";
type MarkdownKey = "appearance" | "backstory";
type LongKey = "personality" | "ideals" | "bonds" | "flaws";
const SHORT: TextKey[] = ["age", "height", "weight"];
const LONG: LongKey[] = ["personality", "ideals", "bonds", "flaws"];
/** The limits of the API (`CharacterBaseSchema`). */
const MAX: Record<TextKey | MarkdownKey, number> = {
  age: 60,
  height: 60,
  weight: 60,
  appearance: 5000,
  personality: 5000,
  ideals: 5000,
  bonds: 5000,
  flaws: 5000,
  backstory: 50000,
  gmNotes: 50000,
};

const ICONS = { appearance: "ui-user", backstory: "ui-scroll", personality: "ui-message", ideals: "ui-flag", bonds: "ui-heart", flaws: "ui-alert" } as const;
// i18n-dynamic: characters.fields.*
const label = (key: string) => t(`characters.fields.${key}` as never);

function editText(anchor: HTMLElement, key: TextKey): void {
  const long = !SHORT.includes(key);
  const validate = (value: string | number | boolean) => (String(value).trim().length > MAX[key] ? t("characters.sheet.tooLong", { max: MAX[key] }) : "");
  editValues(anchor, {
    title: label(key),
    fields: [
      long
        ? { key: "value", label: label(key), type: "textarea", value: props.character[key] ?? "", rows: key === "gmNotes" ? 12 : 5, full: true, validate }
        : { key: "value", label: label(key), type: "text", value: props.character[key] ?? "", validate },
    ],
    onSave: (values) => editing.patch({ [key]: String(values.value).trim() || null }),
  });
}

function editAlignment(anchor: HTMLElement): void {
  editValues(anchor, {
    title: label("alignment"),
    fields: [
      {
        key: "value",
        label: label("alignment"),
        type: "select",
        value: props.character.alignment ?? "",
        options: [{ value: "", label: t("characters.sheet.none") }, ...ALIGNMENTS.map((value) => ({ value, label: rules.alignment(value) }))],
      },
    ],
    onSave: (values) => editing.patch({ alignment: (values.value || null) as FullCharacter["alignment"] }),
  });
}

const htmlOf = computed(() => ({ appearance: props.character.appearanceHtml, backstory: props.character.backstoryHtml }));
</script>

<template>
  <div class="@container flex flex-col gap-6">
    <dl class="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
      <div class="card-sunk p-3">
        <dt class="text-[0.8125rem] text-ink-2">
          {{ label("alignment") }}
        </dt>
        <dd>
          <EditableValue
            :editable="editable"
            :label="t('characters.sheet.editValue', { value: label('alignment') })"
            @edit="editAlignment"
          >
            <span :class="!character.alignment && 'text-ink-3'">{{ character.alignment ? rules.alignment(character.alignment) : "–" }}</span>
          </EditableValue>
        </dd>
      </div>
      <div
        v-for="key in SHORT"
        :key="key"
        class="card-sunk p-3"
      >
        <dt class="text-[0.8125rem] text-ink-2">
          {{ label(key) }}
        </dt>
        <dd>
          <EditableValue
            :editable="editable"
            :label="t('characters.sheet.editValue', { value: label(key) })"
            @edit="editText($event, key)"
          >
            <span :class="!character[key] && 'text-ink-3'">{{ character[key] ?? "–" }}</span>
          </EditableValue>
        </dd>
      </div>
    </dl>

    <section
      v-for="key in (['appearance', 'backstory'] as const)"
      :key="key"
    >
      <SheetHeading
        class="mb-2"
        :icon="ICONS[key]"
        :title="label(key)"
      />
      <RichTextField
        :value="character[key]"
        :html="htmlOf[key]"
        :editable="editable"
        :label="label(key)"
        :empty="t('characters.sheet.empty')"
        :max-length="MAX[key]"
        :save="(markdown) => editing.patch({ [key]: markdown.trim() || null })"
      />
    </section>

    <div class="grid gap-4 @2xl:grid-cols-2">
      <section
        v-for="key in LONG"
        :key="key"
        class="card-sunk p-4"
      >
        <SheetHeading
          class="mb-1.5"
          :icon="ICONS[key]"
          :title="label(key)"
        />
        <EditableValue
          :editable="editable"
          block
          :label="t('characters.sheet.editValue', { value: label(key) })"
          @edit="editText($event, key)"
        >
          <span
            class="whitespace-pre-line"
            :class="!character[key] && 'text-ink-3'"
          >{{ character[key] ?? t("characters.sheet.empty") }}</span>
        </EditableValue>
      </section>
    </div>

    <section
      v-if="seesGmNotes"
      class="card-sunk p-4"
    >
      <h3 class="mb-1 font-semibold">
        {{ label("gmNotes") }}
      </h3>
      <EditableValue
        :editable="editable"
        block
        :label="t('characters.sheet.editValue', { value: label('gmNotes') })"
        @edit="editText($event, 'gmNotes')"
      >
        <span
          class="whitespace-pre-line"
          :class="!character.gmNotes && 'text-ink-3'"
        >{{ character.gmNotes ?? t("characters.sheet.empty") }}</span>
      </EditableValue>
    </section>
  </div>
</template>
