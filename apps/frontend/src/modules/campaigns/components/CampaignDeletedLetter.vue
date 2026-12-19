<script setup lang="ts">
/** Below the letter about a campaign deleted for good: who did it and when, and what it means for the reader. */
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import type { LetterSubject } from "@/core/letters";

defineProps<{ letter: LetterSubject }>();

const { t } = useAppI18n();
const { date } = useFormat();
</script>

<template>
  <div class="grid gap-5">
    <dl class="grid gap-x-6 gap-y-3 rounded-control bg-parchment-sunk p-4 @lg:grid-cols-2">
      <div v-if="letter.params.deletedByName">
        <dt class="meta">
          {{ t("campaigns.deletedLetter.by") }}
        </dt>
        <dd class="font-semibold">
          {{ letter.params.deletedByName }}
        </dd>
      </div>
      <div>
        <dt class="meta">
          {{ t("campaigns.deletedLetter.at") }}
        </dt>
        <dd class="font-semibold">
          {{ date(letter.createdAt, "dateTime") }}
        </dd>
      </div>
    </dl>
    <section>
      <h4 class="dialog-heading mb-2">
        {{ t("campaigns.deletedLetter.meaning") }}
      </h4>
      <ul class="grid gap-2">
        <li
          v-for="text in [t('campaigns.deletedLetter.content'), t('campaigns.deletedLetter.account'), t('campaigns.deletedLetter.final')]"
          :key="text"
          class="flex items-start gap-2"
        >
          <Icon
            name="ui-sparkle"
            :size="16"
            class="mt-1 shrink-0 text-gold"
          />
          {{ text }}
        </li>
      </ul>
    </section>
  </div>
</template>
