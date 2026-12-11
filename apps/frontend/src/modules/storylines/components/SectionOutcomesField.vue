<script setup lang="ts">
/**
 * What the group can do in a scene (bribe, persuade, fight): the outcomes the storyline's ways
 * start from. An outcome a way starts from can't go; an end has none.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";

import { blankOutcome, type SectionForm } from "../sectionEditing";

const form = defineModel<SectionForm>("form", { required: true });
const props = defineProps<{
  errors: Record<string, string>;
  /** Outcomes a way of the storyline starts from. */
  usedKeys: ReadonlySet<string>;
  linear: boolean;
}>();

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";
</script>

<template>
  <InfoNote v-if="form.kind === 'END'">
    {{ t("storylines.editor.endHasNoOutcomes") }}
  </InfoNote>
  <fieldset
    v-else
    class="flex min-w-0 flex-col gap-3"
  >
    <legend class="text-sm font-semibold text-ink">
      {{ t("storylines.editor.outcomes") }}
    </legend>
    <p class="meta">
      {{ linear ? t("storylines.editor.outcomesHintLinear") : t("storylines.editor.outcomesHint") }}
    </p>
    <p
      v-if="error('outcomes')"
      class="text-danger"
      role="alert"
    >
      {{ error("outcomes") }}
    </p>
    <p
      v-if="!form.outcomes.length"
      class="text-ink-2"
    >
      {{ t("storylines.editor.noOutcomes") }}
    </p>
    <div
      v-for="(outcome, index) in form.outcomes"
      :key="outcome.key"
      class="flex items-start gap-2"
    >
      <FormField
        v-slot="f"
        :label="t('storylines.editor.outcome', { n: index + 1 })"
        name="outcomes"
        required
        :hint="usedKeys.has(outcome.key) ? t('storylines.editor.outcomeInUse') : undefined"
        :error="error(`outcomes.${outcome.key}.label`)"
        class="min-w-0 flex-1"
      >
        <TextInput
          :id="f.id"
          v-model="outcome.label"
          :placeholder="t('storylines.editor.outcomePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="mt-7"
        :label="t('storylines.editor.removeOutcome', { n: index + 1 })"
        :disabled="usedKeys.has(outcome.key)"
        @click="form.outcomes = form.outcomes.filter((entry) => entry.key !== outcome.key)"
      />
    </div>
    <BaseButton
      icon="aktion-hinzufuegen"
      size="sm"
      class="self-start"
      :disabled="linear && form.outcomes.length >= 1"
      @click="form.outcomes = [...form.outcomes, blankOutcome(form.outcomes)]"
    >
      {{ t("storylines.editor.addOutcome") }}
    </BaseButton>
  </fieldset>
</template>
