<script setup lang="ts">
/** The marketplace's tabs: what others published, and the viewer's own packages. */
import TabNav from "@/components/page/TabNav.vue";
import { useAppI18n } from "@/core/i18n";

const { t } = useAppI18n();
</script>

<template>
  <TabNav
    :label="t('marketplace.tabs.label')"
    :tabs="[
      { id: 'discover', label: t('marketplace.tabs.discover'), icon: 'nav-marketplace', to: { name: 'marketplace' } },
      { id: 'own', label: t('marketplace.tabs.own'), icon: 'nav-inhalte', to: { name: 'marketplace-own' } },
    ]"
  />
</template>
