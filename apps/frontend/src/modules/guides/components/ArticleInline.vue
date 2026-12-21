<script setup lang="ts">
/** One line of a guide: text, emphasis and links to other guides, templates and tools. */
import type { Inline, LinkKind } from "../articles/articleText";
import { useGuideLinks } from "../guidePages";

defineProps<{ text: readonly Inline[] }>();

const { articleLinks, templateLinks, toolLinks } = useGuideLinks();
const links = { guide: articleLinks, template: templateLinks, tool: toolLinks };
const targetOf = (kind: LinkKind, id: string) => links[kind]().find((link) => link.id === id)?.to ?? "";
</script>

<template>
  <template
    v-for="(part, index) in text"
    :key="index"
  >
    <RouterLink
      v-if="part.kind === 'link'"
      data-track="articles.link"
      :data-track-detail="`${part.to}-${part.id}`"
      :to="targetOf(part.to, part.id)"
      class="font-semibold text-brand underline underline-offset-2"
    >
      {{ part.text }}
    </RouterLink>
    <strong
      v-else-if="part.kind === 'strong'"
      class="font-semibold text-heading"
    >{{ part.text }}</strong>
    <em v-else-if="part.kind === 'em'">{{ part.text }}</em>
    <template v-else>
      {{ part.text }}
    </template>
  </template>
</template>
