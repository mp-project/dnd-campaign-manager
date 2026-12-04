<script setup lang="ts">
/**
 * Somebody else saved the same content meanwhile (412, or a live change of a field being typed
 * in). The input is still in the form; the note says so and offers both ways: reload (drop one's
 * own input, take the new version) or keep (save one's own changes over the new version). Read out
 * when it appears. See `useVersionedForm`.
 * Both buttons are secondary: the form's own save stays the one primary action. While the note is
 * there that save sends nothing; each try bumps `asked`, and the note takes the focus and asks for
 * the choice.
 */
import { nextTick, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

const props = defineProps<{ busy?: boolean; asked?: number }>();
const emit = defineEmits<{ reload: []; keep: [] }>();
const { t } = useAppI18n();
const root = ref<HTMLElement | null>(null);

watch(
  () => props.asked ?? 0,
  async (asked, before) => {
    if (asked <= (before ?? 0)) return;
    await nextTick();
    root.value?.focus({ preventScroll: true });
    root.value?.scrollIntoView?.({ block: "nearest" });
  },
);
</script>

<template>
  <div
    ref="root"
    role="alert"
    tabindex="-1"
    class="flex flex-col gap-3 rounded-control bg-warn-soft px-4 py-3 text-[0.9375rem] text-warn focus-visible:outline-none"
  >
    <p class="flex items-start gap-3">
      <Icon
        name="ui-alert"
        :size="20"
        class="mt-0.5 shrink-0"
      />
      <span>
        <strong class="block">{{ t("common.conflict.title") }}</strong>
        {{ t("common.conflict.body") }} {{ t("common.conflict.keptHint") }}
        <strong
          v-if="asked"
          class="mt-2 block"
        >{{ t("common.conflict.decide") }}</strong>
      </span>
    </p>
    <div class="flex flex-col gap-2 sm:flex-row sm:justify-end">
      <BaseButton
        size="sm"
        :disabled="busy"
        @click="emit('reload')"
      >
        {{ t("common.conflict.reload") }}
      </BaseButton>
      <BaseButton
        size="sm"
        icon="aktion-speichern"
        :disabled="busy"
        @click="emit('keep')"
      >
        {{ t("common.conflict.keepMine") }}
      </BaseButton>
    </div>
  </div>
</template>
