<script setup lang="ts">
/**
 * A new official campaign (`/offiziell/kampagnen/neu`, administrators), in the editor drawer over
 * the campaigns tab: name, ruleset, a short description and whether it starts with the ruleset's
 * official rule content and monsters. It belongs to the system account, so every administrator
 * keeps it; saving opens it.
 */
import { toRefSegment } from "@dnd/contracts";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";

import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { globalKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";

import { createOfficialCampaign } from "../api";
import { useOfficialErrorText } from "../errors";
import { officialRulesetsQuery } from "../queries";

const { t } = useAppI18n();
const toast = useToast();
const router = useRouter();
const queryClient = useQueryClient();
const errorText = useOfficialErrorText();

const rulesets = useQuery(officialRulesetsQuery);
const active = computed(() => (rulesets.data.value?.data ?? []).filter((ruleset) => ruleset.status === "ACTIVE"));
const options = computed(() => [
  { value: "", label: t("official.campaigns.form.chooseRuleset") },
  ...active.value.map((ruleset) => ({ value: ruleset.id, label: t("official.campaigns.ruleset", { name: ruleset.name, year: ruleset.editionYear }) })),
]);

const blank = () => ({ name: "", rulesetId: "", description: "", officialContent: true });
const form = ref(blank());
const pristine = JSON.stringify(blank());
const unsaved = computed(() => JSON.stringify(form.value) !== pristine);
const errors = ref<{ name?: string; rulesetId?: string }>({});
const failure = ref("");
const busy = ref(false);
const formElement = ref<HTMLFormElement | null>(null);
const section = ref("basics");
const sections = computed(() => [{ id: "basics", label: t("official.campaigns.form.basics"), icon: "nav-kampagne" as const }]);

watch(
  active,
  (list) => {
    if (list.length === 1 && !form.value.rulesetId) form.value.rulesetId = list[0]!.id;
  },
  { immediate: true },
);

async function save(): Promise<void> {
  failure.value = "";
  const name = form.value.name.trim();
  const description = form.value.description.trim();
  errors.value = {
    ...(name.length < 1 ? { name: t("official.rulesets.form.required") } : name.length > 160 ? { name: t("official.rulesets.form.tooLong") } : {}),
    ...(form.value.rulesetId ? {} : { rulesetId: t("official.campaigns.form.rulesetRequired") }),
  };
  if (Object.keys(errors.value).length > 0) {
    void focusFirstInvalid(formElement.value);
    return;
  }

  busy.value = true;
  try {
    const created = await createOfficialCampaign({
      name,
      rulesetId: form.value.rulesetId,
      description: description || null,
      officialContent: form.value.officialContent,
    });
    form.value = blank();
    await queryClient.invalidateQueries({ queryKey: globalKey("official") });
    toast.show(t("official.campaigns.createdToast", { name: created.name }));
    await router.push(`/k/${toRefSegment(created.id, created.slug)}`);
  } catch (error) {
    failure.value = errorText(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    :title="t('official.campaigns.newTitle')"
    :sections="sections"
    icon="nav-kampagne"
    :save-label="t('official.campaigns.create')"
    :close-to="{ name: 'official-campaigns' }"
    :busy="busy"
    :unsaved="unsaved"
    @save="save"
  >
    <form
      ref="formElement"
      class="grid gap-5"
      novalidate
      @submit.prevent="save"
    >
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
      <InfoNote>{{ t("official.campaigns.form.note") }}</InfoNote>
      <FormField
        v-slot="f"
        :label="t('official.campaigns.form.name')"
        :error="errors.name"
        required
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :aria-describedby="f.describedby"
          :aria-required="f.required"
          :invalid="!!errors.name"
          :maxlength="160"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('official.campaigns.form.ruleset')"
        :hint="t('official.campaigns.form.rulesetHint')"
        :error="errors.rulesetId"
        required
      >
        <SelectInput
          :id="f.id"
          v-model="form.rulesetId"
          :options="options"
          :aria-describedby="f.describedby"
          :aria-required="f.required"
          :invalid="!!errors.rulesetId"
        />
      </FormField>
      <ToggleSwitch
        v-model="form.officialContent"
        :label="t('official.campaigns.form.officialContent')"
        :description="t('official.campaigns.form.officialContentHint')"
      />
      <FormField
        v-slot="f"
        :label="t('official.campaigns.form.description')"
      >
        <TextArea
          :id="f.id"
          v-model="form.description"
          :aria-describedby="f.describedby"
          :maxlength="2000"
          :rows="4"
        />
      </FormField>
    </form>
  </EditorDrawer>
</template>
