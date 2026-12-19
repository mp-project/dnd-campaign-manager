<script setup lang="ts">
/**
 * Notifications: per kind whether a mail and a push message come besides the letter in the inbox
 * (which always comes), saved to the account as soon as a switch changes (a switch that didn't go
 * through stays and brings the save button); and push on this device, which the browser has to
 * allow (asked only on the button, browsers refuse prompts without a click). Only kinds with a
 * source today; more come with their modules. A kind offers only its own channels (a reputation tier
 * change is only a push message, without a letter).
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { onMounted, ref } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import FieldSaveState from "@/components/base/FieldSaveState.vue";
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
type Channel = "email" | "push";

const CHANNELS: readonly Channel[] = ["email", "push"];
const CHANNEL_LABELS: Record<Channel, MessageKey> = {
  email: "users.notifications.channels.email",
  push: "users.notifications.channels.push",
};

const KINDS: ReadonlyArray<{
  kind: Kind;
  icon: IconName;
  label: MessageKey;
  description: MessageKey;
  channels: readonly Channel[];
  /** Whether a letter comes to the inbox besides. */
  letter: boolean;
}> = [
  {
    kind: "campaignInvitation",
    icon: "nav-kampagne",
    label: "users.notifications.kinds.campaignInvitation",
    description: "users.notifications.kinds.campaignInvitationHint",
    channels: ["email", "push"],
    letter: true,
  },
  {
    kind: "campaignDeleted",
    icon: "aktion-loeschen",
    label: "users.notifications.kinds.campaignDeleted",
    description: "users.notifications.kinds.campaignDeletedHint",
    channels: ["email", "push"],
    letter: true,
  },
  {
    kind: "sessions",
    icon: "nav-sessions",
    label: "users.notifications.kinds.sessions",
    description: "users.notifications.kinds.sessionsHint",
    channels: ["email", "push"],
    letter: true,
  },
  {
    kind: "marketplace",
    icon: "nav-marketplace",
    label: "users.notifications.kinds.marketplace",
    description: "users.notifications.kinds.marketplaceHint",
    channels: ["email", "push"],
    letter: true,
  },
  {
    kind: "adminMessages",
    icon: "ui-mail",
    label: "users.notifications.kinds.adminMessages",
    description: "users.notifications.kinds.adminMessagesHint",
    channels: ["push"],
    letter: true,
  },
  {
    kind: "reputationTierChanged",
    icon: "ui-scale",
    label: "users.notifications.kinds.reputationTierChanged",
    description: "users.notifications.kinds.reputationTierChangedHint",
    channels: ["push"],
    letter: false,
  },
];

const { t } = useAppI18n();
const queryClient = useQueryClient();
const me = useMe();

/** One switch: a kind and a channel, as the form's key (`campaignInvitation.email`). */
type Switch = `${Kind}.${Channel}`;
type Form = Record<Switch, boolean>;
const switchOf = (kind: Kind, channel: Channel): Switch => `${kind}.${channel}`;

const channelValue = (channels: NotificationChannels, kind: Kind, channel: Channel): boolean =>
  (channels[kind] as Partial<Record<Channel, boolean>> | undefined)?.[channel] ?? true;

/** The stored choices as one switch per field. */
function formOf(channels: NotificationChannels): Form {
  return Object.fromEntries(
    KINDS.flatMap((entry) => entry.channels.map((channel) => [switchOf(entry.kind, channel), channelValue(channels, entry.kind, channel)])),
  ) as Form;
}

/**
 * The kinds to send, each whole: what is stored for it, with the given switches as in the form.
 * Kinds not named keep what is stored on the server.
 */
function channelsWith(switches: readonly Switch[]): Partial<NotificationChannels> | null {
  const stored = me.data.value?.settings.notificationChannels;
  if (!stored) return null;
  const channels: Partial<Record<Kind, Record<string, boolean>>> = {};
  for (const name of switches) {
    const [kind, channel] = name.split(".") as [Kind, Channel];
    channels[kind] = { ...stored[kind], ...channels[kind], [channel]: form[name] };
  }
  return channels as Partial<NotificationChannels>;
}

const settingsMutation = useMutation({ mutationFn: (changes: Parameters<typeof updateSettings>[0]) => updateSettings(changes) });

async function store(channels: Partial<NotificationChannels> | null): Promise<void> {
  if (!channels) return;
  queryClient.setQueryData(meQuery.queryKey, await settingsMutation.mutateAsync({ notificationChannels: channels }));
}

const ALL_SWITCHES = KINDS.flatMap((entry) => entry.channels.map((channel) => switchOf(entry.kind, channel)));

/** Every switch saves at once; newer profile data only replaces untouched ones. */
const editing = useVersionedForm<Form>({
  stored: () => (me.data.value ? formOf(me.data.value.settings.notificationChannels) : null),
  blank: () => Object.fromEntries(ALL_SWITCHES.map((name) => [name, true])) as Form,
  instant: {
    keys: ALL_SWITCHES,
    // Only this switch's kind is sent: what is stored for it, with this one switch changed.
    send: (key) => store(channelsWith([key])),
    // The settings have no version; there is no 412 to reload after.
    reload: async () => undefined,
  },
});
const { form, saved, failure, busy } = editing;
// Another tab or page asks first while a switch isn't saved.
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

/** Sends again what didn't go through at once (the button shows only then). */
async function save(): Promise<void> {
  await editing.submit(() => store(channelsWith(ALL_SWITCHES)), { reload: async () => undefined });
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
      class="card p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
      :aria-label="t('users.notifications.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
        <h2 class="section-title hidden text-brand lg:block">
          {{ t("users.notifications.title") }}
        </h2>
        <p class="text-ink-2">
          {{ t("users.notifications.intro") }}
        </p>
      </div>

      <ul class="@container flex flex-col divide-y divide-line pt-4 lg:pt-0 lg:pl-6">
        <li
          v-for="entry in KINDS"
          :key="entry.kind"
          class="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 @xl:flex-row @xl:items-center"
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
              <p
                v-if="entry.letter"
                class="meta mt-1 flex items-center gap-1.5"
              >
                <Icon
                  name="ui-mail"
                  :size="16"
                />{{ t("users.notifications.letterAlways") }}
              </p>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-x-6 border-t border-line pt-2 @xl:w-68 @xl:shrink-0 @xl:border-0 @xl:pt-0">
            <!-- Every channel keeps its column; a kind without it leaves the place empty. -->
            <div
              v-for="channel in CHANNELS"
              :key="channel"
              class="flex flex-col"
            >
              <template v-if="entry.channels.includes(channel)">
                <ToggleSwitch
                  v-model="form[switchOf(entry.kind, channel)]"
                  :label="t(CHANNEL_LABELS[channel])"
                  :aria-label="`${t(entry.label)} – ${t(CHANNEL_LABELS[channel])}`"
                  switch-left
                />
                <FieldSaveState :name="switchOf(entry.kind, channel)" />
              </template>
            </div>
          </div>
        </li>
      </ul>
    </section>

    <section
      class="card p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
      :aria-label="t('users.notifications.device.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
        <h2 class="section-title hidden text-brand lg:block">
          {{ t("users.notifications.device.title") }}
        </h2>
        <p class="text-ink-2">
          {{ t("users.notifications.device.intro") }}
        </p>
      </div>
      <div class="flex flex-col items-start gap-3 pt-4 lg:pt-0 lg:pl-6">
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
      v-if="editing.dirty.value || busy"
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
