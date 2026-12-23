<script setup lang="ts">
/**
 * The scene being played, in the variant the story asks for (others to look at): picture, place and
 * whether the group is there, the text to read aloud, notes, description, the steps to tick, the
 * content it names, its music, how it turns out, what should follow as suggestions, and where it goes
 * on: the planned ways, the side scenes, any other scene or free play. What there is to read comes
 * first, what there is to do after it (in the book on the right page).
 */
import { computed, ref, watch } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import ContentMusic from "@/modules/audio/components/ContentMusic.vue";
import { useContentCover } from "@/modules/content-frame/frame";
import { useStorylineFormat } from "@/modules/storylines/format";
import { STEP_TYPE_LOOK } from "@/modules/storylines/model";
import { storylinesQuery } from "@/modules/storylines/queries";

import type { GameTableActions } from "../actions";
import { changeScene, type GameTable, type TableScene, updateVisit } from "../api";
import { charactersAtTable, mainSceneBefore } from "../model";
import { useShownOnBoard } from "../boardShown";
import { useSceneData } from "../sceneData";
import ConditionReasons from "./ConditionReasons.vue";
import OutcomeChoice from "./OutcomeChoice.vue";
import ShowOnBoardButton from "./ShowOnBoardButton.vue";
import SceneSuggestions from "./SceneSuggestions.vue";
import SceneWays from "./SceneWays.vue";
import SideScenes from "./SideScenes.vue";
import ShownMark from "./ShownMark.vue";
import TablePictures from "./TablePictures.vue";

const props = defineProps<{
  campaignId: string;
  table: GameTable;
  scene: TableScene;
  actions: GameTableActions;
  /** The content it names stands beside it already. */
  flagged?: boolean;
  /** Phones: the smaller copy of the picture. */
  light?: boolean;
}>();
const emit = defineEmits<{ pick: []; enter: [placeAssetId: string] }>();

// i18n-dynamic: storylines.stepTypes.*, storylines.endKinds.*, storylines.kinds.*
const { t } = useAppI18n();
const opener = useContentOpener();
const format = useStorylineFormat();
const data = useSceneData(() => props.campaignId, () => props.scene);
const { section, storyline } = data;

const visit = computed(() => props.table.visits.find((entry) => entry.id === props.scene.visitId) ?? null);
const act = computed(() => storyline.value?.acts.find((entry) => entry.key === section.value?.actKey)?.title ?? null);

/** The variant looked at; undefined: the one that counts. */
const viewed = ref<string | null | undefined>(undefined);
watch(() => props.scene.visitId, () => (viewed.value = undefined));
const variantKey = computed(() => (viewed.value === undefined ? props.scene.activeVariantKey : viewed.value));
const variant = computed(() => section.value?.variants.find((entry) => entry.key === variantKey.value) ?? null);
const variantCheck = computed(() => props.scene.variants.find((entry) => entry.key === variant.value?.key)?.check ?? null);
const shown = computed(() => {
  const current = section.value;
  if (!current) return null;
  const chosen = variant.value;
  return {
    readAloudHtml: chosen?.readAloudHtml ?? current.readAloudHtml,
    descriptionHtml: chosen?.descriptionHtml ?? current.descriptionHtml,
    gmNotes: chosen?.gmNotes ?? current.gmNotes,
    steps: chosen?.steps ?? current.steps,
  };
});
const cover = useContentCover(() => props.campaignId, () => section.value?.assetId);
/** Players see of a scene its picture (or its place's) and the text read aloud. */
const showable = computed(() => !!shown.value?.readAloudHtml || !!cover.value || !!section.value?.locationAssetId);
const done = computed(() => new Set(visit.value?.doneStepKeys ?? []));
const doneCount = computed(() => (shown.value?.steps ?? []).filter((step) => done.value.has(step.key)).length);

