<script setup lang="ts">
/**
 * A person's relationships in its editor, saved at once like links (they are links): its own ones
 * (it is their source) with their kind to change and a button to remove them, a row to add one, and
 * those of other persons to it, which are changed at the other person. The kind reads from this
 * person to the other ("Steht unter Rovan").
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
import { aroundName, NAME_MARK } from "@/core/i18n/nameInSentence";
import { useToast } from "@/core/ui/toast";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import {
  createRelationship,
  type FullNpc,
  type NpcRelationshipKind,
  type OwnRelationship,
  removeRelationship,
  updateRelationship,
} from "../api";
import { NPC_RELATIONSHIP_KINDS, orderRelationships, relationshipKey } from "../model";
import { ownRelationshipsQuery } from "../queries";

const props = defineProps<{ campaignId: string; npc: FullNpc }>();

const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const opener = useContentOpener();

const own = useQuery(computed(() => ownRelationshipsQuery(props.campaignId, props.npc.assetId)));
const rows = computed(() =>
  [...(own.data.value ?? [])].sort((left, right) => left.relatedAsset.title.localeCompare(right.relatedAsset.title)),
);
/** Those of others to this person, as sentences from its side. */
const incoming = computed(() =>
  orderRelationships(props.npc.relationships.filter((relation) => relation.direction === "IN")).map((relation) => {
    return { ...relation, ...aroundName(t(relationshipKey(relation), { name: NAME_MARK })) };
  }),
);

// i18n-dynamic: npcs.relationshipKinds.*
const kindOptions = computed(() => NPC_RELATIONSHIP_KINDS.map((value) => ({ value, label: t(`npcs.relationshipKinds.${value}`) })));

const openerOf = (assetId: string) => {
  const asset = { id: assetId, assetType: "NPC" };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};

const failure = ref("");
const busy = ref(false);
async function reload(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "npcs") }),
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
const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateRelationship>) => updateRelationship(...args) });
const removeMutation = useMutation({ mutationFn: (args: Parameters<typeof removeRelationship>) => removeRelationship(...args) });

const target = ref<string | null>(null);
const kind = ref<NpcRelationshipKind>("ALLY");
/** Persons already named by an own relationship, and the person itself, can't be chosen again. */
const excluded = computed(() => [props.npc.assetId, ...rows.value.map((row) => row.relatedAsset.id)]);

async function add(): Promise<void> {
  const chosen = target.value;
  if (!chosen) return;
  const done = await run(() => createMutation.mutateAsync([props.campaignId, props.npc.assetId, chosen, kind.value]));
  if (done) target.value = null;
}

function change(row: OwnRelationship, next: NpcRelationshipKind): Promise<boolean> {
  return run(() => updateMutation.mutateAsync([props.campaignId, props.npc.assetId, row, next]));
}

async function remove(row: OwnRelationship): Promise<void> {
  const done = await run(() => removeMutation.mutateAsync([props.campaignId, props.npc.assetId, row.id]));
  if (done) toast.show(t("npcs.editor.relationships.removed", { name: row.relatedAsset.title }));
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <p class="meta">
      {{ t("npcs.editor.relationships.hint") }}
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
      :aria-label="t('npcs.editor.relationships.own')"
    >
      <p
        v-if="!own.isPending.value && rows.length === 0"
        class="meta"
      >
        {{ t("npcs.editor.relationships.none") }}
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
            :aria-label="t('npcs.editor.relationships.kindOf', { name: row.relatedAsset.title })"
            class="w-56"
            @update:model-value="change(row, $event as NpcRelationshipKind)"
          />
          <ReferenceName
            :name="row.relatedAsset.title"
            :open="openerOf(row.relatedAsset.id)"
          />
          <IconButton
            icon="aktion-loeschen"
            :label="t('npcs.editor.relationships.remove', { name: row.relatedAsset.title })"
            :disabled="busy"
            class="ml-auto"
            @click="remove(row)"
          />
        </li>
      </ul>
    </section>

    <fieldset class="flex flex-col gap-3 rounded-card border border-line p-3">
      <legend class="label px-1">
        {{ t("npcs.editor.relationships.add") }}
      </legend>
      <div class="grid gap-3 md:grid-cols-[14rem_1fr]">
        <FormField
          v-slot="f"
          :label="t('npcs.editor.relationships.kind')"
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
          :label="t('npcs.editor.relationships.person')"
          name="relationshipTarget"
        >
          <ContentReferenceInput
            :id="f.id"
            v-model="target"
            :campaign-id="campaignId"
            :types="['NPC']"
            icon="nav-personen"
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
        {{ t("npcs.editor.relationships.addButton") }}
      </BaseButton>
    </fieldset>

    <section
      v-if="incoming.length"
      class="flex flex-col gap-2"
      :aria-label="t('npcs.editor.relationships.incoming')"
    >
      <h3 class="label">
        {{ t("npcs.editor.relationships.incoming") }}
      </h3>
      <ul class="flex flex-col gap-2">
        <li
          v-for="relation in incoming"
          :key="relation.linkId"
          class="card-sunk px-3 py-2"
        >
          {{ relation.before }}<ReferenceName
            :name="relation.person.name"
            :open="openerOf(relation.person.assetId)"
          />{{ relation.after }}
        </li>
      </ul>
    </section>
  </div>
</template>
