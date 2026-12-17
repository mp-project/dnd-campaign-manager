<script setup lang="ts">
/**
 * "Kampagne erstellen": name and ruleset are required, a short description is optional. The
 * ruleset can't be changed later. With "Offizielle D&D-Inhalte übernehmen" (on by default) the
 * ruleset's official rule content is copied into the campaign as its own, released content; the
 * campaign stays read-only while that runs. Official packages the administrators offer for the
 * chosen ruleset's edition can be ticked off; they are built after it, one after another, without a
 * check. Afterwards the new campaign opens.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { cachePolicy } from "@/core/api/cachePolicy";
import { errorMessageKey } from "@/core/api/errors";
import { globalKey } from "@/core/api/queryClient";
import { campaignHomePath, myCampaignsQuery } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { listMarketplacePackages } from "@/modules/marketplace/api";

import { createCampaign } from "../api";
import { rulesetsQuery } from "../queries";

const open = defineModel<boolean>({ default: false });
const { t } = useAppI18n();
const formEl = ref<HTMLFormElement>();
const router = useRouter();
const queryClient = useQueryClient();
const rulesets = useQuery(rulesetsQuery);

const form = reactive({ name: "", rulesetId: "", description: "", officialContent: true, packages: [] as string[] });
const errors = reactive({ name: "", rulesetId: "" });
const failure = ref("");
const busy = ref(false);

/** With one ruleset only there is nothing to choose. */
function preselectRuleset(): void {
  const list = rulesets.data.value?.data;
  if (list?.length === 1 && !form.rulesetId) form.rulesetId = list[0]!.id;
}

watch(open, (isOpen) => {
  if (!isOpen) return;
  Object.assign(form, { name: "", rulesetId: "", description: "", officialContent: true, packages: [] });
  Object.assign(errors, { name: "", rulesetId: "" });
  failure.value = "";
  preselectRuleset();
});
watch(() => rulesets.data.value?.data, preselectRuleset, { immediate: true });

const editionYear = computed(() => rulesets.data.value?.data.find((ruleset) => ruleset.id === form.rulesetId)?.editionYear ?? null);
/** Official packages offered for the chosen ruleset's edition. */
const offered = useQuery(
  computed(() => ({
    queryKey: globalKey("marketplace", "offered", editionYear.value ?? 0),
    queryFn: () => listMarketplacePackages({ offered: true, editionYear: [editionYear.value ?? 0], sort: "name", limit: 50 }),
    enabled: open.value && editionYear.value !== null,
    ...cachePolicy("list"),
  })),
);
const offeredPackages = computed(() => (editionYear.value === null ? [] : (offered.data.value?.data ?? [])));
// Another ruleset offers other packages: what it doesn't offer is no longer chosen.
watch(offeredPackages, (list) => {
  form.packages = form.packages.filter((id) => list.some((entry) => entry.id === id));
});
function choosePackage(id: string, chosen: boolean): void {
  form.packages = chosen ? [...form.packages, id] : form.packages.filter((entry) => entry !== id);
}

const createMutation = useMutation({ mutationFn: (body: Parameters<typeof createCampaign>[0]) => createCampaign(body) });

async function submit(): Promise<void> {
  failure.value = "";
  const name = form.name.trim();
  errors.name = name.length >= 1 && name.length <= 160 ? "" : t("campaigns.create.nameRequired");
  errors.rulesetId = form.rulesetId ? "" : t("campaigns.create.rulesetRequired");
  if (errors.name || errors.rulesetId) {
    void focusFirstInvalid(formEl.value);
    return;
  }

  busy.value = true;
  try {
    const description = form.description.trim();
    const campaign = await createMutation.mutateAsync({
      name,
      rulesetId: form.rulesetId,
      officialContent: form.officialContent,
      ...(form.packages.length ? { officialPackages: form.packages } : {}),
      ...(description ? { description } : {}),
    });
    await queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey });
    open.value = false;
    await router.push(campaignHomePath(campaign));
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('campaigns.create.title')"
    width="640px"
    :close-label="t('common.actions.close')"
    :busy="busy"
  >
    <form
      id="create-campaign"
      ref="formEl"
      class="flex flex-col gap-5"
      novalidate
      @submit.prevent="submit"
    >
      <FormField
        v-slot="field"
        :label="t('campaigns.create.name')"
        :error="errors.name"
        required
      >
        <TextInput
          :id="field.id"
          v-model="form.name"
          maxlength="160"
          :placeholder="t('campaigns.create.namePlaceholder')"
          :invalid="field.invalid"
          :aria-describedby="field.describedby"
          :aria-required="field.required || undefined"
        />
      </FormField>

      <fieldset>
        <legend class="label mb-2">
          {{ t("campaigns.create.ruleset") }}<span
            class="ml-1 text-brand"
            aria-hidden="true"
          >*</span>
        </legend>
        <SkeletonSwitch
          v-if="rulesets.isPending.value"
          loading
        >
          <template #skeleton>
            <Skeleton
              shape="block"
              height="2.875rem"
              class="rounded-control!"
            />
          </template>
        </SkeletonSwitch>
        <InfoNote
          v-else-if="rulesets.isError.value"
          tone="danger"
        >
          {{ t(errorMessageKey(rulesets.error.value)) }}
        </InfoNote>
        <InfoNote
          v-else-if="(rulesets.data.value?.data.length ?? 0) === 0"
          tone="warn"
        >
          {{ t("campaigns.create.noRulesets") }}
        </InfoNote>
        <div
          v-else
          class="grid gap-3 sm:grid-cols-2"
        >
          <RadioCard
            v-for="ruleset in rulesets.data.value?.data"
            :key="ruleset.id"
            v-model="form.rulesetId"
            name="ruleset"
            :value="ruleset.id"
            :label="ruleset.name"
            :description="t('campaigns.create.edition', { year: ruleset.editionYear })"
            icon="nav-regelwerk"
          />
        </div>
        <p
          v-if="errors.rulesetId"
          class="mt-2 flex items-center gap-1.5 text-[0.875rem] text-danger"
        >
          <Icon
            name="ui-alert"
            :size="16"
          />{{ errors.rulesetId }}
        </p>
      </fieldset>
      <InfoNote>{{ t("campaigns.create.rulesetHint") }}</InfoNote>

      <ToggleSwitch
        v-model="form.officialContent"
        :label="t('campaigns.create.officialContent')"
        :description="t('campaigns.create.officialContentHint')"
      />

      <fieldset
        v-if="offeredPackages.length"
        class="grid gap-2"
      >
        <legend class="label mb-1">
          {{ t("campaigns.create.packages") }}
        </legend>
        <p class="meta mb-1">
          {{ t("campaigns.create.packagesHint") }}
        </p>
        <CheckBox
          v-for="entry in offeredPackages"
          :key="entry.id"
          :model-value="form.packages.includes(entry.id)"
          :label="entry.title"
          :description="entry.summary"
          @update:model-value="(chosen: boolean) => choosePackage(entry.id, chosen)"
        />
      </fieldset>

      <FormField
        v-slot="field"
        :label="t('campaigns.create.description')"
        :hint="t('campaigns.create.descriptionHint')"
      >
        <RichTextEditor
          :id="field.id"
          v-model="form.description"
          :placeholder="t('campaigns.create.descriptionPlaceholder')"
        />
      </FormField>

      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </form>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-hinzufuegen"
        type="submit"
        form="create-campaign"
        :loading="busy"
      >
        {{ t("campaigns.create.action") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
