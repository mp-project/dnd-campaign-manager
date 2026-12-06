<script setup lang="ts">
/**
 * The section "Verlauf" of a content editor: every action on the content (its own row, asset, links
 * and pictures), newest first, with who and when and what changed (simple values as before → after,
 * the rest named). A whole action can be undone, an earlier state of the content's own row viewed
 * and restored (game master and administrators); both are new entries. Only those who may change
 * the content get its history from the API.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useCampaignInfiniteQuery, useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { useToast } from "@/core/ui/toast";
import { membersQuery } from "@/modules/campaign-memberships/queries";

import { restoreVersion, revertAction } from "../api";
import { HISTORY_FIELDS } from "../fields";
import { type ChangedField, type HistoryEntry, actionKey, contentRowOf, entriesOf, latestVersions, rowPart, shownValue, undoable } from "../model";
import { historyQuery } from "../queries";
import HistoryVersionDialog from "./HistoryVersionDialog.vue";

const props = defineProps<{ campaignId: string; assetId: string }>();
const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const queryClient = useQueryClient();
const { isGameMaster, role } = useCan();

const history = useCampaignInfiniteQuery(
  () => props.campaignId,
  (id) => ({ ...historyQuery(id, "asset", props.assetId), refetchOnMount: "always" as const }),
);
const members = useCampaignQuery(() => props.campaignId, membersQuery);

const entries = computed(() => entriesOf(history.data.value?.pages.flatMap((page) => page.data) ?? []));
const latest = computed(() => latestVersions(entries.value));
const names = computed(() => new Map((members.data.value?.data ?? []).map((member) => [member.userId, member.displayName])));
/** Administrators have no role in a campaign they aren't a member of. */
const administrator = computed(() => role.value === null);
/** Restoring a version is the game master's (and administrators'). */
const canRestore = computed(() => isGameMaster.value || administrator.value);
const hidden = computed(() => history.isError.value && isApiError(history.error.value) && history.error.value.status === 404);

function actorOf(entry: HistoryEntry): string {
  if (!entry.actorId) return t("history.system");
  return names.value.get(entry.actorId) ?? t("history.unknownActor");
}

function actionLabel(entry: HistoryEntry): string {
  if (entry.restoredFromVersion !== null) return t("history.restoredFrom", { version: entry.restoredFromVersion });
  // i18n-dynamic: history.actions.*
  return t(`history.actions.${actionKey(entry.action)}`);
}

function fieldLabel(field: string): string {
  // i18n-dynamic: history.fields.*
  return HISTORY_FIELDS.has(field) ? t(`history.fields.${field}` as never) : t("history.fields.other");
}

function partLabel(entityType: string): string {
  // i18n-dynamic: history.rows.*
  return t(`history.rows.${rowPart(entityType)}`);
}

/** A version the content's own row had before its newest one: it can be viewed and restored. */
function olderVersionOf(entry: HistoryEntry) {
  const row = contentRowOf(entry);
  if (!row) return null;
  const newest = latest.value.get(`${row.entityType}:${row.entityId}`);
  return newest !== undefined && row.version < newest ? row : null;
}

const failures = ref<Record<string, string>>({});
const undoing = ref<string | null>(null);

function undoFailure(error: unknown): string {
  if (isApiError(error)) {
    if (error.status === 412) return t("history.errors.changedSince");
    if (error.status === 409) return t("history.errors.cannotUndo");
    if (error.status === 403) return t("history.errors.notAllowed");
  }
  return t(errorMessageKey(error));
}

const undoMutation = useMutation({ mutationFn: revertAction });
async function undo(entry: HistoryEntry): Promise<void> {
  undoing.value = entry.actionId;
  failures.value = { ...failures.value, [entry.actionId]: "" };
  try {
    await undoMutation.mutateAsync(entry.actionId);
    toast.show(t("history.undoneToast"));
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId) });
  } catch (error) {
    failures.value = { ...failures.value, [entry.actionId]: undoFailure(error) };
  } finally {
    undoing.value = null;
  }
}

const viewing = ref<{ entityType: string; entityId: string; version: number } | null>(null);
const restoreFailure = ref<string | null>(null);
const restoreMutation = useMutation({
  mutationFn: (target: { entityType: string; entityId: string; version: number }) => restoreVersion(target.entityType, target.entityId, target.version),
});

function view(entry: HistoryEntry): void {
  const row = olderVersionOf(entry);
  if (!row) return;
  restoreFailure.value = null;
  viewing.value = { entityType: row.entityType, entityId: row.entityId, version: row.version };
}

async function restore(): Promise<void> {
  const target = viewing.value;
  if (!target) return;
  restoreFailure.value = null;
  try {
    await restoreMutation.mutateAsync(target);
    viewing.value = null;
    toast.show(t("history.restoredToast", { version: target.version }));
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId) });
  } catch (error) {
    restoreFailure.value = undoFailure(error);
  }
}

function changesOf(field: ChangedField) {
  return {
    before: field.previous.known ? shownValue(field.field, field.previous.value) : null,
    after: shownValue(field.field, field.value),
  };
}
</script>

