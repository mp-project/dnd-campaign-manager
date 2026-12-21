<script setup lang="ts">
/**
 * The overview of a content in the window beside its list: the first tab, the editor is the second
 * (`editTo`, only for those who may change it). The default slot is the content's body, `actions`
 * stand in the head, `footer` holds what the overview offers beyond that.
 */
import type { RouteLocationRaw } from "vue-router";

import type { IconName } from "@/components/base/iconNames";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";

const open = defineModel<boolean>({ required: true });
defineProps<{ title: string; icon: IconName; status?: string; editTo?: RouteLocationRaw }>();
const slots = defineSlots<{ default(): unknown; actions?(): unknown; footer?(): unknown }>();
</script>

<template>
  <EditorDrawer
    v-if="open"
    window
    :title="title"
    :icon="icon"
    :status="status"
    :sections="[]"
    :edit-to="editTo"
    :close-with="() => (open = false)"
  >
    <template #actions>
      <slot name="actions" />
    </template>
    <div class="flex max-w-5xl flex-col">
      <slot />
    </div>
    <template
      v-if="slots.footer"
      #footer
    >
      <slot name="footer" />
    </template>
  </EditorDrawer>
</template>
