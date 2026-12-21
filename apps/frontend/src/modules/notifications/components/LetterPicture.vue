<script setup lang="ts">
/**
 * The square before a letter: the picture of what it is about (`LetterKind.picture`), else the sign
 * of its kind in a gold ring on navy. `large` in the open letter, small in the inbox's rows.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import { letterKind, type LetterSubject } from "@/core/letters";

import { letterSign } from "../letters";

const props = defineProps<{ letter: LetterSubject; large?: boolean }>();

const picture = computed(() => letterKind(props.letter.kind)?.picture);
const sign = computed(() => letterSign(props.letter.kind));
</script>

<template>
  <div
    class="flex shrink-0 items-center justify-center overflow-hidden rounded-[6px]"
    :class="large ? 'size-20 @lg:size-32' : 'size-16'"
    aria-hidden="true"
  >
    <component
      :is="picture"
      v-if="picture"
      :letter="letter"
      :large="large"
      class="size-full"
    />
    <span
      v-else
      class="flex size-full items-center justify-center bg-navy-900"
    ><span class="flex size-[70%] items-center justify-center rounded-full border-2 border-gold text-gold-light"><Icon
      :name="sign.icon"
      :size="large ? 40 : 22"
    /></span></span>
  </div>
</template>
