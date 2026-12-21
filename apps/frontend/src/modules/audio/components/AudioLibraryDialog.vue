<script setup lang="ts">
/**
 * Choosing files the campaign already has (its audio library, `GET …/media?kind=audio`) to attach
 * them to a playlist or sound, so a file is uploaded once and used in several places. Files already
 * attached here (`exclude`) aren't offered. `single` picks one file (a sound), else several in the
 * order they were ticked.
 */
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { foldText } from "@/core/search/settledTerm";
import FileScanBadge from "@/modules/media/components/FileScanBadge.vue";

import type { LibraryFile } from "../api";
import { clockOf } from "../player/mixer";
import { audioLibraryQuery } from "../queries";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ campaignId: string; exclude: readonly string[]; single?: boolean; busy?: boolean }>();
const emit = defineEmits<{ choose: [files: LibraryFile[]] }>();

const { t } = useAppI18n();
const library = useCampaignQuery(
  computed(() => props.campaignId),
  (id) => audioLibraryQuery(id),
  () => open.value,
);
const term = ref("");
const chosen = ref<string[]>([]);
watch(open, (isOpen) => {
  if (isOpen) {
    term.value = "";
    chosen.value = [];
  }
});

const nameOf = (file: LibraryFile) => file.title ?? file.originalName;
const offered = computed(() => {
  const folded = foldText(term.value.trim());
  return (library.data.value ?? [])
    // A file still being scanned may be attached already (it plays once clean); a blocked one never.
    .filter((file) => (file.status === "READY" || file.status === "PENDING") && !props.exclude.includes(file.id))
    .filter((file) => !folded || foldText(`${nameOf(file)} ${file.originalName}`).includes(folded));
});

function toggle(file: LibraryFile, on: boolean): void {
  if (props.single) chosen.value = on ? [file.id] : [];
  else chosen.value = on ? [...chosen.value.filter((id) => id !== file.id), file.id] : chosen.value.filter((id) => id !== file.id);
}

function choose(): void {
  const byId = new Map((library.data.value ?? []).map((file) => [file.id, file]));
  emit(
    "choose",
    chosen.value.map((id) => byId.get(id)).filter((file): file is LibraryFile => !!file),
  );
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('audio.library.title')"
    width="640px"
    :busy="busy"
  >
    <p class="mb-3 text-ink-2">
      {{ single ? t("audio.library.introSingle") : t("audio.library.intro") }}
    </p>
    <TextInput
      v-model="term"
      type="search"
      icon="aktion-suchen"
      :placeholder="t('audio.library.search')"
      :aria-label="t('audio.library.search')"
      class="mb-3"
    />
    <InfoNote
      v-if="library.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(library.error.value)) }}
    </InfoNote>
    <SkeletonSwitch
      v-else
      :loading="library.isPending.value"
    >
      <template #skeleton>
        <div class="flex flex-col gap-2">
          <Skeleton
            v-for="n in 4"
            :key="n"
            shape="block"
            class="h-12"
          />
        </div>
      </template>
      <EmptyState
        v-if="offered.length === 0"
        compact
        icon="ui-music"
        :text="term.trim() ? t('audio.library.noMatch') : t('audio.library.empty')"
      />
      <ul
        v-else
        class="max-h-[50vh] divide-y divide-line overflow-y-auto border-y border-line"
      >
        <li
          v-for="file in offered"
          :key="file.id"
          class="flex items-center gap-3 py-2"
        >
          <CheckBox
            :model-value="chosen.includes(file.id)"
            :label="nameOf(file)"
            :description="file.title ? file.originalName : undefined"
            class="min-w-0 flex-1"
            @update:model-value="toggle(file, $event)"
          />
          <FileScanBadge
            :status="file.status"
            class="shrink-0"
          />
          <span class="meta num shrink-0 text-right">
            {{ file.durationSeconds === null ? "–" : clockOf(file.durationSeconds) }}
            <span class="block">{{ file.usageCount ? t("audio.library.used", file.usageCount, { count: file.usageCount }) : t("audio.library.unused") }}</span>
          </span>
        </li>
      </ul>
    </SkeletonSwitch>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-hinzufuegen"
        :loading="busy"
        :disabled="chosen.length === 0"
        @click="choose"
      >
        {{ single ? t("audio.library.chooseOne") : t("audio.library.choose", chosen.length, { count: chosen.length }) }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
