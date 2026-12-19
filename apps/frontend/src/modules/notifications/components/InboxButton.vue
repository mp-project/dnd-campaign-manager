<script setup lang="ts">
/** The inbox in the top bars: a letter symbol with the number of unread letters, leading to the inbox. */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import { vCountMotion } from "@/core/motion/countMotion";
import { useFormat } from "@/core/i18n/format";

import { unreadLettersQuery } from "../queries";

const { t } = useAppI18n();
const { number } = useFormat();
const unread = useQuery(unreadLettersQuery);
const count = computed(() => unread.data.value?.unread ?? 0);
</script>

<template>
  <RouterLink
    :to="{ name: 'inbox' }"
    class="relative flex size-11 items-center justify-center rounded-control text-parchment hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-gold-light"
    :aria-label="count ? t('notifications.inbox.buttonUnread', count, { count }) : t('notifications.inbox.title')"
    :title="t('notifications.inbox.title')"
  >
    <Icon
      name="ui-mail"
      :size="24"
    />
    <span
      v-if="count"
      v-count-motion="count"
      class="num absolute top-1 right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] font-bold text-parchment-card ring-2 ring-navy-900"
    >{{ count > 99 ? "99+" : number(count) }}</span>
  </RouterLink>
</template>
