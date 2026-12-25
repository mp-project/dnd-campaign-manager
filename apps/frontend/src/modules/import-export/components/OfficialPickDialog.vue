<script setup lang="ts">
/**
 * Single pieces of one kind of the official content to take over (from a list's „Übernehmen ›
 * Einzelne aus dem Regelwerk …“): listed by name, what the campaign holds already marked and not
 * choosable. Taking them over starts an import of the chosen pieces with what they name and opens
 * the campaign's import drawer, where it is confirmed like any import.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { cachePolicy } from "@/core/api/cachePolicy";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { foldText } from "@/core/search/settledTerm";

import { listOfficialEntries, startOfficialContent } from "../api";
import { useImportErrorText } from "../errors";
import type { OfficialPickRequest } from "../officialPickRequest";

const MAX_CHOSEN = 200;

const props = defineProps<{ request: OfficialPickRequest }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const errorText = useImportErrorText();

const entries = useQuery({
  queryKey: campaignKey(props.request.campaignId, "imports", "official-entries", props.request.kind),
  queryFn: () => listOfficialEntries(props.request.campaignId, props.request.kind),
  ...cachePolicy("live"),
});

const term = ref("");
const chosen = ref<string[]>([]);
const chosenSet = computed(() => new Set(chosen.value));
const rows = computed(() => entries.data.value?.data ?? []);
const shown = computed(() => {
  const folded = foldText(term.value.trim());
  return folded ? rows.value.filter((row) => foldText(row.name).includes(folded)) : rows.value;
});
const tooMany = computed(() => chosen.value.length > MAX_CHOSEN);

function toggle(assetId: string, on: boolean): void {
  chosen.value = on ? [...chosen.value, assetId] : chosen.value.filter((id) => id !== assetId);
}

const take = useMutation({
  mutationFn: () => startOfficialContent(props.request.campaignId, { assetIds: chosen.value }),
  onSuccess: (row) => {
    void queryClient.invalidateQueries({ queryKey: campaignKey(props.request.campaignId, "imports") });
    emit("close");
    void router.push({ name: "campaign-settings-data-import", params: { campaign: route.params.campaign }, query: { import: row.id } });
  },
});
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="t('import-export.officialPick.title')"
    width="640px"
    full-on-mobile
    :busy="take.isPending.value"
    @update:model-value="emit('close')"
  >
    <div class="grid gap-4">
      <p class="text-ink-2">
        {{ t("import-export.officialPick.intro") }}
      </p>
      <InfoNote
        v-if="take.isError.value"
        tone="danger"
        announce
      >
        {{ errorText(take.error.value) }}
      </InfoNote>
      <TextInput
        v-model="term"
        type="search"
        :aria-label="t('import-export.officialPick.search')"
        :placeholder="t('import-export.officialPick.search')"
      />
      <SkeletonSwitch :loading="entries.isPending.value">
        <template #skeleton>
          <div class="grid gap-2">
            <Skeleton
              v-for="index in 6"
              :key="index"
              shape="text"
            />
          </div>
        </template>
        <InfoNote
          v-if="entries.isError.value"
          tone="danger"
        >
          {{ t(errorMessageKey(entries.error.value)) }}
        </InfoNote>
        <ul
          v-else-if="shown.length"
          class="grid max-h-[24rem] gap-1 overflow-y-auto rounded-card border border-line p-2"
          :aria-label="t('import-export.officialPick.list')"
        >
          <li
            v-for="row in shown"
            :key="row.assetId"
            class="flex items-start justify-between gap-3"
          >
            <CheckBox
              :model-value="chosenSet.has(row.assetId)"
              :label="row.name"
              :description="row.summary ?? undefined"
              :disabled="row.held"
              @update:model-value="(on: boolean) => toggle(row.assetId, on)"
            />
            <Badge
              v-if="row.held"
              class="shrink-0"
            >
              {{ t("import-export.officialPick.held") }}
            </Badge>
          </li>
        </ul>
        <EmptyState
          v-else
          compact
          icon="nav-regelwerk"
          :text="rows.length ? t('import-export.officialPick.none') : t('import-export.officialPick.empty')"
        />
      </SkeletonSwitch>
      <p
        v-if="tooMany"
        class="text-sm text-danger"
        role="alert"
      >
        {{ t("import-export.officialPick.tooMany", { max: MAX_CHOSEN }) }}
      </p>
    </div>
    <template #footer>
      <BaseButton
        :disabled="take.isPending.value"
        @click="emit('close')"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-import"
        :disabled="chosen.length === 0 || tooMany"
        :loading="take.isPending.value"
        data-track="import-export.officialPick.take"
        @click="take.mutate()"
      >
        {{ t("import-export.officialPick.take", chosen.length, { count: chosen.length }) }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
