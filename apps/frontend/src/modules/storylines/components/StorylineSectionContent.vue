<script setup lang="ts">
/**
 * One scene of a storyline (game master and editors only): its storyline (opening its view), act,
 * kind and for an end how it turns out, its place and short description; then the read-aloud text,
 * the description, the steps with their duration and the place, person and encounter they name, the
 * ways on per outcome, what should follow (effects), where it is reached from, an end's epilogue
 * and the storyline it leads into, the game master's notes.
 * Found by its storyline and id (the list's dialog) or by its asset (peeks, pinned windows).
 * A scene with variants gets tabs: "Standard" and one per variant (in their priority); a variant
 * shows its condition, then the scene with its own texts and steps, the rest marked "wie Standard".
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref, useId, watch } from "vue";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import TabNav from "@/components/page/TabNav.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useContentOpener } from "@/core/content/contentOpener";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { campaignFlagsQuery } from "@/modules/campaign-state/queries";
import ContentMusic from "@/modules/audio/components/ContentMusic.vue";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";
import ContentGallery from "@/modules/media/components/ContentGallery.vue";

import type { StorylineSection } from "../api";
import type { ConditionNames } from "../conditions";
import { useStorylineFormat } from "../format";
import { sectionLookOf, STEP_TYPE_LOOK } from "../model";
import { storylineQuery, storylineSectionOfAssetQuery, storylineSectionQuery } from "../queries";
import ConditionTree from "./ConditionTree.vue";
import SectionEffects from "./SectionEffects.vue";

const props = defineProps<{
  campaignId: string;
  /** The scene by its asset (peeks, pinned windows) … */
  sectionAssetId?: string;
  /** … or by its storyline and id (the list's dialog). */
  storylineId?: string;
  sectionId?: string;
}>();

// i18n-dynamic: storylines.kinds.*, storylines.endKinds.*, storylines.stepTypes.*
const { t } = useAppI18n();
const headingId = useId();
const opener = useContentOpener();
const format = useStorylineFormat();

const query = useQuery(
  computed(() =>
    props.storylineId && props.sectionId
      ? storylineSectionQuery(props.campaignId, props.storylineId, props.sectionId)
      : storylineSectionOfAssetQuery(props.campaignId, props.sectionAssetId ?? ""),
  ),
);
const section = computed<StorylineSection | null>(() => query.data.value ?? null);
/** The storyline, for the title of the scene's act and the names its ways' conditions use. */
const storyline = useQuery(
  computed(() => ({
    ...storylineQuery(props.campaignId, section.value?.storylineId ?? ""),
    enabled:
      !!section.value &&
      (!!section.value.actKey ||
        section.value.variants.some((variant) => variant.condition !== null) ||
        section.value.entryCondition !== null ||
        section.value.connections.outgoing.some((link) => link.condition !== null)),
  })),
);
const act = computed(() => storyline.data.value?.acts.find((entry) => entry.key === section.value?.actKey) ?? null);

const nameOf = (assetId: string | null | undefined) =>
  (assetId && section.value?.references.find((reference) => reference.assetId === assetId)) || null;
/** Opens content where the viewer may (null: shown as plain text). */
const openerOf = (assetId: string, assetType: string) => {
  const asset = { id: assetId, assetType };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};
const openRef = (assetId: string | null | undefined) => {
  const ref = nameOf(assetId);
  return ref ? openerOf(ref.assetId, ref.assetType) : null;
};
const place = computed(() => nameOf(section.value?.locationAssetId));
const next = computed(() => (section.value?.kind === "END" ? nameOf(section.value.nextStorylineAssetId) : null));
const kindLabel = computed(() => {
  const current = section.value;
  if (!current) return "";
  return current.kind === "END" && current.endKind ? t(`storylines.endKinds.${current.endKind}`) : t(`storylines.kinds.${current.kind}`);
});

/**
 * Names for the conditions (ways, variants, entry): the storyline's scenes, the content the storyline
 * and this scene name (a scene's own conditions name content the storyline doesn't), the campaign's flags.
 */
const flags = useCampaignQuery(() => props.campaignId, campaignFlagsQuery);
const conditionNames = computed<ConditionNames | null>(() => {
  const whole = storyline.data.value;
  if (!whole) return null;
  const own = section.value?.references ?? [];
  const references = [...own, ...whole.references.filter((reference) => !own.some((entry) => entry.assetId === reference.assetId))];
  return { sections: whole.sections, references, flags: flags.data.value ?? [] };
});

