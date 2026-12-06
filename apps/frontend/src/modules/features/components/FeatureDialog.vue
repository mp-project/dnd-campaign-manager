<script setup lang="ts">
/**
 * One feature to look at, in the view the viewer gets: type, status and release (full view), the
 * short description, the text and the feature's own sections. Opens over other dialogs when a
 * species, feat, background or item names the feature (`definePeek`); features have no page yet.
 */
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import VisibilityLabel from "@/components/data/VisibilityLabel.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";

import { featureQuery } from "../queries";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ campaignId: string; featureId: string }>();

const { t } = useAppI18n();
const sectionId = useId();
const query = useCampaignQuery(() => props.campaignId, (id) => featureQuery(id, props.featureId));
const feature = computed(() => query.data.value);
// i18n-dynamic: features.types.*
const sections = computed(() => [...(feature.value?.sections ?? [])].sort((a, b) => a.displayOrder - b.displayOrder));
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="feature?.name ?? t('features.dialog.title')"
    width="600px"
  >
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid gap-3">
          <Skeleton shape="chip" />
          <Skeleton
            shape="text"
            :lines="4"
          />
        </div>
      </template>
      <InfoNote
        v-if="query.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(query.error.value)) }}
      </InfoNote>
      <div
        v-else-if="feature"
        class="grid gap-6"
      >
        <div class="flex items-start gap-4">
          <Icon
            name="nav-regelwerk"
            :size="40"
            class="shrink-0 text-brand"
          />
          <div class="flex min-w-0 flex-col gap-3">
            <div class="flex flex-wrap gap-2">
              <Badge tone="sand">
                {{ t(`features.types.${feature.featureType}`) }}
              </Badge>
              <StatusBadge
                v-if="feature.view === 'FULL' && feature.status !== 'ACTIVE'"
                :status="feature.status"
              />
              <VisibilityLabel
                v-if="feature.view === 'FULL'"
                :value="feature.scope === 'SYSTEM' || feature.releasedToPlayers ? 'all' : 'gm'"
                short
                :size="16"
                class="text-[0.8125rem] text-ink-2"
              />
            </div>
            <p
              v-if="feature.summary"
              class="font-heading text-[1.125rem] leading-snug text-heading italic"
            >
              {{ feature.summary }}
            </p>
            <p
              v-else-if="!feature.descriptionHtml && !sections.length"
              class="text-ink-2"
            >
              {{ t("features.dialog.noDescription") }}
            </p>
          </div>
        </div>

        <section
          v-if="feature.descriptionHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("features.dialog.description") }}
          </h3>
          <SafeHtml :html="feature.descriptionHtml" />
        </section>

        <section
          v-for="section in sections"
          :key="section.key"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-${section.key}`"
        >
          <h3
            :id="`${sectionId}-${section.key}`"
            class="dialog-heading"
          >
            {{ section.title }}
          </h3>
          <SafeHtml :html="section.contentHtml" />
        </section>
      </div>
    </SkeletonSwitch>
    <template #footer>
      <span />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
