<script setup lang="ts">
/**
 * Creating and changing a place in the content window (child route of the list: `…/orte/neu`, with
 * `?in=<place>` for a place inside another, and `…/orte/:location/bearbeiten`). Sections: basics, who sees it (its share), access and condition, texts, ways, picture,
 * links and history (once the place exists).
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
import { contentSharesQuery } from "@/modules/content-shares/queries";
import ContentTranslationButton from "@/modules/import-export/components/ContentTranslationButton.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import { useHistorySection } from "@/modules/history/section";
import MusicFields from "@/modules/audio/components/MusicFields.vue";
import { AMBIENCE_MAX } from "@/modules/audio/musicFields";
import SubjectReputation from "@/modules/reputation/components/SubjectReputation.vue";
import { useReputationSection } from "@/modules/reputation/subject";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import GalleryPicker from "@/modules/media/components/GalleryPicker.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import LocationBadges from "../components/LocationBadges.vue";
import type { FullLocation, LocationType } from "../api";
import LocationFields from "../components/LocationFields.vue";
import LocationWaysField from "../components/LocationWaysField.vue";
import { LOCATION_FIELD_SECTIONS, type LocationErrorField, type LocationForm, useLocationEditing } from "../locationEditing";
import { fitsIn, LOCATION_TYPE_LEVELS, LOCATION_TYPES, LOCATION_TYPE_LOOK, withInside } from "../model";
import { editableLocationQuery, locationsQuery } from "../queries";

type Section = "basics" | "visibility" | "access" | "texts" | "ways" | "music" | "picture" | "links" | "history";

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const locationId = computed(() => (typeof route.params.location === "string" ? (parseRefSegment(route.params.location)?.id ?? null) : null));
const loaded = useCampaignQuery(campaignId, (id) => editableLocationQuery(id, locationId.value ?? ""), () => !!locationId.value);
const place = computed<FullLocation | null>(() => loaded.data.value ?? null);
const all = useCampaignQuery(campaignId, (id) => locationsQuery(id));
const places = computed(() => all.data.value ?? []);
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id));
const share = computed(() => (place.value ? (shares.data.value?.get(place.value.assetId) ?? null) : null));
const members = useCampaignQuery(campaignId, membersQuery);
const players = computed(() =>
  (members.data.value?.data ?? [])
    .filter((member) => member.role === "PLAYER" && (!("status" in member) || member.status === "ACTIVE"))
    .map((member) => ({ id: member.id, name: member.displayName })),
);

/** "Unterort anlegen": the place it lies in and the first kind of the next level. */
function defaults(): Partial<LocationForm> {
  const parentId = typeof route.query.in === "string" ? (parseRefSegment(route.query.in)?.id ?? null) : null;
  const parent = parentId ? places.value.find((other) => other.id === parentId) : undefined;
  if (!parent) return {};
  const type = LOCATION_TYPES.find((kind) => LOCATION_TYPE_LEVELS[kind] > LOCATION_TYPE_LEVELS[parent.type]) as LocationType | undefined;
  return type ? { parentId: parent.id, type } : {};
}

const editing = useLocationEditing({
  campaignId,
  place,
  share,
  // A new place takes its defaults from the list, so its form starts once the list is there.
  key: () => locationId.value ?? `new:${String(route.query.in ?? "")}:${all.isPending.value ? "loading" : "ready"}`,
  defaults,
  fits: (form, parentId) => {
    const parent = places.value.find((other) => other.id === parentId);
    // A parent not in the list (archived meanwhile) is left to the API.
    return !parent || (!(locationId.value && withInside(places.value, locationId.value).has(parent.id)) && fitsIn(form.type, parent.type));
  },
});

