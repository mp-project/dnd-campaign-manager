<script setup lang="ts">
/**
 * Closes a session that took place: who was at the table (the participants who said yes come
 * chosen), how long (from the planned times; for a session that ran at the game table who sat there and
 * how long it ran), a recap and the protocol (Markdown with mentions), and
 * whether the participants read it. Afterwards, when asked for, the experience of the evening goes to
 * the characters of those who came, through the characters' award (`GroupProgressDialog`, by the
 * campaign's progression: experience or a milestone).
 */
import { useQueryClient } from "@tanstack/vue-query";
import { computed, nextTick, reactive, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignKey } from "@/core/api/queryClient";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useMentionSource } from "@/core/content/mentionSource";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import { settingsQuery } from "@/modules/campaign-settings/queries";
import GroupProgressDialog from "@/modules/characters/components/GroupProgressDialog.vue";
import { charactersQuery } from "@/modules/characters/queries";
import { elapsedMs } from "@/modules/game-table/model";
import { gameTableQuery } from "@/modules/game-table/queries";
import ProtocolDraftButton from "@/modules/chronicle/components/ProtocolDraftButton.vue";

import { closeSession, type SessionListItem } from "../api";
import { useSessionErrorText } from "../errors";
import { hoursAndMinutes } from "../model";
import { useParticipantNames } from "../participants";
import { playedMinutesOf } from "../sessionEditing";

type Closable = Pick<Extract<SessionListItem, { view: "FULL" }>, "id" | "name" | "state" | "version" | "startsAt" | "endsAt" | "answers" | "participantIds">;

const props = defineProps<{ campaignId: string; session: Closable }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const toast = useToast();
const errorText = useSessionErrorText();
const queryClient = useQueryClient();
const { can } = useCan();
const names = useParticipantNames(() => props.campaignId);

// Mentions in the protocol: members and the campaign's content.
const mentions = useMentionSource({
  campaignId: () => props.campaignId,
  members: () => names.members.value.map((member) => ({ userId: member.userId, displayName: member.name })),
});

const open = ref(true);
const busy = ref(false);
const failure = ref("");
const step = ref<"form" | "experience">("form");

const planned = props.session.endsAt ? Math.round((Date.parse(props.session.endsAt) - Date.parse(props.session.startsAt)) / 60_000) : null;
const plannedTime = planned && planned > 0 && planned <= 1440 ? hoursAndMinutes(planned) : null;
const saidYes = props.session.answers.filter((entry) => entry.response === "YES").map((entry) => entry.userId);

const form = reactive({
  attendeeIds: saidYes.length ? saidYes : [...props.session.participantIds],
  hours: plannedTime ? String(plannedTime.hours) : "",
  minutes: plannedTime ? String(plannedTime.minutes) : "",
  recap: "",
  protocol: "",
  protocolShared: false,
  experience: can("characters.award"),
});
const errors = reactive<Record<string, string>>({});

const table = useCampaignQuery(() => props.campaignId, gameTableQuery, () => props.session.state === "RUNNING");
/** Takes over what the game table knows, once; afterwards the form is the game master's. */
const stopFilling = watch(
  () => table.data.value?.session,
  (running) => {
    if (running?.id !== props.session.id) return;
    const ran = hoursAndMinutes(Math.min(Math.max(Math.round(elapsedMs(running, Date.now()) / 60_000), 1), 1440));
    if (running.presentUserIds.length) form.attendeeIds = [...running.presentUserIds];
    form.hours = String(ran.hours);
    form.minutes = String(ran.minutes);
    void nextTick(() => stopFilling());
  },
  { immediate: true },
);

/** Members to choose from: the participants first, then the other members of the campaign. */
const people = computed(() => {
  const participants = new Set(props.session.participantIds);
  const members = names.members.value.map((member) => ({ userId: member.userId, name: member.name }));
  const former = props.session.participantIds.filter((id) => !members.some((member) => member.userId === id)).map((userId) => ({ userId, name: names.nameOf(userId) }));
  return [...members.filter((member) => participants.has(member.userId)), ...former, ...members.filter((member) => !participants.has(member.userId))];
});

function toggle(userId: string, chosen: boolean): void {
  const rest = form.attendeeIds.filter((id) => id !== userId);
  form.attendeeIds = chosen ? [...rest, userId] : rest;
}

/** The duration in minutes; null when nothing is typed, NaN when it is no duration. */
const duration = computed(() => playedMinutesOf({ playedHours: form.hours, playedMinutes: form.minutes }));

const characters = useCampaignQuery(() => props.campaignId, charactersQuery);
const settings = useCampaignQuery(() => props.campaignId, settingsQuery);
const activeCharacters = computed(() =>
  (characters.data.value ?? []).filter((row) => row.view === "FULL" && row.status !== "ARCHIVED").map((row) => ({ id: row.id, name: row.name, playerId: row.playerId })),
);
/** The characters of those who came. */
const attendingCharacters = ref<string[]>([]);

