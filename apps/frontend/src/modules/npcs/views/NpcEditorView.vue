<script setup lang="ts">
/**
 * Creating and changing a person in the content window (child route of the list: `…/personen/neu`,
 * `…/personen/:npc/bearbeiten`). Sections: basics, who sees it (its
 * share), attitude and whereabouts, presentation, the stat block (its base values, skills and
 * senses, traits and actions: the last two only while it is on), relationships, factions, secret and
 * notes, portrait, links and history (relationships, factions and the last three once the person exists).
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import StatBlockDetailsFields from "@/modules/actors/components/StatBlockDetailsFields.vue";
import StatBlockTraitsField from "@/modules/actors/components/StatBlockTraitsField.vue";
import LinkedContent from "@/modules/asset-links/components/LinkedContent.vue";
import { membersQuery } from "@/modules/campaign-memberships/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import ShareAudienceField from "@/modules/content-shares/components/ShareAudienceField.vue";
import { contentSharesQuery } from "@/modules/content-shares/queries";
import ContentTranslationButton from "@/modules/import-export/components/ContentTranslationButton.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import { useHistorySection } from "@/modules/history/section";
import SubjectReputation from "@/modules/reputation/components/SubjectReputation.vue";
import { useReputationSection } from "@/modules/reputation/subject";
import MembershipsField from "@/modules/factions/components/MembershipsField.vue";
import { locationsQuery } from "@/modules/locations/queries";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import GalleryPicker from "@/modules/media/components/GalleryPicker.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import NpcBadges from "../components/NpcBadges.vue";
import type { FullNpc } from "../api";
import NpcFields from "../components/NpcFields.vue";
import NpcRelationshipsField from "../components/NpcRelationshipsField.vue";
import NpcStatBlockSection from "../components/NpcStatBlockSection.vue";
import { NPC_FIELD_SECTIONS, type NpcErrorField, statBlockSectionOf, useNpcEditing } from "../npcEditing";
import { takeNpcTemplateDraft } from "../npcTemplateImport";
import { editableNpcQuery } from "../queries";

type Section =
  | "basics"
  | "visibility"
  | "standing"
  | "presentation"
  | "statBlock"
  | "statBlockDetails"
  | "statBlockTraits"
  | "relationships"
  | "factions"
  | "secrets"
  | "picture"
  | "links"
  | "history";

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const npcId = computed(() => (typeof route.params.npc === "string" ? (parseRefSegment(route.params.npc)?.id ?? null) : null));
const loaded = useCampaignQuery(campaignId, (id) => editableNpcQuery(id, npcId.value ?? ""), () => !!npcId.value);
const npc = computed<FullNpc | null>(() => loaded.data.value ?? null);
const places = useCampaignQuery(campaignId, (id) => locationsQuery(id));
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id));
const share = computed(() => (npc.value ? (shares.data.value?.get(npc.value.assetId) ?? null) : null));
const members = useCampaignQuery(campaignId, membersQuery);
const players = computed(() =>
  (members.data.value?.data ?? [])
    .filter((member) => member.role === "PLAYER" && (!("status" in member) || member.status === "ACTIVE"))
    .map((member) => ({ id: member.id, name: member.displayName })),
);

const editing = useNpcEditing({ campaignId, npc, share, key: () => npcId.value ?? "new" });

/** The values of a filled NPC sheet this editor was opened with, and what is left to choose by hand. */
// i18n-dynamic: npcs.template.open.*
const template = npcId.value ? null : takeNpcTemplateDraft();
if (template) Object.assign(editing.form, template.form);

