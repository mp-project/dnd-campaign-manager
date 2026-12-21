<script setup lang="ts">
/**
 * Below a letter offering a newer version of a package the campaign holds: how many entries it adds,
 * changes and drops, what the author writes about it, whether the campaign
 * still waits for it (or took it over since), and the way to the campaign's updates in settings › Daten.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignHomePath, useMyCampaigns } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import type { LetterSubject } from "@/core/letters";

import { contentUpdatesQuery } from "../queries";

const props = defineProps<{ letter: LetterSubject }>();
const emit = defineEmits<{ done: [] }>();

const { t } = useAppI18n();
const { number } = useFormat();
const router = useRouter();
const campaigns = useMyCampaigns();
const campaignId = computed(() => props.letter.campaignId ?? "");
// Loaded before the letter showed (`prepare` of its kind).
const installs = useQuery(computed(() => ({ ...contentUpdatesQuery(campaignId.value), enabled: !!campaignId.value })));
const install = computed(() => installs.data.value?.find((entry) => entry.id === props.letter.subjectId) ?? null);
const current = computed(() => !!install.value && (!install.value.available || install.value.available.versionId === install.value.installed?.versionId));
const campaign = computed(() => campaigns.data.value?.data.find((entry) => entry.id === campaignId.value) ?? null);
const note = computed(() => (typeof props.letter.params.note === "string" ? props.letter.params.note : ""));
/** What the version changes; empty for letters that don't know it. */
const counts = computed(() =>
  (["added", "changed", "removed"] as const).flatMap((id) => {
    const value = props.letter.params[id];
    // i18n-dynamic: import-export.updates.letter.added, import-export.updates.letter.changed, import-export.updates.letter.removed
    return typeof value === "number" ? [{ id, value, label: t(`import-export.updates.letter.${id}`) }] : [];
  }),
);

function open(): void {
  if (!campaign.value) return;
  void router.push(`${campaignHomePath(campaign.value)}/einstellungen/daten`);
  emit("done");
}
</script>

<template>
  <div class="grid gap-5">
    <dl
      v-if="counts.length"
      class="grid grid-cols-3 gap-2 rounded-control bg-parchment-sunk p-3"
    >
      <div
        v-for="count in counts"
        :key="count.id"
        class="flex flex-col-reverse items-center text-center"
      >
        <dt class="text-[0.9375rem] text-ink-2">
          {{ count.label }}
        </dt>
        <dd class="num font-heading text-[1.75rem] leading-tight font-bold text-heading">
          {{ number(count.value) }}
        </dd>
      </div>
    </dl>
    <section v-if="note">
      <h4 class="dialog-heading mb-2">
        {{ t("import-export.updates.letter.note") }}
      </h4>
      <p class="border-l-2 border-gold pl-4 wrap-break-word whitespace-pre-line">
        {{ note }}
      </p>
    </section>
    <p
      v-if="!current && letter.params.installedLabel"
      class="text-ink-2"
    >
      {{ t("import-export.updates.letter.versions", { held: String(letter.params.installedLabel), next: String(letter.params.versionLabel) }) }}
    </p>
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
      class="justify-self-start"
      data-track="import-export.updates.fromLetter"
      @click="open"
    >
      {{ t("import-export.updates.toUpdates") }}
    </BaseButton>
  </div>
</template>
