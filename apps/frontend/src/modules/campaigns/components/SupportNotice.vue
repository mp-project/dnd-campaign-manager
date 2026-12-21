<script setup lang="ts">
/**
 * An administrator in a campaign they don't belong to (support): a chip in the top bar saying so,
 * read-only until "Bearbeiten erlauben" is confirmed, which unlocks changes to this campaign for the
 * tab (`useSupportEdit`); the chip then offers going back to reading only. Every visit is recorded.
 */
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useSupportEdit } from "@/core/campaign/supportEdit";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

const { t } = useAppI18n();
const route = useRoute();
const { campaign } = useCurrentCampaign();
const { isAdministrator } = useCan();
const campaignId = computed(() => campaign.value?.id);
const support = useSupportEdit(campaignId);

const shown = computed(
  () =>
    (route.meta.area === "campaign" || route.meta.area === "player") &&
    isAdministrator.value &&
    !!campaign.value &&
    campaign.value.role === null &&
    campaign.value.kind === "CAMPAIGN",
);
const asking = ref(false);
const busy = ref(false);

async function unlock(): Promise<void> {
  busy.value = true;
  try {
    await support.unlock();
    asking.value = false;
  } finally {
    busy.value = false;
  }
}

function lock(): void {
  void support.lock();
}
</script>

<template>
  <template v-if="shown">
    <button
      type="button"
      class="shell-chip"
      :class="support.editing.value && 'border-gold!'"
      :title="support.editing.value ? t('campaigns.support.chipEditingTitle') : t('campaigns.support.chipTitle')"
      data-track="campaign.support.chip"
      @click="support.editing.value ? lock() : (asking = true)"
    >
      <Icon
        :name="support.editing.value ? 'ui-key' : 'ui-eye'"
        :size="20"
        class="text-gold-light"
      />
      <span class="hidden md:inline">{{ support.editing.value ? t("campaigns.support.chipEditing") : t("campaigns.support.chip") }}</span>
      <span class="sr-only md:hidden">{{ support.editing.value ? t("campaigns.support.chipEditing") : t("campaigns.support.chip") }}</span>
    </button>
    <ModalDialog
      v-model="asking"
      :title="t('campaigns.support.confirmTitle')"
      :busy="busy"
    >
      <p>{{ t("campaigns.support.confirmText", { name: campaign?.name ?? "" }) }}</p>
      <template #footer>
        <BaseButton
          variant="ghost"
          :disabled="busy"
          data-track="campaign.support.cancel"
          @click="asking = false"
        >
          {{ t("common.actions.cancel") }}
        </BaseButton>
        <BaseButton
          variant="primary"
          icon="ui-key"
          :loading="busy"
          data-track="campaign.support.unlock"
          @click="unlock"
        >
          {{ t("campaigns.support.unlock") }}
        </BaseButton>
      </template>
    </ModalDialog>
  </template>
</template>