async function submit(): Promise<void> {
  for (const key of Object.keys(errors)) delete errors[key];
  failure.value = "";
  if (Number.isNaN(duration.value)) errors.duration = t("sessions.close.errors.duration");
  if (form.recap.length > 2000) errors.recap = t("sessions.editor.errors.tooLong", { max: 2000 });
  if (form.protocol.length > 50_000) errors.protocol = t("sessions.editor.errors.tooLong", { max: 50_000 });
  if (Object.keys(errors).length) {
    void focusFirstInvalid();
    return;
  }
  busy.value = true;
  try {
    await closeSession(props.campaignId, props.session.id, {
      expectedVersion: props.session.version,
      attendeeIds: form.attendeeIds,
      playedMinutes: duration.value,
      recap: form.recap,
      protocol: form.protocol,
      protocolShared: form.protocolShared,
    });
    toast.show(t(form.protocolShared ? "sessions.toast.closedShared" : "sessions.toast.closed", { name: props.session.name }));
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "sessions") });
    const attending = new Set(form.attendeeIds);
    attendingCharacters.value = activeCharacters.value.filter((row) => row.playerId && attending.has(row.playerId)).map((row) => row.id);
    if (form.experience && activeCharacters.value.length && settings.data.value) {
      step.value = "experience";
    } else {
      open.value = false;
      emit("close");
    }
  } catch (error) {
    failure.value = errorText(error);
  } finally {
    busy.value = false;
  }
}

function dismiss(value: boolean): void {
  if (value) return;
  open.value = false;
  emit("close");
}
</script>

<template>
  <ModalDialog
    v-if="step === 'form'"
    :model-value="open"
    :title="t('sessions.close.title', { name: session.name })"
    width="720px"
    :busy="busy"
    @update:model-value="dismiss"
  >
    <form
      class="flex flex-col gap-4"
      novalidate
      @submit.prevent="submit"
    >
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
      <FormField
        :label="t('sessions.close.attendees')"
        :hint="session.state === 'RUNNING' ? t('sessions.close.attendeesPlayedHint') : t('sessions.close.attendeesHint')"
      >
        <div class="grid gap-x-4 md:grid-cols-2">
          <CheckBox
            v-for="person in people"
            :key="person.userId"
            :model-value="form.attendeeIds.includes(person.userId)"
            :label="person.name"
            @update:model-value="(chosen: boolean) => toggle(person.userId, chosen)"
          />
        </div>
      </FormField>
      <FormField
        :label="t('sessions.close.duration')"
        name="duration"
        :hint="session.state === 'RUNNING' ? t('sessions.close.durationPlayedHint') : t('sessions.close.durationHint')"
        :error="errors.duration ?? ''"
      >
        <template #default="f">
          <div class="flex items-center gap-2">
            <TextInput
              :id="f.id"
              v-model="form.hours"
              inputmode="numeric"
              class="w-20"
              :aria-label="t('sessions.close.hours')"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
            <span>{{ t("sessions.close.hoursUnit") }}</span>
            <TextInput
              v-model="form.minutes"
              inputmode="numeric"
              class="w-20"
              :aria-label="t('sessions.close.minutes')"
              :invalid="f.invalid"
            />
            <span>{{ t("sessions.close.minutesUnit") }}</span>
          </div>
        </template>
      </FormField>
      <FormField
        v-slot="f"
        :label="t('sessions.close.recap')"
        name="recap"
        :hint="t('sessions.close.recapHint')"
        :error="errors.recap ?? ''"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.recap"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('sessions.close.protocol')"
        name="protocol"
        :hint="t('sessions.close.protocolHint')"
        :error="errors.protocol ?? ''"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.protocol"
          :mentions="mentions"
          :invalid="f.invalid"
        />
      </FormField>
      <ProtocolDraftButton
        :campaign-id="campaignId"
        :session-id="session.id"
        @draft="(markdown) => (form.protocol = form.protocol.trim() ? `${form.protocol.trimEnd()}\n\n${markdown}` : markdown)"
      />
      <ToggleSwitch
        v-model="form.protocolShared"
        :label="t('sessions.close.share')"
        :description="t('sessions.close.shareHint')"
      />
      <CheckBox
        v-if="can('characters.award')"
        v-model="form.experience"
        :label="t('sessions.close.experience')"
        :description="t('sessions.close.experienceHint')"
      />
    </form>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="dismiss(false)"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="ui-check-circle"
        :loading="busy"
        @click="submit"
      >
        {{ t("sessions.close.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>
  <GroupProgressDialog
    v-else-if="settings.data.value"
    :campaign-id="campaignId"
    :mode="settings.data.value.progression.mode"
    :characters="activeCharacters"
    :initial-chosen="attendingCharacters"
    @close="dismiss(false)"
  />
</template>
