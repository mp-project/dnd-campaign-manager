<script setup lang="ts">
/**
 * One storyline to look at (game master and editors only): structure, game state and status, the
 * short description, the ends of other storylines it follows; then its course act by act with every
 * scene (kind, place, ways on; each opening its own view), the endings with how they turn out and the
 * storyline each leads into, the description and the game master's notes.
 * Shared by the list's dialog, peeks and pinned windows.
 */
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import ContentMusic from "@/modules/audio/components/ContentMusic.vue";

import type { StorylineSectionSummary } from "../api";
import { actGroupsOf, sectionLookOf, sideNoteKeys, STATE_LOOK, STRUCTURE_LOOK, waysOutOf } from "../model";
import { storylineQuery } from "../queries";

const props = defineProps<{
  campaignId: string;
  storylineId: string;
}>();

// i18n-dynamic: storylines.structures.*, storylines.states.*, storylines.kinds.*, storylines.endKinds.*
const { t } = useAppI18n();
const headingId = useId();
const opener = useContentOpener();
const query = useCampaignQuery(() => props.campaignId, (id) => storylineQuery(id, props.storylineId));
const storyline = computed(() => query.data.value);

const groups = computed(() => (storyline.value ? actGroupsOf(storyline.value) : []));
const ways = computed(() => (storyline.value ? waysOutOf(storyline.value) : new Map<string, number>()));
const ends = computed(() =>
  (storyline.value?.sections ?? []).filter((section) => section.kind === "END" && section.status !== "ARCHIVED"),
);

const referenceOf = (assetId: string | null) =>
  (assetId && storyline.value?.references.find((reference) => reference.assetId === assetId)) || null;
const placeOf = (section: StorylineSectionSummary) => referenceOf(section.locationAssetId);
const kindLabel = (section: Pick<StorylineSectionSummary, "kind" | "endKind">) =>
  section.kind === "END" && section.endKind ? t(`storylines.endKinds.${section.endKind}`) : t(`storylines.kinds.${section.kind}`);

