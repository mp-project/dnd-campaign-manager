<script setup lang="ts">
/**
 * The variants of a scene: the same scene told differently depending on the story so far. One tab
 * per variant (their order is the priority: at the table the first whose condition holds counts,
 * else the scene itself), each with a name, a condition (written in the condition editor) and the
 * parts it has of its own: read-aloud text, description, GM notes, steps. A part it doesn't have is
 * "like the scene"; "Anpassen" copies the scene's part to change it, "Wie Standard" drops it again.
 * Outcomes, ways and effects are the scene's for every variant.
 */
import { computed, nextTick, ref, watch } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import TabNav from "@/components/page/TabNav.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { campaignFlagsQuery } from "@/modules/campaign-state/queries";

import type { Storyline } from "../api";
import { type ConditionNames, useConditionReferences, useConditionText } from "../conditions";
import { LIMITS, moved } from "../editorShared";
import { blankVariant, type SectionForm, VARIANT_PARTS, type VariantPart, type VariantRow } from "../sectionEditing";
import ConditionEditorDialog from "./conditions/ConditionEditorDialog.vue";
import SectionStepsField from "./SectionStepsField.vue";

const form = defineModel<SectionForm>("form", { required: true });
const props = defineProps<{ campaignId: string; errors: Record<string, string>; storyline: Pick<Storyline, "sections" | "references"> }>();

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";

const selected = ref(form.value.variants[0]?.key ?? "");
const variant = computed(() => form.value.variants.find((row) => row.key === selected.value) ?? null);
const index = computed(() => form.value.variants.findIndex((row) => row.key === selected.value));
// A variant removed (or the form reloaded) leaves the first one open.
watch(
  () => form.value.variants.map((row) => row.key).join(),
  () => {
    if (!variant.value) selected.value = form.value.variants[0]?.key ?? "";
  },
);

const hasError = (key: string) => Object.keys(props.errors).some((path) => path.startsWith(`variants.${key}.`));
// A refused save opens the first variant with an error, so the message at its field shows.
watch(
  () => form.value.variants.find((row) => hasError(row.key))?.key,
  (key) => {
    if (key && !hasError(selected.value)) selected.value = key;
  },
);

/** A tab per variant, numbered by priority; one with an error carries a sign and says so. */
const tabs = computed(() =>
  form.value.variants.map((row, at) => {
    const label = t("storylines.variants.tab", { n: at + 1, name: row.label.trim() || t("storylines.variants.unnamed") });
    return hasError(row.key)
      ? { id: row.key, label: t("storylines.variants.tabInvalid", { tab: label }), icon: "ui-alert" as const }
      : { id: row.key, label };
  }),
);

function add(): void {
  const row = blankVariant(form.value.variants, t("storylines.variants.newLabel", { n: form.value.variants.length + 1 }));
  form.value.variants = [...form.value.variants, row];
  selected.value = row.key;
}

type Focusable = { $el?: HTMLElement } | null;
const addButton = ref<Focusable>(null);
const earlierButton = ref<Focusable>(null);
const laterButton = ref<Focusable>(null);
const focus = (target: Focusable) => (target?.$el ?? null)?.focus({ preventScroll: true });

/** Removes a variant; focus goes to "Variante hinzufügen" (the panel it was in is gone). */
function remove(row: VariantRow): void {
  form.value.variants = form.value.variants.filter((entry) => entry.key !== row.key);
  void nextTick(() => focus(addButton.value));
}

/** Moves the open variant; focus stays on the arrow, or the other one once it reached an end. */
function move(by: -1 | 1): void {
  if (index.value < 0) return;
  form.value.variants = moved(form.value.variants, index.value, by);
  void nextTick(() => {
    const atEnd = by < 0 ? index.value <= 0 : index.value === form.value.variants.length - 1;
    const same = by < 0 ? earlierButton.value : laterButton.value;
    const other = by < 0 ? laterButton.value : earlierButton.value;
    focus(atEnd ? other : same);
  });
}

