<script setup lang="ts">
/**
 * One state of the content's own row ("Stand ansehen"): its values at that version, simple ones as
 * they were, texts in full, rule parts by their number of entries. Restoring is offered here, so
 * the dialog is also the question before it (only for those the API lets restore).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";

import { HISTORY_FIELDS, historyFieldKey } from "../fields";
import { shownValue } from "../model";
import { versionQuery } from "../queries";

const props = defineProps<{
  campaignId: string;
  entityType: string;
  entityId: string;
  version: number;
  canRestore: boolean;
  busy: boolean;
  failure: string | null;
}>();
const emit = defineEmits<{ close: []; restore: [] }>();
const { t } = useAppI18n();

const loaded = useCampaignQuery(
  () => props.campaignId,
  (id) => versionQuery(id, props.entityType, props.entityId, props.version),
);

type Line = { field: string; label: string; value: ReturnType<typeof shownValue>; text: string | null; count: number | null };

const lines = computed<Line[]>(() =>
  Object.entries(loaded.data.value?.values ?? {})
    .filter(([field]) => HISTORY_FIELDS.has(field))
    .map(([field, value]) => ({
      field,
      // i18n-dynamic: history.fields.*
      label: t(historyFieldKey(props.entityType, field) as never),
      value: shownValue(field, value),
      text: typeof value === "string" ? value : null,
      count: Array.isArray(value) ? value.length : null,
    })),
);
const incomplete = computed(() =>
  (loaded.data.value?.incomplete ?? [])
    .filter((field) => HISTORY_FIELDS.has(field))
    // i18n-dynamic: history.fields.*
    .map((field) => t(historyFieldKey(props.entityType, field) as never)),
);
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="t('history.versionTitle', { version })"
    width="640px"
    :busy="busy"
    @update:model-value="(open) => !open && emit('close')"
  >
    <SkeletonSwitch :loading="loaded.isPending.value">
      <template #skeleton>
        <div class="space-y-3">
          <Skeleton
            v-for="index in 6"
            :key="index"
            shape="text"
          />
        </div>
      </template>
      <InfoNote
        v-if="loaded.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value)) }}
      </InfoNote>
      <div
        v-else
        class="space-y-4"
      >
        <dl class="grid gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,12rem)_1fr]">
          <template
            v-for="line in lines"
            :key="line.field"
          >
            <dt class="font-semibold text-ink-2">
              {{ line.label }}
            </dt>
            <dd class="min-w-0">
              <span
                v-if="line.value.kind === 'empty'"
                class="text-ink-3"
              >{{ t("history.emptyValue") }}</span>
              <span v-else-if="line.value.kind === 'flag'">{{ line.value.on ? t("history.yes") : t("history.no") }}</span>
              <StatusBadge
                v-else-if="line.value.kind === 'status'"
                :status="line.value.status"
              />
              <span v-else-if="line.value.kind === 'text'">{{ line.value.text }}</span>
              <p
                v-else-if="line.text !== null"
                class="whitespace-pre-wrap break-words"
              >
                {{ line.text }}
              </p>
              <span
                v-else-if="line.count !== null"
                class="text-ink-2"
              >{{ t("history.entries", line.count, { count: line.count }) }}</span>
              <span
                v-else
                class="text-ink-2"
              >{{ t("history.present") }}</span>
            </dd>
          </template>
        </dl>
        <InfoNote
          v-if="incomplete.length > 0"
          tone="warn"
        >
          {{ t("history.incomplete", { fields: incomplete.join(", ") }) }}
        </InfoNote>
        <InfoNote
          v-if="failure"
          tone="danger"
          announce
        >
          {{ failure }}
        </InfoNote>
        <p
          v-if="canRestore"
          class="text-ink-2"
        >
          {{ t("history.restoreHint") }}
        </p>
      </div>
    </SkeletonSwitch>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="emit('close')"
      >
        {{ t("common.actions.close") }}
      </BaseButton>
      <BaseButton
        v-if="canRestore && !loaded.isError.value"
        variant="primary"
        icon="ui-refresh"
        :loading="busy"
        :disabled="incomplete.length > 0 || loaded.isPending.value"
        data-track="history.version.restore"
        @click="emit('restore')"
      >
        {{ t("history.restoreVersion") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
