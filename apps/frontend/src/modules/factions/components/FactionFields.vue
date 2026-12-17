<script setup lang="ts">
/**
 * The plain fields of a faction, one part per editor section: `basics` (name, kind, epithet,
 * summary, status), `standing` (state in the game world, seat, the estimated members),
 * `presentation` (emblem text, motto, goals, description) and `secrets` (secret with its reveal, the
 * game master's notes).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";
import type { LocationListItem } from "@/modules/locations/api";
import { toTree } from "@/modules/locations/model";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import type { FactionErrors, FactionForm } from "../factionEditing";
import { FACTION_STATES, FACTION_TYPES } from "../model";

const form = defineModel<FactionForm>("form", { required: true });
const props = defineProps<{
  errors: FactionErrors;
  part: "basics" | "standing" | "presentation" | "secrets";
  /** Every active place of the campaign, for the seat. */
  places: readonly LocationListItem[];
  /** The seat the faction names now, also when it is no longer among the active places. */
  storedSeat: { assetId: string; name: string } | null;
  /** Whether the faction exists, so its secret can be revealed. */
  stored: boolean;
}>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();

// i18n-dynamic: factions.types.*, factions.states.*
const typeOptions = computed(() => FACTION_TYPES.map((value) => ({ value, label: t(`factions.types.${value}`) })));
const stateOptions = computed(() => FACTION_STATES.map((value) => ({ value, label: t(`factions.states.${value}`) })));
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
/** The active places in tree order, indented by depth; a stored seat that left them stays to be seen. */
const placeOptions = computed(() => {
  const active = toTree(props.places).map((place) => ({ value: place.assetId, label: `${" ".repeat(place.depth)}${place.name}` }));
  const kept =
    props.storedSeat && !active.some((option) => option.value === props.storedSeat?.assetId)
      ? [{ value: props.storedSeat.assetId, label: t("factions.editor.seatGone", { name: props.storedSeat.name }) }]
      : [];
  return [{ value: "", label: t("factions.editor.noSeat") }, ...active, ...kept];
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('factions.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('factions.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('factions.editor.type')"
          name="type"
          :hint="t('factions.editor.typeHint')"
        >
          <SelectInput
            :id="f.id"
            v-model="form.type"
            :options="typeOptions"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('factions.editor.epithet')"
          name="epithet"
          :hint="t('factions.editor.epithetHint')"
          :error="errors.epithet"
        >
          <TextInput
            :id="f.id"
            v-model="form.epithet"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('factions.editor.summary')"
        name="summary"
        :hint="t('factions.editor.summaryHint')"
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
        :label="t('factions.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('factions.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('factions.editor.status')"
        />
      </FormField>
    </template>

    <template v-else-if="part === 'standing'">
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('factions.editor.state')"
          name="state"
          :hint="t('factions.editor.stateHint')"
        >
          <SelectInput
            :id="f.id"
            v-model="form.state"
            :options="stateOptions"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('factions.editor.approxMembers')"
          name="approxMembers"
          :hint="t('factions.editor.approxMembersHint')"
          :error="errors.approxMembers"
        >
          <TextInput
            :id="f.id"
            v-model="form.approxMembers"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('factions.editor.seat')"
        name="seatLocationAssetId"
        :hint="t('factions.editor.seatHint')"
        :error="errors.seatLocationAssetId"
      >
        <SelectInput
          :id="f.id"
          v-model="form.seatLocationAssetId"
          :options="placeOptions"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </template>

    <template v-else-if="part === 'presentation'">
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('factions.editor.motto')"
          name="motto"
          :hint="t('factions.editor.mottoHint')"
          :error="errors.motto"
        >
          <TextInput
            :id="f.id"
            v-model="form.motto"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('factions.editor.emblem')"
          name="emblem"
          :hint="t('factions.editor.emblemHint')"
          :error="errors.emblem"
        >
          <TextInput
            :id="f.id"
            v-model="form.emblem"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('factions.editor.goals')"
        name="goals"
        :hint="t('factions.editor.goalsHint')"
        :error="errors.goals"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.goals"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('factions.editor.description')"
        name="description"
        :hint="t('factions.editor.descriptionHint')"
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
        :label="t('factions.editor.secret')"
        name="secret"
        :hint="t('factions.editor.secretHint')"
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
        :label="t('factions.editor.secretRevealed')"
        :description="form.secret.trim() ? t('factions.editor.secretRevealedHint') : t('factions.editor.secretRevealedEmpty')"
      />
      <p
        v-else
        class="meta"
      >
        {{ t("factions.editor.secretAfterSave") }}
      </p>
      <FormField
        v-slot="f"
        :label="t('factions.editor.gmNotes')"
        name="gmNotes"
        :hint="t('factions.editor.gmNotesHint')"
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
