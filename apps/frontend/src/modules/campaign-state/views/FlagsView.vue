<script setup lang="ts">
/**
 * Abenteuer › Story-Merker (game master and editors, `/k/<campaign>/abenteuer/merker`): the
 * campaign's story flags, named yes/no facts of the game ("Der Leuchtturm brennt") that storylines
 * test in conditions and suggest in effects. Each row is set or unset at once (switch, with undo);
 * "Merker anlegen" and "Bearbeiten" open `FlagDialog`; deleting asks first and is refused while a
 * storyline names the flag, which then names those storylines.
 */
import { toRefSegment } from "@dnd/contracts";
import { useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import ListToolbar from "@/components/page/ListToolbar.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { foldText } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import { type CampaignFlag, deleteCampaignFlag, updateCampaignFlag } from "../api";
import FlagDialog from "../components/FlagDialog.vue";
import { type FlagUsage, flagUsagesOf } from "../flagEditing";
import { campaignFlagsQuery } from "../queries";

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const queryClient = useQueryClient();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();

const writable = computed(() => !campaign.value?.readOnly && can("campaignState.change"));
const flags = useCampaignQuery(campaignId, (id) => campaignFlagsQuery(id));
const reload = () => (campaignId.value ? queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value, "campaign-state") }) : undefined);

const term = ref("");
const active = ref<Record<string, string[]>>({});
const sort = ref("name");
const filters = computed(() => [
  {
    key: "state",
    label: t("campaign-state.flags.filter.state"),
    options: [
      { value: "set", label: t("campaign-state.flags.set") },
      { value: "unset", label: t("campaign-state.flags.unset") },
    ],
  },
]);
const sortOptions = computed(() => [
  { value: "name", label: t("campaign-state.flags.sort.name") },
  { value: "updated", label: t("campaign-state.flags.sort.updated") },
]);
const filtered = computed(() => !!term.value.trim() || Object.values(active.value).some((values) => values.length > 0));
const rows = computed(() => {
  const needle = foldText(term.value.trim());
  const states = active.value.state ?? [];
  const compare =
    sort.value === "updated"
      ? (left: CampaignFlag, right: CampaignFlag) => right.updatedAt.localeCompare(left.updatedAt)
      : (left: CampaignFlag, right: CampaignFlag) => left.name.localeCompare(right.name);
  return (flags.data.value ?? [])
    .filter(
      (flag) =>
        (!needle || foldText(flag.name).includes(needle) || foldText(flag.description ?? "").includes(needle)) &&
        (!states.length || states.includes(flag.isSet ? "set" : "unset")),
    )
    .sort(compare);
});
const total = computed(() => flags.data.value?.length ?? 0);
const names = computed(() => (flags.data.value ?? []).map((flag) => flag.name));

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("campaign-state.flags.columns.name"), width: "55%" },
  { key: "state", label: t("campaign-state.flags.columns.state") },
  { key: "updated", label: t("campaign-state.flags.columns.updated"), class: "hidden lg:table-cell" },
]);

const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("campaign-state.flags.title") },
]);

/** Setting or unsetting at once; the toast offers to go back. */
const switching = ref<string | null>(null);
async function setFlag(flag: CampaignFlag, isSet: boolean, undo = true): Promise<void> {
  const id = campaignId.value;
  if (!id || switching.value) return;
  switching.value = flag.id;
  try {
    const saved = await updateCampaignFlag(id, flag.id, { isSet, expectedVersion: flag.version });
    toast.show(t(isSet ? "campaign-state.flags.toast.set" : "campaign-state.flags.toast.unset", { name: flag.name }), {
      ...(undo ? { action: { label: t("common.actions.undo"), run: () => setFlag(saved, !isSet, false) } } : {}),
    });
  } catch (error) {
    toast.show(t(errorMessageKey(error)), { tone: "danger" });
  } finally {
    switching.value = null;
    await reload();
  }
}

const dialogOpen = ref(false);
const editingFlag = ref<CampaignFlag | null>(null);
function openDialog(flag: CampaignFlag | null): void {
  editingFlag.value = flag;
  dialogOpen.value = true;
}

const removing = ref<CampaignFlag | null>(null);
const deleting = ref(false);
const deleteFailure = ref("");
const usages = ref<FlagUsage[] | null>(null);
const deleteOpen = computed({
  get: () => !!removing.value,
  set: (open) => {
    if (!open) removing.value = null;
  },
});
function askDelete(flag: CampaignFlag): void {
  deleteFailure.value = "";
  usages.value = null;
  removing.value = flag;
}
async function remove(): Promise<void> {
  const id = campaignId.value;
  const flag = removing.value;
  if (!id || !flag) return;
  deleting.value = true;
  try {
    await deleteCampaignFlag(id, flag.id, flag.version);
    toast.show(t("campaign-state.flags.toast.deleted", { name: flag.name }));
    removing.value = null;
  } catch (error) {
    usages.value = flagUsagesOf(error);
    deleteFailure.value = usages.value ? "" : t(errorMessageKey(error));
  } finally {
    deleting.value = false;
    await reload();
  }
}
const storylineRoute = (usage: FlagUsage) => ({
  name: "campaign-storylines-storyline",
  params: { campaign: segment.value ?? "", storyline: toRefSegment(usage.id) },
});

