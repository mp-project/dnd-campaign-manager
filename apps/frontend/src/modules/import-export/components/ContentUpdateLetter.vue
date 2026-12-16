<script setup lang="ts">
/**
 * Below a letter offering a newer version of a package the campaign holds: whether the campaign
 * still waits for it (or took it over since), and the way to the campaign's updates in settings › Daten.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignHomePath, useMyCampaigns } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import type { LetterSubject } from "@/core/letters";

import { contentUpdatesQuery } from "../queries";

const props = defineProps<{ letter: LetterSubject }>();
const emit = defineEmits<{ done: [] }>();

const { t } = useAppI18n();
const router = useRouter();
const campaigns = useMyCampaigns();
const campaignId = computed(() => props.letter.campaignId ?? "");
// Loaded before the letter showed (`prepare` of its kind).
const installs = useQuery(computed(() => ({ ...contentUpdatesQuery(campaignId.value), enabled: !!campaignId.value })));
const install = computed(() => installs.data.value?.find((entry) => entry.id === props.letter.subjectId) ?? null);
const current = computed(() => !!install.value && (!install.value.available || install.value.available.versionId === install.value.installed?.versionId));
const campaign = computed(() => campaigns.data.value?.data.find((entry) => entry.id === campaignId.value) ?? null);

function open(): void {
  if (!campaign.value) return;
  void router.push(`${campaignHomePath(campaign.value)}/einstellungen/daten`);
  emit("done");
}
</script>

<template>
  <div class="grid gap-3">
    <InfoNote
      v-if="current"
      icon="ui-check"
    >
      {{ t("import-export.updates.letterCurrent") }}
    </InfoNote>
    <BaseButton
      v-if="campaign && !campaign.archivedAt"
      variant="primary"
      icon="ui-refresh"
      data-track="import-export.updates.fromLetter"
      @click="open"
    >
      {{ t("import-export.updates.toUpdates") }}
    </BaseButton>
  </div>
</template>
