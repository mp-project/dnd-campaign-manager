<script setup lang="ts">
/**
 * The table rules for reading (player view): house rules as safe HTML, lines and veils, the
 * safety tools with what they mean, further notes. Parts that are empty don't show.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { useAppI18n } from "@/core/i18n";

import type { TableRules } from "../api";
import { SAFETY_TOOLS } from "../safetyTools";

const props = defineProps<{ rules: TableRules }>();
const { t } = useAppI18n();

const tools = computed(() => SAFETY_TOOLS.filter((tool) => props.rules.safetyTools.includes(tool)));
const empty = computed(
  () =>
    !props.rules.houseRules.trim() &&
    !props.rules.lines.length &&
    !props.rules.veils.length &&
    !props.rules.safetyTools.length &&
    !props.rules.notes.trim(),
);
</script>

<template>
  <p
    v-if="empty"
    class="card-sunk p-6 text-center text-ink-2"
  >
    {{ t("campaign-settings.tableRules.empty") }}
  </p>
  <div
    v-else
    class="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
  >
    <div class="flex flex-col gap-5">
      <SectionCard
        v-if="rules.houseRules.trim()"
        :title="t('campaign-settings.tableRules.houseRules')"
        icon="orig-buch"
      >
        <SafeHtml :html="rules.houseRulesHtml" />
      </SectionCard>
      <SectionCard
        v-if="rules.notes.trim()"
        :title="t('campaign-settings.tableRules.notes')"
        icon="orig-notiz"
      >
        <p class="whitespace-pre-line">
          {{ rules.notes }}
        </p>
      </SectionCard>
    </div>
    <div class="flex flex-col gap-5">
      <SectionCard
        v-if="rules.lines.length || rules.veils.length"
        :title="t('campaign-settings.tableRules.linesAndVeils')"
        icon="ui-shield"
      >
        <div class="flex flex-col gap-4">
          <div v-if="rules.lines.length">
            <h3 class="font-semibold text-heading">
              {{ t("campaign-settings.tableRules.lines") }}
            </h3>
            <p class="meta mb-1">
              {{ t("campaign-settings.tableRules.linesHint") }}
            </p>
            <ul class="list-disc pl-5">
              <li
                v-for="entry in rules.lines"
                :key="entry"
              >
                {{ entry }}
              </li>
            </ul>
          </div>
          <div v-if="rules.veils.length">
            <h3 class="font-semibold text-heading">
              {{ t("campaign-settings.tableRules.veils") }}
            </h3>
            <p class="meta mb-1">
              {{ t("campaign-settings.tableRules.veilsHint") }}
            </p>
            <ul class="list-disc pl-5">
              <li
                v-for="entry in rules.veils"
                :key="entry"
              >
                {{ entry }}
              </li>
            </ul>
          </div>
        </div>
      </SectionCard>
      <SectionCard
        v-if="tools.length"
        :title="t('campaign-settings.tableRules.safetyTools')"
        icon="ui-heart"
      >
        <ul class="flex flex-col gap-3">
          <li
            v-for="tool in tools"
            :key="tool"
            class="flex gap-3"
          >
            <Icon
              name="ui-check-circle"
              :size="20"
              class="mt-0.5 shrink-0 text-ok"
            />
            <span>
              <!-- i18n-dynamic: campaign-settings.safetyTools.* -->
              <span class="block font-semibold text-heading">{{ t(`campaign-settings.safetyTools.${tool}.label`) }}</span>
              <span class="text-ink-2">{{ t(`campaign-settings.safetyTools.${tool}.description`) }}</span>
            </span>
          </li>
        </ul>
      </SectionCard>
    </div>
  </div>
</template>
