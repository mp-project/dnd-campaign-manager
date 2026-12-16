<script setup lang="ts">
/**
 * The fields of a session, one part per editor section: `basics` (name, summary, start and end,
 * online or in person, place, reply date; times in the account's time zone), `participants` (the
 * campaign's members to invite), `texts` (announcement and invitation text for the participants, the
 * agenda for game master and editors) and `preparation` (the scene it starts at, prepared content).
 * A played session (`played`) has no reply date any more: nobody answers once it took place, so the
 * field is hidden and a start moved before the stored date drops it (the API refuses a date after the
 * start, which would otherwise be an error at a field nobody sees).
 */
import { computed, watch } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useMentionSource } from "@/core/content/mentionSource";
import { roleMessageKey } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { timeZone } from "@/core/i18n/settings";
import type { SearchAssetType } from "@/core/search/useSearch";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { useParticipantNames } from "../participants";
import type { SessionForm } from "../sessionEditing";

const form = defineModel<SessionForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: Record<string, string>;
  part: "basics" | "participants" | "texts" | "preparation" | "played";
  played?: boolean;
}>();

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";
const names = useParticipantNames(() => props.campaignId);

watch(
  () => [props.played, form.value.startsAt] as const,
  ([played, startsAt]) => {
    // Both are `datetime-local` texts of one zone, so comparing them as text compares the times.
    if (played && startsAt && form.value.replyBy && form.value.replyBy > startsAt) form.value.replyBy = "";
  },
);

const modeOptions = computed(() => [
  { value: "ONLINE" as const, label: t("sessions.modes.ONLINE"), icon: "ui-globe" as const },
  { value: "IN_PERSON" as const, label: t("sessions.modes.IN_PERSON"), icon: "ui-pin" as const },
]);

/** Content a session may name as prepared: everything of the campaign a game evening plays with. */
const PREPARED_TYPES: readonly SearchAssetType[] = ["LOCATION", "NPC", "FACTION", "MONSTER", "QUEST", "ENCOUNTER", "STORYLINE", "STORYLINE_SECTION", "NOTE", "PLAYLIST", "SOUND"];

function toggle(userId: string, chosen: boolean): void {
  const rest = form.value.participantIds.filter((id) => id !== userId);
  form.value.participantIds = chosen ? [...rest, userId] : rest;
}
const allChosen = computed(() => names.members.value.length > 0 && names.members.value.every((member) => form.value.participantIds.includes(member.userId)));
function chooseAll(): void {
  form.value.participantIds = allChosen.value ? [] : names.members.value.map((member) => member.userId);
}
/** Participants no longer members (they left meanwhile): named, removable, never offered anew. */
const former = computed(() => form.value.participantIds.filter((id) => !names.members.value.some((member) => member.userId === id)));

// Mentions in the protocol: members and the campaign's content.
const mentions = useMentionSource({
  campaignId: () => props.campaignId,
  members: () => names.members.value.map((member) => ({ userId: member.userId, displayName: member.name })),
});

function toggleAttendee(userId: string, chosen: boolean): void {
  const rest = form.value.attendeeIds.filter((id) => id !== userId);
  form.value.attendeeIds = chosen ? [...rest, userId] : rest;
}
/** Who can be named as there: the members and those named already (also when they left since). */
const attendeeChoices = computed(() => [
  ...names.members.value.map((member) => ({ userId: member.userId, name: member.name })),
  ...form.value.attendeeIds.filter((id) => !names.members.value.some((member) => member.userId === id)).map((userId) => ({ userId, name: names.nameOf(userId) })),
]);

