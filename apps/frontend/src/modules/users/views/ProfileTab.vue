<script setup lang="ts">
/**
 * Profile: display name, language, time zone and reduced motion can be changed here; user tag and
 * email are shown (the email changes under sign-in & security, with a confirmation from the new
 * address). Language, time zone and reduced motion save as soon as they are chosen and apply right
 * away; the display name saves with the button, which also sends a choice that didn't go through.
 * Below, the account can be deleted.
 */
import { SUPPORTED_LOCALES } from "@dnd/i18n";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import Avatar from "@/components/base/Avatar.vue";
import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import FieldSaveState from "@/components/base/FieldSaveState.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import type { Option } from "@/components/base/types";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import DeleteAccountSection from "@/modules/users/components/DeleteAccountSection.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { isDisplayName } from "@/core/auth/accountRules";
import { type Me, meQuery, useMe } from "@/core/auth/session";
import { useAppI18n } from "@/core/i18n";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useVersionedForm } from "@/core/ui/versionedForm";
import type { MessageKey } from "@/core/i18n/keys";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";

import { updateProfile, updateSettings } from "../api";

const { t } = useAppI18n();
const formEl = ref<HTMLFormElement>();
const queryClient = useQueryClient();
const me = useMe();

const profileMutation = useMutation({ mutationFn: (body: Parameters<typeof updateProfile>[0]) => updateProfile(body) });
const settingsMutation = useMutation({ mutationFn: (changes: Parameters<typeof updateSettings>[0]) => updateSettings(changes) });

function valuesOf(profile: Me) {
  return {
    displayName: profile.displayName,
    locale: profile.settings.locale,
    timezone: profile.settings.timezone,
    reducedMotion: profile.settings.reducedMotion,
  };
}

/** Newer profile data only replaces untouched fields; leaving with unsaved input asks first. */
const editing = useVersionedForm({
  stored: () => (me.data.value ? valuesOf(me.data.value) : null),
  blank: () => ({ displayName: "", locale: "", timezone: "", reducedMotion: false }),
  // The profile watcher applies language, time zone and reduced motion from the answer.
  instant: {
    keys: ["locale", "timezone", "reducedMotion"],
    send: async (key, value) =>
      queryClient.setQueryData(meQuery.queryKey, await settingsMutation.mutateAsync({ [key]: value })),
    // The profile has no version; there is no 412 to reload after.
    reload: async () => undefined,
  },
});
const { form, saved, failure, busy } = editing;
const nameError = ref("");
// Another tab or page asks first while the input isn't saved.
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

function discard(): void {
  editing.discard();
  nameError.value = "";
}

const initials = computed(() =>
  form.displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join(""),
);

// i18n-dynamic: common.language.*
const languages = computed<Option[]>(() =>
  SUPPORTED_LOCALES.map((locale) => ({ value: locale, label: t(`common.language.${locale}` as MessageKey) })),
);
const timezones = computed<Option[]>(() => {
  const zones = Intl.supportedValuesOf("timeZone");
  // A stored zone the browser doesn't list stays selectable.
  const all = form.timezone && !zones.includes(form.timezone) ? [form.timezone, ...zones] : zones;
  const label = (zone: string) => zone.replaceAll("_", " ");
  // This device's zone first, so the usual choice needs no scrolling through ~400 zones.
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!device || !all.includes(device)) return all.map((zone) => ({ value: zone, label: label(zone) }));
  return [
    { value: device, label: t("users.profile.timezoneDevice", { zone: label(device) }) },
    ...all.filter((zone) => zone !== device).map((zone) => ({ value: zone, label: label(zone) })),
  ];
});

async function save(): Promise<void> {
  if (!me.data.value) return;
  saved.value = false;
  failure.value = "";
  const displayName = form.displayName.trim();
  nameError.value = isDisplayName(displayName) ? "" : t("users.profile.displayNameRequired");
  if (nameError.value) {
    void focusFirstInvalid(formEl.value);
    return;
  }

  await editing.submit(
    async () => {
      // Read after the choices still on their way are stored: only what is left goes out.
      const profile = me.data.value;
      if (!profile) return;
      const settings = {
        ...(form.locale !== profile.settings.locale ? { locale: form.locale } : {}),
        ...(form.timezone !== profile.settings.timezone ? { timezone: form.timezone } : {}),
        ...(form.reducedMotion !== profile.settings.reducedMotion ? { reducedMotion: form.reducedMotion } : {}),
      };
      // Each answer is kept at once, so a failing second request doesn't hide what the first saved.
      // The profile watcher applies language, time zone and reduced motion from here.
      if (displayName !== profile.displayName) {
        queryClient.setQueryData(meQuery.queryKey, await profileMutation.mutateAsync({ displayName }));
      }
      if (Object.keys(settings).length > 0) {
        queryClient.setQueryData(meQuery.queryKey, await settingsMutation.mutateAsync(settings));
      }
    },
    // The profile has no version; there is no 412 to reload after.
    { reload: async () => undefined },
  );
}
</script>

