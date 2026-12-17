<script setup lang="ts">
/**
 * `/marktplatz/:package` (and `/bibliothek/:package` for an entry of the library, `back` naming the
 * page): the package's dialog over the list. Closing goes back to the list with its filters. A campaign package adopted as a new campaign hands over to the dialog that
 * names the campaign and builds it (`ImportCampaignDialog`); closing that returns to the list too.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import ImportCampaignDialog from "@/modules/import-export/components/ImportCampaignDialog.vue";

import PackageDialog from "../components/PackageDialog.vue";

const props = withDefaults(defineProps<{ back?: string }>(), { back: "marketplace" });
const route = useRoute();
const router = useRouter();

/** `?ziel=`: the campaign to take a content package into, preselected (the library opened from a campaign). */
const preferredTarget = computed(() => (typeof route.query.ziel === "string" ? route.query.ziel : undefined));
const packageId = computed(() => (typeof route.params.package === "string" ? parseRefSegment(route.params.package)?.id : undefined));
const campaignImportId = ref<string | null>(null);

function close(): void {
  const query = { ...route.query };
  delete query.bereich;
  void router.push({ name: props.back, query });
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
    :preferred-target="preferredTarget"
    :initial-part="typeof $route.query.bereich === 'string' ? $route.query.bereich : undefined"
    @adopted-campaign="campaignImportId = $event"
  />
  <ImportCampaignDialog
    v-if="campaignImportId"
    v-model="building"
    :resume-id="campaignImportId"
  />
</template>
