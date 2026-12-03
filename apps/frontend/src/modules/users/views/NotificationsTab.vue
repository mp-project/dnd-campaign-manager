<script setup lang="ts">
/**
 * Notifications: per kind whether a mail and a push message come besides the letter in the inbox
 * (which always comes), saved to the account; and push on this device, which the browser has to
 * allow (asked only on the button, browsers refuse prompts without a click). Only kinds with a
 * source today; more come with their modules.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { onMounted, ref } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { meQuery, useMe } from "@/core/auth/session";
import { useAppI18n } from "@/core/i18n";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useVersionedForm } from "@/core/ui/versionedForm";
import type { MessageKey } from "@/core/i18n/keys";
import { disablePush, enablePush, type PushState, pushState } from "@/services/pushNotifications";

import { type NotificationChannels, updateSettings } from "../api";

type Kind = keyof NotificationChannels;
type Channel = keyof NotificationChannels[Kind];

const KINDS: ReadonlyArray<{ kind: Kind; icon: IconName; label: MessageKey; description: MessageKey }> = [
  {
    kind: "campaignInvitation",
    icon: "nav-kampagne",
    label: "users.notifications.kinds.campaignInvitation",
    description: "users.notifications.kinds.campaignInvitationHint",
  },
  {
    kind: "campaignDeleted",
    icon: "aktion-loeschen",
    label: "users.notifications.kinds.campaignDeleted",
    description: "users.notifications.kinds.campaignDeletedHint",
  },
];
const CHANNELS: ReadonlyArray<{ channel: Channel; label: MessageKey }> = [
  { channel: "email", label: "users.notifications.channels.email" },
  { channel: "push", label: "users.notifications.channels.push" },
];

const { t } = useAppI18n();
const queryClient = useQueryClient();
const me = useMe();

/** A plain copy (the form is reactive, so `structuredClone` can't take it). */
const copy = (channels: NotificationChannels): NotificationChannels =>
  Object.fromEntries(
    Object.entries(channels).map(([kind, value]) => [kind, { ...value }]),
  ) as NotificationChannels;

/** Newer profile data only replaces untouched kinds; leaving with unsaved switches asks first. */
const editing = useVersionedForm<NotificationChannels>({
  stored: () => (me.data.value ? copy(me.data.value.settings.notificationChannels) : null),
  blank: () => ({ campaignInvitation: { email: true, push: true }, campaignDeleted: { email: true, push: true } }),
});
const { form, saved, failure, busy } = editing;
// Another tab or page asks first while the input isn't saved.
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

const settingsMutation = useMutation({ mutationFn: (changes: Parameters<typeof updateSettings>[0]) => updateSettings(changes) });

async function save(): Promise<void> {
  await editing.submit(
    async () => queryClient.setQueryData(meQuery.queryKey, await settingsMutation.mutateAsync({ notificationChannels: copy(form) })),
    // The settings have no version; there is no 412 to reload after.
    { reload: async () => undefined },
  );
}

// Push on this device: the browser's permission and the choice made here.
const device = ref<PushState>("unsupported");
const deviceBusy = ref(false);
const refreshDevice = () => {
  device.value = pushState();
};
onMounted(refreshDevice);

async function allowHere(): Promise<void> {
  const userId = me.data.value?.id;
  if (!userId) return;
  deviceBusy.value = true;
  try {
    await enablePush(userId);
  } finally {
    deviceBusy.value = false;
    refreshDevice();
  }
}

async function offHere(): Promise<void> {
  deviceBusy.value = true;
  try {
    await disablePush();
  } finally {
    deviceBusy.value = false;
    refreshDevice();
  }
}
</script>

<template>
  <form
    v-if="me.data.value"
    novalidate
    class="flex flex-col gap-4"
    @submit.prevent="save"
  >
    <section
      class="card p-4 md:grid md:grid-cols-[15rem_1fr] md:p-5"
      :aria-label="t('users.notifications.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 md:border-r md:border-b-0 md:pr-5 md:pb-0">
        <h2 class="section-title hidden text-brand md:block">
          {{ t("users.notifications.title") }}
        </h2>
        <p class="text-ink-2">
          {{ t("users.notifications.intro") }}
        </p>
      </div>

      <ul class="flex flex-col divide-y divide-line pt-4 md:pt-0 md:pl-6">
        <li
          v-for="entry in KINDS"
          :key="entry.kind"
          class="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 md:flex-row md:items-center"
        >
          <div class="flex min-w-0 flex-1 items-start gap-3">
            <Icon
              :name="entry.icon"
              :size="32"
              class="mt-0.5 shrink-0 text-brand"
            />
            <div class="min-w-0">
              <p class="font-semibold text-heading">
                {{ t(entry.label) }}
              </p>
              <p class="text-ink-2">
                {{ t(entry.description) }}
              </p>
              <p class="meta mt-1 flex items-center gap-1.5">
                <Icon
                  name="ui-mail"
                  :size="16"
                />{{ t("users.notifications.letterAlways") }}
              </p>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-x-6 border-t border-line pt-2 md:flex md:border-0 md:pt-0">
            <ToggleSwitch
              v-for="channel in CHANNELS"
              :key="channel.channel"
              v-model="form[entry.kind][channel.channel]"
              :label="t(channel.label)"
              :aria-label="`${t(entry.label)} – ${t(channel.label)}`"
              switch-left
            />
          </div>
        </li>
      </ul>
    </section>

    <section
      class="card p-4 md:grid md:grid-cols-[15rem_1fr] md:p-5"
      :aria-label="t('users.notifications.device.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 md:border-r md:border-b-0 md:pr-5 md:pb-0">
        <h2 class="section-title hidden text-brand md:block">
          {{ t("users.notifications.device.title") }}
        </h2>
        <p class="text-ink-2">
          {{ t("users.notifications.device.intro") }}
        </p>
      </div>
      <div class="flex flex-col items-start gap-3 pt-4 md:pt-0 md:pl-6">
        <template v-if="device === 'on'">
          <InfoNote tone="ok">
            {{ t("users.notifications.device.on") }}
          </InfoNote>
          <BaseButton
            size="md"
            :disabled="deviceBusy"
            @click="offHere"
          >
            {{ t("users.notifications.device.switchOff") }}
          </BaseButton>
        </template>
        <template v-else-if="device === 'off'">
          <p class="text-ink-2">
            {{ t("users.notifications.device.off") }}
          </p>
          <BaseButton
            size="md"
            icon="aktion-benachrichtigungen"
            :disabled="deviceBusy"
            @click="allowHere"
          >
            {{ t("users.notifications.device.allow") }}
          </BaseButton>
        </template>
        <InfoNote
          v-else-if="device === 'denied'"
          tone="warn"
        >
          {{ t("users.notifications.device.denied") }}
        </InfoNote>
        <InfoNote v-else>
          {{ t("users.notifications.device.unsupported") }}
        </InfoNote>
      </div>
    </section>

    <div class="flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("users.notifications.saved") }}
      </InfoNote>
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </div>
    <FormFooter
      :save-label="t('users.notifications.save')"
      :busy="busy"
      :unchanged="!editing.dirty.value"
      @discard="editing.discard()"
    />
  </form>
  <SkeletonSwitch
    v-else-if="me.isPending.value"
    loading
  >
    <template #skeleton>
      <FormSkeleton :fields="3" />
    </template>
  </SkeletonSwitch>
  <InfoNote
    v-else
    tone="danger"
  >
    {{ t(errorMessageKey(me.error.value)) }}
  </InfoNote>
  <UnsavedChangesDialog :guard="leaveGuard" />
</template>
