<script setup lang="ts">
/**
 * One scene of a storyline (game master and editors only): its storyline (opening its view), act,
 * kind and for an end how it turns out, its place and short description; then the read-aloud text,
 * the description, the steps with their duration and the place, person and encounter they name, the
 * ways on per outcome, what should follow (effects), where it is reached from, an end's epilogue and the game master's notes.
 * Found by its storyline and id (the list's dialog) or by its asset (peeks, pinned windows).
 */
import { useQuery } from "@tanstack/vue-query";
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
import { useContentOpener } from "@/core/content/contentOpener";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { campaignFlagsQuery } from "@/modules/campaign-state/queries";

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
    enabled: !!section.value && (!!section.value.actKey || section.value.connections.outgoing.some((link) => link.condition !== null)),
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
const kindLabel = computed(() => {
  const current = section.value;
  if (!current) return "";
  return current.kind === "END" && current.endKind ? t(`storylines.endKinds.${current.endKind}`) : t(`storylines.kinds.${current.kind}`);
});

/** Names for the ways' conditions: the storyline's scenes and references, the campaign's flags. */
const flags = useCampaignQuery(() => props.campaignId, campaignFlagsQuery);
const conditionNames = computed<ConditionNames | null>(() => {
  const whole = storyline.data.value;
  return whole ? { sections: whole.sections, references: whole.references, flags: flags.data.value ?? [] } : null;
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
        <div class="grid gap-3">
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
          </dl>
        </div>
        <p
          v-if="section.summary"
          class="-mt-2 border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
        >
          {{ section.summary }}
        </p>

        <section
          v-if="section.readAloudHtml"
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
          </h3>
          <SafeHtml
            :html="section.readAloudHtml"
            class="font-heading italic"
          />
        </section>

        <section
          v-if="section.descriptionHtml"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-description`"
        >
          <h3
            :id="`${headingId}-description`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.description") }}
          </h3>
          <SafeHtml :html="section.descriptionHtml" />
        </section>

        <section
          v-if="section.steps.length"
          class="grid gap-2"
          :aria-labelledby="`${headingId}-steps`"
        >
          <h3
            :id="`${headingId}-steps`"
            class="dialog-heading"
          >
            {{ t("storylines.dialog.steps") }}
          </h3>
          <ol class="grid gap-2">
            <li
              v-for="(step, index) in section.steps"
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
                    v-for="(ref, refIndex) in stepRefs(step)"
                    :key="ref.assetId"
                  >
                    <span v-if="refIndex > 0"> · </span>
                    <ReferenceName
                      :name="ref.name"
                      :open="openerOf(ref.assetId, ref.assetType)"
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
          v-if="section.kind !== 'END'"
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
          v-if="section.gmNotes"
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
            {{ section.gmNotes }}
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