/** The ways on: per outcome the scenes its connections lead to, then those taken at any outcome. */
const ways = computed(() => {
  const current = section.value;
  if (!current) return [];
  const outgoing = current.connections.outgoing;
  const atOutcome = current.outcomes.map((outcome) => ({
    key: outcome.key,
    label: t("storylines.dialog.atOutcome", { label: outcome.label }),
    targets: outgoing.filter((link) => link.outcomeKeys.includes(outcome.key)),
  }));
  const always = outgoing.filter((link) => link.outcomeKeys.length === 0);
  return always.length ? [...atOutcome, { key: "", label: t("storylines.dialog.anyOutcome"), targets: always }] : atOutcome;
});

/** The variant shown ("" : the scene itself). */
const variantKey = ref("");
watch(
  () => section.value?.id,
  () => (variantKey.value = ""),
);
const variant = computed(() => section.value?.variants.find((entry) => entry.key === variantKey.value) ?? null);
const variantIndex = computed(() => (variant.value ? (section.value?.variants.indexOf(variant.value) ?? -1) : -1));
const variantTabs = computed(() => [
  { id: "", label: t("storylines.variants.standard"), icon: "orig-ebenen" as const },
  ...(section.value?.variants ?? []).map((entry, index) => ({
    id: entry.key,
    label: t("storylines.variants.tab", { n: index + 1, name: entry.label }),
  })),
]);
/** What is shown: the variant's own parts, else the scene's; `own` says which parts are the variant's. */
const shown = computed(() => {
  const current = section.value;
  const chosen = variant.value;
  if (!current) return null;
  return {
    readAloudHtml: chosen?.readAloudHtml ?? current.readAloudHtml,
    descriptionHtml: chosen?.descriptionHtml ?? current.descriptionHtml,
    gmNotes: chosen && chosen.gmNotes !== null ? chosen.gmNotes : current.gmNotes,
    steps: chosen?.steps ?? current.steps,
    own: {
      readAloud: chosen?.readAloud != null,
      description: chosen?.description != null,
      gmNotes: chosen?.gmNotes != null,
      steps: chosen?.steps != null,
    },
  };
});

