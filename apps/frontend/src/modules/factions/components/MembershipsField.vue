<script setup lang="ts">
/**
 * Memberships in an editor, saved at once like links (they are `MEMBER_OF` links from the person to
 * the faction): in a faction's editor its members (`side: "faction"`), in a person's editor its
 * factions (`side: "person"`). Each with its role (member or leader) to change and a button to
 * remove it, and a row to add one; a faction's editor can create a new person for it on the spot.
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
import CreateNpcDialog from "@/modules/npcs/components/CreateNpcDialog.vue";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { createMembership, type FactionMemberRole, type MembershipLink, removeLink, updateMembershipRole } from "../api";
import { FACTION_MEMBER_ROLES } from "../model";
import { membershipsQuery } from "../queries";

const props = defineProps<{
  campaignId: string;
  /** The faction's asset (`side: "faction"`) or the person's (`side: "person"`). */
  assetId: string;
  side: "faction" | "person";
}>();

const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const opener = useContentOpener();

/** The other end's kind of content. */
const otherType = computed(() => (props.side === "faction" ? "NPC" : "FACTION"));
const memberships = useQuery(computed(() => membershipsQuery(props.campaignId, props.assetId, props.side)));
/** Leaders first, then by name. */
const rows = computed(() =>
  [...(memberships.data.value ?? [])].sort(
    (left, right) =>
      Number(right.metadata.role === "LEADER") - Number(left.metadata.role === "LEADER") ||
      left.relatedAsset.title.localeCompare(right.relatedAsset.title),
  ),
);

// i18n-dynamic: factions.memberRoles.*, factions.editor.members.*
const roleOptions = computed(() => FACTION_MEMBER_ROLES.map((value) => ({ value, label: t(`factions.memberRoles.${value}`) })));

const openerOf = (assetId: string) => {
  const asset = { id: assetId, assetType: otherType.value };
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

const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createMembership>) => createMembership(...args) });
const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateMembershipRole>) => updateMembershipRole(...args) });
const removeMutation = useMutation({ mutationFn: (args: Parameters<typeof removeLink>) => removeLink(...args) });

const target = ref<string | null>(null);
const role = ref<FactionMemberRole>("MEMBER");
/** What already is a member (or a faction of the person) can't be chosen again. */
const excluded = computed(() => rows.value.map((row) => row.relatedAsset.id));

/** Adds the membership with the other end (a person for a faction, a faction for a person). */
function join(other: string): Promise<boolean> {
  const [person, faction] = props.side === "faction" ? [other, props.assetId] : [props.assetId, other];
  return run(() => createMutation.mutateAsync([props.campaignId, person, faction, role.value]));
}

async function add(): Promise<void> {
  const chosen = target.value;
  if (!chosen) return;
  if (await join(chosen)) target.value = null;
}

function change(row: MembershipLink, next: FactionMemberRole): Promise<boolean> {
  return run(() => updateMutation.mutateAsync([props.campaignId, row, next]));
}

async function remove(row: MembershipLink): Promise<void> {
  // A membership is stored at the person, whichever editor removes it.
  const done = await run(() => removeMutation.mutateAsync([props.campaignId, row.sourceAssetId, row.id]));
  if (done) toast.show(t(`factions.editor.members.removed.${props.side}`, { name: row.relatedAsset.title }));
}

/** The short person editor, offered below the person search with the typed term as name. */
const creating = ref(false);
const createdName = ref("");
function startCreate(term: string): void {
  createdName.value = term;
  creating.value = true;
}
async function created(person: { assetId: string; name: string }): Promise<void> {
  if (await join(person.assetId)) {
    target.value = null;
    toast.show(t("factions.editor.members.createdAndAdded", { name: person.name }));
  }
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <p class="meta">
      {{ t(`factions.editor.members.hint.${side}`) }}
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
      :aria-label="t(`factions.editor.members.list.${side}`)"
    >
      <p
        v-if="!memberships.isPending.value && rows.length === 0"
        class="meta"
      >
        {{ t(`factions.editor.members.none.${side}`) }}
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
          <span class="min-w-0 flex-1">
            <ReferenceName
              :name="row.relatedAsset.title"
              :open="openerOf(row.relatedAsset.id)"
            />
          </span>
          <SelectInput
            :model-value="row.metadata.role"
            :options="roleOptions"
            :disabled="busy"
            :aria-label="t('factions.editor.members.roleOf', { name: row.relatedAsset.title })"
            class="w-44"
            @update:model-value="change(row, $event as FactionMemberRole)"
          />
          <IconButton
            icon="aktion-loeschen"
            :label="t(`factions.editor.members.remove.${side}`, { name: row.relatedAsset.title })"
            :disabled="busy"
            @click="remove(row)"
          />
        </li>
      </ul>
    </section>

    <fieldset class="flex flex-col gap-3 rounded-card border border-line p-3">
      <legend class="label px-1">
        {{ t(`factions.editor.members.add.${side}`) }}
      </legend>
      <div class="grid gap-3 md:grid-cols-[1fr_11rem]">
        <FormField
          v-slot="f"
          :label="t(`factions.editor.members.other.${side}`)"
          name="membershipTarget"
        >
          <ContentReferenceInput
            :id="f.id"
            v-model="target"
            :campaign-id="campaignId"
            :types="[otherType]"
            :icon="side === 'faction' ? 'nav-personen' : 'nav-fraktionen'"
            :exclude="excluded"
            :create-label="side === 'faction' ? t('factions.editor.members.createPerson') : undefined"
            @create="startCreate"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('factions.editor.members.role')"
          name="membershipRole"
        >
          <SelectInput
            :id="f.id"
            v-model="role"
            :options="roleOptions"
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
        {{ t("factions.editor.members.addButton") }}
      </BaseButton>
    </fieldset>

    <CreateNpcDialog
      v-if="side === 'faction'"
      v-model="creating"
      :campaign-id="campaignId"
      :name="createdName"
      @created="created"
    />
  </div>
</template>
