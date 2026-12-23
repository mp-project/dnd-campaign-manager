<script setup lang="ts">
/**
 * Creating and changing a monster in the content window (child route of the list: `…/monster/neu`,
 * `…/monster/:monster/bearbeiten`). Sections: basics, who sees it (its
 * share) and what players know, the stat block's base values, skills and senses, traits and
 * actions, loot, texts, picture, links and history (the last three once it exists).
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
import StatBlockBasicsFields from "@/modules/actors/components/StatBlockBasicsFields.vue";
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
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import GalleryPicker from "@/modules/media/components/GalleryPicker.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import MonsterBadges from "../components/MonsterBadges.vue";
import type { FullMonster } from "../api";
import MonsterFields from "../components/MonsterFields.vue";
import MonsterLootField from "../components/MonsterLootField.vue";
import { type MonsterSection, sectionOfPath, useMonsterEditing } from "../monsterEditing";
import { editableMonsterQuery } from "../queries";

type Section = MonsterSection | "picture" | "links" | "history";

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const monsterId = computed(() =>
  typeof route.params.monster === "string" ? (parseRefSegment(route.params.monster)?.id ?? null) : null,
);
const loaded = useCampaignQuery(campaignId, (id) => editableMonsterQuery(id, monsterId.value ?? ""), () => !!monsterId.value);
const monster = computed<FullMonster | null>(() => loaded.data.value ?? null);
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id));
const share = computed(() => (monster.value ? (shares.data.value?.get(monster.value.assetId) ?? null) : null));
const members = useCampaignQuery(campaignId, membersQuery);
const players = computed(() =>
  (members.data.value?.data ?? [])
    .filter((member) => member.role === "PLAYER" && (!("status" in member) || member.status === "ACTIVE"))
    .map((member) => ({ id: member.id, name: member.displayName })),
);

const editing = useMonsterEditing({ campaignId, monster, share, key: () => monsterId.value ?? "new" });

const section = ref<Section>("basics");
const historySection = useHistorySection();
// The library keeps no players: nothing of it is shared.
const sections = computed(() => [
  { id: "basics", label: t("monsters.editor.sections.basics"), icon: "orig-info" as const, description: t("monsters.editor.sections.basicsHint") },
  {
    id: "visibility",
    label: t("monsters.editor.sections.visibility"),
    icon: "ui-eye" as const,
    description: t("monsters.editor.sections.visibilityHint"),
  },
  {
    id: "statBlock",
    label: t("monsters.editor.sections.statBlock"),
    icon: "ui-shield" as const,
    description: t("monsters.editor.sections.statBlockHint"),
  },
  {
    id: "details",
    label: t("monsters.editor.sections.details"),
    icon: "ui-target" as const,
    description: t("monsters.editor.sections.detailsHint"),
  },
  { id: "traits", label: t("monsters.editor.sections.traits"), icon: "orig-schwerter" as const, description: t("monsters.editor.sections.traitsHint") },
  { id: "loot", label: t("monsters.editor.sections.loot"), icon: "orig-truhe" as const, description: t("monsters.editor.sections.lootHint") },
  { id: "texts", label: t("monsters.editor.sections.texts"), icon: "orig-beschreibung" as const, description: t("monsters.editor.sections.textsHint") },
  { id: "picture", label: t("monsters.editor.sections.picture"), icon: "ui-image" as const, description: t("monsters.editor.sections.pictureHint") },
  { id: "links", label: t("monsters.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("monsters.editor.sections.linksHint") },
  historySection.value,
].filter((section) => section.id !== "visibility" || !inLibrary()));
const back = computed(() => ({ name: "campaign-monsters", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (monsterId.value ? { name: "campaign-monsters-monster", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("monsters.toast.saved", { name: stored.name }));
    if (editing.shareFailure.value) {
      toast.show(t("monsters.toast.shareFailed", { reason: editing.shareFailure.value }), { tone: "danger" });
    }
    if (!monsterId.value) {
      await router.replace({ name: "campaign-monsters-edit", params: { ...route.params, monster: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  const first = Object.keys(editing.errors)[0];
  if (first) {
    section.value = sectionOfPath(first);
    void focusFirstInvalid();
  }
}

const ready = computed(() => !campaign.value?.readOnly && (!monsterId.value || !!monster.value));
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="monsterId ? (monster?.name ?? t('monsters.editor.titleEdit')) : t('monsters.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="monster?.status"
    :summary="monster?.summary"
    icon="nav-monster"
    :save-label="t('monsters.editor.save')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="ready"
    @save="save"
  >
    <template
      v-if="monster && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="monster.assetId"
        icon="nav-monster"
      />
    </template>
    <template
      v-if="monster"
      #facts
    >
      <MonsterBadges :entry="monster" />
    </template>
    <template
      v-if="monster"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="monster.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="monsterId && loaded.isPending.value"
        loading
      >
        <template #skeleton>
          <FormSkeleton
            bare
            no-footer
            :fields="6"
          />
        </template>
      </SkeletonSwitch>
      <InfoNote
        v-else-if="monsterId && (loaded.isError.value || !monster)"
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
          <template v-if="monster">
            <CoverPicker
              :campaign-id="campaignId"
              :asset-id="monster.assetId"
              :default-alt="monster.name"
            />
            <section class="mt-6 flex flex-col gap-3">
              <h3 class="font-heading text-heading">
                {{ t("media.gallery.title") }}
              </h3>
              <GalleryPicker
                :campaign-id="campaignId"
                :asset-id="monster.assetId"
                :default-alt="monster.name"
              />
            </section>
          </template>
          <InfoNote v-else>
            {{ t("monsters.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="monster"
            :campaign-id="campaignId"
            :asset-id="monster.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("monsters.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="monster"
            :campaign-id="campaignId"
            :asset-id="monster.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <div
          v-else-if="current === 'visibility'"
          class="flex flex-col gap-6"
        >
          <ShareAudienceField
            v-model:audience="editing.form.audience"
            v-model:recipients="editing.form.recipientMemberIds"
            name="monster-audience"
            :legend="t('monsters.editor.audienceLabel')"
            :note="t('monsters.editor.audienceNote')"
            :players="players"
            :error="editing.errors.recipientMemberIds"
            :draft="editing.form.status === 'DRAFT'"
          />
          <MonsterFields
            v-model:form="editing.form"
            :errors="editing.errors"
            part="knowledge"
          />
        </div>
        <StatBlockBasicsFields
          v-else-if="current === 'statBlock'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :derived="editing.derived.value"
        />
        <StatBlockDetailsFields
          v-else-if="current === 'details'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :derived="editing.derived.value"
        />
        <StatBlockTraitsField
          v-else-if="current === 'traits'"
          v-model:form="editing.form"
          :errors="editing.errors"
        />
        <MonsterLootField
          v-else-if="current === 'loot'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
        />
        <MonsterFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part="current === 'texts' ? 'texts' : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>