const stepRefs = (step: StorylineSection["steps"][number]) =>
  [step.locationAssetId, step.npcAssetId, step.encounterAssetId].flatMap((id) => {
    const ref = nameOf(id);
    return ref ? [ref] : [];
  });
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
            height="6rem"
          />
        </div>
      </template>
      <InfoNote
        v-if="query.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(query.error.value)) }}
      </InfoNote>
      <InfoNote
        v-else-if="!section"
        tone="danger"
      >
        {{ t("errors.NOT_FOUND") }}
      </InfoNote>
      <div
        v-else
        class="grid gap-6"
      >
        <div class="flex flex-col gap-4 @md:flex-row @md:items-start">
          <AssetPicture
            :campaign-id="campaignId"
            :asset-id="section.assetId"
            large
          />
          <div class="min-w-0 flex-1 grid gap-3">
            <p class="eyebrow flex items-center gap-1.5 text-gold">
              <Icon
                name="nav-storylines"
                :size="16"
              />
              {{ t("storylines.dialog.sceneTitle") }}
            </p>
            <div class="flex flex-wrap gap-2">
              <Badge
                :tone="sectionLookOf(section).tone"
                :icon="sectionLookOf(section).icon"
              >
                {{ kindLabel }}
              </Badge>
              <StatusBadge
                v-if="section.status !== 'ACTIVE'"
                :status="section.status"
              />
            </div>
            <dl class="grid gap-x-6 gap-y-1 @md:grid-cols-[auto_1fr]">
              <dt class="text-[0.875rem] text-ink-2">
                {{ t("storylines.dialog.storyline") }}
              </dt>
              <dd class="mb-1 @md:mb-0">
                <ReferenceName
                  :name="section.storyline.name"
                  :open="openerOf(section.storyline.assetId, 'STORYLINE')"
                />
              </dd>
              <template v-if="act">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("storylines.dialog.act") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  {{ act.title }}
                </dd>
              </template>
              <template v-if="place">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("storylines.dialog.location") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  <ReferenceName
                    :name="place.name"
                    :open="openRef(place.assetId)"
                  />
                </dd>
              </template>
              <template v-if="next">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("storylines.dialog.nextStoryline") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  <ReferenceName
                    :name="next.name"
                    :open="openRef(next.assetId)"
                  />
                </dd>
              </template>
            </dl>
          </div>
        </div>
        <ContentMusic
          :campaign-id="campaignId"
          :playlist-asset-id="section.playlistAssetId"
          :fallback-playlist-asset-id="storyline.data.value?.playlistAssetId"
          :sound-asset-ids="section.ambienceAssetIds"
        />
        <div
          v-if="section.variants.length"
          class="grid gap-3"
        >
          <TabNav
            v-model="variantKey"
            :tabs="variantTabs"
            :label="t('storylines.variants.tabsLabel')"
            variant="plain"
          />
          <section
            v-if="variant"
            class="grid gap-2 rounded-card border border-gold px-4 py-3"
            :aria-labelledby="`${headingId}-variant`"
          >
            <h3
              :id="`${headingId}-variant`"
              class="flex items-center gap-1.5 text-[0.875rem] font-semibold text-ink-2"
            >
              <Icon
                name="orig-ebenen"
                :size="16"
              />
              {{ t("storylines.variants.condition") }}
            </h3>
            <ConditionTree
              v-if="variant.condition && conditionNames"
              :condition="variant.condition"
              :names="conditionNames"
            />
            <p
              v-else-if="!variant.condition"
              class="text-ink-3"
            >
              {{ t("storylines.variants.noCondition") }}
            </p>
            <p class="meta">
              {{ variantIndex === 0 ? t("storylines.variants.priorityFirst") : t("storylines.variants.priority", variantIndex, { count: variantIndex }) }}
            </p>
          </section>
          <p
            v-else
            class="meta"
          >
            {{ t("storylines.variants.standardHint", section.variants.length, { count: section.variants.length }) }}
          </p>
        </div>
        <p
          v-if="section.summary"
          class="-mt-2 border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
        >
          {{ section.summary }}
        </p>

        <section
          v-if="shown?.readAloudHtml"
          class="read-aloud grid gap-1.5 rounded-card px-4 py-3"
          :aria-labelledby="`${headingId}-read`"
        >
          <h3
            :id="`${headingId}-read`"
            class="flex items-center gap-1.5 text-[0.875rem] font-semibold text-ink-2"
          >
            <Icon
              name="orig-beschreibung"
              :size="16"
            />
            {{ t("storylines.dialog.readAloud") }}
            <Badge v-if="variant && !shown?.own.readAloud">{{ t("storylines.variants.likeScene") }}</Badge>
          </h3>
          <SafeHtml
            :html="shown?.readAloudHtml ?? ''"
            class="font-heading italic"
          />
        </section>

        <section
          v-if="shown?.descriptionHtml"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-description`"
        >
          <h3
            :id="`${headingId}-description`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.description") }}
            <Badge
              v-if="variant && !shown?.own.description"
              class="ml-2 align-middle"
            >
              {{ t("storylines.variants.likeScene") }}
            </Badge>
          </h3>
          <SafeHtml :html="shown?.descriptionHtml ?? ''" />
        </section>

        <ContentGallery
          :campaign-id="campaignId"
          :asset-id="section?.assetId"
        />

        <section
          v-if="shown?.steps.length"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-steps`"
        >
          <h3
            :id="`${headingId}-steps`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.steps") }}
            <Badge
              v-if="variant && !shown?.own.steps"
              class="ml-2 align-middle"
            >
              {{ t("storylines.variants.likeScene") }}
            </Badge>
          </h3>
          <ol class="grid gap-2">
            <li
              v-for="(step, index) in shown?.steps ?? []"
              :key="step.key"
              class="flex gap-3"
            >
              <span class="num flex size-6 shrink-0 items-center justify-center rounded-full border border-gold text-[0.8125rem] font-semibold text-brand">{{ index + 1 }}</span>
              <div class="grid min-w-0 flex-1 gap-1">
                <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span class="font-semibold">{{ step.title }}</span>
                  <Badge
                    :tone="STEP_TYPE_LOOK[step.type].tone"
                    :icon="STEP_TYPE_LOOK[step.type].icon"
                  >
                    {{ t(`storylines.stepTypes.${step.type}`) }}
                  </Badge>
                  <span
                    v-if="step.durationMinutes"
                    class="meta num inline-flex items-center gap-1"
                  >
                    <Icon
                      name="ui-hourglass"
                      :size="16"
                    />
                    {{ format.duration(step.durationMinutes) }}
                  </span>
                </p>
                <p
                  v-if="stepRefs(step).length"
                  class="text-[0.9375rem]"
                >
                  <template
                    v-for="(named, refIndex) in stepRefs(step)"
                    :key="named.assetId"
                  >
                    <span v-if="refIndex > 0"> · </span>
                    <ReferenceName
                      :name="named.name"
                      :open="openerOf(named.assetId, named.assetType)"
                    />
                  </template>
                </p>
                <p
                  v-if="step.description"
                  class="whitespace-pre-line text-ink-2"
                >
                  {{ step.description }}
                </p>
              </div>
            </li>
          </ol>
        </section>

        <section
          v-if="section.kind === 'SIDE'"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-entry`"
        >
          <h3
            :id="`${headingId}-entry`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.entry") }}
          </h3>
          <ConditionTree
            v-if="section.entryCondition && conditionNames"
            :condition="section.entryCondition"
            :names="conditionNames"
          />
          <p
            v-else-if="!section.entryCondition"
            class="text-ink-2"
          >
            {{ t("storylines.dialog.entryAlways") }}
          </p>
          <p class="meta">
            {{ section.repeatable ? t("storylines.dialog.repeatable") : t("storylines.dialog.once") }}
          </p>
          <template v-if="section.outcomes.length">
            <h4 class="label mt-2">
              {{ t("storylines.dialog.outcomes") }}
            </h4>
            <ul class="list-inside list-disc">
              <li
                v-for="outcome in section.outcomes"
                :key="outcome.key"
              >
                {{ outcome.label }}
              </li>
            </ul>
          </template>
        </section>
        <section
          v-else-if="section.kind !== 'END'"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-ways`"
        >
          <h3
            :id="`${headingId}-ways`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.ways") }}
          </h3>
          <p
            v-if="!ways.length"
            class="text-ink-2"
          >
            {{ t("storylines.dialog.noWays") }}
          </p>
          <dl
            v-else
            class="grid gap-x-6 gap-y-1.5 @md:grid-cols-[auto_1fr]"
          >
            <template
              v-for="way in ways"
              :key="way.key"
            >
              <dt class="text-[0.875rem] text-ink-2">
                {{ way.label }}
              </dt>
              <dd class="mb-1 @md:mb-0">
                <span
                  v-if="!way.targets.length"
                  class="meta"
                >{{ t("storylines.dialog.noWayAtOutcome") }}</span>
                <template
                  v-for="(link, linkIndex) in way.targets"
                  :key="link.key"
                >
                  <span v-if="linkIndex > 0">, </span>
                  <Icon
                    name="aktion-weiter"
                    :size="16"
                    class="mr-1 inline align-[-0.2em] text-earth"
                  />
                  <ReferenceName
                    :name="link.name"
                    :open="openerOf(link.assetId, 'STORYLINE_SECTION')"
                  />
                  <span
                    v-if="link.status === 'ARCHIVED'"
                    class="meta"
                  > ({{ t("storylines.dialog.archivedScene") }})</span>
                  <span
                    v-if="link.note"
                    class="block pl-5 text-[0.875rem] text-ink-2"
                  >{{ link.note }}</span>
                  <span
                    v-if="link.condition && conditionNames"
                    class="mt-1 ml-5 block rounded-control border border-earth/50 bg-parchment-sunk px-3 py-2 text-[0.875rem]"
                  >
                    <span class="label mb-1 block">{{ t("storylines.conditions.label") }}</span>
                    <ConditionTree
                      :condition="link.condition"
                      :names="conditionNames"
                    />
                  </span>
                </template>
              </dd>
            </template>
          </dl>
        </section>

        <section
          v-if="section.effects.length"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-effects`"
        >
          <h3
            :id="`${headingId}-effects`"
            class="dialog-heading"
          >
            {{ t("storylines.effects.label") }}
          </h3>
          <SectionEffects
            :effects="section.effects"
            :outcomes="section.outcomes"
            :names="{ references: section.references, flags: flags.data.value ?? [] }"
            :end="section.kind === 'END'"
          />
        </section>

        <section
          v-if="section.connections.incoming.length"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-incoming`"
        >
          <h3
            :id="`${headingId}-incoming`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.incoming") }}
          </h3>
          <ul class="flex flex-wrap gap-x-4 gap-y-1">
            <li
              v-for="link in section.connections.incoming"
              :key="link.key"
            >
              <ReferenceName
                :name="link.name"
                :open="openerOf(link.assetId, 'STORYLINE_SECTION')"
              />
            </li>
          </ul>
        </section>

        <section
          v-if="section.kind === 'END' && section.epilogueHtml"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-epilogue`"
        >
          <h3
            :id="`${headingId}-epilogue`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.epilogue") }}
          </h3>
          <SafeHtml :html="section.epilogueHtml" />
        </section>

        <section
          v-if="shown?.gmNotes"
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
            <Badge v-if="variant && !shown?.own.gmNotes">{{ t("storylines.variants.likeScene") }}</Badge>
          </h3>
          <p class="whitespace-pre-line">
            {{ shown?.gmNotes }}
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

/* The text read to the table: set apart by a golden rule at its side. */
.read-aloud {
  border-left: 3px solid var(--color-gold);
  background: var(--color-parchment-sunk);
}
</style>