<template>
  <div class="space-y-4">
    <p class="text-ink-2">
      {{ t("history.intro") }}
    </p>
    <SkeletonSwitch :loading="history.isPending.value">
      <template #skeleton>
        <div class="space-y-4">
          <div
            v-for="index in 4"
            :key="index"
            class="card-sunk space-y-2 p-4"
          >
            <Skeleton
              shape="heading"
              width="40%"
            />
            <Skeleton
              shape="text"
              :lines="2"
            />
          </div>
        </div>
      </template>
      <InfoNote v-if="hidden">
        {{ t("history.unavailable") }}
      </InfoNote>
      <InfoNote
        v-else-if="history.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(history.error.value)) }}
      </InfoNote>
      <EmptyState
        v-else-if="entries.length === 0"
        icon="ui-hourglass"
        :text="t('history.empty')"
        compact
      />
      <ol
        v-else
        class="space-y-3"
      >
        <li
          v-for="entry in entries"
          :key="entry.actionId"
          class="card-sunk space-y-2 p-4"
          :class="{ 'opacity-70': entry.undone }"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0">
              <p
                :id="`history-${entry.actionId}`"
                class="flex flex-wrap items-center gap-2 font-semibold"
              >
                <span>{{ actionLabel(entry) }}</span>
                <span
                  v-if="contentRowOf(entry)"
                  class="badge badge-neutral"
                >{{ t("history.version", { version: contentRowOf(entry)!.version }) }}</span>
                <span
                  v-if="entry.undone"
                  class="badge badge-warn"
                >{{ t("history.undone") }}</span>
              </p>
              <p class="text-ink-2">
                {{ actorOf(entry) }} ·
                <time
                  :datetime="entry.createdAt"
                  :title="format.date(entry.createdAt, 'dateTime')"
                >{{ format.relative(entry.createdAt) }}</time>
              </p>
              <p
                v-if="entry.reason"
                class="text-ink-2"
              >
                {{ t("history.reason", { reason: entry.reason }) }}
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <BaseButton
                v-if="olderVersionOf(entry)"
                size="sm"
                variant="ghost"
                icon="aktion-ansehen"
                :aria-describedby="`history-${entry.actionId}`"
                :disabled="undoing !== null"
                data-track="history.entry.view"
                @click="view(entry)"
              >
                {{ t("history.view") }}
              </BaseButton>
              <BaseButton
                v-if="undoable(entry, administrator)"
                size="sm"
                variant="ghost"
                icon="ui-refresh"
                :aria-describedby="`history-${entry.actionId}`"
                :loading="undoing === entry.actionId"
                :disabled="undoing !== null && undoing !== entry.actionId"
                data-track="history.entry.undo"
                @click="undo(entry)"
              >
                {{ t("history.undo") }}
              </BaseButton>
            </div>
          </div>
          <ul
            v-if="!entry.creation"
            class="space-y-1"
          >
            <template
              v-for="row in entry.rows"
              :key="row.eventId"
            >
              <li
                v-if="row.created"
                class="text-ink-2"
              >
                {{ t("history.created", { part: partLabel(row.entityType) }) }}
              </li>
              <li
                v-for="field in row.fields"
                v-else
                :key="`${row.eventId}:${field.field}`"
                class="flex flex-wrap items-baseline gap-x-2"
              >
                <span class="font-semibold">
                  <template v-if="rowPart(row.entityType) === 'assetLink' || rowPart(row.entityType) === 'assetMedia'">{{ partLabel(row.entityType) }}: </template>{{ fieldLabel(field.field) }}
                </span>
                <span
                  v-if="field.redacted"
                  class="text-ink-3"
                >{{ t("history.hidden") }}</span>
                <span
                  v-else-if="field.kind === 'position'"
                  class="text-ink-2"
                >{{ t("history.position") }}</span>
                <span
                  v-else-if="changesOf(field).after.kind === 'complex' || changesOf(field).before?.kind === 'complex'"
                  class="text-ink-2"
                >{{ t("history.changed") }}</span>
                <span
                  v-else
                  class="flex flex-wrap items-center gap-1"
                >
                  <template
                    v-for="(shown, side) in changesOf(field)"
                    :key="side"
                  >
                    <template v-if="shown !== null">
                      <Icon
                        v-if="side === 'after' && changesOf(field).before !== null"
                        name="ui-chevron-right"
                        :size="16"
                        class="text-ink-3"
                      />
                      <span
                        :class="side === 'before' ? 'text-ink-3 line-through' : ''"
                      >
                        <span class="sr-only">{{ side === "before" ? t("history.before") : t("history.after") }}</span>
                        <StatusBadge
                          v-if="shown.kind === 'status'"
                          :status="shown.status"
                        />
                        <template v-else-if="shown.kind === 'empty'">{{ t("history.emptyValue") }}</template>
                        <template v-else-if="shown.kind === 'flag'">{{ shown.on ? t("history.yes") : t("history.no") }}</template>
                        <template v-else-if="shown.kind === 'text'">{{ shown.text }}</template>
                      </span>
                    </template>
                  </template>
                </span>
              </li>
            </template>
          </ul>
          <InfoNote
            v-if="failures[entry.actionId]"
            tone="danger"
            announce
          >
            {{ failures[entry.actionId] }}
          </InfoNote>
        </li>
      </ol>
      <div
        v-if="history.hasNextPage.value"
        class="flex justify-center"
      >
        <BaseButton
          :loading="history.isFetchingNextPage.value"
          data-track="history.more"
          @click="history.fetchNextPage()"
        >
          {{ t("history.more") }}
        </BaseButton>
      </div>
    </SkeletonSwitch>
    <HistoryVersionDialog
      v-if="viewing"
      :campaign-id="campaignId"
      :entity-type="viewing.entityType"
      :entity-id="viewing.entityId"
      :version="viewing.version"
      :can-restore="canRestore"
      :busy="restoreMutation.isPending.value"
      :failure="restoreFailure"
      @close="viewing = null"
      @restore="restore"
    />
  </div>
</template>