const section = ref<Section>("basics");
const historySection = useHistorySection();
/** "Ruf der Gruppe" for stored content that can have a reputation (the stored kind for places). */
const reputationSection = useReputationSection(() => (npc.value ? { assetId: npc.value.assetId, type: "NPC" as const } : null));
// The library keeps no players: nothing of it is shared.
const sections = computed(() => [
  { id: "basics", label: t("npcs.editor.sections.basics"), icon: "orig-info" as const, description: t("npcs.editor.sections.basicsHint") },
  { id: "visibility", label: t("npcs.editor.sections.visibility"), icon: "ui-eye" as const, description: t("npcs.editor.sections.visibilityHint") },
  { id: "standing", label: t("npcs.editor.sections.standing"), icon: "ui-compass" as const, description: t("npcs.editor.sections.standingHint") },
  {
    id: "presentation",
    label: t("npcs.editor.sections.presentation"),
    icon: "orig-beschreibung" as const,
    description: t("npcs.editor.sections.presentationHint"),
  },
  {
    id: "statBlock",
    label: t("npcs.editor.sections.statBlock"),
    icon: "ui-shield" as const,
    description: t("npcs.editor.sections.statBlockHint"),
  },
  ...(editing.form.hasStatBlock
    ? [
        {
          id: "statBlockDetails",
          label: t("npcs.editor.sections.statBlockDetails"),
          icon: "ui-target" as const,
          description: t("npcs.editor.sections.statBlockDetailsHint"),
        },
        {
          id: "statBlockTraits",
          label: t("npcs.editor.sections.statBlockTraits"),
          icon: "orig-schwerter" as const,
          description: t("npcs.editor.sections.statBlockTraitsHint"),
        },
      ]
    : []),
  {
    id: "relationships",
    label: t("npcs.editor.sections.relationships"),
    icon: "nav-personen" as const,
    description: t("npcs.editor.sections.relationshipsHint"),
  },
  { id: "factions", label: t("npcs.editor.sections.factions"), icon: "nav-fraktionen" as const, description: t("npcs.editor.sections.factionsHint") },
  { id: "secrets", label: t("npcs.editor.sections.secrets"), icon: "ui-lock" as const, description: t("npcs.editor.sections.secretsHint") },
  { id: "picture", label: t("npcs.editor.sections.picture"), icon: "ui-image" as const, description: t("npcs.editor.sections.pictureHint") },
  ...reputationSection.value,
  { id: "links", label: t("npcs.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("npcs.editor.sections.linksHint") },
  historySection.value,
].filter((section) => section.id !== "visibility" || !inLibrary()));
const back = computed(() => ({ name: "campaign-npcs", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (npcId.value ? { name: "campaign-npcs-npc", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("npcs.toast.saved", { name: stored.name }));
    if (editing.shareFailure.value) {
      toast.show(t("npcs.toast.shareFailed", { reason: editing.shareFailure.value }), { tone: "danger" });
    }
    if (!npcId.value) {
      await router.replace({ name: "campaign-npcs-edit", params: { ...route.params, npc: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  const first = (Object.keys(NPC_FIELD_SECTIONS) as NpcErrorField[]).find((field) => editing.errors[field]);
  const firstStat = Object.keys(editing.statBlockErrors)[0];
  if (first || firstStat) {
    section.value = first ? NPC_FIELD_SECTIONS[first] : statBlockSectionOf(firstStat ?? "");
    void focusFirstInvalid();
  }
}

/** Ready once what is edited and the places for where the person stays are loaded. */
const ready = computed(() => !campaign.value?.readOnly && !places.isPending.value && (!npcId.value || !!npc.value));
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="npcId ? (npc?.name ?? t('npcs.editor.titleEdit')) : t('npcs.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="npc?.status"
    :summary="npc?.summary"
    icon="nav-personen"
    :save-label="t('npcs.editor.save')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="ready"
    @save="save"
  >
    <template
      v-if="npc && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="npc.assetId"
        icon="nav-personen"
      />
    </template>
    <template
      v-if="npc"
      #facts
    >
      <NpcBadges :entry="npc" />
    </template>
    <template
      v-if="npc"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="npc.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="(npcId && loaded.isPending.value) || places.isPending.value"
        loading
      >
        <template #skeleton>
          <FormSkeleton
            bare
            no-footer
            :fields="5"
          />
        </template>
      </SkeletonSwitch>
      <InfoNote
        v-else-if="npcId && (loaded.isError.value || !npc)"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value)) }}
      </InfoNote>
      <CampaignReadOnlyNote v-else-if="campaign?.readOnly" />
      <template v-else-if="campaignId">
        <InfoNote
          v-if="template && !npc"
          class="mb-4"
        >
          <p>{{ t("npcs.template.filled") }}</p>
          <ul
            v-if="template.open.length"
            class="mt-1 list-disc pl-5"
          >
            <li
              v-for="entry in template.open"
              :key="entry.field"
            >
              {{ t(`npcs.template.open.${entry.field}`, { text: entry.text }) }}
            </li>
          </ul>
        </InfoNote>
        <VersionConflictNote
          v-if="editing.conflict.value"
          class="mb-4"
          :busy="editing.busy.value"
          :asked="editing.asked.value"
          @reload="editing.reset()"
          @keep="editing.keep(save)"
        />
        <InfoNote
          v-else-if="editing.failure.value"
          tone="danger"
          class="mb-4"
          announce
        >
          {{ editing.failure.value }}
        </InfoNote>
        <template v-if="current === 'picture'">
          <template v-if="npc">
            <CoverPicker
              :campaign-id="campaignId"
              :asset-id="npc.assetId"
              :default-alt="npc.name"
            />
            <section class="mt-6 flex flex-col gap-3">
              <h3 class="font-heading text-heading">
                {{ t("media.gallery.title") }}
              </h3>
              <GalleryPicker
                :campaign-id="campaignId"
                :asset-id="npc.assetId"
                :default-alt="npc.name"
              />
            </section>
          </template>
          <InfoNote v-else>
            {{ t("npcs.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'relationships'">
          <NpcRelationshipsField
            v-if="npc"
            :campaign-id="campaignId"
            :npc="npc"
          />
          <InfoNote v-else>
            {{ t("npcs.editor.relationshipsAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'factions'">
          <MembershipsField
            v-if="npc"
            :campaign-id="campaignId"
            :asset-id="npc.assetId"
            side="person"
          />
          <InfoNote v-else>
            {{ t("npcs.editor.factionsAfterSave") }}
          </InfoNote>
        </template>
        <SubjectReputation
          v-else-if="current === 'reputation' && npc"
          :campaign-id="campaignId"
          :subject="{ assetId: npc.assetId, type: 'NPC' }"
          headless
        />
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="npc"
            :campaign-id="campaignId"
            :asset-id="npc.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("npcs.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="npc"
            :campaign-id="campaignId"
            :asset-id="npc.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <ShareAudienceField
          v-else-if="current === 'visibility'"
          v-model:audience="editing.form.audience"
          v-model:recipients="editing.form.recipientMemberIds"
          name="npc-audience"
          :legend="t('npcs.editor.audienceLabel')"
          :note="t('npcs.editor.audienceNote')"
          :players="players"
          :error="editing.errors.recipientMemberIds"
          :draft="editing.form.status === 'DRAFT'"
        />
        <NpcStatBlockSection
          v-else-if="current === 'statBlock'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :stored="!!npc?.statBlock"
          :level-error="editing.errors.level"
          :errors="editing.statBlockErrors"
          :derived="editing.derived.value"
        />
        <StatBlockDetailsFields
          v-else-if="current === 'statBlockDetails' && editing.form.hasStatBlock"
          v-model:form="editing.form"
          :errors="editing.statBlockErrors"
          :derived="editing.derived.value"
        />
        <StatBlockTraitsField
          v-else-if="current === 'statBlockTraits' && editing.form.hasStatBlock"
          v-model:form="editing.form"
          :errors="editing.statBlockErrors"
        />
        <NpcFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part="current === 'standing' || current === 'presentation' || current === 'secrets' ? current : 'basics'"
          :campaign-id="campaignId"
          :places="places.data.value ?? []"
          :stored-location="npc?.location ?? null"
          :stored="!!npc"
        />
      </template>
    </template>
  </EditorDrawer>
</template>
