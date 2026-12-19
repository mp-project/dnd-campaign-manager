<script setup lang="ts">
/**
 * Step „Prüfen“ of publishing: everything at a glance before it goes to the reviewers; what they
 * look at and that others see the package only once they approved it.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignQuery } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import MediaImage from "@/modules/media/components/MediaImage.vue";

import { packageKindIcon } from "../model";
import { type PublishForm, tagsOf } from "../publishing";
import { packageSelectionQuery } from "../queries";

/**
 * `listed`: others see a version of the package already (a new one only replaces it once approved).
 * `official`: published from a workbench, listed at once without review.
 */
const props = defineProps<{ form: PublishForm; listed?: boolean; library?: boolean; official?: boolean }>();

// i18n-dynamic: marketplace.kinds.*, marketplace.languages.*, common.license.names.*
const { t } = useAppI18n();
const format = useFormat();

// The campaign itself, not the list of own campaigns: a workbench is in no such list.
const campaign = useQuery(computed(() => ({ ...campaignQuery(props.form.campaignId), enabled: !!props.form.campaignId })));
const campaignName = computed(() => campaign.data.value?.name ?? "");
const selection = useQuery(computed(() => packageSelectionQuery(props.form.campaignId, props.form.kind === "CONTENT" ? props.form.assetIds : [])));
const chosenCover = computed(() => (props.form.cover === "keep" || props.form.cover === "none" ? null : props.form.cover));
const coverText = computed(() =>
  props.form.cover === "keep"
    ? t("marketplace.publish.coverKeep")
    : props.form.cover === "none"
      ? t("marketplace.publish.coverNone")
      : t("marketplace.publish.coverChosen"),
);
</script>

<template>
  <div class="grid gap-5">
    <section class="card grid gap-2 p-4">
      <MediaImage
        v-if="chosenCover"
        class="aspect-[16/7] w-full rounded-[6px]"
        :campaign-id="form.campaignId"
        :media-id="chosenCover"
        variant="display"
        alt=""
      />
      <div class="flex flex-wrap items-center gap-1.5">
        <Badge
          tone="outline"
          :icon="packageKindIcon(form.kind)"
        >
          {{ t(`marketplace.kinds.${form.kind}`) }}
        </Badge>
        <Badge
          v-if="!library"
          tone="neutral"
        >
          {{ t(`marketplace.languages.${form.language}`) }}
        </Badge>
        <Badge
          v-for="tag in tagsOf(form.tags)"
          :key="tag"
          tone="blue"
        >
          {{ tag }}
        </Badge>
      </div>
      <h3 class="text-[1.25rem]">
        {{ form.title }}
      </h3>
      <p>{{ form.summary }}</p>
      <dl class="grid gap-x-6 gap-y-1 text-[0.9375rem] sm:grid-cols-2">
        <div class="flex gap-2">
          <dt class="text-ink-2">
            {{ t("marketplace.publish.campaign") }}
          </dt>
          <dd>{{ campaignName }}</dd>
        </div>
        <div class="flex gap-2">
          <dt class="text-ink-2">
            {{ t("marketplace.publish.label") }}
          </dt>
          <dd>{{ form.label }}</dd>
        </div>
        <div
          v-if="!library"
          class="flex gap-2"
        >
          <dt class="text-ink-2">
            {{ t("marketplace.publish.cover") }}
          </dt>
          <dd>{{ coverText }}</dd>
        </div>
        <div
          v-if="form.license && !library"
          class="flex gap-2"
        >
          <dt class="text-ink-2">
            {{ t("common.license.label") }}
          </dt>
          <dd>{{ t(`common.license.names.${form.license}`) }}</dd>
        </div>
        <div
          v-if="form.kind === 'CONTENT'"
          class="flex gap-2"
        >
          <dt class="text-ink-2">
            {{ t("marketplace.publish.content") }}
          </dt>
          <dd class="num">
            {{
              t("marketplace.publish.contentCount", selection.data.value?.included.length ?? form.assetIds.length, {
                count: format.number(selection.data.value?.included.length ?? form.assetIds.length),
              })
            }}
          </dd>
        </div>
      </dl>
    </section>
    <InfoNote icon="ui-info">
      {{
        library
          ? t("marketplace.library.saveNote")
          : official
            ? t("marketplace.publish.officialNote")
            : listed
              ? t("marketplace.publish.reviewNoteVersion")
              : t("marketplace.publish.reviewNote")
      }}
    </InfoNote>
  </div>
</template>
