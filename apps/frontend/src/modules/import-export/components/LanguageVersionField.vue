<script setup lang="ts">
/**
 * The same content in the other language, for whoever may edit it: names the linked versions, links
 * one that is there already or takes this one out again. Linking needs a stated language.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, useId } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import { isApiError } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { CONTENT_LANGUAGES } from "@/core/content/language";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { type ContentLicenseStatement, updateContentTranslation } from "../api";
import { contentLicenseQuery } from "../queries";

const props = defineProps<{ campaignId: string; stated: ContentLicenseStatement }>();

// i18n-dynamic: common.contentLanguage.names.*
const { t } = useAppI18n();
const errorText = useErrorText();
const toast = useToast();
const queryClient = useQueryClient();
const id = useId();
const picking = ref(false);
/** The language a version can still be linked in. */
const missing = computed(() =>
  props.stated.language
    ? CONTENT_LANGUAGES.find((language) => language !== props.stated.language && !props.stated.versions.some((version) => version.language === language))
    : undefined,
);
const versionNames = computed(() =>
  props.stated.versions.map((version) => `${version.name} (${t(`common.contentLanguage.names.${version.language}`)})`).join(", "),
);

function messageOf(error: unknown): string {
  const reason = isApiError(error) ? (error.details as { reason?: unknown } | null)?.reason : null;
  if (reason === "translationLanguageMissing") return t("common.contentLanguage.linkNeedsLanguage");
  if (reason === "translationLanguageTaken") return t("common.contentLanguage.linkTaken");
  return errorText(error);
}

const save = useMutation({
  mutationFn: (otherAssetId: string | null) =>
    updateContentTranslation(props.campaignId, props.stated.assetId, { otherAssetId, expectedVersion: props.stated.assetVersion }),
  onSuccess: (answer, otherAssetId) => {
    picking.value = false;
    queryClient.setQueryData(contentLicenseQuery(props.campaignId, props.stated.assetId).queryKey, answer);
    toast.show(t(otherAssetId ? "common.contentLanguage.linked" : "common.contentLanguage.unlinked"));
    void queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId) });
  },
  onError: (error) => {
    toast.show(messageOf(error), { tone: "danger" });
    void queryClient.invalidateQueries({ queryKey: contentLicenseQuery(props.campaignId, props.stated.assetId).queryKey });
  },
});
</script>

<template>
  <div
    v-if="stated.versions.length"
    class="flex flex-wrap items-center gap-2 text-[0.8125rem] text-ink-2"
  >
    <span>{{ t("common.contentLanguage.linkedWith", { names: versionNames }) }}</span>
    <BaseButton
      size="sm"
      variant="ghost"
      icon="aktion-schliessen"
      :disabled="save.isPending.value"
      data-track="content.version.unlink"
      @click="save.mutate(null)"
    >
      {{ t("common.contentLanguage.unlink") }}
    </BaseButton>
  </div>
  <div
    v-if="missing"
    data-wide
    class="grid justify-items-start gap-2"
  >
    <BaseButton
      size="sm"
      variant="ghost"
      icon="ui-globe"
      :aria-expanded="picking"
      data-track="content.version.link"
      @click="picking = !picking"
    >
      {{ t("common.contentLanguage.link", { language: t(`common.contentLanguage.names.${missing}`) }) }}
    </BaseButton>
    <ContentReferenceInput
      v-if="picking"
      :id="id"
      class="w-full"
      :model-value="null"
      :campaign-id="campaignId"
      :types="[stated.assetType]"
      :language="missing"
      :exclude="[stated.assetId]"
      icon="ui-globe"
      drafts
      :hint="t('common.contentLanguage.linkHint')"
      @update:model-value="$event && save.mutate($event)"
    />
  </div>
</template>