<template>
  <form
    v-if="me.data.value"
    ref="formEl"
    novalidate
    @submit.prevent="save"
  >
    <section
      class="card p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
      :aria-label="t('users.profile.title')"
    >
      <div class="flex flex-col gap-4 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
        <h2 class="section-title hidden text-brand lg:block">
          {{ t("users.profile.title") }}
        </h2>
        <div class="flex justify-center">
          <Avatar
            :initials="initials"
            :size="112"
          />
        </div>
        <div class="md:border-t md:border-line md:pt-4">
          <h3 class="section-title mb-2 text-[1.0625rem]! text-brand">
            {{ t("users.profile.previewTitle") }}
          </h3>
          <div class="flex items-center gap-3 rounded-card border border-line bg-parchment-card p-3">
            <Avatar
              :initials="initials"
              :size="48"
            />
            <span class="flex min-w-0 flex-col">
              <strong class="name-link truncate text-[1.125rem] text-heading!">{{ form.displayName || "—" }}</strong>
              <span class="meta truncate">{{ me.data.value.userTag }}</span>
            </span>
          </div>
        </div>
        <InfoNote>{{ t("users.profile.previewHint") }}</InfoNote>
      </div>

      <div class="flex flex-col gap-4 pt-4 lg:pt-0 lg:pl-6">
        <FormField
          v-slot="field"
          :label="t('users.profile.displayName')"
          :hint="t('users.profile.displayNameHint')"
          :error="nameError"
          required
        >
          <TextInput
            :id="field.id"
            v-model="form.displayName"
            icon="ui-user"
            autocomplete="nickname"
            maxlength="120"
            :invalid="field.invalid"
            :aria-describedby="field.describedby"
            :aria-required="field.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="field"
          :label="t('users.profile.userTag')"
          :hint="t('users.profile.userTagHint')"
        >
          <TextInput
            :id="field.id"
            :model-value="me.data.value.userTag"
            icon="nav-benutzer"
            readonly
            :aria-describedby="field.describedby"
            :aria-required="field.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="field"
          :label="t('users.profile.email')"
          :hint="t('users.profile.emailHint')"
        >
          <div class="flex flex-wrap items-center gap-2">
            <div class="relative min-w-0 flex-[1_1_18rem]">
              <TextInput
                :id="field.id"
                :model-value="me.data.value.email"
                type="email"
                icon="ui-mail"
                readonly
                class="[&_input]:pr-36"
                :aria-describedby="field.describedby"
                :aria-required="field.required || undefined"
              />
              <Badge
                :tone="me.data.value.emailVerificationRequiredCode ? 'warn' : 'ok'"
                :icon="me.data.value.emailVerificationRequiredCode ? 'ui-alert' : 'ui-check'"
                class="absolute top-1/2 right-2 -translate-y-1/2"
              >
                {{ me.data.value.emailVerificationRequiredCode ? t("users.profile.unverified") : t("users.profile.verified") }}
              </Badge>
            </div>
            <BaseButton
              size="md"
              class="max-sm:w-full"
              :to="{ name: 'account-security' }"
            >
              {{ t("users.profile.changeEmail") }}
            </BaseButton>
          </div>
        </FormField>
        <div class="grid gap-4 md:grid-cols-2">
          <FormField
            v-slot="field"
            :label="t('users.profile.language')"
            name="locale"
          >
            <SelectInput
              :id="field.id"
              v-model="form.locale"
              :options="languages"
            />
          </FormField>
          <FormField
            v-slot="field"
            :label="t('users.profile.timezone')"
            name="timezone"
            :hint="t('users.profile.timezoneHint')"
          >
            <SelectInput
              :id="field.id"
              v-model="form.timezone"
              :options="timezones"
              :aria-describedby="field.describedby"
              :aria-required="field.required || undefined"
            />
          </FormField>
        </div>
        <div class="flex flex-col gap-1 border-t border-line pt-4">
          <ToggleSwitch
            v-model="form.reducedMotion"
            :label="t('users.profile.reducedMotion')"
            :description="t('users.profile.reducedMotionHint')"
          />
          <FieldSaveState name="reducedMotion" />
        </div>
      </div>
    </section>

    <div class="mt-4 flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("users.profile.saved") }}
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
      :save-label="t('users.profile.save')"
      :busy="busy"
      :unchanged="!editing.dirty.value"
      @discard="discard"
    />
  </form>
  <SkeletonSwitch
    v-else-if="me.isPending.value"
    loading
  >
    <template #skeleton>
      <FormSkeleton :fields="4" />
    </template>
  </SkeletonSwitch>
  <InfoNote
    v-else
    tone="danger"
  >
    {{ t(errorMessageKey(me.error.value)) }}
  </InfoNote>
  <UnsavedChangesDialog :guard="leaveGuard" />
  <DeleteAccountSection
    v-if="me.data.value"
    :name="me.data.value.displayName"
  />
</template>
