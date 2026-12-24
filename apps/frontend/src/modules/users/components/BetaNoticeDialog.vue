<script setup lang="ts">
/**
 * After the first sign-in in the test phase (`inTestPhase`): a note that Questaria is a beta, that
 * errors can occur and where to report them. Shown once per account (`betaNoticeSeenAt`); closing it
 * any way counts as seen. A failed save only means it shows again next time.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { inTestPhase } from "@/core/appVersion";
import { meQuery, useMe } from "@/core/auth/session";
import { useAppI18n } from "@/core/i18n";

import { seeBetaNotice } from "../api";

const { t } = useAppI18n();
const queryClient = useQueryClient();
const me = useMe();
const closed = ref(false);

const mutation = useMutation({
  mutationFn: seeBetaNotice,
  onSuccess: (updated) => queryClient.setQueryData(meQuery.queryKey, updated),
});

const open = computed({
  get: () => inTestPhase && !closed.value && !!me.data.value && me.data.value.betaNoticeSeenAt === null,
  set: (value) => {
    if (value || closed.value) return;
    closed.value = true;
    mutation.mutate();
  },
});
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('users.betaNotice.title')"
  >
    <div class="grid gap-4">
      <p>{{ t("users.betaNotice.intro") }}</p>
      <p class="flex items-start gap-3 rounded-control bg-parchment-sunk p-4 text-ink-2">
        <Icon
          name="ui-message"
          :size="24"
          class="shrink-0 text-heading"
        />
        <span>{{ t("users.betaNotice.report") }}</span>
      </p>
    </div>
    <template #footer>
      <BaseButton
        variant="primary"
        icon="ui-check"
        data-track="betaNotice.confirm"
        @click="open = false"
      >
        {{ t("users.betaNotice.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
