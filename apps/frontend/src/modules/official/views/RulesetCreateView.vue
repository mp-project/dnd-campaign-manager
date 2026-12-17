<script setup lang="ts">
/**
 * A new ruleset (`/offiziell/neu`, administrators), in the editor drawer over the official
 * content: code, name, edition, licence and texts, then the level table (proficiency bonus and
 * experience per level) and the spell slots per caster level, both only set here. „Tabellen
 * übernehmen von“ fills both from another ruleset. Saving opens the new ruleset's page.
 */
import { toShortId } from "@dnd/contracts";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { globalKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";

import { createRuleset, loadRulesetTables } from "../api";
import { isCodeTaken, useOfficialErrorText } from "../errors";
import { officialRulesetsQuery } from "../queries";
import {
  blankRulesetForm,
  checkRuleset,
  createRulesetBodyOf,
  LEVELS,
  type RulesetErrorKey,
  type RulesetErrors,
  SLOT_LEVELS,
  withTables,
} from "../rulesetEditing";

const { t } = useAppI18n();
const toast = useToast();
const router = useRouter();
const queryClient = useQueryClient();
const errorText = useOfficialErrorText();

const form = ref(blankRulesetForm());
const pristine = JSON.stringify(blankRulesetForm());
const unsaved = computed(() => JSON.stringify(form.value) !== pristine);
const errors = ref<RulesetErrors>({});
const failure = ref("");
/** Another ruleset has the code (the API's 409 without a reason); typing another one clears it. */
const codeTaken = ref(false);
watch(() => form.value.code, () => (codeTaken.value = false));
const busy = ref(false);
const formElement = ref<HTMLFormElement | null>(null);
const section = ref("basics");

const sections = computed(() => [
  { id: "basics", label: t("official.rulesets.form.basics"), icon: "nav-regelwerk" as const },
  { id: "levels", label: t("official.rulesets.form.levels"), icon: "orig-ebenen" as const, description: t("official.rulesets.form.levelsHint") },
  { id: "slots", label: t("official.rulesets.form.slots"), icon: "nav-zauber" as const, description: t("official.rulesets.form.slotsHint") },
]);

const rulesets = useQuery(officialRulesetsQuery);
const source = ref("");
const sourceOptions = computed(() =>
  (rulesets.data.value?.data ?? []).map((ruleset) => ({ value: ruleset.id, label: `${ruleset.name} (${ruleset.code})` })),
);
const loadingTables = ref(false);

async function takeTables(): Promise<void> {
  if (!source.value) return;
  loadingTables.value = true;
  try {
    form.value = withTables(form.value, await loadRulesetTables(source.value));
  } catch (error) {
    toast.show(t(errorMessageKey(error)), { tone: "danger" });
  } finally {
    loadingTables.value = false;
  }
}

function errorOf(key: RulesetErrorKey): string | undefined {
  if (key === "code" && codeTaken.value) return t("official.rulesets.form.codeTaken");
  const error = errors.value[key];
  if (!error) return undefined;
  if (key === "code" && error === "invalid") return t("official.rulesets.form.codeInvalid");
  if (key === "editionYear" && error === "invalid") return t("official.rulesets.form.yearInvalid");
  if (key === "levels") return t("official.rulesets.form.levelsInvalid");
  if (key === "slots") return error === "required" ? t("official.rulesets.form.slotsRequired") : t("official.rulesets.form.slotsInvalid");
  if (error === "tooLong") return t("official.rulesets.form.tooLong");
  return t("official.rulesets.form.required");
}

async function save(): Promise<void> {
  failure.value = "";
  errors.value = checkRuleset(form.value);
  if (Object.keys(errors.value).length > 0) {
    const first = Object.keys(errors.value)[0];
    section.value = first === "levels" ? "levels" : first === "slots" ? "slots" : "basics";
    if (formElement.value) focusFirstInvalid(formElement.value);
    return;
  }
  busy.value = true;
  try {
    const created = await createRuleset(createRulesetBodyOf(form.value));
    form.value = blankRulesetForm();
    await queryClient.invalidateQueries({ queryKey: globalKey("official") });
    toast.show(t("official.rulesets.createdToast", { name: created.name }));
    await router.push({ name: "official-ruleset", params: { ruleset: toShortId(created.id) } });
  } catch (error) {
    if (isCodeTaken(error)) {
      section.value = "basics";
      codeTaken.value = true;
    } else {
      failure.value = errorText(error);
    }
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    :title="t('official.rulesets.newTitle')"
    :sections="sections"
    icon="nav-regelwerk"
    :save-label="t('official.rulesets.create')"
    :close-to="{ name: 'official-rulesets' }"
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
      <section
        v-show="section === 'basics'"
        class="grid gap-4"
      >
        <div class="grid gap-4 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('official.rulesets.form.code')"
            :hint="t('official.rulesets.form.codeHint')"
            :error="errorOf('code')"
            required
          >
            <TextInput
              :id="f.id"
              :model-value="form.code"
              :aria-describedby="f.describedby"
              :aria-required="f.required"
              :invalid="!!errorOf('code')"
              :maxlength="40"
              @update:model-value="form.code = String($event).toUpperCase()"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('official.rulesets.form.editionYear')"
            :error="errorOf('editionYear')"
            required
          >
            <TextInput
              :id="f.id"
              v-model="form.editionYear"
              inputmode="numeric"
              :aria-describedby="f.describedby"
              :aria-required="f.required"
              :invalid="!!errorOf('editionYear')"
            />
          </FormField>
        </div>
        <FormField
          v-slot="f"
          :label="t('official.rulesets.form.name')"
          :error="errorOf('name')"
          required
        >
          <TextInput
            :id="f.id"
            v-model="form.name"
            :aria-describedby="f.describedby"
            :aria-required="f.required"
            :invalid="!!errorOf('name')"
            :maxlength="120"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('official.rulesets.form.licenseCode')"
          :hint="t('official.rulesets.form.licenseHint')"
          :error="errorOf('licenseCode')"
          required
        >
          <TextInput
            :id="f.id"
            v-model="form.licenseCode"
            :aria-describedby="f.describedby"
            :aria-required="f.required"
            :invalid="!!errorOf('licenseCode')"
            :maxlength="80"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('official.rulesets.form.description')"
          :error="errorOf('description')"
        >
          <TextArea
            :id="f.id"
            v-model="form.description"
            :aria-describedby="f.describedby"
            :invalid="!!errorOf('description')"
            :rows="3"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('official.rulesets.form.attribution')"
          :hint="t('official.rulesets.form.attributionHint')"
          :error="errorOf('attribution')"
        >
          <TextArea
            :id="f.id"
            v-model="form.attribution"
            :aria-describedby="f.describedby"
            :invalid="!!errorOf('attribution')"
            :rows="3"
          />
        </FormField>
      </section>

      <section
        v-show="section === 'levels' || section === 'slots'"
        class="flex flex-wrap items-end gap-3"
      >
        <FormField
          v-slot="f"
          :label="t('official.rulesets.form.copyFrom')"
          :hint="t('official.rulesets.form.copyFromHint')"
          class="min-w-64 flex-1"
        >
          <SelectInput
            :id="f.id"
            v-model="source"
            :aria-describedby="f.describedby"
            :options="sourceOptions"
            :placeholder="t('official.rulesets.form.copyFromPlaceholder')"
          />
        </FormField>
        <BaseButton
          size="md"
          icon="aktion-import"
          :disabled="!source"
          :loading="loadingTables"
          data-track="official.ruleset.copyTables"
          @click="takeTables"
        >
          {{ t("official.rulesets.form.copy") }}
        </BaseButton>
      </section>

      <section
        v-show="section === 'levels'"
        class="grid gap-2"
      >
        <InfoNote
          v-if="errorOf('levels')"
          tone="danger"
        >
          {{ errorOf("levels") }}
        </InfoNote>
        <table class="table w-full">
          <thead>
            <tr>
              <th>{{ t("official.rulesets.form.level") }}</th>
              <th>{{ t("official.rulesets.form.proficiencyBonus") }}</th>
              <th>{{ t("official.rulesets.form.experience") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, index) in form.levels"
              :key="index"
            >
              <th scope="row">
                {{ index + 1 }}
              </th>
              <td>
                <TextInput
                  v-model="row.proficiencyBonus"
                  inputmode="numeric"
                  class="w-20"
                  :aria-label="t('official.rulesets.form.proficiencyAt', { level: index + 1 })"
                />
              </td>
              <td>
                <TextInput
                  v-model="row.experienceThreshold"
                  inputmode="numeric"
                  class="w-32"
                  :aria-label="t('official.rulesets.form.experienceAt', { level: index + 1 })"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section
        v-show="section === 'slots'"
        class="grid gap-2"
      >
        <InfoNote
          v-if="errorOf('slots')"
          tone="danger"
        >
          {{ errorOf("slots") }}
        </InfoNote>
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th>{{ t("official.rulesets.form.casterLevel") }}</th>
                <th
                  v-for="slot in SLOT_LEVELS"
                  :key="slot"
                  class="text-center"
                >
                  {{ slot }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="caster in LEVELS"
                :key="caster"
              >
                <th scope="row">
                  {{ caster }}
                </th>
                <td
                  v-for="slot in SLOT_LEVELS"
                  :key="slot"
                >
                  <TextInput
                    v-model="form.slots[caster - 1]![slot - 1]"
                    inputmode="numeric"
                    class="w-12"
                    :aria-label="t('official.rulesets.form.slotAt', { caster, slot })"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <button
        type="submit"
        class="hidden"
        tabindex="-1"
        aria-hidden="true"
      />
    </form>
  </EditorDrawer>
</template>