const refOf = (assetId: string | null) => section.value?.references.find((entry) => entry.assetId === assetId) ?? null;
const openerOf = (asset: { assetId: string; assetType: string }) => {
  const target = { id: asset.assetId, assetType: asset.assetType };
  return opener.canOpen(target) ? () => opener.open(target) : null;
};
const place = computed(() => refOf(section.value?.locationAssetId ?? null));
/** How much of the group is at the scene's place. */
const groupThere = computed(() => {
  const group = charactersAtTable(props.table.characters);
  const there = group.filter((entry) => entry.locationAssetId === place.value?.assetId).length;
  return there === 0 ? "none" : there === group.length ? "all" : "part";
});
/** The content the scene names, besides its place and other scenes. */
const involved = computed(() =>
  (section.value?.references ?? []).filter(
    (entry) => entry.assetId !== place.value?.assetId && !["STORYLINE", "STORYLINE_SECTION", "PLAYLIST", "SOUND"].includes(entry.assetType),
  ),
);
/** The scene itself, its place and what it names: whose pictures lie at hand, the scene's cover first. */
const pictureSources = computed(() => [
  ...(section.value ? [{ assetId: section.value.assetId, name: section.value.name }] : []),
  ...(place.value ? [place.value] : []),
  ...involved.value,
]);
const board = useShownOnBoard(() => props.campaignId);
/** The board shows this scene: its text read aloud and its picture (its own cover, else its place's). */
const sceneShown = computed(() => board.isShown(section.value?.assetId));
const coverShownOf = computed(() => (sceneShown.value ? (cover.value ? section.value?.assetId : place.value?.assetId) ?? null : null));
const stepRefs = (step: { locationAssetId: string | null; npcAssetId: string | null; encounterAssetId: string | null }) =>
  [step.locationAssetId, step.npcAssetId, step.encounterAssetId].flatMap((id) => refOf(id) ?? []);

const isSide = computed(() => section.value?.kind === "SIDE");
const back = computed(() => {
  const sides = new Set((storyline.value?.sections ?? []).filter((entry) => entry.kind === "SIDE").map((entry) => entry.id));
  return mainSceneBefore(props.table.visits, props.scene.visitId, sides);
});

const nextId = computed(() => (section.value?.kind === "END" ? section.value.nextStorylineAssetId : null));
const storylines = useCampaignQuery(() => props.campaignId, (id) => storylinesQuery(id), () => nextId.value !== null);
/** Where the storyline an end leads into begins. */
const nextStart = computed(() => {
  const next = storylines.data.value?.find((entry) => entry.assetId === nextId.value);
  const start = next?.sections.find((entry) => entry.kind === "START" && entry.status !== "ARCHIVED");
  return next && start ? { storyline: next.name, sectionId: start.id } : null;
});

/** Goes on to a scene or into free play; an outcome a way stands for is noted with it. */
function go(sectionId: string | null, outcomeKey: string | null = null): void {
  const note = outcomeKey !== null && outcomeKey !== visit.value?.outcomeKey;
  void props.actions.run((id) =>
    changeScene(id, { sectionId, expectedVisitId: props.scene.visitId, ...(note ? { outcomeKey } : {}) }),
  );
}
const tick = (key: string, value: boolean) =>
  void props.actions.run((id) => updateVisit(id, props.scene.visitId, { step: { key, done: value } }));
</script>

