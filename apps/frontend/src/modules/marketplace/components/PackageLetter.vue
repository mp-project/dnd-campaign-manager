<script setup lang="ts">
/**
 * Below a letter about a decision on one of the author's packages (approved, rejected, approval
 * taken back, locked): the way to the library, where the package and its versions stand („Im Marktplatz veröffentlicht“).
 */
import { useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import { useAppI18n } from "@/core/i18n";
import type { LetterSubject } from "@/core/letters";

defineProps<{ letter: LetterSubject }>();
const emit = defineEmits<{ done: [] }>();

const { t } = useAppI18n();
const router = useRouter();

function open(): void {
  void router.push({ name: "library" });
  emit("done");
}
</script>

<template>
  <BaseButton
    variant="primary"
    icon="nav-marketplace"
    data-track="marketplace.own.fromLetter"
    @click="open"
  >
    {{ t("marketplace.own.fromLetter") }}
  </BaseButton>
</template>
