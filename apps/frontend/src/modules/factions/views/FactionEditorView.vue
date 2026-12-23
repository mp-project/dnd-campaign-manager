<script setup lang="ts">
/**
 * Creating and changing a faction in the content window (child route of the list:
 * `…/fraktionen/neu`, `…/fraktionen/:faction/bearbeiten`). Sections:
 * basics, who sees it (its share), state and seat, presentation, members, relationships, secret and
 * notes, emblem picture, links and history (members and the four after secrets once it exists).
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
import { locationsQuery } from "@/modules/locations/queries";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import GalleryPicker from "@/modules/media/components/GalleryPicker.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import FactionBadges from "../components/FactionBadges.vue";
import type { FullFaction } from "../api";
import FactionFields from "../components/FactionFields.vue";
import FactionRelationshipsField from "../components/FactionRelationshipsField.vue";
import MembershipsField from "../components/MembershipsField.vue";
import { FACTION_FIELD_SECTIONS, type FactionErrorField, useFactionEditing } from "../factionEditing";
import { editableFactionQuery } from "../queries";

type Section =
  | "basics"
  | "visibility"
  | "standing"
  | "presentation"
  | "members"
  | "relationships"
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

const factionId = computed(() =>
  typeof route.params.faction === "string" ? (parseRefSegment(route.params.faction)?.id ?? null) : null,
);
const loaded = useCampaignQuery(campaignId, (id) => editableFactionQuery(id, factionId.value ?? ""), () => !!factionId.value);
const faction = computed<FullFaction | null>(() => loaded.data.value ?? null);
const places = useCampaignQuery(campaignId, (id) => locationsQuery(id));
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id));
const share = computed(() => (faction.value ? (shares.data.value?.get(faction.value.assetId) ?? null) : null));
const members = useCampaignQuery(campaignId, membersQuery);
const players = computed(() =>
  (members.data.value?.data ?? [])
    .filter((member) => member.role === "PLAYER" && (!("status" in member) || member.status === "ACTIVE"))
    .map((member) => ({ id: member.id, name: member.displayName })),
);

const editing = useFactionEditing({ campaignId, faction, share, key: () => factionId.value ?? "new" });

const section = ref<Section>("basics");
const historySection = useHistorySection();
/** "Ruf der Gruppe" for stored content that can have a reputation (the stored kind for places). */
const reputationSection = useReputationSection(() => (faction.value ? { assetId: faction.value.assetId, type: "FACTION" as const } : null));
// The library keeps no players: nothing of it is shared.
const sections = computed(() => [
  { id: "basics", label: t("factions.editor.sections.basics"), icon: "orig-info" as const, description: t("factions.editor.sections.basicsHint") },
  {
    id: "visibility",
    label: t("factions.editor.sections.visibility"),
    icon: "ui-eye" as const,
    description: t("factions.editor.sections.visibilityHint"),
  },
  {
    id: "standing",
    label: t("factions.editor.sections.standing"),
    icon: "ui-compass" as const,
    description: t("factions.editor.sections.standingHint"),
  },
  {
    id: "presentation",
    label: t("factions.editor.sections.presentation"),
    icon: "orig-beschreibung" as const,
    description: t("factions.editor.sections.presentationHint"),
  },
  { id: "members", label: t("factions.editor.sections.members"), icon: "nav-personen" as const, description: t("factions.editor.sections.membersHint") },
  {
    id: "relationships",
    label: t("factions.editor.sections.relationships"),
    icon: "nav-fraktionen" as const,
    description: t("factions.editor.sections.relationshipsHint"),
  },
  { id: "secrets", label: t("factions.editor.sections.secrets"), icon: "ui-lock" as const, description: t("factions.editor.sections.secretsHint") },
  { id: "picture", label: t("factions.editor.sections.picture"), icon: "ui-image" as const, description: t("factions.editor.sections.pictureHint") },
  ...reputationSection.value,
  { id: "links", label: t("factions.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("factions.editor.sections.linksHint") },
  historySection.value,
].filter((section) => section.id !== "visibility" || !inLibrary()));
const back = computed(() => ({ name: "campaign-factions", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (factionId.value ? { name: "campaign-factions-faction", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("factions.toast.saved", { name: stored.name }));
    if (editing.shareFailure.value) {
      toast.show(t("factions.toast.shareFailed", { reason: editing.shareFailure.value }), { tone: "danger" });
    }
    if (!factionId.value) {
      await router.replace({ name: "campaign-factions-edit", params: { ...route.params, faction: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  const first = (Object.keys(FACTION_FIELD_SECTIONS) as FactionErrorField[]).find((field) => editing.errors[field]);
  if (first) {
    section.value = FACTION_FIELD_SECTIONS[first];
    void focusFirstInvalid();
  }
}

/** Ready once what is edited and the places for the seat are loaded. */
const ready = computed(() => !campaign.value?.readOnly && !places.isPending.value && (!factionId.value || !!faction.value));
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="factionId ? (faction?.name ?? t('factions.editor.titleEdit')) : t('factions.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="faction?.status"
    :summary="faction?.summary"
    icon="nav-fraktionen"
    :save-label="t('factions.editor.save')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="ready"
    @save="save"
  >
    <template
      v-if="faction && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="faction.assetId"
        icon="orig-fraktion"
      />
    </template>
    <template
      v-if="faction"
      #facts
    >
      <FactionBadges :entry="faction" />
    </template>
    <template
      v-if="faction"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="faction.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="(factionId && loaded.isPending.value) || places.isPending.value"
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
        v-else-if="factionId && (loaded.isError.value || !faction)"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value)) }}
      </InfoNote>
      <CampaignReadOnlyNote v-else-if="campaign?.readOnly" />
      <template v-else-if="campaignId">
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
          <template v-if="faction">
            <CoverPicker
              :campaign-id="campaignId"
              :asset-id="faction.assetId"
              :default-alt="faction.name"
            />
            <section class="mt-6 flex flex-col gap-3">
              <h3 class="font-heading text-heading">
                {{ t("media.gallery.title") }}
              </h3>
              <GalleryPicker
                :campaign-id="campaignId"
                :asset-id="faction.assetId"
                :default-alt="faction.name"
              />
            </section>
          </template>
          <InfoNote v-else>
            {{ t("factions.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'members'">
          <MembershipsField
            v-if="faction"
            :campaign-id="campaignId"
            :asset-id="faction.assetId"
            side="faction"
          />
          <InfoNote v-else>
            {{ t("factions.editor.membersAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'relationships'">
          <FactionRelationshipsField
            v-if="faction"
            :campaign-id="campaignId"
            :asset-id="faction.assetId"
          />
          <InfoNote v-else>
            {{ t("factions.editor.relationshipsAfterSave") }}
          </InfoNote>
        </template>
        <SubjectReputation
          v-else-if="current === 'reputation' && faction"
          :campaign-id="campaignId"
          :subject="{ assetId: faction.assetId, type: 'FACTION' }"
          headless
        />
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="faction"
            :campaign-id="campaignId"
            :asset-id="faction.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("factions.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="faction"
            :campaign-id="campaignId"
            :asset-id="faction.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <ShareAudienceField
          v-else-if="current === 'visibility'"
          v-model:audience="editing.form.audience"
          v-model:recipients="editing.form.recipientMemberIds"
          name="faction-audience"
          :legend="t('factions.editor.audienceLabel')"
          :note="t('factions.editor.audienceNote')"
          :players="players"
          :error="editing.errors.recipientMemberIds"
          :draft="editing.form.status === 'DRAFT'"
        />
        <FactionFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part="current === 'standing' || current === 'presentation' || current === 'secrets' ? current : 'basics'"
          :places="places.data.value ?? []"
          :stored-seat="faction?.seat ? { assetId: faction.seat.assetId, name: faction.seat.name } : null"
          :stored="!!faction"
        />
      </template>
    </template>
  </EditorDrawer>
</template>
