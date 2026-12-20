<script setup lang="ts">
/** The language a piece of content is in, for whoever may edit it; saves at once and tells when that failed. */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, useId } from "vue";

import SelectInput from "@/components/base/SelectInput.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { CONTENT_LANGUAGES, type ContentLanguage } from "@/core/content/language";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import { contentFrameQuery, keepContentLicense } from "@/modules/content-frame/queries";

import { type ContentLicenseStatement, updateContentLanguage } from "../api";

const props = defineProps<{ campaignId: string; stated: ContentLicenseStatement }>();

// i18n-dynamic: common.contentLanguage.names.*
const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const id = useId();
const options = computed(() => [
  { value: "" as const, label: t("common.contentLanguage.none") },
  ...CONTENT_LANGUAGES.map((value) => ({ value, label: t(`common.contentLanguage.names.${value}`) })),
]);

const save = useMutation({
  mutationFn: (language: ContentLanguage | null) =>
    updateContentLanguage(props.campaignId, props.stated.assetId, { language, expectedVersion: props.stated.assetVersion }),
  onSuccess: (answer) => {
    keepContentLicense(queryClient, props.campaignId, answer);
    toast.show(t("common.contentLanguage.saved"));
    void queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId) });
  },
  onError: (error) => {
    toast.show(t(errorMessageKey(error)));
    void queryClient.invalidateQueries({ queryKey: contentFrameQuery(props.campaignId, props.stated.assetId).queryKey });
  },
});
</script>

<template>
  <div class="flex flex-wrap items-center gap-2 text-[0.8125rem] text-ink-2">
    <label :for="id">{{ t("common.contentLanguage.ofContent") }}</label>
    <SelectInput
      :id="id"
      :model-value="stated.language ?? ''"
      :options="options"
      :disabled="save.isPending.value"
      data-track="content.language.state"
      @update:model-value="save.mutate(($event || null) as ContentLanguage | null)"
    />
  </div>
</template>