function addPrepared(assetId: string | null): void {
  if (assetId && !form.value.preparedAssetIds.includes(assetId)) form.value.preparedAssetIds = [...form.value.preparedAssetIds, assetId];
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('sessions.editor.name')"
        name="name"
        required
        :error="error('name')"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('sessions.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('sessions.editor.summary')"
        name="summary"
        :hint="t('sessions.editor.summaryHint')"
        :error="error('summary')"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('sessions.editor.startsAt')"
          name="startsAt"
          required
          :error="error('startsAt')"
        >
          <TextInput
            :id="f.id"
            v-model="form.startsAt"
            type="datetime-local"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('sessions.editor.endsAt')"
          name="endsAt"
          :hint="t('sessions.editor.endsAtHint')"
          :error="error('endsAt')"
        >
          <TextInput
            :id="f.id"
            v-model="form.endsAt"
            type="datetime-local"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <p class="meta -mt-2">
        {{ t("sessions.editor.timeZone", { zone: timeZone }) }}
      </p>
      <FormField
        :label="t('sessions.editor.mode')"
        name="mode"
      >
        <SegmentedControl
          v-model="form.mode"
          :options="modeOptions"
          :label="t('sessions.editor.mode')"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="form.mode === 'ONLINE' ? t('sessions.editor.placeOnline') : t('sessions.editor.placeInPerson')"
        name="place"
        :hint="form.mode === 'ONLINE' ? t('sessions.editor.placeOnlineHint') : t('sessions.editor.placeInPersonHint')"
        :error="error('place')"
      >
        <TextInput
          :id="f.id"
          v-model="form.place"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-if="!played"
        v-slot="f"
        :label="t('sessions.editor.replyBy')"
        name="replyBy"
        :hint="t('sessions.editor.replyByHint')"
        :error="error('replyBy')"
      >
        <TextInput
          :id="f.id"
          v-model="form.replyBy"
          type="datetime-local"
          class="md:max-w-[50%]"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </template>

    <template v-else-if="part === 'participants'">
      <FormField
        :label="t('sessions.editor.participants')"
        name="participantIds"
        :hint="t('sessions.editor.participantsHint')"
        :error="error('participantIds')"
      >
        <div class="flex flex-col">
          <CheckBox
            v-if="names.members.value.length > 1"
            :model-value="allChosen"
            :label="t('sessions.editor.everybody')"
            @update:model-value="chooseAll"
          />
          <CheckBox
            v-for="member in names.members.value"
            :key="member.userId"
            :model-value="form.participantIds.includes(member.userId)"
            :label="member.name"
            :description="t(roleMessageKey(member.role))"
            @update:model-value="(chosen: boolean) => toggle(member.userId, chosen)"
          />
          <div
            v-for="userId in former"
            :key="userId"
            class="flex items-center gap-2 py-2"
          >
            <span class="flex-1 text-ink-2">{{ names.nameOf(userId) }}</span>
            <IconButton
              icon="aktion-loeschen"
              size="sm"
              :label="t('sessions.editor.removeFormer')"
              @click="toggle(userId, false)"
            />
          </div>
        </div>
      </FormField>
    </template>

    <template v-else-if="part === 'texts'">
      <FormField
        v-slot="f"
        :label="t('sessions.editor.announcement')"
        name="announcement"
        :hint="t('sessions.editor.announcementHint')"
        :error="error('announcement')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.announcement"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('sessions.editor.invitationMessage')"
        name="invitationMessage"
        :hint="t('sessions.editor.invitationMessageHint')"
        :error="error('invitationMessage')"
      >
        <TextArea
          :id="f.id"
          v-model="form.invitationMessage"
          :rows="3"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('sessions.editor.agenda')"
        name="agenda"
        :hint="t('sessions.editor.agendaHint')"
        :error="error('agenda')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.agenda"
          :invalid="f.invalid"
        />
      </FormField>
    </template>

    <template v-else-if="part === 'played'">
      <FormField
        :label="t('sessions.close.attendees')"
        name="attendeeIds"
        :hint="t('sessions.close.attendeesHint')"
        :error="error('attendeeIds')"
      >
        <div class="grid gap-x-4 md:grid-cols-2">
          <CheckBox
            v-for="person in attendeeChoices"
            :key="person.userId"
            :model-value="form.attendeeIds.includes(person.userId)"
            :label="person.name"
            @update:model-value="(chosen: boolean) => toggleAttendee(person.userId, chosen)"
          />
        </div>
      </FormField>
      <FormField
        :label="t('sessions.close.duration')"
        name="playedMinutes"
        :hint="t('sessions.close.durationHint')"
        :error="error('playedMinutes')"
      >
        <template #default="f">
          <div class="flex items-center gap-2">
            <TextInput
              :id="f.id"
              v-model="form.playedHours"
              inputmode="numeric"
              class="w-20"
              :aria-label="t('sessions.close.hours')"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
            <span>{{ t("sessions.close.hoursUnit") }}</span>
            <TextInput
              v-model="form.playedMinutes"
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
        :error="error('recap')"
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
        :error="error('protocol')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.protocol"
          :mentions="mentions"
          :invalid="f.invalid"
        />
      </FormField>
      <ToggleSwitch
        v-model="form.protocolShared"
        :label="t('sessions.close.share')"
        :description="t('sessions.close.shareHint')"
      />
    </template>

    <template v-else>
      <InfoNote>{{ t("sessions.editor.preparationNote") }}</InfoNote>
      <FormField
        :label="t('sessions.editor.startScene')"
        name="startSectionAssetId"
        :error="error('startSectionAssetId')"
      >
        <ContentReferenceInput
          id="session-start-scene"
          v-model="form.startSectionAssetId"
          :campaign-id="campaignId"
          :types="['STORYLINE_SECTION']"
          icon="nav-storylines"
          :hint="t('sessions.editor.startSceneHint')"
          :invalid="!!error('startSectionAssetId')"
        />
      </FormField>
      <FormField
        :label="t('sessions.editor.prepared')"
        name="preparedAssetIds"
        :hint="t('sessions.editor.preparedHint')"
        :error="error('preparedAssetIds')"
      >
        <div class="flex flex-col gap-2">
          <div
            v-for="(assetId, index) in form.preparedAssetIds"
            :key="assetId"
            class="flex items-start gap-2"
          >
            <ContentReferenceInput
              :id="`session-prepared-${index}`"
              class="flex-1"
              :model-value="assetId"
              :campaign-id="campaignId"
              :types="PREPARED_TYPES"
              icon="ui-check"
              hide-remove
              @update:model-value="(next: string | null) => (form.preparedAssetIds = next ? form.preparedAssetIds.map((id) => (id === assetId ? next : id)) : form.preparedAssetIds.filter((id) => id !== assetId))"
            />
            <IconButton
              icon="aktion-loeschen"
              size="sm"
              :label="t('sessions.editor.removePrepared', { n: index + 1 })"
              @click="form.preparedAssetIds = form.preparedAssetIds.filter((id) => id !== assetId)"
            />
          </div>
          <ContentReferenceInput
            id="session-prepared-new"
            :key="form.preparedAssetIds.length"
            :model-value="null"
            :campaign-id="campaignId"
            :types="PREPARED_TYPES"
            :exclude="form.preparedAssetIds"
            icon="aktion-hinzufuegen"
            :hint="t('sessions.editor.addPrepared')"
            @update:model-value="addPrepared"
          />
        </div>
      </FormField>
    </template>
  </div>
</template>
