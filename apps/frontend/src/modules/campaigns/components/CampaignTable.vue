<script setup lang="ts">
/**
 * The dashboard's campaigns as a list: name with the start of its description (and why the search
 * found it), role (`showRole`: left out where the section already says it), ruleset, game state,
 * members and (where wide enough) when the campaign itself last changed, "Öffnen" as an icon at the
 * end; a table on desktop, records on mobile (`DataTable`). The row opens the campaign too.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Badge from "@/components/base/Badge.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import { type Campaign, campaignHomePath } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { CampaignSearchMatch } from "../api";
import RoleBadge from "./RoleBadge.vue";

type Row = Campaign & { memberCount?: number };

const props = defineProps<{
  campaigns: Row[];
  rulesetNames: ReadonlyMap<string, string>;
  matches: ReadonlyMap<string, CampaignSearchMatch | null | undefined>;
  caption: string;
  /** Whether to show the account's role (false under "Von dir erstellt", where every row leads). */
  showRole?: boolean;
}>();
const { t } = useAppI18n();
const { relative, date } = useFormat();

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("campaigns.table.name") },
  ...(props.showRole ? [{ key: "role", label: t("campaigns.table.role"), width: "9rem" }] : []),
  { key: "ruleset", label: t("campaigns.table.ruleset"), width: "12rem" },
  { key: "status", label: t("campaigns.table.status"), width: "10rem" },
  { key: "members", label: t("campaigns.table.members"), width: "7rem", class: "num" },
  // Only where the column is wide (the dashboard's sections are `@container`s), else names wrap.
  { key: "updated", label: t("campaigns.table.updated"), width: "9rem", class: "hidden @5xl:table-cell" },
]);
const matchHint = (row: Row) => {
  const member = props.matches.get(row.id)?.member;
  if (!member) return "";
  return member.isOwner
    ? t("campaigns.dashboard.matchedGameMaster", { name: member.displayName })
    : t("campaigns.dashboard.matchedMember", { name: member.displayName });
};
</script>

<template>
  <DataTable
    :columns="columns"
    :rows="campaigns"
    :caption="caption"
    :row-to="(row) => campaignHomePath(row)"
  >
    <template #cell-name="{ row }">
      <RouterLink
        :to="campaignHomePath(row)"
        class="name-link"
      >
        {{ row.name }}
      </RouterLink>
      <span
        v-if="row.description"
        class="meta block max-w-[60ch] truncate"
        :title="row.description"
      >{{ row.description }}</span>
      <span
        v-if="matchHint(row)"
        class="meta block"
      >{{ matchHint(row) }}</span>
    </template>
    <template #cell-role="{ row }">
      <RoleBadge
        v-if="row.role"
        :role="row.role!"
      />
    </template>
    <template #cell-ruleset="{ row }">
      <Badge
        v-if="rulesetNames.get(row.rulesetId)"
        tone="outline"
        icon="nav-regelwerk"
      >
        {{ rulesetNames.get(row.rulesetId) }}
      </Badge>
    </template>
    <template #cell-status="{ row }">
      <StatusBadge :status="row.status" />
    </template>
    <template #cell-members="{ row }">
      {{ row.memberCount ?? "—" }}
    </template>
    <template #cell-updated="{ row }">
      <time
        :datetime="row.updatedAt"
        :title="date(row.updatedAt, 'dateTime')"
        class="text-ink-2"
      >{{ relative(row.updatedAt) }}</time>
    </template>
    <template #mobile="{ row }">
      <span class="flex min-w-0 flex-col gap-1.5">
        <RouterLink
          :to="campaignHomePath(row)"
          class="name-link text-[1.0625rem]"
        >{{ row.name }}</RouterLink>
        <span class="flex flex-wrap items-center gap-1.5">
          <RoleBadge
            v-if="row.role && showRole"
            :role="row.role!"
          />
          <StatusBadge
            v-if="row.status !== 'ACTIVE'"
            :status="row.status"
          />
          <span
            v-if="row.memberCount !== undefined"
            class="meta"
          >{{ t("campaigns.card.members", row.memberCount!, { count: row.memberCount }) }}</span>
        </span>
      </span>
    </template>
    <template #actions="{ row }">
      <BaseButton
        variant="ghost"
        size="sm"
        icon="aktion-ansehen"
        icon-only
        :to="campaignHomePath(row)"
        :label="t('campaigns.card.openLabel', { name: row.name })"
      />
    </template>
  </DataTable>
</template>
