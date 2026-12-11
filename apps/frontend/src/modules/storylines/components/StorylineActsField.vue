<script setup lang="ts">
/**
 * The acts of a storyline: title and summary, moved up and down (their order is the order of the
 * story). An act holding active scenes can't go; its scenes move to another act first.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";

import type { StorylineSectionSummary } from "../api";
import { moved } from "../editorShared";
import { blankAct, type StorylineForm } from "../storylineEditing";

const form = defineModel<StorylineForm>("form", { required: true });
const props = defineProps<{ errors: Record<string, string>; sections: readonly StorylineSectionSummary[] }>();

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";

/** Active scenes per act key. */
const scenesIn = computed(() => {
  const counts = new Map<string, number>();
  for (const section of props.sections) {
    if (section.status === "ARCHIVED" || !section.actKey) continue;
    counts.set(section.actKey, (counts.get(section.actKey) ?? 0) + 1);
  }
  return counts;
});
</script>

<template>
  <fieldset class="flex min-w-0 flex-col gap-3">
    <legend class="text-sm font-semibold text-ink">
      {{ t("storylines.editor.acts") }}
    </legend>
    <p class="meta">
      {{ t("storylines.editor.actsHint") }}
    </p>
    <p
      v-if="error('acts')"
      class="text-danger"
      role="alert"
    >
      {{ error("acts") }}
    </p>
    <p
      v-if="!form.acts.length"
      class="text-ink-2"
    >
      {{ t("storylines.editor.noActs") }}
    </p>
    <div
      v-for="(act, index) in form.acts"
      :key="act.key"
      class="card-sunk flex flex-col gap-3 p-3"
    >
      <div class="flex items-start gap-2">
        <FormField
          v-slot="f"
          :label="t('storylines.editor.act', { n: index + 1 })"
          name="acts"
          required
          :error="error(`acts.${act.key}.title`)"
          class="min-w-0 flex-1"
        >
          <TextInput
            :id="f.id"
            v-model="act.title"
            :placeholder="t('storylines.editor.actPlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <div class="mt-7 flex shrink-0">
          <IconButton
            icon="ui-chevron-up"
            size="sm"
            :label="t('storylines.editor.moveUp', { n: index + 1 })"
            :disabled="index === 0"
            @click="form.acts = moved(form.acts, index, -1)"
          />
          <IconButton
            icon="ui-chevron-down"
            size="sm"
            :label="t('storylines.editor.moveDown', { n: index + 1 })"
            :disabled="index === form.acts.length - 1"
            @click="form.acts = moved(form.acts, index, 1)"
          />
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            :label="t('storylines.editor.removeAct', { n: index + 1 })"
            :disabled="!!scenesIn.get(act.key)"
            @click="form.acts = form.acts.filter((entry) => entry.key !== act.key)"
          />
        </div>
      </div>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.actSummary')"
        name="acts"
        :error="error(`acts.${act.key}.summary`)"
      >
        <TextInput
          :id="f.id"
          v-model="act.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <p
        v-if="scenesIn.get(act.key)"
        class="meta"
      >
        {{ t("storylines.editor.actInUse", scenesIn.get(act.key) ?? 0, { count: scenesIn.get(act.key) ?? 0 }) }}
      </p>
    </div>
    <BaseButton
      icon="aktion-hinzufuegen"
      size="sm"
      class="self-start"
      @click="form.acts = [...form.acts, blankAct(form.acts)]"
    >
      {{ t("storylines.editor.addAct") }}
    </BaseButton>
  </fieldset>
</template>
