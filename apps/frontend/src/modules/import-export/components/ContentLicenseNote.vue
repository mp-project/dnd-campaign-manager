<script setup lang="ts">
/**
 * The licence of a piece of content below its body in dialogs and peeks (`LicenseNote`), for
 * everybody who reads it. Whoever may edit the content states or changes it here; they also see
 * the way to do so where none is stated yet, state the language the content is in and link its version in the other one.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import LicenseNote from "@/components/content/LicenseNote.vue";
import { useAppI18n } from "@/core/i18n";

import { contentLicenseQuery } from "../queries";
import ContentLanguageField from "./ContentLanguageField.vue";
import ContentLicenseDialog from "./ContentLicenseDialog.vue";
import LanguageVersionField from "./LanguageVersionField.vue";

const props = defineProps<{ campaignId: string | null | undefined; assetId: string }>();

const { t } = useAppI18n();
const query = useQuery(computed(() => ({ ...contentLicenseQuery(props.campaignId ?? "", props.assetId), enabled: !!props.campaignId })));
const stated = computed(() => query.data.value);
const editing = ref(false);
</script>

<template>
  <div
    v-if="stated && (stated.license || stated.editable)"
    class="mt-5 grid justify-items-start gap-3 *:data-[wide]:justify-self-stretch"
  >
    <LicenseNote
      v-if="stated.license"
      data-wide
      :licenses="[stated.license]"
    >
      <BaseButton
        v-if="stated.editable"
        size="sm"
        class="justify-self-start"
        icon="aktion-bearbeiten"
        data-track="content.license.change"
        @click="editing = true"
      >
        {{ t("common.license.change") }}
      </BaseButton>
    </LicenseNote>
    <BaseButton
      v-else
      size="sm"
      variant="ghost"
      icon="ui-info"
      data-track="content.license.state"
      @click="editing = true"
    >
      {{ t("common.license.state") }}
    </BaseButton>
    <ContentLanguageField
      v-if="stated.editable && campaignId"
      :campaign-id="campaignId"
      :stated="stated"
    />
    <LanguageVersionField
      v-if="stated.editable && campaignId"
      :campaign-id="campaignId"
      :stated="stated"
    />
    <ContentLicenseDialog
      v-if="editing && campaignId"
      v-model="editing"
      :campaign-id="campaignId"
      :stated="stated"
    />
  </div>
</template>
