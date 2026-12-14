<script setup lang="ts">
/**
 * The chronicle of one session in its dialog: the entries of that session the reader sees (character
 * values left out, as on the page), the way to the whole chronicle, and for game master and editors
 * "Eintrag schreiben" with the session preset.
 */
import { computed, useId, useTemplateRef } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignInfiniteQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

import { KINDS_SHOWN_BY_DEFAULT } from "../model";
import { chronicleQuery } from "../queries";
import ChronicleEntries from "./ChronicleEntries.vue";

const props = defineProps<{ campaignId: string; sessionId: string }>();

const { t } = useAppI18n();
const headingId = useId();
const { can } = useCan();
const { campaign, segment } = useCurrentCampaign();
const full = computed(() => can("chronicle.write"));
const writable = computed(() => full.value && !campaign.value?.readOnly);

const query = useCampaignInfiniteQuery(
  () => props.campaignId,
  (id) => chronicleQuery(id, { sessionId: props.sessionId, kind: [...KINDS_SHOWN_BY_DEFAULT] }),
);
const entries = computed(() => query.data.value?.pages[0]?.data ?? []);
const list = useTemplateRef<InstanceType<typeof ChronicleEntries>>("list");
const pageRoute = computed(() => ({
  name: full.value ? "campaign-chronicle" : "player-chronicle",
  params: { campaign: segment.value ?? "" },
}));
</script>

<template>
  <section
    class="grid gap-2"
    :aria-labelledby="headingId"
  >
    <div class="section-head flex flex-wrap items-center justify-between gap-2">
      <h3
        :id="headingId"
        class="section-title"
      >
        {{ t("chronicle.sessionSection.title") }}
      </h3>
      <div class="flex flex-wrap gap-2">
        <BaseButton
          v-if="writable"
          size="xs"
          variant="ghost"
          icon="aktion-hinzufuegen"
          @click="list?.openNew()"
        >
          {{ t("chronicle.create") }}
        </BaseButton>
        <BaseButton
          size="xs"
          variant="ghost"
          icon="ui-hourglass"
          :to="pageRoute"
        >
          {{ t("chronicle.sessionSection.all") }}
        </BaseButton>
      </div>
    </div>
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <Skeleton
          shape="text"
          :lines="3"
        />
      </template>
      <p
        v-if="!entries.length"
        class="text-ink-2"
      >
        {{ t("chronicle.sessionSection.empty") }}
      </p>
      <ChronicleEntries
        ref="list"
        :class="!entries.length && 'hidden'"
        :campaign-id="campaignId"
        :entries="entries"
        :writable="writable"
        :grouped="false"
        :session-id="sessionId"
      />
    </SkeletonSwitch>
  </section>
</template>

<style scoped>
/* Like the session dialog's other section heads: serif in the brand colour over a fine golden rule. */
.section-head {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
}
.section-title {
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
