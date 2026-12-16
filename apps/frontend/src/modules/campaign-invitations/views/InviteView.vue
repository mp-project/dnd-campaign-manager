<script setup lang="ts">
/**
 * Inviting to the campaign (child route of the invitations list or of the campaign overview, in
 * the editor drawer, returning to that page): by email
 * address or by user tag (checked against the accounts first), the role and how long the link
 * stays valid. The backend emails the link; afterwards the list shows the new invitation.
 * Opened from the characters page with `?charakter=<id>`, the invitation offers that prepared
 * character: whoever accepts gets it, if it is still free then.
 */
import { fromShortId } from "@dnd/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import { errorMessageKey, isApiError } from "@/core/api/errors";
import { isEmail } from "@/core/auth/accountRules";
import { useMe } from "@/core/auth/session";
import { roleMessageKey, useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { charactersQuery } from "@/modules/characters/queries";

import { createInvitation, type InvitationRole, lookupUserTag } from "../api";
import { invitationsQuery } from "../queries";

type Mode = "email" | "tag";

const { t } = useAppI18n();
const toast = useToast();
const router = useRouter();
const queryClient = useQueryClient();
const { campaign, campaignId, segment } = useCurrentCampaign();
const me = useMe();

/** The own address or user tag: nobody invites themselves (the backend refuses it too). */
const isOwnEmail = (value: string) => value.trim().toLowerCase() === me.data.value?.email.toLowerCase();
const isOwnTag = (value: string) => value.trim().toLowerCase() === me.data.value?.userTag.toLowerCase();
const isSelfError = (error: unknown) =>
  isApiError(error) && error.status === 400 && (error.details as { reason?: unknown } | undefined)?.reason === "self";

// The drawer lies over the page it was opened from (its parent route: the invitations list or the
// campaign overview) and returns there.
const route = useRoute();
const list = computed(() => ({
  name: route.matched.at(-2)?.name ?? "campaign-invitations",
  params: { campaign: segment.value ?? "" },
}));
const section = ref("invitation");
const sections = computed(() => [
  {
    id: "invitation",
    label: t("campaign-invitations.invite.section"),
    icon: "ui-mail" as const,
    description: t("campaign-invitations.invite.sectionHint"),
  },
]);

/** The prepared character the invitation offers (from the characters page), if any and still free. */
const characterId = computed(() => (typeof route.query.charakter === "string" ? fromShortId(route.query.charakter) : null));
const characters = useCampaignQuery(campaignId, (id) => charactersQuery(id), () => !!characterId.value);
const offered = computed(() => {
  const found = characters.data.value?.find((row) => row.id === characterId.value);
  return found && !found.playerId ? found : null;
});

const ROLES: InvitationRole[] = ["PLAYER", "EDITOR"];
const DAYS = [3, 7, 14, 30];
const form = reactive({ mode: "email" as Mode, email: "", userTag: "", role: "PLAYER" as InvitationRole, days: 7 });
const errors = reactive({ email: "", userTag: "" });
const failure = ref("");
const busy = ref(false);

const modes = computed(() => [
  { value: "email" as Mode, label: t("campaign-invitations.invite.byEmail"), icon: "ui-mail" as const },
  { value: "tag" as Mode, label: t("campaign-invitations.invite.byTag"), icon: "ui-user" as const },
]);
const roleOptions = computed(() => ROLES.map((role) => ({ value: role, label: t(roleMessageKey(role)) })));
const dayOptions = computed(() => DAYS.map((days) => ({ value: days, label: t("campaign-invitations.invite.days", days, { count: days }) })));
// i18n-dynamic: campaign-invitations.invite.roleHints.*
const roleHint = computed(() => t(`campaign-invitations.invite.roleHints.${form.role}`));

// Checking a user tag shows whose account it is before inviting.
const found = ref<string | null>(null);
const checking = ref(false);
watch(
  () => form.userTag,
  () => {
    found.value = null;
    errors.userTag = "";
  },
);
async function check(): Promise<void> {
  const userTag = form.userTag.trim();
  if (!userTag || !campaignId.value) {
    errors.userTag = t("campaign-invitations.invite.validation.userTag");
    return;
  }
  if (isOwnTag(userTag)) {
    errors.userTag = t("campaign-invitations.invite.validation.self");
    return;
  }
  checking.value = true;
  try {
    found.value = (await lookupUserTag(campaignId.value, userTag)).displayName;
  } catch (error) {
    if (isSelfError(error)) errors.userTag = t("campaign-invitations.invite.validation.self");
    else errors.userTag = isApiError(error) && error.status === 404 ? t("campaign-invitations.invite.notFound") : t(errorMessageKey(error));
  } finally {
    checking.value = false;
  }
}

function validate(): boolean {
  errors.email = "";
  errors.userTag = "";
  if (form.mode === "email") {
    if (!isEmail(form.email.trim())) errors.email = t("campaign-invitations.invite.validation.email");
    else if (isOwnEmail(form.email)) errors.email = t("campaign-invitations.invite.validation.self");
  } else if (!form.userTag.trim()) {
    errors.userTag = t("campaign-invitations.invite.validation.userTag");
  } else if (isOwnTag(form.userTag)) {
    errors.userTag = t("campaign-invitations.invite.validation.self");
  }
  return !errors.email && !errors.userTag;
}

const createMutation = useMutation({
  mutationFn: (args: Parameters<typeof createInvitation>) => createInvitation(...args),
});

const CHARACTER_REASONS = ["characterTaken", "characterInvited", "characterNotFound"] as const;
type CharacterReason = (typeof CHARACTER_REASONS)[number];
function failureText(error: unknown): string {
  const reason = isApiError(error) ? (error.details as { reason?: unknown } | undefined)?.reason : undefined;
  if (CHARACTER_REASONS.includes(reason as CharacterReason)) {
    // i18n-dynamic: campaign-invitations.invite.character.errors.*
    return t(`campaign-invitations.invite.character.errors.${reason as CharacterReason}`);
  }
  // A 409 with its own reason (a read-only campaign …) says that; only the duplicate has none.
  return isApiError(error) && error.status === 409 && reason === undefined
    ? t("campaign-invitations.invite.conflict")
    : t(errorMessageKey(error));
}

async function save(): Promise<void> {
  failure.value = "";
  if (!campaignId.value) return;
  if (!validate()) {
    void focusFirstInvalid();
    return;
  }
  busy.value = true;
  try {
    const target = form.mode === "email" ? { email: form.email.trim() } : { userTag: form.userTag.trim() };
    const character = offered.value ? { characterId: offered.value.id } : {};
    await createMutation.mutateAsync([campaignId.value, { ...target, role: form.role, expiresInDays: form.days, ...character }]);
    await queryClient.invalidateQueries({ queryKey: invitationsQuery(campaignId.value).queryKey });
    toast.show(t("campaign-invitations.invite.sent"));
    await router.push(list.value);
  } catch (error) {
    if (isSelfError(error)) {
      if (form.mode === "email") errors.email = t("campaign-invitations.invite.validation.self");
      else errors.userTag = t("campaign-invitations.invite.validation.self");
    } else if (isApiError(error) && error.status === 404 && form.mode === "tag") errors.userTag = t("campaign-invitations.invite.notFound");
    else failure.value = failureText(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    :title="t('campaign-invitations.invite.title')"
    :sections="sections"
    icon="ui-mail"
    :save-label="t('campaign-invitations.invite.send')"
    :close-to="list"
    :busy="busy"
    :ready="!campaign?.readOnly"
    width="640px"
    @save="save"
  >
    <CampaignReadOnlyNote v-if="campaign?.readOnly" />
    <div
      v-else
      class="flex flex-col gap-5"
    >
      <p class="text-ink-2">
        {{ t("campaign-invitations.invite.intro", { campaign: campaign?.name ?? "" }) }}
      </p>
      <InfoNote
        v-if="offered"
        icon="nav-charaktere"
      >
        {{ t("campaign-invitations.invite.character.note", { name: offered.name }) }}
      </InfoNote>

      <SegmentedControl
        v-model="form.mode"
        :options="modes"
        :label="t('campaign-invitations.invite.by')"
      />

      <FormField
        v-if="form.mode === 'email'"
        v-slot="field"
        :label="t('campaign-invitations.invite.email')"
        :hint="t('campaign-invitations.invite.emailHint')"
        :error="errors.email"
        required
      >
        <TextInput
          :id="field.id"
          v-model="form.email"
          type="email"
          icon="ui-mail"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          maxlength="320"
          placeholder="name@example.com"
          :invalid="field.invalid"
          :aria-describedby="field.describedby"
          :aria-required="field.required || undefined"
        />
      </FormField>
      <FormField
        v-else
        v-slot="field"
        :label="t('campaign-invitations.invite.userTag')"
        :hint="t('campaign-invitations.invite.userTagHint')"
        :error="errors.userTag"
        required
      >
        <div class="flex gap-2">
          <TextInput
            :id="field.id"
            v-model="form.userTag"
            icon="ui-user"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            maxlength="40"
            class="min-w-0 flex-1"
            :invalid="field.invalid"
            :aria-describedby="field.describedby"
            :aria-required="field.required || undefined"
          />
          <BaseButton
            size="md"
            :disabled="checking"
            @click="check"
          >
            {{ t("campaign-invitations.invite.check") }}
          </BaseButton>
        </div>
        <p
          v-if="found"
          class="flex items-center gap-1.5 text-[0.875rem] text-ok"
          role="status"
        >
          <Icon
            name="ui-check-circle"
            :size="16"
          />{{ t("campaign-invitations.invite.found", { name: found }) }}
        </p>
      </FormField>

      <FormField
        v-slot="field"
        :label="t('campaign-invitations.invite.role')"
        :hint="roleHint"
      >
        <SelectInput
          :id="field.id"
          v-model="form.role"
          :options="roleOptions"
          :aria-describedby="field.describedby"
          :aria-required="field.required || undefined"
        />
      </FormField>

      <FormField
        v-slot="field"
        :label="t('campaign-invitations.invite.expires')"
      >
        <SelectInput
          :id="field.id"
          v-model="form.days"
          :options="dayOptions"
        />
      </FormField>

      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </div>
  </EditorDrawer>
</template>
