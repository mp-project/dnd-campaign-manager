<script setup lang="ts">
/** States the licence of a piece of content, or takes the statement back; somebody else's change in between is told. */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import LicenseFields from "@/components/content/LicenseFields.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { type ContentLicense, isSrdLicense, type LicenseCode, needsAttribution } from "@/core/content/license";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import { contentFrameQuery, keepContentLicense } from "@/modules/content-frame/queries";

import { type ContentLicenseStatement, updateContentLicense } from "../api";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ campaignId: string; stated: ContentLicenseStatement }>();

const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const body = ref<HTMLElement>();
const assetId = props.stated.assetId;
const baseVersion = props.stated.assetVersion;
const form = reactive({ code: (props.stated.license?.code ?? "") as LicenseCode | "", attribution: props.stated.license?.attribution ?? "" });
const checked = ref(false);
const codeError = computed(() => (checked.value && !form.code ? t("common.license.problems.codeMissing") : undefined));
const attributionError = computed(() =>
  checked.value && form.code && needsAttribution(form.code) && !form.attribution.trim() ? t("common.license.problems.attributionMissing") : undefined,
);

const save = useMutation({
  mutationFn: (license: ContentLicense | null) => updateContentLicense(props.campaignId, assetId, { license, expectedVersion: baseVersion }),
  onSuccess: (answer) => {
    keepContentLicense(queryClient, props.campaignId, answer);
    toast.show(t(answer.license ? "common.license.saved" : "common.license.removed"));
    open.value = false;
  },
  onError: () => void queryClient.invalidateQueries({ queryKey: contentFrameQuery(props.campaignId, assetId).queryKey }),
});

function submit(): void {
  checked.value = true;
  if (!form.code || attributionError.value) {
    requestAnimationFrame(() => body.value && focusFirstInvalid(body.value));
    return;
  }
  save.mutate({ code: form.code, attribution: isSrdLicense(form.code) ? null : form.attribution.trim() || null });
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('common.license.title')"
    :busy="save.isPending.value"
  >
    <form
      ref="body"
      class="grid gap-5"
      novalidate
      @submit.prevent="submit"
    >
      <LicenseFields
        v-model:code="form.code"
        v-model:attribution="form.attribution"
        :hint="t('common.license.contentHint')"
        :code-error="codeError"
        :attribution-error="attributionError"
        required
      />
      <InfoNote
        v-if="save.isError.value"
        tone="danger"
        announce
      >
        {{ t(errorMessageKey(save.error.value)) }}
      </InfoNote>
    </form>
    <template #footer>
      <BaseButton
        v-if="stated.license"
        variant="danger"
        :disabled="save.isPending.value"
        data-track="content.license.remove"
        @click="save.mutate(null)"
      >
        {{ t("common.license.remove") }}
      </BaseButton>
      <span v-else />
      <div class="flex flex-wrap gap-2">
        <BaseButton
          :disabled="save.isPending.value"
          @click="open = false"
        >
          {{ t("common.actions.cancel") }}
        </BaseButton>
        <BaseButton
          variant="primary"
          icon="ui-check"
          :loading="save.isPending.value"
          data-track="content.license.save"
          @click="submit"
        >
          {{ t("common.license.save") }}
        </BaseButton>
      </div>
    </template>
  </ModalDialog>
</template>