/** Opens content where the viewer may (null: shown as plain text). */
const openerOf = (assetId: string, assetType: string) => {
  const asset = { id: assetId, assetType };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid content-start gap-3">
          <Skeleton
            shape="text"
            :lines="2"
          />
          <Skeleton
            shape="block"
            height="8rem"
          />
        </div>
      </template>
      <InfoNote
        v-if="query.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(query.error.value)) }}
      </InfoNote>
      <div
        v-else-if="storyline"
        class="grid gap-6"
      >
        <div class="grid gap-3">
          <p class="eyebrow flex items-center gap-1.5 text-gold">
            <Icon
              name="nav-storylines"
              :size="16"
            />
            {{ t("storylines.dialog.title") }}
          </p>
          <div class="flex flex-wrap gap-2">
            <Badge
              :tone="STRUCTURE_LOOK[storyline.structure].tone"
              :icon="STRUCTURE_LOOK[storyline.structure].icon"
            >
              {{ t(`storylines.structures.${storyline.structure}`) }}
            </Badge>
            <Badge
              :tone="STATE_LOOK[storyline.state].tone"
              :icon="STATE_LOOK[storyline.state].icon"
            >
              {{ t(`storylines.states.${storyline.state}`) }}
            </Badge>
            <StatusBadge
              v-if="storyline.status !== 'ACTIVE'"
              :status="storyline.status"
            />
          </div>
        </div>
        <p
          v-if="storyline.summary"
          class="-mt-2 border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
        >
          {{ storyline.summary }}
        </p>

        <ContentMusic
          :campaign-id="campaignId"
          :playlist-asset-id="storyline.playlistAssetId"
        />

        <section
          v-if="storyline.followsFrom.length"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-follows`"
        >
          <h3
            :id="`${headingId}-follows`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.followsFrom") }}
          </h3>
          <ul class="grid gap-1.5 @md:grid-cols-2">
            <li
              v-for="previous in storyline.followsFrom"
              :key="previous.sectionId"
              class="card-sunk flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2"
            >
              <span class="min-w-0">
                <ReferenceName
                  :name="previous.storylineName"
                  :open="openerOf(previous.storylineAssetId, 'STORYLINE')"
                />
                <span class="block text-[0.875rem] text-ink-2">
                  <ReferenceName
                    :name="t('storylines.dialog.followsFromEnd', { name: previous.sectionName })"
                    :open="openerOf(previous.sectionAssetId, 'STORYLINE_SECTION')"
                  />
                </span>
              </span>
              <Badge
                v-if="previous.endKind"
                :tone="sectionLookOf({ kind: 'END', endKind: previous.endKind }).tone"
                :icon="sectionLookOf({ kind: 'END', endKind: previous.endKind }).icon"
              >
                {{ kindLabel({ kind: "END", endKind: previous.endKind }) }}
              </Badge>
            </li>
          </ul>
        </section>

        <section
          class="grid gap-3"
          :aria-labelledby="`${headingId}-course`"
        >
          <h3
            :id="`${headingId}-course`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.course") }}
          </h3>
          <p
            v-if="!storyline.sections.length && !storyline.acts.length"
            class="text-ink-2"
          >
            {{ t("storylines.dialog.noScenes") }}
          </p>
          <div
            v-for="group in groups"
            :key="group.act?.key ?? 'none'"
            class="grid gap-2"
          >
            <div>
              <p class="font-semibold">
                {{ group.act?.title ?? t("storylines.tree.noAct") }}
              </p>
              <p
                v-if="group.act?.summary"
                class="text-[0.9375rem] text-ink-2"
              >
                {{ group.act.summary }}
              </p>
            </div>
            <p
              v-if="!group.sections.length"
              class="meta"
            >
              {{ t("storylines.dialog.emptyAct") }}
            </p>
            <ol
              v-else
              class="grid gap-1.5"
            >
              <li
                v-for="section in group.sections"
                :key="section.id"
                class="card-sunk flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2"
                :class="section.status === 'ARCHIVED' && 'opacity-60'"
              >
                <span class="flex min-w-0 items-start gap-2">
                  <Icon
                    :name="sectionLookOf(section).icon"
                    :size="16"
                    class="mt-1 shrink-0 text-earth"
                  />
                  <span class="min-w-0">
                    <ReferenceName
                      :name="section.name"
                      :open="openerOf(section.assetId, 'STORYLINE_SECTION')"
                    />
                    <span
                      v-if="placeOf(section)"
                      class="block text-[0.875rem] text-ink-2"
                    >
                      <Icon
                        name="ui-pin"
                        :size="16"
                        class="inline align-[-0.2em]"
                      />
                      {{ placeOf(section)!.name }}
                    </span>
                  </span>
                </span>
                <span class="flex flex-wrap items-center gap-1.5">
                  <Badge
                    :tone="sectionLookOf(section).tone"
                    :icon="sectionLookOf(section).icon"
                  >
                    {{ kindLabel(section) }}
                  </Badge>
                  <span
                    v-if="section.kind === 'SIDE'"
                    class="meta"
                  >
                    {{ sideNoteKeys(section).map((key) => t(key)).join(" · ") }}
                  </span>
                  <span
                    v-else-if="section.kind !== 'END'"
                    class="meta num"
                  >
                    {{
                      ways.get(section.id)
                        ? t("storylines.contents.ways", ways.get(section.id)!, { count: ways.get(section.id)! })
                        : t("storylines.contents.noWay")
                    }}
                  </span>
                  <StatusBadge
                    v-if="section.status !== 'ACTIVE'"
                    :status="section.status"
                  />
                </span>
              </li>
            </ol>
          </div>
        </section>

        <section
          v-if="ends.length"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-ends`"
        >
          <h3
            :id="`${headingId}-ends`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.ends") }}
          </h3>
          <ul class="grid gap-1.5 @md:grid-cols-2">
            <li
              v-for="end in ends"
              :key="end.id"
              class="card-sunk flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2"
            >
              <span class="min-w-0">
                <ReferenceName
                  :name="end.name"
                  :open="openerOf(end.assetId, 'STORYLINE_SECTION')"
                />
                <span
                  v-if="referenceOf(end.nextStorylineAssetId)"
                  class="block text-[0.875rem] text-ink-2"
                >
                  <Icon
                    name="aktion-weiter"
                    :size="16"
                    class="inline align-[-0.2em]"
                  />
                  {{ t("storylines.dialog.nextStoryline") }}
                  <ReferenceName
                    :name="referenceOf(end.nextStorylineAssetId)!.name"
                    :open="openerOf(end.nextStorylineAssetId!, 'STORYLINE')"
                  />
                </span>
              </span>
              <Badge
                :tone="sectionLookOf(end).tone"
                :icon="sectionLookOf(end).icon"
              >
                {{ kindLabel(end) }}
              </Badge>
            </li>
          </ul>
        </section>

        <section
          class="grid gap-2"
          :aria-labelledby="`${headingId}-description`"
        >
          <h3
            :id="`${headingId}-description`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.description") }}
          </h3>
          <SafeHtml
            v-if="storyline.descriptionHtml"
            :html="storyline.descriptionHtml"
          />
          <p
            v-else
            class="text-ink-2"
          >
            {{ t("storylines.dialog.noDescription") }}
          </p>
        </section>

        <section
          v-if="storyline.gmNotes"
          class="rounded-card border border-line bg-parchment-sunk px-4 py-3"
          :aria-labelledby="`${headingId}-notes`"
        >
          <h3
            :id="`${headingId}-notes`"
            class="mb-1.5 flex items-center gap-1.5 text-[0.875rem] font-semibold text-ink-2"
          >
            <Icon
              name="ui-lock"
              :size="16"
            />
            {{ t("storylines.dialog.gmNotes") }}
          </h3>
          <p class="whitespace-pre-line">
            {{ storyline.gmNotes }}
          </p>
        </section>
      </div>
    </SkeletonSwitch>
  </div>
</template>

<style scoped>
/* Section heads of the dialog: serif in the brand colour over a fine golden rule (like encounters). */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
