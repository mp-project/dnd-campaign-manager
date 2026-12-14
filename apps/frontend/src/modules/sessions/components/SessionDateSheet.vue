<script setup lang="ts">
/** A small calendar sheet of the session's day: weekday, day, month (in the account's time zone). */
import { useFormat } from "@/core/i18n/format";

withDefaults(defineProps<{ startsAt: string; highlight?: boolean }>(), { highlight: false });

const { date } = useFormat();
</script>

<template>
  <div
    class="flex w-16 shrink-0 flex-col items-center rounded-control border text-center leading-tight"
    :class="highlight ? 'border-primary bg-primary text-parchment-card' : 'border-gold-soft bg-parchment-card text-heading'"
    aria-hidden="true"
  >
    <span
      class="w-full border-b py-0.5 text-[0.75rem] uppercase"
      :class="highlight ? 'border-parchment-card/30' : 'border-gold-soft text-ink-2'"
    >{{ date(startsAt, "weekday") }}</span>
    <span class="num font-heading text-[1.5rem] font-bold">{{ date(startsAt, "day") }}</span>
    <span class="pb-1 text-[0.8125rem]">{{ date(startsAt, "month") }}</span>
  </div>
</template>
