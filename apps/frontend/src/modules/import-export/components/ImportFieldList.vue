<script setup lang="ts">
/**
 * The fields of one kind's records as the backend describes them (`importGuide.json`): the fields
 * naming other entries first, then every field with type, allowed values and limits, nested ones
 * indented below their field. Shared by the import drawer's format dialog and the public help page,
 * so it asks the API nothing.
 */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import { campaignReferenceText, type GuideCampaignFile, type GuideKind, guideFields, type GuideReference, type ImportGuide, referenceText } from "../guide";

/** `campaign`: told as a data file of a whole campaign, where every kind has its own file. */
const props = defineProps<{ guide: ImportGuide; kind: GuideKind | GuideCampaignFile; kindName: string; campaign?: boolean }>();

// i18n-dynamic: import-export.guide.types.*
const { t } = useAppI18n();
const fields = computed(() => guideFields(props.kind.schema));
const namedText = (reference: GuideReference) => (props.campaign ? campaignReferenceText : referenceText)(props.guide, reference, t).replaceAll("`", "");

/** A field's type in words: `Text`, `Liste`, `id` …, several joined. */
function typeText(type: string): string {
  return type
    .split(" | ")
    .map((part) => (["string", "number", "integer", "boolean", "array", "object", "values", "id"].includes(part) ? t(`import-export.guide.types.${part}` as "import-export.guide.types.any") : t("import-export.guide.types.any")))
    .join(" · ");
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <section>
      <h4 class="eyebrow mb-1.5">
        {{ t("import-export.guide.references") }}
      </h4>
      <p
        v-if="kind.references.length === 0"
        class="meta"
      >
        {{ t("import-export.guide.noReferences") }}
      </p>
      <dl
        v-else
        class="grid gap-x-3 gap-y-1 text-[0.875rem] md:grid-cols-[auto_1fr]"
      >
        <template
          v-for="reference in kind.references"
          :key="reference.path"
        >
          <dt><code class="font-semibold break-all text-heading">{{ reference.path }}</code></dt>
          <dd class="mb-1 text-ink-2 md:mb-0">
            {{ namedText(reference) }}
          </dd>
        </template>
      </dl>
    </section>

    <section>
      <h4 class="eyebrow mb-1.5">
        {{ t("import-export.guide.fieldsTitle", { kind: kindName }) }}
      </h4>
      <ul class="divide-y divide-line rounded-card border border-line bg-parchment-card text-[0.875rem]">
        <li
          v-for="field in fields"
          :key="field.path"
          class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-1.5 pe-3"
          :style="{ paddingInlineStart: `${0.75 + field.depth * 1.25}rem` }"
        >
          <code class="font-semibold text-heading">{{ field.name }}</code>
          <span class="text-ink-2">{{ typeText(field.type) }}</span>
          <span
            v-if="field.limits"
            class="num text-ink-3"
          >{{ field.limits }}</span>
          <Badge
            v-if="field.required"
            tone="warn"
          >
            {{ t("import-export.guide.required") }}
          </Badge>
          <p
            v-if="field.values.length > 0"
            class="basis-full break-words text-ink-2"
          >
            {{ t("import-export.guide.values", { values: field.values.join(", ") }) }}
          </p>
        </li>
      </ul>
      <p class="meta mt-1.5">
        {{ t("import-export.guide.deeper") }}
      </p>
    </section>
  </div>
</template>