/** Takes the scene's part over into the variant, to change it there. */
function adapt(row: VariantRow, part: VariantPart): void {
  if (part === "steps") row.steps = form.value.steps.map((step) => ({ ...step }));
  else row[part] = form.value[part];
}

function likeScene(row: VariantRow, part: VariantPart): void {
  row[part] = null;
}

// i18n-dynamic: storylines.variants.parts.*
const partLabel = (part: VariantPart) => t(`storylines.variants.parts.${part}`);
/** What the scene has, shown dimmed while the variant keeps it. */
function sceneText(part: Exclude<VariantPart, "steps">): string {
  const text = form.value[part].trim();
  return text ? (text.length > 240 ? `${text.slice(0, 240)}…` : text) : t("storylines.variants.sceneEmpty");
}

const flagsQuery = useCampaignQuery(() => props.campaignId, campaignFlagsQuery);
const references = useConditionReferences(
  () => props.campaignId,
  () => props.storyline.references,
  () => form.value.variants.map((row) => row.condition),
);
const names = computed<ConditionNames>(() => ({ sections: props.storyline.sections, references: references.value, flags: flagsQuery.data.value ?? [] }));
const conditionText = useConditionText(() => names.value);
const conditionOpen = ref(false);
</script>

<template>
  <fieldset class="flex min-w-0 flex-col gap-4">
    <legend class="text-sm font-semibold text-ink">
      {{ t("storylines.variants.title") }}
    </legend>
    <p class="meta">
      {{ t("storylines.variants.hint") }}
    </p>
    <p
      v-if="error('variants')"
      class="text-danger"
      role="alert"
    >
      {{ error("variants") }}
    </p>
    <div class="flex flex-col items-start gap-2 md:flex-row md:items-end">
      <TabNav
        v-if="tabs.length"
        v-model="selected"
        :tabs="tabs"
        :label="t('storylines.variants.tabsLabel')"
        variant="plain"
        class="w-full min-w-0 md:flex-1"
      />
      <p
        v-else
        class="flex-1 text-ink-2"
      >
        {{ t("storylines.variants.none") }}
      </p>
      <BaseButton
        ref="addButton"
        icon="aktion-hinzufuegen"
        size="sm"
        class="shrink-0"
        :disabled="form.variants.length >= LIMITS.variants"
        :aria-describedby="form.variants.length >= LIMITS.variants ? 'variants-full' : undefined"
        @click="add"
      >
        {{ t("storylines.variants.add") }}
      </BaseButton>
    </div>
    <p
      v-if="form.variants.length >= LIMITS.variants"
      id="variants-full"
      class="meta -mt-2"
    >
      {{ t("storylines.variants.full", { max: LIMITS.variants }) }}
    </p>

    <div
      v-if="variant"
      :key="variant.key"
      class="card-sunk flex flex-col gap-4 p-3"
    >
      <div class="flex items-start gap-2">
        <FormField
          v-slot="f"
          :label="t('storylines.variants.label')"
          name="variants"
          required
          :error="error(`variants.${variant.key}.label`)"
          class="min-w-0 flex-1"
        >
          <TextInput
            :id="f.id"
            v-model="variant.label"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <div class="mt-7 flex shrink-0">
          <IconButton
            ref="earlierButton"
            icon="ui-chevron-left"
            size="sm"
            :label="t('storylines.variants.earlier')"
            :disabled="index <= 0"
            @click="move(-1)"
          />
          <IconButton
            ref="laterButton"
            icon="ui-chevron-right"
            size="sm"
            :label="t('storylines.variants.later')"
            :disabled="index === form.variants.length - 1"
            @click="move(1)"
          />
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            :label="t('storylines.variants.remove', { name: variant.label })"
            @click="remove(variant)"
          />
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <p class="text-sm font-semibold text-ink">
          {{ t("storylines.variants.condition") }}
        </p>
        <p
          class="text-sm"
          :class="variant.condition ? 'text-ink' : 'text-ink-3'"
        >
          {{ variant.condition ? conditionText.short(variant.condition) : t("storylines.variants.noCondition") }}
        </p>
        <p
          v-if="error(`variants.${variant.key}.condition`)"
          class="text-sm text-danger"
          role="alert"
        >
          {{ error(`variants.${variant.key}.condition`) }}
        </p>
        <BaseButton
          :icon="variant.condition ? 'aktion-bearbeiten' : 'aktion-hinzufuegen'"
          size="sm"
          class="self-start"
          @click="conditionOpen = true"
        >
          {{ variant.condition ? t("storylines.conditionEditor.edit") : t("storylines.conditionEditor.add") }}
        </BaseButton>
      </div>
      <InfoNote class="!mt-0">
        {{ index === 0 ? t("storylines.variants.priorityFirst") : t("storylines.variants.priority", index, { count: index }) }}
      </InfoNote>

      <section
        v-for="part in VARIANT_PARTS"
        :key="part"
        class="flex flex-col gap-2 border-t border-line pt-3"
        :aria-label="partLabel(part)"
      >
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-sm font-semibold text-ink">
            {{ partLabel(part) }}
          </h3>
          <Badge v-if="variant[part] === null">
            {{ t("storylines.variants.likeScene") }}
          </Badge>
          <span class="flex-1" />
          <BaseButton
            v-if="variant[part] === null"
            size="xs"
            icon="aktion-bearbeiten"
            @click="adapt(variant, part)"
          >
            {{ t("storylines.variants.adapt") }}
          </BaseButton>
          <BaseButton
            v-else
            size="xs"
            variant="ghost"
            @click="likeScene(variant, part)"
          >
            {{ t("storylines.variants.backToScene") }}
          </BaseButton>
        </div>
        <template v-if="variant[part] === null">
          <p
            v-if="part !== 'steps'"
            class="whitespace-pre-line text-sm text-ink-3"
          >
            {{ sceneText(part) }}
          </p>
          <p
            v-else
            class="text-sm text-ink-3"
          >
            {{ t("storylines.variants.sceneSteps", form.steps.length, { count: form.steps.length }) }}
          </p>
        </template>
        <FormField
          v-else-if="part === 'readAloud' || part === 'description'"
          v-slot="f"
          :label="partLabel(part)"
          name="variants"
          :error="error(`variants.${variant.key}.${part}`)"
          class="[&_label.label]:sr-only"
        >
          <RichTextEditor
            :id="f.id"
            :aria-label="partLabel(part)"
            :model-value="variant[part] ?? ''"
            :invalid="f.invalid"
            @update:model-value="variant[part] = $event"
          />
        </FormField>
        <FormField
          v-else-if="part === 'gmNotes'"
          v-slot="f"
          :label="partLabel(part)"
          name="variants"
          :error="error(`variants.${variant.key}.gmNotes`)"
          class="[&_label.label]:sr-only"
        >
          <TextArea
            :id="f.id"
            :model-value="variant.gmNotes ?? ''"
            :rows="4"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            @update:model-value="variant.gmNotes = String($event)"
          />
        </FormField>
        <SectionStepsField
          v-else-if="variant.steps"
          v-model:steps="variant.steps"
          :campaign-id="campaignId"
          :errors="errors"
          :at="`variants.${variant.key}.steps`"
          name="variants"
          bare
        />
      </section>
    </div>

    <ConditionEditorDialog
      v-if="variant"
      v-model="conditionOpen"
      :campaign-id="campaignId"
      :storyline="storyline"
      :condition="variant.condition"
      :subtitle="t('storylines.variants.conditionSubtitle', { name: variant.label })"
      purpose="VARIANT"
      @apply="variant && (variant.condition = $event)"
    />
  </fieldset>
</template>