<template>
  <SkeletonSwitch :loading="data.loading.value">
    <template #skeleton>
      <div class="grid gap-4">
        <Skeleton shape="heading" />
        <Skeleton
          shape="block"
          height="8rem"
        />
        <Skeleton
          shape="text"
          :lines="4"
        />
      </div>
    </template>
    <InfoNote
      v-if="data.error.value"
      tone="danger"
    >
      {{ t(errorMessageKey(data.error.value)) }}
    </InfoNote>
    <div
      v-else-if="section && shown"
      class="flow-block @container grid gap-4"
    >
      <div class="flow-block grid gap-3">
        <header class="grid gap-1">
          <p class="eyebrow text-gold">
            {{ [section.storyline.name, act].filter(Boolean).join(" · ") }}
          </p>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 class="font-heading text-[1.375rem] leading-tight font-bold text-heading">
              {{ section.name }}
            </h1>
            <Badge
              v-if="section.kind === 'SIDE' || section.kind === 'END'"
              :tone="section.kind === 'SIDE' ? 'blue' : 'gold'"
              :icon="section.kind === 'SIDE' ? 'ui-compass' : 'ui-flag'"
            >
              {{ section.kind === "END" && section.endKind ? t(`storylines.endKinds.${section.endKind}`) : t(`storylines.kinds.${section.kind}`) }}
            </Badge>
            <span
              class="ml-auto"
              :title="showable ? t('game-table.board.sceneHint') : t('game-table.board.sceneEmpty')"
            >
              <ShowOnBoardButton
                :campaign-id="campaignId"
                :asset-id="section.assetId"
                asset-type="STORYLINE_SECTION"
                :name="section.name"
                :variant-key="variantKey"
                :disabled="!showable"
              />
            </span>
          </div>
          <div
            v-if="place"
            class="flex flex-wrap items-center gap-2"
          >
            <span class="inline-flex items-center gap-1.5">
              <Icon
                name="ui-pin"
                :size="16"
                class="text-brand"
              />
              <ReferenceName
                :name="place.name"
                :open="openerOf(place)"
              />
            </span>
            <Badge
              v-if="groupThere !== 'none'"
              :tone="groupThere === 'all' ? 'ok' : 'gold'"
              :icon="groupThere === 'all' ? 'ui-check' : 'ui-users'"
            >
              {{ groupThere === "all" ? t("game-table.scene.groupThere") : t("game-table.scene.partThere") }}
            </Badge>
            <BaseButton
              v-if="groupThere !== 'all' && table.characters.length"
              size="sm"
              icon="nav-orte"
              @click="emit('enter', place.assetId)"
            >
              {{ t("game-table.place.title") }}
            </BaseButton>
          </div>
          <p
            v-if="section.summary"
            class="font-heading text-ink-2 italic"
          >
            {{ section.summary }}
          </p>
        </header>

        <TablePictures
          :campaign-id="campaignId"
          :sources="pictureSources"
          :size="4"
          :cover-shown-of="coverShownOf"
        />

        <section
          v-if="section.variants.length"
          class="grid gap-2 rounded-control border border-gold px-4 py-3"
          :aria-label="t('game-table.variant.title')"
        >
          <p class="flex flex-wrap items-center gap-2">
            <Icon
              name="orig-ebenen"
              :size="16"
              class="text-gold"
            />
            <b class="font-semibold text-heading">{{ t("game-table.variant.shown", { name: variant?.label ?? t("storylines.variants.standard") }) }}</b>
            <span class="meta">
              {{
                variantKey !== scene.activeVariantKey
                  ? t("game-table.variant.onlyViewed")
                  : scene.activeVariantKey
                    ? t("game-table.variant.fits")
                    : t("game-table.variant.noneFits")
              }}
            </span>
          </p>
          <div class="flex flex-wrap gap-1.5">
            <BaseButton
              size="xs"
              :variant="variantKey === null ? 'primary' : 'secondary'"
              :aria-pressed="variantKey === null"
              @click="viewed = null"
            >
              {{ t("storylines.variants.standard") }}
            </BaseButton>
            <BaseButton
              v-for="entry in section.variants"
              :key="entry.key"
              size="xs"
              :variant="variantKey === entry.key ? 'primary' : 'secondary'"
              :aria-pressed="variantKey === entry.key"
              @click="viewed = entry.key"
            >
              {{ entry.label }}
            </BaseButton>
          </div>
          <ConditionReasons
            v-if="variant?.condition && variantCheck && data.conditionNames.value"
            :condition="variant.condition"
            :check="variantCheck"
            :names="data.conditionNames.value"
          />
        </section>

        <section
          v-if="shown.readAloudHtml"
          class="read-aloud relative grid gap-1.5 rounded-control px-4 py-3"
          :class="sceneShown && 'is-shown'"
          aria-labelledby="table-read"
        >
          <ShownMark v-if="sceneShown" />
          <h2
            id="table-read"
            class="label"
          >
            {{ t("storylines.dialog.readAloud") }}
          </h2>
          <SafeHtml
            :html="shown.readAloudHtml"
            class="font-heading text-[1.125rem] leading-relaxed italic"
          />
        </section>

        <p
          v-if="shown.gmNotes"
          class="flex gap-2 rounded-control border border-line bg-parchment-sunk px-4 py-3"
        >
          <Icon
            name="ui-lock"
            :size="16"
            class="mt-1 shrink-0 text-ink-2"
          />
          <span class="sr-only">{{ t("storylines.dialog.gmNotes") }}:</span>
          <span class="whitespace-pre-line">{{ shown.gmNotes }}</span>
        </p>

        <SafeHtml
          v-if="shown.descriptionHtml"
          :html="shown.descriptionHtml"
          data-book-initial
        />
      </div>
      <div
        class="flow-block grid gap-6"
        data-book-break
      >
        <section
          v-if="shown.steps.length"
          class="grid gap-2"
          aria-labelledby="table-steps"
        >
          <h2
            id="table-steps"
            class="label"
          >
            {{ t("game-table.steps.title", { done: doneCount, total: shown.steps.length }) }}
          </h2>
          <ul class="grid gap-2">
            <li
              v-for="step in shown.steps"
              :key="step.key"
              class="flex items-start gap-3 rounded-control border px-3 py-2.5"
              :class="done.has(step.key) ? 'border-line bg-parchment-sunk' : 'border-line bg-parchment-card'"
            >
              <input
                :id="`step-${step.key}`"
                type="checkbox"
                class="mt-1 size-5 shrink-0 accent-primary"
                :checked="done.has(step.key)"
                :disabled="actions.busy.value"
                @change="tick(step.key, ($event.target as HTMLInputElement).checked)"
              >
              <div class="grid min-w-0 flex-1 gap-1">
                <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <label
                    :for="`step-${step.key}`"
                    class="cursor-pointer font-semibold"
                    :class="done.has(step.key) && 'text-ink-2 line-through'"
                  >{{ step.title }}</label>
                  <Badge
                    :tone="STEP_TYPE_LOOK[step.type].tone"
                    :icon="STEP_TYPE_LOOK[step.type].icon"
                  >
                    {{ t(`storylines.stepTypes.${step.type}`) }}
                  </Badge>
                  <span
                    v-if="step.durationMinutes"
                    class="meta num"
                  >{{ format.duration(step.durationMinutes) }}</span>
                </p>
                <p
                  v-if="step.description"
                  class="whitespace-pre-line text-ink-2"
                >
                  {{ step.description }}
                </p>
                <p
                  v-if="stepRefs(step).length"
                  class="flex flex-wrap gap-x-3 text-[0.9375rem]"
                >
                  <ReferenceName
                    v-for="entry in stepRefs(step)"
                    :key="entry.assetId"
                    :name="entry.name"
                    :open="openerOf(entry)"
                  />
                </p>
              </div>
            </li>
          </ul>
        </section>

        <section
          v-if="!flagged && involved.length"
          class="grid gap-2"
          aria-labelledby="table-involved"
        >
          <h2
            id="table-involved"
            class="label"
          >
            {{ t("game-table.scene.involved") }}
          </h2>
          <ul class="flex flex-wrap gap-2">
            <li
              v-for="entry in involved"
              :key="entry.assetId"
              class="relative"
            >
              <ShownMark v-if="board.isShown(entry.assetId)" />
              <BaseButton
                size="sm"
                :icon="opener.kindOf(entry)?.icon ?? 'ui-link'"
                :disabled="!openerOf(entry)"
                @click="openerOf(entry)?.()"
              >
                {{ entry.name }}
              </BaseButton>
            </li>
          </ul>
        </section>

        <ContentMusic
          :campaign-id="campaignId"
          :playlist-asset-id="section.playlistAssetId"
          :fallback-playlist-asset-id="storyline?.playlistAssetId"
          :sound-asset-ids="section.ambienceAssetIds"
        />

        <section
          v-if="section.kind === 'END' && section.epilogueHtml"
          class="grid gap-2"
          aria-labelledby="table-epilogue"
        >
          <h2
            id="table-epilogue"
            class="label"
          >
            {{ t("storylines.dialog.epilogue") }}
          </h2>
          <SafeHtml :html="section.epilogueHtml" />
        </section>

        <section
          v-if="visit && section.outcomes.length"
          class="grid gap-2"
          data-book-break
          aria-labelledby="table-outcome"
        >
          <h2
            id="table-outcome"
            class="section-title"
          >
            {{ t("game-table.outcome.title") }}
          </h2>
          <OutcomeChoice
            :actions="actions"
            :visit="visit"
            :outcomes="section.outcomes"
          />
        </section>
        <SceneSuggestions
          v-if="visit"
          :actions="actions"
          :visit="visit"
          :effects="section.effects"
          :names="data.effectNames.value"
          :characters="table.characters"
        />

        <section
          class="grid gap-3"
          aria-labelledby="table-ways"
        >
          <h2
            id="table-ways"
            class="section-title"
          >
            {{ t("game-table.ways.title") }}
          </h2>
          <template v-if="isSide">
            <p class="text-ink-2">
              {{ t("game-table.ways.afterSide") }}
            </p>
            <BaseButton
              v-if="back"
              variant="primary"
              icon="aktion-zurueck"
              class="justify-self-start"
              :disabled="actions.busy.value"
              @click="go(back.sectionId)"
            >
              {{ t("game-table.ways.backTo", { name: back.sectionName ?? "" }) }}
            </BaseButton>
          </template>
          <template v-else-if="section.kind === 'END'">
            <p class="text-ink-2">
              {{ t("game-table.ways.end") }}
            </p>
            <BaseButton
              v-if="nextStart"
              variant="primary"
              icon="aktion-weiter"
              class="justify-self-start"
              :disabled="actions.busy.value"
              @click="go(nextStart.sectionId)"
            >
              {{ t("game-table.ways.nextStoryline", { name: nextStart.storyline }) }}
            </BaseButton>
          </template>
          <SceneWays
            v-else
            :section="section"
            :checks="scene.ways"
            :outcome-key="visit?.outcomeKey ?? null"
            :names="data.conditionNames.value"
            :busy="actions.busy.value"
            @go="go"
          />
          <div class="flex flex-wrap gap-2">
            <BaseButton
              variant="ghost"
              size="md"
              icon="nav-storylines"
              @click="emit('pick')"
            >
              {{ t("game-table.ways.other") }}
            </BaseButton>
            <BaseButton
              variant="ghost"
              size="md"
              icon="ui-compass"
              :disabled="actions.busy.value"
              @click="go(null)"
            >
              {{ t("game-table.ways.free") }}
            </BaseButton>
          </div>
        </section>

        <SideScenes
          v-if="storyline"
          :storyline="storyline"
          :side-scenes="scene.sideScenes"
          :current-id="section.id"
          :busy="actions.busy.value"
          @go="(sectionId) => go(sectionId)"
        />
      </div>
    </div>
  </SkeletonSwitch>
</template>

<style scoped>
/* The text read to the table: set apart by a golden rule at its side, as in the scene's view. */
.read-aloud {
  border-left: 3px solid var(--color-gold);
  background: var(--color-parchment-sunk);
}
/* Shown on the players' board right now: framed in gold all round. */
.read-aloud.is-shown {
  box-shadow: 0 0 0 2px var(--color-gold);
}
</style>
