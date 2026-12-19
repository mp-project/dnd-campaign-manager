<script setup lang="ts">
/** A calendar sheet of the session's day: weekday, day, month (in the account's time zone); `struck` for a day that no longer holds. */
import { useFormat } from "@/core/i18n/format";

withDefaults(defineProps<{ startsAt: string; highlight?: boolean; large?: boolean; struck?: boolean }>(), { highlight: false });

const { date } = useFormat();
</script>

<template>
  <div
    class="flex shrink-0 flex-col items-center rounded-control border text-center leading-tight"
    :class="[large ? 'w-20 @lg:w-32' : 'w-16', struck && 'line-through opacity-60', highlight ? 'border-primary bg-primary text-parchment-card' : 'border-gold-soft bg-parchment-card text-heading']"
    aria-hidden="true"
  >
    <span
      class="w-full border-b py-0.5 text-[0.75rem] uppercase"
      :class="highlight ? 'border-parchment-card/30' : 'border-gold-soft text-ink-2'"
    >{{ date(startsAt, "weekday") }}</span>
    <span
      class="num font-heading text-[1.5rem] font-bold"
      :class="large && '@lg:py-2 @lg:text-[2.75rem]'"
    >{{ date(startsAt, "day") }}</span>
    <span class="pb-1 text-[0.8125rem]">{{ date(startsAt, "month") }}</span>
  </div>
</template>
