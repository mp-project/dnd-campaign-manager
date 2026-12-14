<script setup lang="ts">
/**
 * The navy banner at the top of a campaign's overview: ruleset, name, role, state and since when.
 * The game master's overview changes name and state in the value editor (`editable`); the player
 * view only shows them. Slot `facts` adds a line below, `actions` buttons on the right (player view:
 * game master, sessions played, characters and "Mein Charakter").
 */
import EditableValue from "@/components/base/EditableValue.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import WingSeal from "@/components/layout/WingSeal.vue";
import type { Campaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import RoleBadge from "./RoleBadge.vue";

defineProps<{ campaign: Campaign; rulesetName: string; editable?: boolean }>();
const emit = defineEmits<{ editName: [anchor: HTMLElement]; editStatus: [anchor: HTMLElement] }>();

const { t } = useAppI18n();
const { date } = useFormat();
</script>

<template>
  <section class="relative mb-5 overflow-hidden rounded-card border border-gold bg-navy-950 text-parchment">
    <WingSeal
      :size="220"
      tone="navy"
      class="pointer-events-none absolute -top-10 -right-10 opacity-40"
    />
    <div class="relative flex flex-col gap-4 p-4 md:flex-row md:items-end md:p-6">
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <p
          v-if="rulesetName"
          class="eyebrow text-gold-light"
        >
          {{ t("campaigns.overview.eyebrow", { ruleset: rulesetName }) }}
        </p>
        <h1 class="page-title text-parchment-card! min-w-0 break-words">
          <EditableValue
            :editable="editable"
            :label="t('campaigns.overview.edit.name')"
            @edit="(anchor) => emit('editName', anchor)"
          >
            {{ campaign.name }}
          </EditableValue>
        </h1>
        <div class="flex flex-wrap items-center gap-2">
          <RoleBadge
            v-if="campaign.role"
            :role="campaign.role"
          />
          <EditableValue
            v-if="editable"
            :label="t('campaigns.overview.edit.status')"
            @edit="(anchor) => emit('editStatus', anchor)"
          >
            <StatusBadge :status="campaign.status" />
          </EditableValue>
          <StatusBadge
            v-else-if="campaign.status !== 'ACTIVE'"
            :status="campaign.status"
          />
          <StatusBadge
            v-if="campaign.archivedAt"
            status="ARCHIVED"
          />
          <span class="text-[0.9375rem] text-parchment/80">{{ t("campaigns.overview.createdAt", { date: date(campaign.createdAt) }) }}</span>
        </div>
        <p
          v-if="$slots.facts"
          class="text-[0.9375rem] text-parchment/90"
        >
          <slot name="facts" />
        </p>
      </div>
      <div
        v-if="$slots.actions"
        class="flex shrink-0 flex-wrap gap-2 rounded-control bg-navy-950"
      >
        <!-- On the banner's ground, so the seal behind doesn't run through the buttons. -->
        <slot name="actions" />
      </div>
    </div>
  </section>
</template>
