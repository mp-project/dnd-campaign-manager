<script setup lang="ts">
/**
 * General settings of the campaign: name, description and where the game stands (status); the
 * ruleset is fixed once the campaign exists. Archiving is apart from the status: the campaign
 * leaves the lists and is read-only until it is restored from the dashboard. The danger zone at the
 * end deletes it for good (game master only, archived or not).
 */
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey, isVersionConflict } from "@/core/api/errors";
import { type Campaign, campaignQuery, myCampaignsQuery, rememberCampaign, useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { archiveCampaign, type CampaignStatus, updateCampaign } from "@/modules/campaigns/api";
import PurgeCampaignDialog from "@/modules/campaigns/components/PurgeCampaignDialog.vue";
import { archivedCampaignsQuery, rulesetsQuery } from "@/modules/campaigns/queries";

const STATUSES: CampaignStatus[] = ["PREPARING", "ACTIVE", "PAUSED", "COMPLETED"];
const NAME_MAX = 160;
const DESCRIPTION_MAX = 4000;

const { t } = useAppI18n();
const router = useRouter();
const queryClient = useQueryClient();
const { campaign } = useCurrentCampaign();
const { can } = useCan();
const rulesets = useQuery(rulesetsQuery);
/** Archived campaigns are read-only until restored from the dashboard. */
const archived = computed(() => !!campaign.value?.archivedAt);

const form = reactive({ name: "", description: "", status: "PREPARING" as CampaignStatus });
const errors = reactive({ name: "", description: "" });
const saved = ref(false);
const failure = ref("");
const busy = ref(false);
/** What the form was filled with; a newer campaign only replaces untouched fields. */
let base = { ...form };

const valuesOf = (current: Campaign) => ({
  name: current.name,
  description: current.description ?? "",
  status: current.status,
});

watch(
  campaign,
  (current) => {
    if (!current) return;
    const next = valuesOf(current);
    for (const key of Object.keys(next) as Array<keyof typeof next>) {
      if (form[key] === base[key]) (form as Record<typeof key, unknown>)[key] = next[key];
    }
    base = next;
  },
  { immediate: true },
);

// i18n-dynamic: common.status.*
const statusOptions = computed(() => STATUSES.map((status) => ({ value: status, label: t(`common.status.${status}`) })));
// i18n-dynamic: campaign-settings.general.statusHints.*
const statusHint = computed(() => t(`campaign-settings.general.statusHints.${form.status}`));
const rulesetName = computed(
  () => rulesets.data.value?.data.find((ruleset) => ruleset.id === campaign.value?.rulesetId)?.name ?? "",
);

function validate(): boolean {
  errors.name = !form.name.trim()
    ? t("campaign-settings.general.nameRequired")
    : form.name.trim().length > NAME_MAX
      ? t("campaign-settings.general.tooLong", { max: NAME_MAX })
      : "";
  errors.description =
    form.description.trim().length > DESCRIPTION_MAX ? t("campaign-settings.general.tooLong", { max: DESCRIPTION_MAX }) : "";
  return !errors.name && !errors.description;
}

async function reload(campaignId: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: campaignQuery(campaignId).queryKey }),
    queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
  ]);
}

async function save(): Promise<void> {
  const current = campaign.value;
  saved.value = false;
  failure.value = "";
  if (!current || !validate()) return;

  const description = form.description.trim() || null;
  const changes = {
    ...(form.name.trim() !== current.name ? { name: form.name.trim() } : {}),
    ...(description !== current.description ? { description } : {}),
    ...(form.status !== current.status ? { status: form.status } : {}),
  };
  if (Object.keys(changes).length === 0) {
    saved.value = true;
    return;
  }

  busy.value = true;
  try {
    await updateCampaign(current.id, { ...changes, expectedVersion: current.version });
    await reload(current.id);
    saved.value = true;
  } catch (error) {
    failure.value = t(errorMessageKey(error));
    // Somebody else changed the campaign: load it, the untouched fields follow.
    if (isVersionConflict(error)) await reload(current.id);
  } finally {
    busy.value = false;
  }
}

// Archiving, after a confirmation.
const confirmArchive = ref(false);
const archiving = ref(false);
const archiveFailure = ref("");

async function archive(): Promise<void> {
  const current = campaign.value;
  if (!current) return;
  archiving.value = true;
  archiveFailure.value = "";
  try {
    await archiveCampaign(current.id);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: archivedCampaignsQuery.queryKey }),
    ]);
    confirmArchive.value = false;
    // It is no current campaign any more (sidebar, switcher).
    rememberCampaign(null);
    await router.push("/dashboard");
  } catch (error) {
    archiveFailure.value = t(errorMessageKey(error));
  } finally {
    archiving.value = false;
  }
}

// Deleting for good, after typing the name.
const confirmPurge = ref(false);
</script>