function menu(flag: CampaignFlag): DropdownItem[] {
  if (!writable.value) return [];
  return [
    { label: t("common.actions.edit"), icon: "aktion-bearbeiten", action: () => openDialog(flag) },
    { label: t("common.actions.delete"), icon: "aktion-loeschen", danger: true, action: () => askDelete(flag) },
  ];
}
</script>

<template>
  <ListPageHeader
    :title="t('campaign-state.flags.title')"
    icon="ui-flag"
    :subtitle="t('campaign-state.flags.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable ? t('campaign-state.flags.create') : undefined"
    @create="openDialog(null)"
  />
  <CampaignReadOnlyNote class="mb-4" />

  <InfoNote
    v-if="flags.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(flags.error.value)) }}
  </InfoNote>
  <template v-else>
    <ListToolbar
      v-model:query="term"
      v-model:active="active"
      v-model:sort="sort"
      :placeholder="t('campaign-state.flags.search')"
      :filters="filters"
      :sort-options="sortOptions"
    />
    <ResultBar
      v-if="!flags.isPending.value && total > 0"
      v-model:sort="sort"
      :views="false"
      :sort-options="sortOptions"
      :text="filtered ? t('campaign-state.flags.shown', { count: rows.length, total }) : t('campaign-state.flags.count', total, { count: total })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :caption="t('campaign-state.flags.caption')"
      :loading="flags.isPending.value"
    >
      <template #cell-name="{ row }">
        <div class="min-w-0">
          <p class="font-heading text-[1.0625rem] text-heading">
            {{ row.name }}
          </p>
          <p
            v-if="row.description"
            class="line-clamp-2 text-[0.9375rem] text-ink-2"
          >
            {{ row.description }}
          </p>
        </div>
      </template>
      <template #cell-state="{ row }">
        <div class="flex flex-col gap-0.5">
          <ToggleSwitch
            :model-value="row.isSet"
            :label="row.isSet ? t('campaign-state.flags.set') : t('campaign-state.flags.unset')"
            :aria-label="t('campaign-state.flags.switch', { name: row.name })"
            :disabled="!writable || switching === row.id"
            switch-left
            @update:model-value="setFlag(row, $event)"
          />
          <time
            v-if="row.isSet && row.setAt"
            class="text-[0.875rem] text-ink-2"
            :datetime="row.setAt"
            :title="format.date(row.setAt, 'dateTime')"
          >{{ t("campaign-state.flags.setSince", { when: format.relative(row.setAt) }) }}</time>
        </div>
      </template>
      <template #cell-updated="{ row }">
        <time
          class="text-ink-2"
          :datetime="row.updatedAt"
          :title="format.date(row.updatedAt, 'dateTime')"
        >{{ format.relative(row.updatedAt) }}</time>
      </template>
      <template #mobile="{ row }">
        <div class="flex flex-col gap-2">
          <p class="font-heading text-[1.125rem] leading-tight text-heading">
            {{ row.name }}
          </p>
          <p
            v-if="row.description"
            class="line-clamp-2 text-[0.9375rem] text-ink-2"
          >
            {{ row.description }}
          </p>
          <ToggleSwitch
            :model-value="row.isSet"
            :label="row.isSet ? t('campaign-state.flags.set') : t('campaign-state.flags.unset')"
            :aria-label="t('campaign-state.flags.switch', { name: row.name })"
            :disabled="!writable || switching === row.id"
            switch-left
            @update:model-value="setFlag(row, $event)"
          />
        </div>
      </template>
      <template #actions="{ row }">
        <DropdownMenu
          v-if="writable"
          :items="menu(row)"
          :label="t('campaign-state.flags.menu', { name: row.name })"
        />
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('campaign-state.flags.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="ui-flag"
          :text="t('campaign-state.flags.empty')"
        >
          <template
            v-if="writable"
            #action
          >
            <BaseButton
              variant="primary"
              icon="aktion-hinzufuegen"
              @click="openDialog(null)"
            >
              {{ t("campaign-state.flags.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
  </template>

  <FlagDialog
    v-if="campaignId"
    v-model="dialogOpen"
    :campaign-id="campaignId"
    :flag="editingFlag"
    :taken-names="names"
  />
  <ModalDialog
    v-model="deleteOpen"
    :title="t('campaign-state.flags.deleteTitle')"
    :busy="deleting"
  >
    <div class="flex flex-col gap-3">
      <p>{{ t("campaign-state.flags.deleteText", { name: removing?.name ?? "" }) }}</p>
      <InfoNote
        v-if="usages"
        tone="danger"
        announce
      >
        <p>{{ t("campaign-state.flags.inUse", usages.length, { count: usages.length }) }}</p>
        <ul class="mt-1 list-disc pl-5">
          <li
            v-for="usage in usages"
            :key="usage.id"
          >
            <RouterLink
              :to="storylineRoute(usage)"
              class="name-link hover:underline"
            >
              {{ usage.name }}
            </RouterLink>
          </li>
        </ul>
      </InfoNote>
      <InfoNote
        v-else-if="deleteFailure"
        tone="danger"
        announce
      >
        {{ deleteFailure }}
      </InfoNote>
    </div>
    <template #footer>
      <BaseButton
        :disabled="deleting"
        @click="removing = null"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        v-if="!usages"
        variant="danger"
        icon="aktion-loeschen"
        :loading="deleting"
        @click="remove"
      >
        {{ t("campaign-state.flags.deleteConfirm") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
