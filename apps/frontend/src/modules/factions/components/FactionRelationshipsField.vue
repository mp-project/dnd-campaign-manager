<script setup lang="ts">
/**
 * A faction's relationships to other factions in its editor, saved at once like links (they are
 * `FACTION_RELATIONSHIP` links). A relationship reads the same from both factions and is stored only
 * once, so every one of them can be changed and removed here, whichever faction it was added at.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { createRelationship, type FactionRelationshipKind, type RelationshipLink, removeLink, updateRelationshipKind } from "../api";
import { FACTION_RELATIONSHIP_KINDS } from "../model";
import { relationshipLinksQuery } from "../queries";

const props = defineProps<{ campaignId: string; /** The faction's asset. */ assetId: string }>();

const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const opener = useContentOpener();

const links = useQuery(computed(() => relationshipLinksQuery(props.campaignId, props.assetId)));
/** Close ones first (the order of the kinds), then by name. */
const rows = computed(() =>
  [...(links.data.value ?? [])].sort(
    (left, right) =>
      FACTION_RELATIONSHIP_KINDS.indexOf(left.metadata.kind) - FACTION_RELATIONSHIP_KINDS.indexOf(right.metadata.kind) ||
      left.relatedAsset.title.localeCompare(right.relatedAsset.title),
  ),
);

// i18n-dynamic: factions.relationshipKinds.*
const kindOptions = computed(() => FACTION_RELATIONSHIP_KINDS.map((value) => ({ value, label: t(`factions.relationshipKinds.${value}`) })));

const openerOf = (assetId: string) => {
  const asset = { id: assetId, assetType: "FACTION" };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};

const failure = ref("");
const busy = ref(false);
async function reload(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "factions") }),
    queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "asset-usages") }),
    queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "history") }),
  ]);
}
async function run(work: () => Promise<unknown>): Promise<boolean> {
  failure.value = "";
  busy.value = true;
  try {
    await work();
    return true;
  } catch (error) {
    failure.value = t(errorMessageKey(error));
    return false;
  } finally {
    busy.value = false;
    await reload();
  }
}

const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createRelationship>) => createRelationship(...args) });
const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateRelationshipKind>) => updateRelationshipKind(...args) });
const removeMutation = useMutation({ mutationFn: (args: Parameters<typeof removeLink>) => removeLink(...args) });

const target = ref<string | null>(null);
const kind = ref<FactionRelationshipKind>("ALLIED");
/** The faction itself and those it already has a relationship with can't be chosen. */
const excluded = computed(() => [props.assetId, ...rows.value.map((row) => row.relatedAsset.id)]);

async function add(): Promise<void> {
  const chosen = target.value;
  if (!chosen) return;
  const done = await run(() => createMutation.mutateAsync([props.campaignId, props.assetId, chosen, kind.value]));
  if (done) target.value = null;
}

function change(row: RelationshipLink, next: FactionRelationshipKind): Promise<boolean> {
  return run(() => updateMutation.mutateAsync([props.campaignId, row, next]));
}

async function remove(row: RelationshipLink): Promise<void> {
  // Removed where it is stored, which may be the other faction.
  const done = await run(() => removeMutation.mutateAsync([props.campaignId, row.sourceAssetId, row.id]));
  if (done) toast.show(t("factions.editor.relationships.removed", { name: row.relatedAsset.title }));
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <p class="meta">
      {{ t("factions.editor.relationships.hint") }}
    </p>
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
    >
      {{ failure }}
    </InfoNote>

    <section
      class="flex flex-col gap-2"
      :aria-label="t('factions.editor.relationships.list')"
    >
      <p
        v-if="!links.isPending.value && rows.length === 0"
        class="meta"
      >
        {{ t("factions.editor.relationships.none") }}
      </p>
      <ul
        v-else
        class="flex flex-col gap-2"
      >
        <li
          v-for="row in rows"
          :key="row.id"
          class="card-sunk flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
        >
          <SelectInput
            :model-value="row.metadata.kind"
            :options="kindOptions"
            :disabled="busy"
            :aria-label="t('factions.editor.relationships.kindOf', { name: row.relatedAsset.title })"
            class="w-52"
            @update:model-value="change(row, $event as FactionRelationshipKind)"
          />
          <span class="min-w-0 flex-1">
            <ReferenceName
              :name="row.relatedAsset.title"
              :open="openerOf(row.relatedAsset.id)"
            />
          </span>
          <IconButton
            icon="aktion-loeschen"
            :label="t('factions.editor.relationships.remove', { name: row.relatedAsset.title })"
            :disabled="busy"
            @click="remove(row)"
          />
        </li>
      </ul>
    </section>

    <fieldset class="flex flex-col gap-3 rounded-card border border-line p-3">
      <legend class="label px-1">
        {{ t("factions.editor.relationships.add") }}
      </legend>
      <div class="grid gap-3 md:grid-cols-[13rem_1fr]">
        <FormField
          v-slot="f"
          :label="t('factions.editor.relationships.kind')"
          name="relationshipKind"
        >
          <SelectInput
            :id="f.id"
            v-model="kind"
            :options="kindOptions"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('factions.editor.relationships.faction')"
          name="relationshipTarget"
        >
          <ContentReferenceInput
            :id="f.id"
            v-model="target"
            :campaign-id="campaignId"
            :types="['FACTION']"
            icon="nav-fraktionen"
            :exclude="excluded"
          />
        </FormField>
      </div>
      <BaseButton
        icon="aktion-hinzufuegen"
        class="self-start"
        :disabled="!target"
        :loading="busy"
        @click="add"
      >
        {{ t("factions.editor.relationships.addButton") }}
      </BaseButton>
    </fieldset>
  </div>
</template>
