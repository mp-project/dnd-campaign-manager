<script setup lang="ts">
/**
 * Shows a scene, story content, rule content or a character on the players' board with its text,
 * or takes it off again. Nothing is shared or released: the players read it only while it lies
 * there. Nothing outside a running session, for who doesn't run it, or for content that can't be
 * shown.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { DISCOVERY_KINDS } from "@/modules/content-shares/discoveries";

import { useGameTableActions } from "../actions";
import { showOnBoard } from "../api";
import { RULE_ASSET_TYPES } from "../boardShown";
import { gameTableQuery } from "../queries";

const props = defineProps<{
  campaignId: string;
  assetId: string;
  assetType: string;
  name: string;
  /** The variant of a scene to show. */
  variantKey?: string | null;
  disabled?: boolean;
  /** Only the icon (heads of windows). */
  compact?: boolean;
  /** Says "with its text" (beside showing only the picture). */
  withText?: boolean;
}>();

const { t } = useAppI18n();
const { can } = useCan();
const actions = useGameTableActions(() => props.campaignId);
const scene = computed(() => props.assetType === "STORYLINE_SECTION");
const character = computed(() => props.assetType === "PLAYER_CHARACTER");
const shareable = computed(() => DISCOVERY_KINDS.some((kind) => kind.assetType === props.assetType));
const rule = computed(() => RULE_ASSET_TYPES.has(props.assetType));
const offered = computed(() => can("gameTable.run") && (scene.value || character.value || rule.value || shareable.value));
const table = useCampaignQuery(() => props.campaignId, (id) => gameTableQuery(id), () => offered.value);
const board = computed(() => table.data.value?.board ?? null);
const shown = computed(() => board.value?.assetId === props.assetId && board.value.variantKey === (props.variantKey ?? null));
const label = computed(() =>
  shown.value
    ? props.withText && !props.compact
      ? t("game-table.board.takeOff")
      : t("game-table.board.hide")
    : props.withText
      ? props.compact
        ? t("game-table.board.showTextFull")
        : t("game-table.board.showText")
      : t("game-table.board.show"),
);

function toggle(): void {
  void actions.run((id) => (shown.value ? showOnBoard(id, null) : showOnBoard(id, props.assetId, props.variantKey ?? null)));
}
</script>

<template>
  <template v-if="offered && table.data.value?.session">
    <IconButton
      v-if="compact"
      icon="nav-spielbrett"
      :label="label"
      :aria-pressed="shown"
      :class="shown && 'bg-primary-soft text-brand'"
      :loading="actions.busy.value"
      data-track="game-table.board.toggle"
      @click="toggle"
    />
    <BaseButton
      v-else
      size="sm"
      icon="nav-spielbrett"
      :variant="shown ? 'primary' : 'secondary'"
      :title="withText ? (shown ? t('game-table.board.hide') : t('game-table.board.showTextFull')) : undefined"
      :aria-pressed="shown"
      :disabled="disabled && !shown"
      :loading="actions.busy.value"
      data-track="game-table.board.toggle"
      @click="toggle"
    >
      {{ label }}
    </BaseButton>
  </template>
</template>