<template>
  <form
    v-if="campaign"
    novalidate
    class="flex flex-col gap-4"
    @submit.prevent="save"
  >
    <section
      class="card p-4 md:grid md:grid-cols-[15rem_1fr] md:p-5"
      :aria-label="t('campaign-settings.general.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 md:border-r md:border-b-0 md:pr-5 md:pb-0">
        <h2 class="section-title hidden text-brand md:block">
          {{ t("campaign-settings.general.title") }}
        </h2>
        <p class="text-ink-2">
          {{ t("campaign-settings.general.intro") }}
        </p>
      </div>
      <div class="flex flex-col gap-4 pt-4 md:pt-0 md:pl-6">
        <FormField
          v-slot="field"
          :label="t('campaign-settings.general.name')"
          :error="errors.name"
          required
        >
          <TextInput
            :id="field.id"
            v-model="form.name"
            :invalid="!!errors.name"
            :maxlength="NAME_MAX"
          />
        </FormField>
        <FormField
          v-slot="field"
          :label="t('campaign-settings.general.description')"
          :hint="t('campaign-settings.general.descriptionHint')"
          :error="errors.description"
          :counter="`${form.description.length} / ${DESCRIPTION_MAX}`"
        >
          <RichTextEditor
            :id="field.id"
            v-model="form.description"
            :invalid="!!errors.description"
          />
        </FormField>
        <div class="flex flex-col gap-2">
          <SegmentedControl
            v-model="form.status"
            :options="statusOptions"
            :label="t('campaign-settings.general.status')"
          />
          <p class="meta">
            {{ statusHint }}
          </p>
        </div>
        <FormField :label="t('campaign-settings.general.ruleset')">
          <p class="text-ink">
            {{ rulesetName }}
          </p>
          <p class="meta">
            {{ t("campaign-settings.general.rulesetHint") }}
          </p>
        </FormField>
      </div>
    </section>

    <div class="flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("campaign-settings.general.saved") }}
      </InfoNote>
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </div>

    <section
      v-if="!archived"
      class="card p-4 md:grid md:grid-cols-[15rem_1fr] md:p-5"
      :aria-label="t('campaign-settings.archive.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 md:border-r md:border-b-0 md:pr-5 md:pb-0">
        <h2 class="section-title text-brand">
          {{ t("campaign-settings.archive.title") }}
        </h2>
      </div>
      <div class="flex flex-col items-start gap-3 pt-4 md:pt-0 md:pl-6">
        <p class="text-ink-2">
          {{ t("campaign-settings.archive.intro") }}
        </p>
        <BaseButton
          icon="orig-truhe"
          @click="confirmArchive = true"
        >
          {{ t("campaign-settings.archive.action") }}
        </BaseButton>
      </div>
    </section>

    <section
      v-if="can('campaigns.purge')"
      class="card border-danger p-4 md:grid md:grid-cols-[15rem_1fr] md:p-5"
      :aria-label="t('campaign-settings.danger.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 md:border-r md:border-b-0 md:pr-5 md:pb-0">
        <h2 class="section-title text-danger">
          {{ t("campaign-settings.danger.title") }}
        </h2>
      </div>
      <div class="flex flex-col items-start gap-3 pt-4 md:pt-0 md:pl-6">
        <p class="text-ink-2">
          {{ t("campaign-settings.danger.intro") }}
        </p>
        <p class="font-semibold text-danger">
          {{ t("campaign-settings.danger.irreversible") }}
        </p>
        <BaseButton
          variant="danger"
          icon="aktion-loeschen"
          @click="confirmPurge = true"
        >
          {{ t("campaign-settings.danger.action") }}
        </BaseButton>
      </div>
    </section>

    <FormFooter
      v-if="!archived"
      :save-label="t('campaign-settings.general.save')"
      :busy="busy"
      @save="save"
      @discard="campaign && Object.assign(form, valuesOf(campaign)); saved = false; failure = ''"
    />
  </form>

  <ModalDialog
    v-model="confirmArchive"
    :title="t('campaign-settings.archive.confirmTitle')"
  >
    <p>{{ t("campaign-settings.archive.confirmText", { campaign: campaign?.name ?? "" }) }}</p>
    <InfoNote
      v-if="archiveFailure"
      tone="danger"
      announce
      class="mt-3"
    >
      {{ archiveFailure }}
    </InfoNote>
    <template #footer>
      <BaseButton
        variant="ghost"
        :disabled="archiving"
        @click="confirmArchive = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="orig-truhe"
        :disabled="archiving"
        @click="archive"
      >
        {{ t("campaign-settings.archive.action") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <PurgeCampaignDialog
    v-model="confirmPurge"
    :campaign="campaign ?? null"
    @deleted="router.push('/dashboard')"
  />
</template>