/** `?abschnitt=bild` opens the picture section (the atlas asks for a map that way). */
const section = ref<Section>(route.query.abschnitt === "bild" ? "picture" : "basics");
const historySection = useHistorySection();
/** "Ruf der Gruppe" for stored content that can have a reputation (the stored kind for places). */
const reputationSection = useReputationSection(() => (place.value ? { assetId: place.value.assetId, type: "LOCATION" as const, locationType: place.value.type } : null));
// The library keeps no players: nothing of it is shared.
const sections = computed(() => [
  { id: "basics", label: t("locations.editor.sections.basics"), icon: "orig-info" as const, description: t("locations.editor.sections.basicsHint") },
  { id: "visibility", label: t("locations.editor.sections.visibility"), icon: "ui-eye" as const, description: t("locations.editor.sections.visibilityHint") },
  { id: "access", label: t("locations.editor.sections.access"), icon: "ui-lock" as const, description: t("locations.editor.sections.accessHint") },
  { id: "texts", label: t("locations.editor.sections.texts"), icon: "orig-beschreibung" as const, description: t("locations.editor.sections.textsHint") },
  { id: "ways", label: t("locations.editor.sections.ways"), icon: "ui-compass" as const, description: t("locations.editor.sections.waysHint") },
  { id: "music", label: t("audio.music.section"), icon: "ui-music" as const, description: t("audio.music.locationHint") },
  { id: "picture", label: t("locations.editor.sections.picture"), icon: "ui-image" as const, description: t("locations.editor.sections.pictureHint") },
  ...reputationSection.value,
  { id: "links", label: t("locations.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("locations.editor.sections.linksHint") },
  historySection.value,
].filter((section) => section.id !== "visibility" || !inLibrary()));
/** Back to where the editor was opened from: the list, or (`?zurueck=atlas|board`) this place there. */
const back = computed(() =>
  route.query.zurueck === "atlas" || route.query.zurueck === "board"
    ? { name: `campaign-locations-${route.query.zurueck}`, params: { campaign: segment.value ?? "" }, query: { ort: route.params.location } }
    : { name: "campaign-locations", params: { campaign: segment.value ?? "" }, query: route.query.in ? {} : route.query },
);
const overview = computed(() => (locationId.value ? { name: "campaign-locations-location", params: route.params, query: route.query } : undefined));
const incoming = computed(() => (place.value?.ways ?? []).filter((way) => way.direction === "IN"));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("locations.toast.saved", { name: stored.name }));
    if (editing.shareFailure.value) {
      toast.show(t("locations.toast.shareFailed", { reason: editing.shareFailure.value }), { tone: "danger" });
    }
    if (!locationId.value) {
      await router.replace({ name: "campaign-locations-edit", params: { ...route.params, location: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  const first = (Object.keys(LOCATION_FIELD_SECTIONS) as LocationErrorField[]).find((field) => editing.errors[field]);
  if (first) {
    section.value = LOCATION_FIELD_SECTIONS[first];
    void focusFirstInvalid();
  }
}

/** Ready once what is edited and the places for parent and ways are loaded. */
const ready = computed(() => !campaign.value?.readOnly && !all.isPending.value && (!locationId.value || !!place.value));
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="locationId ? (place?.name ?? t('locations.editor.titleEdit')) : t('locations.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="place?.status"
    :summary="place?.summary"
    icon="nav-orte"
    :save-label="t('locations.editor.save')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="ready"
    @save="save"
  >
    <template
      v-if="place && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="place.assetId"
        :icon="LOCATION_TYPE_LOOK[place.type].icon"
      />
    </template>
    <template
      v-if="place"
      #facts
    >
      <span class="eyebrow text-gold">{{ t(`locations.types.${place.type}`) }}</span>
      <LocationBadges :entry="place" />
    </template>
    <template
      v-if="place"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="place.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="(locationId && loaded.isPending.value) || all.isPending.value"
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
        v-else-if="locationId && (loaded.isError.value || !place)"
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
          <div
            v-if="place && campaignId"
            class="flex flex-col gap-6"
          >
            <section class="flex flex-col gap-3">
              <h3 class="font-heading text-heading">
                {{ t("locations.editor.cover") }}
              </h3>
              <CoverPicker
                :campaign-id="campaignId"
                :asset-id="place.assetId"
                :default-alt="place.name"
              />
            </section>
            <section class="flex flex-col gap-3">
              <h3 class="font-heading text-heading">
                {{ t("locations.editor.map") }}
              </h3>
              <CoverPicker
                :campaign-id="campaignId"
                :asset-id="place.assetId"
                :default-alt="t('locations.map.label', { name: place.name })"
                role="MAP"
                fit="contain"
              />
            </section>
            <section class="flex flex-col gap-3">
              <h3 class="font-heading text-heading">
                {{ t("media.gallery.title") }}
              </h3>
              <GalleryPicker
                :campaign-id="campaignId"
                :asset-id="place.assetId"
                :default-alt="place.name"
              />
            </section>
          </div>
          <InfoNote v-else>
            {{ t("locations.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <SubjectReputation
          v-else-if="current === 'reputation' && place && campaignId"
          :campaign-id="campaignId"
          :subject="{ assetId: place.assetId, type: 'LOCATION', locationType: place.type }"
          headless
        />
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="place && campaignId"
            :campaign-id="campaignId"
            :asset-id="place.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("locations.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="place && campaignId"
            :campaign-id="campaignId"
            :asset-id="place.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <MusicFields
          v-else-if="current === 'music' && campaignId"
          v-model:sounds="editing.form.ambienceAssetIds"
          :campaign-id="campaignId"
          has-sounds
          sound-kind="AMBIENCE"
          :sounds-max="AMBIENCE_MAX"
          sounds-name="ambienceAssetIds"
          :sounds-label="t('audio.music.ambience')"
          :sounds-hint="t('audio.music.locationAmbienceHint', { max: AMBIENCE_MAX })"
          :errors="{ sounds: editing.errors.ambienceAssetIds }"
        />
        <LocationWaysField
          v-else-if="current === 'ways'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :places="places"
          :place-id="locationId"
          :incoming="incoming"
        />
        <LocationFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part="current === 'visibility' || current === 'access' || current === 'texts' ? current : 'basics'"
          :places="places"
          :place-id="locationId"
          :players="players"
          :stored="!!place"
        />
      </template>
    </template>
  </EditorDrawer>
</template>
