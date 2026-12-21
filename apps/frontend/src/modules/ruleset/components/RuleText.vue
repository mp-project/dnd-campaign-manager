<script setup lang="ts">
/** A text of the rules as paragraphs and lists, with the search term marked. */
import { computed } from "vue";

import { blocksOf } from "../rulebook";
import MarkedText from "./MarkedText";

const props = withDefaults(defineProps<{ text: string; term?: string }>(), { term: "" });
const blocks = computed(() => blocksOf(props.text));
</script>

<template>
  <div class="grid gap-2.5">
    <template
      v-for="(block, index) in blocks"
      :key="index"
    >
      <ul
        v-if="block.kind === 'list'"
        class="grid list-disc gap-1 pl-5"
      >
        <li
          v-for="(item, itemIndex) in block.items"
          :key="itemIndex"
        >
          <MarkedText
            :text="item"
            :term="term"
          />
        </li>
      </ul>
      <p v-else>
        <MarkedText
          :text="block.text"
          :term="term"
        />
      </p>
    </template>
  </div>
</template>
