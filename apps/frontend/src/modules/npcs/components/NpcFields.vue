<script setup lang="ts">
/**
 * The plain fields of a person, one part per editor section: `basics` (name, role with its own
 * label, epithet, summary, status), `standing` (attitude, life status, species from the compendium
 * or as text, where the person stays), `presentation` (appearance, voice, description) and
 * `secrets` (secret with its reveal, the game master's notes).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useCampaignEdition } from "@/core/campaign/campaign";
import { useAppI18n, useGlossary } from "@/core/i18n";
import type { LocationListItem } from "@/modules/locations/api";
import { toTree } from "@/modules/locations/model";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import { NPC_ATTITUDES, NPC_LIFE_STATUSES, NPC_ROLES } from "../model";
import type { NpcErrors, NpcForm, SpeciesSource } from "../npcEditing";

const form = defineModel<NpcForm>("form", { required: true });
const props = defineProps<{
  errors: NpcErrors;
  part: "basics" | "standing" | "presentation" | "secrets";
  campaignId: string;
  /** Every active place of the campaign, for where the person stays. */
  places: readonly LocationListItem[];
  /** The place the person names now, also when it is no longer among the active ones. */
  storedLocation: { assetId: string; name: string } | null;
  /** Whether the person exists, so its secret can be revealed. */
  stored: boolean;
}>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const { term: glossary } = useGlossary();
const edition = useCampaignEdition();
const speciesLabel = computed(() => glossary("species", edition.value));

// i18n-dynamic: npcs.roles.*, npcs.attitudes.*, npcs.lifeStatuses.*
const roleOptions = computed(() => NPC_ROLES.map((value) => ({ value, label: t(`npcs.roles.${value}`) })));
const attitudeOptions = computed(() => NPC_ATTITUDES.map((value) => ({ value, label: t(`npcs.attitudes.${value}`) })));
const lifeOptions = computed(() => NPC_LIFE_STATUSES.map((value) => ({ value, label: t(`npcs.lifeStatuses.${value}`) })));
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
const sourceOptions = computed<{ value: SpeciesSource; label: string }[]>(() => [
  { value: "COMPENDIUM", label: t("npcs.editor.speciesCompendium") },
  { value: "TEXT", label: t("npcs.editor.speciesText") },
]);
/** The active places in tree order, indented by depth; a stored place that left them stays to be seen. */
const placeOptions = computed(() => {
  const active = toTree(props.places).map((place) => ({ value: place.assetId, label: `${" ".repeat(place.depth)}${place.name}` }));
  const kept =
    props.storedLocation && !active.some((option) => option.value === props.storedLocation?.assetId)
      ? [{ value: props.storedLocation.assetId, label: t("npcs.editor.locationGone", { name: props.storedLocation.name }) }]
      : [];
  return [{ value: "", label: t("npcs.editor.noLocation") }, ...active, ...kept];
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('npcs.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('npcs.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('npcs.editor.role')"
          name="role"
          :hint="t('npcs.editor.roleHint')"
        >
          <SelectInput
            :id="f.id"
            v-model="form.role"
            :options="roleOptions"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('npcs.editor.roleLabel')"
          name="roleLabel"
          :hint="t('npcs.editor.roleLabelHint')"
          :error="errors.roleLabel"
        >
          <TextInput
            :id="f.id"
            v-model="form.roleLabel"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('npcs.editor.epithet')"
        name="epithet"
        :hint="t('npcs.editor.epithetHint')"
        :error="errors.epithet"
      >
        <TextInput
          :id="f.id"
          v-model="form.epithet"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('npcs.editor.summary')"
        name="summary"
        :hint="t('npcs.editor.summaryHint')"
        :error="errors.summary"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        :label="t('npcs.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('npcs.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('npcs.editor.status')"
        />
      </FormField>
    </template>

    <template v-else-if="part === 'standing'">
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('npcs.editor.attitude')"
          name="attitude"
          :hint="t('npcs.editor.attitudeHint')"
        >
          <SelectInput
            :id="f.id"
            v-model="form.attitude"
            :options="attitudeOptions"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('npcs.editor.lifeStatus')"
          name="lifeStatus"
        >
          <SelectInput
            :id="f.id"
            v-model="form.lifeStatus"
            :options="lifeOptions"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <fieldset class="flex flex-col gap-2">
        <legend class="label mb-1">
          {{ speciesLabel }}
        </legend>
        <SegmentedControl
          v-model="form.speciesSource"
          :options="sourceOptions"
          :label="speciesLabel"
          class="md:max-w-md"
        />
        <FormField
          v-if="form.speciesSource === 'COMPENDIUM'"
          v-slot="f"
          :label="t('npcs.editor.speciesChoice', { species: speciesLabel })"
          name="species"
          :hint="t('npcs.editor.speciesChoiceHint')"
          :error="errors.species"
        >
          <ContentReferenceInput
            :id="f.id"
            v-model="form.speciesAssetId"
            :campaign-id="campaignId"
            :types="['SPECIES']"
            icon="nav-spezies"
            :invalid="f.invalid"
          />
        </FormField>
        <FormField
          v-else
          v-slot="f"
          :label="t('npcs.editor.speciesFree', { species: speciesLabel })"
          name="species"
          :hint="t('npcs.editor.speciesFreeHint')"
          :error="errors.species"
        >
          <TextInput
            :id="f.id"
            v-model="form.speciesText"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </fieldset>
      <FormField
        v-slot="f"
        :label="t('npcs.editor.location')"
        name="locationAssetId"
        :hint="t('npcs.editor.locationHint')"
        :error="errors.locationAssetId"
      >
        <SelectInput
          :id="f.id"
          v-model="form.locationAssetId"
          :options="placeOptions"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </template>

    <template v-else-if="part === 'presentation'">
      <FormField
        v-slot="f"
        :label="t('npcs.editor.appearance')"
        name="appearance"
        :hint="t('npcs.editor.appearanceHint')"
        :error="errors.appearance"
      >
        <TextArea
          :id="f.id"
          v-model="form.appearance"
          :rows="3"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('npcs.editor.voice')"
        name="voice"
        :hint="t('npcs.editor.voiceHint')"
        :error="errors.voice"
      >
        <TextArea
          :id="f.id"
          v-model="form.voice"
          :rows="2"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('npcs.editor.description')"
        name="description"
        :hint="t('npcs.editor.descriptionHint')"
        :error="errors.description"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.description"
          :invalid="f.invalid"
        />
      </FormField>
    </template>

    <template v-else>
      <FormField
        v-slot="f"
        :label="t('npcs.editor.secret')"
        name="secret"
        :hint="t('npcs.editor.secretHint')"
        :error="errors.secret"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.secret"
          :invalid="f.invalid"
        />
      </FormField>
      <ToggleSwitch
        v-if="stored"
        v-model="form.secretRevealed"
        :disabled="!form.secret.trim()"
        :label="t('npcs.editor.secretRevealed')"
        :description="form.secret.trim() ? t('npcs.editor.secretRevealedHint') : t('npcs.editor.secretRevealedEmpty')"
      />
      <p
        v-else
        class="meta"
      >
        {{ t("npcs.editor.secretAfterSave") }}
      </p>
      <FormField
        v-slot="f"
        :label="t('npcs.editor.gmNotes')"
        name="gmNotes"
        :hint="t('npcs.editor.gmNotesHint')"
        :error="errors.gmNotes"
      >
        <TextArea
          :id="f.id"
          v-model="form.gmNotes"
          :rows="4"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </template>
  </div>
</template>
