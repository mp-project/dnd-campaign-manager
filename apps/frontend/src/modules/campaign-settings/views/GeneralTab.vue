<script setup lang="ts">
/**
 * General settings of the campaign: name, description and where the game stands (status); the
 * ruleset is fixed once the campaign exists. The status saves as soon as it is chosen; name and
 * description save with the button, which also sends a status that didn't go through. The campaign's
 * picture (dashboard cards, the overview's banner) saves at once (`CampaignPictureField`). Archiving is apart from the status: the campaign
 * leaves the lists and is read-only until it is restored from the dashboard. The danger zone at the
 * end deletes it for good (game master only, archived or not). Save sits right below the general
 * fields; archiving and the danger zone are their own sections outside the form.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";
import { useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FieldSaveState from "@/components/base/FieldSaveState.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { type Campaign, campaignQuery, myCampaignsQuery, rememberCampaign, useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { useCan } from "@/core/permissions/useCan";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import { archiveCampaign, type CampaignStatus, restoreCampaign, updateCampaign } from "@/modules/campaigns/api";
import PurgeCampaignDialog from "@/modules/campaigns/components/PurgeCampaignDialog.vue";
import { archivedCampaignsQuery, rulesetsQuery } from "@/modules/campaigns/queries";
import CampaignPictureField from "@/modules/media/components/CampaignPictureField.vue";
import ContentLanguageCard from "../components/ContentLanguageCard.vue";
import GameTableCard from "../components/GameTableCard.vue";
import UnitsCard from "../components/UnitsCard.vue";

const STATUSES: CampaignStatus[] = ["PREPARING", "ACTIVE", "PAUSED", "COMPLETED"];
const NAME_MAX = 160;
const DESCRIPTION_MAX = 4000;

const { t } = useAppI18n();
const toast = useToast();
const formEl = ref<HTMLFormElement>();
const router = useRouter();
const queryClient = useQueryClient();
const { campaign } = useCurrentCampaign();
const { can } = useCan();
const rulesets = useQuery(rulesetsQuery);
/** Archived campaigns are read-only until restored from the dashboard. */
const archived = computed(() => !!campaign.value?.archivedAt);
/** Archived or over the owner's plan: nothing to save; archiving and deleting stay possible. */
const readOnly = computed(() => !!campaign.value?.readOnly);

const valuesOf = (current: Campaign) => ({
  name: current.name,
  description: current.description ?? "",
  status: current.status,
});
type Form = ReturnType<typeof valuesOf>;

const updateMutation = useMutation({
  mutationFn: (args: Parameters<typeof updateCampaign>) => updateCampaign(...args),
});
async function reload(campaignId: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: campaignQuery(campaignId).queryKey }),
    queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
  ]);
}

/** A newer campaign (another editor, realtime) only replaces untouched fields; a 412 keeps the input. */
const editing = useVersionedForm<Form>({
  stored: () => (campaign.value ? valuesOf(campaign.value) : null),
  blank: () => ({ name: "", description: "", status: "PREPARING" as CampaignStatus }),
  key: () => campaign.value?.id,
  // The status saves at once, against the version the campaign has when it goes out.
  instant: {
    keys: ["status"],
    send: async (_key, value) => {
      const current = campaign.value;
      if (!current) return;
      await updateMutation.mutateAsync([current.id, { status: value as CampaignStatus, expectedVersion: current.version }]);
      await reload(current.id);
    },
    reload: async () => {
      if (campaign.value) await reload(campaign.value.id);
    },
  },
});
const { form, saved, failure, busy, conflict } = editing;
// Another tab or page asks first while the input isn't saved.
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);
const errors = reactive({ name: "", description: "" });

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

async function save(): Promise<void> {
  const id = campaign.value?.id;
  saved.value = false;
  failure.value = "";
  if (!id) return;
  if (!validate()) {
    void focusFirstInvalid(formEl.value);
    return;
  }

  // Somebody else changed the campaign: load it, the untouched fields follow.
  await editing.submit(
    async () => {
      // Read after a status still on its way is stored: its version, and only what is left.
      const current = campaign.value;
      if (!current) return;
      const description = form.description.trim() || null;
      const changes = {
        ...(form.name.trim() !== current.name ? { name: form.name.trim() } : {}),
        ...(description !== current.description ? { description } : {}),
        ...(form.status !== current.status ? { status: form.status } : {}),
      };
      if (Object.keys(changes).length === 0) return;
      await updateMutation.mutateAsync([current.id, { ...changes, expectedVersion: current.version }]);
      await reload(current.id);
    },
    { reload: () => reload(id) },
  );
}

// Archiving, after a confirmation.
const archiveMutation = useMutation({ mutationFn: (id: string) => archiveCampaign(id) });
const restoreMutation = useMutation({ mutationFn: (id: string) => restoreCampaign(id) });
const confirmArchive = ref(false);
const archiving = ref(false);
const archiveFailure = ref("");

