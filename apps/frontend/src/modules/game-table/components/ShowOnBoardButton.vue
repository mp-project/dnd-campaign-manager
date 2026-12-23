<script setup lang="ts">
/**
 * Shows a scene, story content or a character on the players' board, or takes it off again.
 * Content not every player sees yet is revealed to them for good with it, which a dialog says first;
 * a character is shown to whoever reads it, without a share. Nothing outside a running session, for
 * who doesn't run it, or for content that can't be shared.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { DISCOVERY_KINDS } from "@/modules/content-shares/discoveries";
import { contentSharesQuery } from "@/modules/content-shares/queries";

import { useGameTableActions } from "../actions";
import { showOnBoard } from "../api";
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
}>();

const { t } = useAppI18n();
const { can } = useCan();
const actions = useGameTableActions(() => props.campaignId);
const scene = computed(() => props.assetType === "STORYLINE_SECTION");
const character = computed(() => props.assetType === "PLAYER_CHARACTER");
const shareable = computed(() => DISCOVERY_KINDS.some((kind) => kind.assetType === props.assetType));
const offered = computed(() => can("gameTable.run") && (scene.value || character.value || shareable.value));
const table = useCampaignQuery(() => props.campaignId, (id) => gameTableQuery(id), () => offered.value);
const shares = useCampaignQuery(() => props.campaignId, (id) => contentSharesQuery(id), () => offered.value && shareable.value);
const board = computed(() => table.data.value?.board ?? null);
const shown = computed(() => board.value?.assetId === props.assetId && board.value.variantKey === (props.variantKey ?? null));
const released = computed(() => {
  const share = shares.data.value?.get(props.assetId);
  return share?.audience === "ALL_PLAYERS" && !share.expiresAt;
});
const asking = ref(false);
const label = computed(() => (shown.value ? t("game-table.board.hide") : t("game-table.board.show")));

async function show(): Promise<void> {
  if (await actions.run((id) => showOnBoard(id, props.assetId, props.variantKey ?? null))) asking.value = false;
}
function toggle(): void {
  if (shown.value) void actions.run((id) => showOnBoard(id, null));
  else if (scene.value || character.value || released.value) void show();
  else asking.value = true;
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
      :aria-pressed="shown"
      :disabled="disabled && !shown"
      :loading="actions.busy.value"
      data-track="game-table.board.toggle"
      @click="toggle"
    >
      {{ label }}
    </BaseButton>
    <ModalDialog
      v-if="asking"
      v-model="asking"
      :title="t('game-table.board.revealTitle')"
      :busy="actions.busy.value"
      width="520px"
    >
      <p>{{ t("game-table.board.revealText", { name }) }}</p>
      <template #footer>
        <BaseButton
          :disabled="actions.busy.value"
          @click="asking = false"
        >
          {{ t("common.actions.cancel") }}
        </BaseButton>
        <BaseButton
          variant="primary"
          icon="nav-spielbrett"
          :loading="actions.busy.value"
          @click="show"
        >
          {{ t("game-table.board.reveal") }}
        </BaseButton>
      </template>
    </ModalDialog>
  </template>
</template>
