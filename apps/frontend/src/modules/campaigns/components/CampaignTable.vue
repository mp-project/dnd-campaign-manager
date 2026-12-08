<script setup lang="ts">
/**
 * The dashboard's campaigns as a list: name (with why the search found it), role, ruleset, game
 * state and members, "Öffnen" at the end; a table on desktop, records on mobile (`DataTable`). The
 * row opens the campaign too.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Badge from "@/components/base/Badge.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import { type Campaign, campaignHomePath } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

import type { CampaignSearchMatch } from "../api";
import RoleBadge from "./RoleBadge.vue";

type Row = Campaign & { memberCount?: number };

const props = defineProps<{
  campaigns: Row[];
  rulesetNames: ReadonlyMap<string, string>;
  matches: ReadonlyMap<string, CampaignSearchMatch | null | undefined>;
  caption: string;
}>();
const { t } = useAppI18n();

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("campaigns.table.name") },
  { key: "role", label: t("campaigns.table.role"), width: "9rem" },
  { key: "ruleset", label: t("campaigns.table.ruleset"), width: "12rem" },
  { key: "status", label: t("campaigns.table.status"), width: "9rem" },
  { key: "members", label: t("campaigns.table.members"), width: "8rem", class: "num" },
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
    <template #mobile="{ row }">
      <span class="flex min-w-0 flex-col gap-1.5">
        <RouterLink
          :to="campaignHomePath(row)"
          class="name-link text-[1.0625rem]"
        >{{ row.name }}</RouterLink>
        <span class="flex flex-wrap items-center gap-1.5">
          <RoleBadge
            v-if="row.role"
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
        size="sm"
        icon="aktion-ansehen"
        :to="campaignHomePath(row)"
        :aria-label="t('campaigns.card.openLabel', { name: row.name })"
      >
        {{ t("campaigns.card.open") }}
      </BaseButton>
    </template>
  </DataTable>
</template>
