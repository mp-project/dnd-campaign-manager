<script setup lang="ts">
/**
 * Creating and changing one of the campaign's own spells in the content window (child route of the
 * list: `…/neu`, `…/:spell/bearbeiten`). Sections: basics, casting,
 * components, targets, effects, scaling, choices, spell lists, texts, the cover picture (saved at
 * once, once the spell exists) and links.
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
import ContentTranslationButton from "@/modules/import-export/components/ContentTranslationButton.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import { useHistorySection } from "@/modules/history/section";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import { useSpellFormat } from "../format";
import SpellBadges from "../components/SpellBadges.vue";
import type { FullSpell } from "../api";
import SpellChoicesSection from "../components/SpellChoicesSection.vue";
import SpellComponentsSection from "../components/SpellComponentsSection.vue";
import SpellEffectsSection from "../components/SpellEffectsSection.vue";
import SpellFields from "../components/SpellFields.vue";
import SpellListsField from "../components/SpellListsField.vue";
import SpellScalingSection from "../components/SpellScalingSection.vue";
import SpellTargetsSection from "../components/SpellTargetsSection.vue";
import { editableSpellQuery } from "../queries";
import { FIELD_SECTIONS, type SpellErrorField, type SpellSection, useSpellEditing } from "../spellEditing";
import { SPELL_SCHOOL_ICON } from "../model";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const spellId = computed(() => (typeof route.params.spell === "string" ? (parseRefSegment(route.params.spell)?.id ?? null) : null));
const loaded = useCampaignQuery(
  campaignId,
  (id) => editableSpellQuery(id, spellId.value ?? ""),
  () => !!spellId.value,
);
const spell = computed<FullSpell | null>(() => (loaded.data.value?.view === "FULL" ? loaded.data.value : null));
const editing = useSpellEditing({ campaignId, spell, key: () => spellId.value });
/** Targets the effects name: they can't be removed while an effect hits them. */
const usedTargetKeys = computed(() =>
  editing.form.effects.flatMap((row) => {
    const key = row.kept ? row.kept.targetKey : row.targetKey;
    return key ? [key] : [];
  }),
);

const section = ref<SpellSection>("basics");
const historySection = useHistorySection();
const sections = computed(() => [...([
  { id: "basics", label: t("spells.editor.sectionsNav.basics"), icon: "orig-info" as const, description: t("spells.editor.sectionsNav.basicsHint") },
  { id: "picture", label: t("spells.editor.sectionsNav.picture"), icon: "ui-image" as const, description: t("spells.editor.sectionsNav.pictureHint") },
  { id: "casting", label: t("spells.editor.sectionsNav.casting"), icon: "ui-hourglass" as const, description: t("spells.editor.sectionsNav.castingHint") },
  { id: "components", label: t("spells.editor.sectionsNav.components"), icon: "orig-gruppe-drei" as const, description: t("spells.editor.sectionsNav.componentsHint") },
  { id: "targets", label: t("spells.editor.sectionsNav.targets"), icon: "ui-target" as const, description: t("spells.editor.sectionsNav.targetsHint") },
  { id: "effects", label: t("spells.editor.sectionsNav.effects"), icon: "ui-sparkle" as const, description: t("spells.editor.sectionsNav.effectsHint") },
  { id: "scaling", label: t("spells.editor.sectionsNav.scaling"), icon: "ui-scale" as const, description: t("spells.editor.sectionsNav.scalingHint") },
  { id: "choices", label: t("spells.editor.sectionsNav.choices"), icon: "ui-list" as const, description: t("spells.editor.sectionsNav.choicesHint") },
  { id: "lists", label: t("spells.editor.sectionsNav.lists"), icon: "orig-buch" as const, description: t("spells.editor.sectionsNav.listsHint") },
  { id: "text", label: t("spells.editor.sectionsNav.text"), icon: "orig-beschreibung" as const, description: t("spells.editor.sectionsNav.textHint") },
  { id: "links", label: t("spells.editor.sectionsNav.links"), icon: "orig-verknuepfung" as const, description: t("spells.editor.sectionsNav.linksHint") },
]), historySection.value]);
const list = computed(() => ({ name: "campaign-spells", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (spellId.value ? { name: "campaign-spells-spell", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("spells.toast.saved", { name: stored.name }));
    if (!spellId.value) {
      await router.replace({ name: "campaign-spells-edit", params: { ...route.params, spell: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  // Show the first section with a marked field, then the field itself.
  const first = (Object.keys(FIELD_SECTIONS) as SpellErrorField[]).find((field) => editing.errors[field]);
  if (first) {
    section.value = FIELD_SECTIONS[first];
    void focusFirstInvalid();
  }
}
const format = useSpellFormat();
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="spellId ? (spell?.name ?? t('spells.editor.titleEdit')) : t('spells.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="spell?.status"
    :summary="spell?.summary"
    icon="nav-zauber"
    :save-label="t('spells.editor.save')"
    :close-to="list"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && (!spellId || !!spell)"
    @save="save"
  >
    <template
      v-if="spell && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="spell.assetId"
        :icon="SPELL_SCHOOL_ICON[spell.school]"
      />
    </template>
    <template
      v-if="spell"
      #facts
    >
      <span class="eyebrow text-gold">{{ format.kind(spell) }}</span>
      <SpellBadges :entry="spell" />
    </template>
    <template
      v-if="spell"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="spell.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="spellId && loaded.isPending.value"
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
        v-else-if="spellId && (loaded.isError.value || !spell)"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value)) }}
      </InfoNote>
      <CampaignReadOnlyNote v-else-if="campaign?.readOnly" />
      <template v-else>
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
          <CoverPicker
            v-if="spell && campaignId"
            :campaign-id="campaignId"
            :asset-id="spell.assetId"
            :default-alt="spell.name"
          />
          <InfoNote v-else>
            {{ t("spells.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="spell && campaignId"
            :campaign-id="campaignId"
            :asset-id="spell.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("spells.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="spell && campaignId"
            :campaign-id="campaignId"
            :asset-id="spell.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <SpellComponentsSection
          v-else-if="current === 'components'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <SpellTargetsSection
          v-else-if="current === 'targets'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
          :used-keys="usedTargetKeys"
        />
        <SpellEffectsSection
          v-else-if="current === 'effects'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <SpellScalingSection
          v-else-if="current === 'scaling'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <SpellChoicesSection
          v-else-if="current === 'choices'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <SpellListsField
          v-else-if="current === 'lists' && campaignId"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :spell-id="spell?.id ?? null"
          :errors="editing.errors"
        />
        <SpellFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
          :part="(current as 'basics' | 'casting' | 'text') ?? 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>
