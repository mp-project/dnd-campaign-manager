<script setup lang="ts">
/**
 * Deletes a campaign for good after the game master typed its name: everything in it, files and
 * history included. Nothing brings it back, so the button stays off until the name matches.
 * Used by the danger zone of the settings and by the archived campaigns on the dashboard.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey, isApiError } from "@/core/api/errors";
import { clearCampaignCache } from "@/core/api/queryClient";
import { campaignQuery, lastCampaignId, myCampaignsQuery, rememberCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";

import { purgeCampaign } from "../api";
import { archivedCampaignsQuery } from "../queries";

const props = defineProps<{ campaign: { id: string; name: string } | null }>();
const emit = defineEmits<{ deleted: [campaignId: string] }>();
const open = defineModel<boolean>({ required: true });

const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const typed = ref("");
const busy = ref(false);
const failure = ref("");
const matches = computed(() => !!props.campaign && typed.value.trim() === props.campaign.name);

watch(open, (isOpen) => {
  if (!isOpen) return;
  typed.value = "";
  failure.value = "";
});

const purgeMutation = useMutation({ mutationFn: (args: Parameters<typeof purgeCampaign>) => purgeCampaign(...args) });

async function confirm(): Promise<void> {
  const campaign = props.campaign;
  if (!campaign || !matches.value) return;
  busy.value = true;
  failure.value = "";
  try {
    await purgeMutation.mutateAsync([campaign.id, campaign.name]);
    if (lastCampaignId.value === campaign.id) rememberCampaign(null);
    clearCampaignCache(queryClient, campaign.id);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: archivedCampaignsQuery.queryKey }),
    ]);
    open.value = false;
    emit("deleted", campaign.id);
    toast.show(t("campaigns.purge.done", { name: campaign.name }));
  } catch (error) {
    if (isApiError(error) && (error.details as { reason?: unknown } | null)?.reason === "confirmName") {
      // Renamed meanwhile (an editor, another tab): load the current name to type.
      failure.value = t("campaigns.purge.renamed");
      typed.value = "";
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: campaignQuery(campaign.id).queryKey }),
        queryClient.invalidateQueries({ queryKey: archivedCampaignsQuery.queryKey }),
      ]);
    } else {
      failure.value = t(errorMessageKey(error));
    }
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('campaigns.purge.confirmTitle')"
    :busy="busy"
  >
    <form
      id="purge-campaign"
      novalidate
      class="flex flex-col gap-3"
      @submit.prevent="confirm"
    >
      <InfoNote tone="danger">
        {{ t("campaigns.purge.warning", { campaign: campaign?.name ?? "" }) }}
      </InfoNote>
      <FormField
        v-slot="field"
        :label="t('campaigns.purge.typeName', { campaign: campaign?.name ?? '' })"
      >
        <TextInput
          :id="field.id"
          v-model="typed"
          autocomplete="off"
          spellcheck="false"
        />
      </FormField>
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </form>
    <template #footer>
      <BaseButton
        variant="ghost"
        :disabled="busy"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        type="submit"
        form="purge-campaign"
        icon="aktion-loeschen"
        :disabled="!matches"
        :loading="busy"
      >
        {{ t("campaigns.purge.action") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