async function archive(): Promise<void> {
  const current = campaign.value;
  if (!current) return;
  archiving.value = true;
  archiveFailure.value = "";
  try {
    await archiveMutation.mutateAsync(current.id);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: archivedCampaignsQuery.queryKey }),
    ]);
    confirmArchive.value = false;
    // It is no current campaign any more (sidebar, switcher).
    rememberCampaign(null);
    await router.push("/dashboard");
    toast.show(t("campaign-settings.archive.done", { name: current.name }), {
      action: { label: t("common.actions.restore"), run: () => restoreArchived(current.id, current.name) },
    });
  } catch (error) {
    archiveFailure.value = t(errorMessageKey(error));
  } finally {
    archiving.value = false;
  }
}

/** "Wiederherstellen" in the toast after archiving; failures come as a toast too (the page is gone). */
async function restoreArchived(id: string, name: string): Promise<void> {
  try {
    await restoreMutation.mutateAsync(id);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: archivedCampaignsQuery.queryKey }),
    ]);
    toast.show(t("campaign-settings.archive.restored", { name }));
  } catch (error) {
    toast.show(t(errorMessageKey(error)), { tone: "danger" });
  }
}

// Deleting for good, after typing the name.
const confirmPurge = ref(false);
</script>

<template>
  <div
    v-if="campaign"
    class="flex flex-col gap-4"
  >
    <!-- Only the general fields are the form: save sits right below them, and Enter can never reach
         archiving or the danger zone. -->
    <form
      ref="formEl"
      novalidate
      class="flex flex-col gap-4"
      @submit.prevent="save"
    >
      <section
        class="card p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
        :aria-label="t('campaign-settings.general.title')"
      >
        <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
          <h2 class="section-title hidden text-brand lg:block">
            {{ t("campaign-settings.general.title") }}
          </h2>
          <p class="text-ink-2">
            {{ t("campaign-settings.general.intro") }}
          </p>
        </div>
        <div class="flex flex-col gap-4 pt-4 lg:pt-0 lg:pl-6">
          <FormField
            v-slot="field"
            :label="t('campaign-settings.general.name')"
            name="name"
            :error="errors.name"
            required
          >
            <TextInput
              :id="field.id"
              v-model="form.name"
              :invalid="!!errors.name"
              :aria-describedby="field.describedby"
              :aria-required="field.required || undefined"
              :maxlength="NAME_MAX"
            />
          </FormField>
          <FormField
            v-slot="field"
            :label="t('campaign-settings.general.description')"
            name="description"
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
              :disabled="readOnly"
            />
            <p class="meta">
              {{ statusHint }}
            </p>
            <FieldSaveState name="status" />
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
        <VersionConflictNote
          v-if="conflict"
          :busy="busy"
          :asked="editing.asked.value"
          @reload="editing.discard()"
          @keep="editing.keep(save)"
        />
        <InfoNote
          v-else-if="failure"
          tone="danger"
          announce
        >
          {{ failure }}
        </InfoNote>
      </div>

      <FormFooter
        v-if="!readOnly"
        class="mt-0!"
        :save-label="t('campaign-settings.general.save')"
        :busy="busy"
        :unchanged="!editing.dirty.value"
        @discard="editing.discard()"
      />
    </form>

    <section
      v-if="campaign && can('media.campaignPicture')"
      id="bild"
      class="card p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
      :aria-label="t('media.campaignPicture.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
        <h2 class="section-title text-brand">
          {{ t("media.campaignPicture.title") }}
        </h2>
      </div>
      <div class="pt-4 lg:pt-0 lg:pl-6">
        <CampaignPictureField
          :campaign-id="campaign.id"
          :disabled="readOnly"
        />
      </div>
    </section>

    <UnitsCard />

    <GameTableCard />

    <ContentLanguageCard />

    <section
      v-if="!archived"
      class="card p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
      :aria-label="t('campaign-settings.archive.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
        <h2 class="section-title text-brand">
          {{ t("campaign-settings.archive.title") }}
        </h2>
      </div>
      <div class="flex flex-col items-start gap-3 pt-4 lg:pt-0 lg:pl-6">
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
      class="card border-danger p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
      :aria-label="t('campaign-settings.danger.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
        <h2 class="section-title text-danger">
          {{ t("campaign-settings.danger.title") }}
        </h2>
      </div>
      <div class="flex flex-col items-start gap-3 pt-4 lg:pt-0 lg:pl-6">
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
  </div>

  <ModalDialog
    v-model="confirmArchive"
    :title="t('campaign-settings.archive.confirmTitle')"
    :busy="archiving"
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
        :loading="archiving"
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
  <UnsavedChangesDialog :guard="leaveGuard" />
</template>
