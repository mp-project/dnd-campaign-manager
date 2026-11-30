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
const rows = computed(() => props.campaigns as unknown as Record<string, unknown>[]);
const asCampaign = (row: Record<string, unknown>) => row as unknown as Row;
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
    :rows="rows"
    :caption="caption"
    :row-to="(row) => campaignHomePath(asCampaign(row))"
  >
    <template #cell-name="{ row }">
      <RouterLink
        :to="campaignHomePath(asCampaign(row))"
        class="name-link"
      >
        {{ asCampaign(row).name }}
      </RouterLink>
      <span
        v-if="matchHint(asCampaign(row))"
        class="meta block"
      >{{ matchHint(asCampaign(row)) }}</span>
    </template>
    <template #cell-role="{ row }">
      <RoleBadge
        v-if="asCampaign(row).role"
        :role="asCampaign(row).role!"
      />
    </template>
    <template #cell-ruleset="{ row }">
      <Badge
        v-if="rulesetNames.get(asCampaign(row).rulesetId)"
        tone="outline"
        icon="nav-regelwerk"
      >
        {{ rulesetNames.get(asCampaign(row).rulesetId) }}
      </Badge>
    </template>
    <template #cell-status="{ row }">
      <StatusBadge :status="asCampaign(row).status" />
    </template>
    <template #cell-members="{ row }">
      {{ asCampaign(row).memberCount ?? "—" }}
    </template>
    <template #mobile="{ row }">
      <span class="flex min-w-0 flex-col gap-1.5">
        <RouterLink
          :to="campaignHomePath(asCampaign(row))"
          class="name-link text-[1.0625rem]"
        >{{ asCampaign(row).name }}</RouterLink>
        <span class="flex flex-wrap items-center gap-1.5">
          <RoleBadge
            v-if="asCampaign(row).role"
            :role="asCampaign(row).role!"
          />
          <StatusBadge
            v-if="asCampaign(row).status !== 'ACTIVE'"
            :status="asCampaign(row).status"
          />
          <span
            v-if="asCampaign(row).memberCount !== undefined"
            class="meta"
          >{{ t("campaigns.card.members", asCampaign(row).memberCount!, { count: asCampaign(row).memberCount }) }}</span>
        </span>
      </span>
    </template>
    <template #actions="{ row }">
      <BaseButton
        size="sm"
        icon="aktion-ansehen"
        :to="campaignHomePath(asCampaign(row))"
        :aria-label="t('campaigns.card.openLabel', { name: asCampaign(row).name })"
      >
        {{ t("campaigns.card.open") }}
      </BaseButton>
    </template>
  </DataTable>
</template>
