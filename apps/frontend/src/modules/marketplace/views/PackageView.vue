<script setup lang="ts">
/**
 * `/marktplatz/:package`: the package's dialog over the marketplace. Closing goes back to the list
 * with its filters. A campaign package adopted as a new campaign hands over to the dialog that
 * names the campaign and builds it (`ImportCampaignDialog`); closing that returns to the list too.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import ImportCampaignDialog from "@/modules/import-export/components/ImportCampaignDialog.vue";

import PackageDialog from "../components/PackageDialog.vue";

const route = useRoute();
const router = useRouter();

const packageId = computed(() => (typeof route.params.package === "string" ? parseRefSegment(route.params.package)?.id : undefined));
const campaignImportId = ref<string | null>(null);

function close(): void {
  void router.push({ name: "marketplace", query: route.query });
}

const open = computed({
  get: () => campaignImportId.value === null,
  set: (value) => {
    if (!value) close();
  },
});
const building = computed({
  get: () => campaignImportId.value !== null,
  set: (value) => {
    if (!value) close();
  },
});
</script>

<template>
  <PackageDialog
    v-if="packageId && campaignImportId === null"
    v-model="open"
    :package-id="packageId"
    @adopted-campaign="campaignImportId = $event"
  />
  <ImportCampaignDialog
    v-if="campaignImportId"
    v-model="building"
    :resume-id="campaignImportId"
  />
</template>
