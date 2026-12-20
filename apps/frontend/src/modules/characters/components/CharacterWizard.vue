<script setup lang="ts">
/**
 * The wizard that builds a character: species, classes, background, ability scores, choices and
 * (for a new character) name and player. Every step shows the choices of its part; the server
 * computes the build after each change (`POST …/characters/preview`) and describes every choice,
 * so no rule lives here. Unanswered choices never block saving: they stay "open" on the sheet;
 * answers the server refuses come back as an error. Used over the list (a new character) and over
 * the sheet (`…/aufbau`, the build of a stored one, sent with both versions).
 */
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { type RouteLocationRaw, useRouter } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import NumberStepper from "@/components/base/NumberStepper.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { ApiError } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useCampaignEdition, useCurrentCampaign } from "@/core/campaign/campaign";
import { useReferences } from "@/core/content/references";
import { useAppI18n, useGlossary } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES, type Ability } from "@/core/rules/vocabulary";
import { useToast } from "@/core/ui/toast";
import { membersQuery } from "@/modules/campaign-memberships/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { type CharacterChoice, createCharacter, type FullCharacter, updateCharacter } from "../api";
import {
  ABILITY_METHODS,
  type AbilityMethod,
  allocate,
  allocationOf,
  answerChoice,
  buildShape,
  answersOf,
  assignScore,
  blankBuild,
  type Build,
  buildOf,
  MAX_CLASSES,
  MAX_FEATS,
  MAX_LEVEL,
  modifierOf,
  newClass,
  pruneAnswers,
  rollAbility,
  scoresFromPool,
  signed,
  STANDARD_ARRAY,
  totalLevel,
  withBackground,
  withClass,
  withFeat,
  withoutClass,
  withSpecies,
} from "../build";
import { characterPreviewQuery } from "../queries";
import ChoiceField from "./ChoiceField.vue";
import WizardEquipment, { type StartingChoice } from "./WizardEquipment.vue";
import WizardSavingThrows from "./WizardSavingThrows.vue";
import WizardSpells from "./WizardSpells.vue";

const props = defineProps<{
  /** The stored character whose build changes; none for a new character. */
  character?: FullCharacter | null;
  closeTo: RouteLocationRaw;
  /** Where to go after saving, given the saved character's id. */
  savedTo: (characterId: string) => RouteLocationRaw;
  /** The step to open with (the sheet's "choose" links open the choices). */
  initialStep?: string;
}>();

const { t } = useAppI18n();
const { term: glossary } = useGlossary();
const rules = useRuleLabels();
const errorText = useErrorText();
const toast = useToast();
const router = useRouter();
const queryClient = useQueryClient();
const { role } = useCan();
const { campaign, campaignId } = useCurrentCampaign();
const edition = useCampaignEdition();

const editing = computed(() => !!props.character);
/** Game master, editors (and administrators) assign the character to a player; a player's is their own. */
const gameMaster = computed(() => role.value !== "PLAYER");

const initial = props.character ? buildOf(props.character) : blankBuild();
const build = ref<Build>(JSON.parse(JSON.stringify(initial)) as Build);
const method = ref<AbilityMethod>(props.character?.abilityMethod ?? "STANDARD_ARRAY");
if (!props.character) build.value.abilities = scoresFromPool(STANDARD_ARRAY);
const poolOf = (value: AbilityMethod, scores: Build["abilities"]) =>
  value === "ROLLED" ? ABILITIES.map((ability) => scores[ability]) : value === "STANDARD_ARRAY" ? [...STANDARD_ARRAY] : [];
const pool = ref<number[]>(poolOf(method.value, build.value.abilities));
/** The stored versions the build was started from; a save sends them, so changes meanwhile are a 412. */
const base = ref({ version: props.character?.version ?? 0, assetVersion: props.character?.assetVersion ?? 0 });
/** Somebody else changed the character while this build was being edited (live, or a 412 on saving). */
const newer = ref(false);
const asked = ref(0);
const name = ref("");
const summary = ref("");
const playerId = ref("");
const nameError = ref("");
const failure = ref("");
const busy = ref(false);
const saved = ref(false);

const initialJson = ref(JSON.stringify({ build: build.value, method: method.value }));
/** The stored character's level: a newer version taken over (`reload`) moves it. */
const storedLevel = ref(totalLevel(initial));
const unsaved = computed(
  () =>
    !saved.value &&
    (JSON.stringify({ build: build.value, method: method.value }) !== initialJson.value || !!name.value.trim() || !!summary.value.trim()),
);

let keepScores = false;

/** Takes the stored build as it is now; one's own changes are dropped. */
function reload(): void {
  const character = props.character;
  if (!character) return;
  build.value = JSON.parse(JSON.stringify(buildOf(character))) as Build;
  // The stored scores stay as they are; the method's watcher would deal them anew.
  if (method.value !== character.abilityMethod) keepScores = true;
  method.value = character.abilityMethod;
  pool.value = poolOf(character.abilityMethod, build.value.abilities);
  initialJson.value = JSON.stringify({ build: build.value, method: method.value });
  storedLevel.value = totalLevel(build.value);
  base.value = { version: character.version, assetVersion: character.assetVersion };
  newer.value = false;
}

/** Keeps one's own build and saves it over the newer version. */
async function keep(): Promise<void> {
  const character = props.character;
  if (!character) return;
  base.value = { version: character.version, assetVersion: character.assetVersion };
  storedLevel.value = totalLevel(buildOf(character));
  newer.value = false;
  await save();
}

// A newer version arriving (realtime, refetch) is taken over while nothing is changed here, else named.
watch(
  () => props.character?.version,
  (version) => {
    if (version === undefined || version === base.value.version) return;
    if (unsaved.value) newer.value = true;
    else reload();
  },
);

// The server computes the build a moment after the last change (typing a level, ticking boxes).
const settled = ref<Build>(build.value);
let settleTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  build,
  (value) => {
    clearTimeout(settleTimer);
    // A short pause so a burst of changes asks the server once.
    settleTimer = setTimeout(() => (settled.value = JSON.parse(JSON.stringify(value)) as Build), 250);
  },
  { deep: true },
);
onBeforeUnmount(() => clearTimeout(settleTimer));

const characterId = computed(() => props.character?.id ?? null);
const preview = useQuery(
  computed(() => ({
    ...characterPreviewQuery(campaignId.value ?? "", settled.value, characterId.value),
    enabled: !!campaignId.value,
  })),
);
const choices = computed(() => preview.data.value?.choices ?? []);
/** The shape of the build the shown preview was computed for (see `buildShape`). */
const previewShape = ref<string | null>(null);
watch(
  () => preview.data.value,
  (data) => {
    if (data && !preview.isPlaceholderData.value) previewShape.value = buildShape(settled.value);
  },
  { immediate: true },
);
/** The choices shown belong to a build of another shape (a class or source changed): they wait for the next preview. */
const choicesStale = computed(() => preview.isPlaceholderData.value && previewShape.value !== buildShape(build.value));
const sheet = computed(() => preview.data.value?.computed.sheet ?? null);
const openCount = computed(
  () =>
    choices.value.filter((choice) =>
      choice.allocation
        ? Object.values(allocationOf(build.value, choice)).reduce((sum, value) => sum + (value ?? 0), 0) < choice.allocation.total
        : answersOf(build.value, choice).length < choice.minimum,
    ).length,
);

const members = useCampaignQuery(campaignId, (id) => membersQuery(id), () => gameMaster.value && !editing.value);
const playerOptions = computed(() =>
  (members.data.value?.data ?? []).filter((member) => member.role === "PLAYER").map((member) => ({ value: member.userId, label: member.displayName })),
);

const sourceIds = computed(() => (preview.data.value?.choices ?? []).map((choice) => choice.sourceAssetId));
const sources = useReferences(() => campaignId.value ?? null, sourceIds);
const sourceName = (choice: CharacterChoice) => {
  const state = sources.get(choice.sourceAssetId);
  return state?.available ? state.name : null;
};

/** Casting classes of the build as the server computed it; only they get the step "Zauber". */
const castings = computed(() => preview.data.value?.computed.spellcasting ?? []);

const speciesTerm = computed(() => glossary("species", edition.value));
const sections = computed(() => [
  { id: "species", label: speciesTerm.value, icon: "nav-spezies" as const },
  { id: "classes", label: t("characters.wizard.classes"), icon: "nav-klassen" as const },
  { id: "background", label: t("characters.wizard.background"), icon: "nav-hintergruende" as const },
  { id: "feats", label: t("characters.wizard.feats"), icon: "nav-talente" as const },
  { id: "abilities", label: t("characters.wizard.abilities"), icon: "aktion-wuerfeln" as const },
  { id: "choices", label: t("characters.wizard.choices"), icon: "ui-check" as const },
  ...(castings.value.length ? [{ id: "spells", label: t("characters.wizard.spells"), icon: "ui-sparkle" as const }] : []),
  ...(editing.value ? [] : [{ id: "equipment", label: t("characters.wizard.equipment"), icon: "nav-gegenstaende" as const }]),
  ...(editing.value ? [] : [{ id: "details", label: t("characters.wizard.details"), icon: "aktion-bearbeiten" as const }]),
]);
const section = ref(props.initialStep && sections.value.some((entry) => entry.id === props.initialStep) ? props.initialStep : "species");
// "Zauber" exists only once the preview names a casting; a link to it opens it when it appears.
if (props.initialStep && section.value !== props.initialStep) {
  const stop = watch(sections, (list) => {
    if (list.some((entry) => entry.id === props.initialStep)) {
      if (section.value === "species") section.value = props.initialStep!;
      stop();
    }
  });
  onBeforeUnmount(stop);
}
const nextSection = computed(() => {
  const index = sections.value.findIndex((entry) => entry.id === section.value);
  return sections.value[index + 1] ?? null;
});

const choicesOf = (...kinds: CharacterChoice["source"][]) => choices.value.filter((choice) => kinds.includes(choice.source));

/** The choices of the feat in row `index`; those of a background's feat belong to the background. */
const featChoices = (index: number) => choices.value.filter((choice) => choice.path[0] === "feats" && choice.path[1] === index);

function answer(choice: CharacterChoice, values: string[]): void {
  build.value = answerChoice(build.value, choice, values);
}
function distribute(choice: CharacterChoice, points: Partial<Record<Ability, number>>): void {
  build.value = allocate(build.value, choice, points);
}

// Species and background
const speciesId = computed({
  get: () => build.value.species?.speciesAssetId ?? null,
  set: (value) => (build.value = withSpecies(build.value, value)),
});
const backgroundId = computed({
  get: () => build.value.background?.backgroundAssetId ?? null,
  set: (value) => (build.value = withBackground(build.value, value)),
});

// Classes
const levels = computed(() => totalLevel(build.value));
function setClass(index: number, classAssetId: string | null): void {
  if (!classAssetId) build.value = withoutClass(build.value, index);
  else if (index >= build.value.classes.length) build.value = { ...build.value, classes: [...build.value.classes, newClass(build.value, classAssetId)] };
  else build.value = withClass(build.value, index, { classAssetId });
}
function setLevel(index: number, level: number): void {
  build.value = withClass(build.value, index, { level });
}
/** Further classes (multiclassing) are the exception: their search shows only once asked for. */
const addingClass = ref(false);
function addClass(classAssetId: string | null): void {
  if (!classAssetId) return;
  setClass(build.value.classes.length, classAssetId);
  addingClass.value = false;
}
/** A player's stored character gains levels through the level-up on the sheet, so its build stays at its level. */
const levelCap = computed(() => (editing.value && !gameMaster.value ? Math.min(MAX_LEVEL, storedLevel.value) : MAX_LEVEL));
const levelMax = (index: number) => levelCap.value - levels.value + (build.value.classes[index]?.level ?? 0);
const canAddClass = computed(
  () => build.value.classes.length > 0 && build.value.classes.length < MAX_CLASSES && levels.value < levelCap.value,
);
const chosenClasses = computed(() => build.value.classes.map((row) => row.classAssetId));

// Starting equipment (new characters only); another starting class or background starts it anew.
const equipment = ref<StartingChoice>({ class: null, background: null });
const startingClassId = computed(() => build.value.classes[0]?.classAssetId ?? null);
watch(startingClassId, () => (equipment.value = { ...equipment.value, class: null }));
watch(backgroundId, () => (equipment.value = { ...equipment.value, background: null }));
/** The answer as the API takes it: fields left empty are left out (the server names what is missing). */
const startingEquipment = computed(() => {
  const { class: fromClass, background } = equipment.value;
  if (!fromClass && !background) return null;
  return {
    class: fromClass && {
      ...fromClass,
      picks: Object.fromEntries(Object.entries(fromClass.picks).map(([index, ids]) => [index, ids.filter(Boolean)])),
    },
    background,
  };
});

// Ability scores
const methodOptions = computed(() =>
  // i18n-dynamic: characters.abilityMethods.*
  ABILITY_METHODS.map((value) => ({ value, label: t(`characters.abilityMethods.${value}` as never) })),
);
watch(method, (value, before) => {
  if (value === before) return;
  if (keepScores) {
    keepScores = false;
    return;
  }
  if (value === "STANDARD_ARRAY") {
    pool.value = [...STANDARD_ARRAY];
    build.value = { ...build.value, abilities: scoresFromPool(STANDARD_ARRAY) };
  } else if (value === "ROLLED") {
    pool.value = [];
  }
});
function roll(): void {
  pool.value = ABILITIES.map(() => rollAbility()).sort((left, right) => right - left);
  build.value = { ...build.value, abilities: scoresFromPool(pool.value) };
}
const poolOptions = computed(() => [...new Set(pool.value)].sort((left, right) => right - left).map((value) => ({ value, label: String(value) })));
function setScore(ability: Ability, value: number): void {
  build.value = {
    ...build.value,
    abilities: method.value === "FREE" ? { ...build.value.abilities, [ability]: value } : assignScore(build.value.abilities, pool.value, ability, value),
  };
}
const finalScore = (ability: Ability) => sheet.value?.abilities.find((row) => row.ability === ability) ?? null;

// Saving
async function save(): Promise<void> {
  const id = campaignId.value;
  if (!id) return;
  failure.value = "";
  nameError.value = "";
  if (newer.value) {
    asked.value += 1;
    return;
  }
  // Rolled scores need a roll first; the scores of another method don't count as rolled.
  if (method.value === "ROLLED" && pool.value.length === 0) {
    failure.value = t("characters.wizard.rollFirst");
    section.value = "abilities";
    return;
  }
  if (!editing.value && !name.value.trim()) {
    nameError.value = t("characters.wizard.nameRequired");
    section.value = "details";
    return;
  }
  busy.value = true;
  try {
    // Answers no choice asks any more (a lower level, another subclass) are left out, judged on this very build.
    const latest = await queryClient.fetchQuery(characterPreviewQuery(id, JSON.parse(JSON.stringify(build.value)) as Build, characterId.value));
    const parts = pruneAnswers(build.value, latest.choices);
    const common = {
      abilityMethod: method.value,
      abilities: parts.abilities,
      species: parts.species,
      background: parts.background,
      classes: parts.classes,
      feats: parts.feats,
    };
    let savedId: string;
    if (props.character) {
      const done = await updateCharacter(id, props.character.id, {
        ...common,
        expectedVersion: base.value.version,
        expectedAssetVersion: base.value.assetVersion,
      });
      savedId = done.id;
      toast.show(t("characters.toast.buildSaved", { name: props.character.name }));
    } else {
      const done = await createCharacter(id, {
        ...common,
        name: name.value.trim(),
        ...(summary.value.trim() ? { summary: summary.value.trim() } : {}),
        ...(gameMaster.value && playerId.value ? { playerId: playerId.value } : {}),
        ...(startingEquipment.value ? { startingEquipment: startingEquipment.value } : {}),
      });
      savedId = done.id;
      toast.show(t("characters.toast.created", { name: done.name }));
    }
    saved.value = true;
    await queryClient.invalidateQueries({ queryKey: campaignKey(id, "characters") });
    await router.push(props.savedTo(savedId));
  } catch (error) {
    if (error instanceof ApiError && error.status === 412) newer.value = true;
    else failure.value = errorText(error);
  } finally {
    busy.value = false;
  }
}

const readOnly = computed(() => !!campaign.value?.readOnly);
</script>

<template>
  <EditorDrawer
    v-model="section"
    :title="editing ? t('characters.wizard.titleEdit', { name: character?.name ?? '' }) : t('characters.wizard.titleNew')"
    :sections="sections"
    icon="nav-charaktere"
    :save-label="editing ? t('characters.wizard.saveBuild') : t('characters.wizard.create')"
    :close-to="closeTo"
    :busy="busy"
    :unsaved="unsaved"
    :ready="!readOnly"
    @save="save"
  >
    <template #default="{ section: current }">
      <CampaignReadOnlyNote
        v-if="readOnly"
        class="mb-4"
      />
      <VersionConflictNote
        v-if="newer"
        class="mb-4"
        :busy="busy"
        :asked="asked"
        @reload="reload"
        @keep="keep"
      />
      <InfoNote
        v-if="failure"
        tone="danger"
        class="mb-4"
        announce
      >
        {{ failure }}
      </InfoNote>

      <!-- What the build comes to so far -->
      <dl
        class="mb-5 flex flex-wrap gap-x-5 gap-y-1 text-[0.875rem] text-ink-2"
        :aria-busy="preview.isFetching.value"
      >
        <div class="flex gap-1">
          <dt>{{ t("characters.sheet.level") }}:</dt>
          <dd class="font-semibold text-ink">
            {{ levels }}
          </dd>
        </div>
        <template v-if="sheet">
          <div class="flex gap-1">
            <dt>{{ t("characters.sheet.armorClass") }}:</dt>
            <dd class="font-semibold text-ink">
              {{ sheet.armorClass.value }}
            </dd>
          </div>
          <div class="flex gap-1">
            <dt>{{ t("characters.sheet.hitPoints") }}:</dt>
            <dd class="font-semibold text-ink">
              {{ sheet.hitPoints.max.value }}
            </dd>
          </div>
        </template>
        <div class="flex gap-1">
          <dt>{{ t("characters.choices.openCount") }}:</dt>
          <dd class="font-semibold text-ink">
            {{ openCount }}
          </dd>
        </div>
      </dl>
      <InfoNote
        v-if="preview.isError.value"
        tone="danger"
        class="mb-4"
      >
        {{ errorText(preview.error.value) }}
      </InfoNote>

      <section
        v-if="current === 'species'"
        class="flex flex-col gap-4"
      >
        <FormField :label="speciesTerm">
          <template #default="{ id }">
            <ContentReferenceInput
              :id="id"
              v-model="speciesId"
              :campaign-id="campaignId ?? ''"
              :types="['SPECIES']"
              icon="nav-spezies"
            />
          </template>
        </FormField>
        <p
          v-if="preview.data.value?.computed.size"
          class="meta"
        >
          {{ rules.size(preview.data.value.computed.size) }}<template v-if="preview.data.value.computed.creatureType">
            · {{ rules.creatureType(preview.data.value.computed.creatureType) }}
          </template>
        </p>
        <ChoiceField
          v-for="choice in choicesOf('SPECIES')"
          :key="choice.id"
          :choice="choice"
          :campaign-id="campaignId ?? ''"
          :source-name="sourceName(choice)"
          :selected="answersOf(build, choice)"
          :disabled="choicesStale"
          @answer="answer(choice, $event)"
        />
      </section>

      <section
        v-else-if="current === 'classes'"
        class="flex flex-col gap-4"
      >
        <div
          v-for="(row, index) in [...build.classes, ...(build.classes.length === 0 ? [null] : [])]"
          :key="row?.key ?? 'new'"
          class="grid items-end gap-3 md:grid-cols-[1fr_auto_auto]"
        >
          <FormField :label="index === 0 ? t('characters.wizard.startingClass') : t('characters.wizard.furtherClass')">
            <template #default="{ id }">
              <ContentReferenceInput
                :id="id"
                :model-value="row?.classAssetId ?? null"
                :campaign-id="campaignId ?? ''"
                :types="['CLASS']"
                icon="nav-klassen"
                :exclude="chosenClasses.filter((entry) => entry !== row?.classAssetId)"
                hide-remove
                @update:model-value="setClass(index, $event)"
              />
            </template>
          </FormField>
          <div
            v-if="row"
            class="flex flex-col gap-1.5"
          >
            <span
              aria-hidden="true"
              class="text-[0.875rem] font-semibold"
            >{{ t("characters.sheet.level") }}</span>
            <NumberStepper
              :label="t('characters.sheet.level')"
              :model-value="row.level"
              :min="1"
              :max="levelMax(index)"
              @update:model-value="setLevel(index, $event)"
            />
          </div>
          <IconButton
            v-if="row"
            icon="aktion-loeschen"
            :label="t('characters.wizard.removeClass')"
            @click="setClass(index, null)"
          />
        </div>
        <p
          v-if="editing && !gameMaster && levels >= levelCap"
          class="text-[0.875rem] text-ink-2"
        >
          {{ t("characters.wizard.levelCapped") }}
        </p>
        <BaseButton
          v-if="canAddClass && !addingClass"
          icon="ui-plus"
          class="self-start"
          @click="addingClass = true"
        >
          {{ t("characters.wizard.addClass") }}
        </BaseButton>
        <FormField
          v-if="canAddClass && addingClass"
          :label="t('characters.wizard.addClass')"
          :hint="t('characters.wizard.multiclassHint')"
        >
          <template #default="{ id }">
            <ContentReferenceInput
              :id="id"
              :key="build.classes.length"
              :model-value="null"
              :campaign-id="campaignId ?? ''"
              :types="['CLASS']"
              icon="nav-klassen"
              :exclude="chosenClasses"
              @update:model-value="addClass($event)"
            />
          </template>
        </FormField>
        <WizardSavingThrows
          v-if="sheet"
          :sheet="sheet"
        />
        <ChoiceField
          v-for="choice in choicesOf('CLASS', 'SUBCLASS')"
          :key="choice.id"
          :choice="choice"
          :campaign-id="campaignId ?? ''"
          :source-name="sourceName(choice)"
          :selected="answersOf(build, choice)"
          :disabled="choicesStale"
          @answer="answer(choice, $event)"
        />
      </section>

      <section
        v-else-if="current === 'background'"
        class="flex flex-col gap-4"
      >
        <FormField :label="t('characters.wizard.background')">
          <template #default="{ id }">
            <ContentReferenceInput
              :id="id"
              v-model="backgroundId"
              :campaign-id="campaignId ?? ''"
              :types="['BACKGROUND']"
              icon="nav-hintergruende"
            />
          </template>
        </FormField>
        <ChoiceField
          v-for="choice in choicesOf('BACKGROUND')"
          :key="choice.id"
          :choice="choice"
          :campaign-id="campaignId ?? ''"
          :source-name="sourceName(choice)"
          :selected="answersOf(build, choice)"
          :allocation="choice.allocation ? allocationOf(build, choice) : undefined"
          :disabled="choicesStale"
          @answer="answer(choice, $event)"
          @allocate="distribute(choice, $event)"
        />
      </section>

      <section
        v-else-if="current === 'feats'"
        class="flex flex-col gap-4"
      >
        <p class="text-[0.875rem] text-ink-2">
          {{ t("characters.wizard.featsHint") }}
        </p>
        <div
          v-for="(row, index) in build.feats"
          :key="row.key"
          class="flex flex-col gap-4"
        >
          <div class="grid grid-cols-[1fr_auto] items-end gap-3">
            <FormField :label="glossary('feat', edition)">
              <template #default="{ id }">
                <ContentReferenceInput
                  :id="id"
                  :model-value="row.featAssetId"
                  :campaign-id="campaignId ?? ''"
                  :types="['FEAT']"
                  icon="nav-talente"
                  hide-remove
                  @update:model-value="build = withFeat(build, index, $event)"
                />
              </template>
            </FormField>
            <IconButton
              icon="aktion-loeschen"
              :label="t('characters.wizard.removeFeat')"
              @click="build = withFeat(build, index, null)"
            />
          </div>
          <ChoiceField
            v-for="choice in featChoices(index)"
            :key="choice.id"
            :choice="choice"
            :campaign-id="campaignId ?? ''"
            :source-name="sourceName(choice)"
            :selected="answersOf(build, choice)"
            :disabled="choicesStale"
            @answer="answer(choice, $event)"
          />
        </div>
        <FormField
          v-if="build.feats.length < MAX_FEATS"
          :label="t('characters.wizard.addFeat')"
        >
          <template #default="{ id }">
            <ContentReferenceInput
              :id="id"
              :key="build.feats.length"
              :model-value="null"
              :campaign-id="campaignId ?? ''"
              :types="['FEAT']"
              icon="nav-talente"
              @update:model-value="build = withFeat(build, build.feats.length, $event)"
            />
          </template>
        </FormField>
      </section>

      <section
        v-else-if="current === 'abilities'"
        class="flex flex-col gap-4"
      >
        <SegmentedControl
          v-model="method"
          :options="methodOptions"
          :label="t('characters.wizard.abilityMethod')"
        />
        <p class="text-[0.875rem] text-ink-2">
          <!-- i18n-dynamic: characters.abilityMethodHints.* -->
          {{ t(`characters.abilityMethodHints.${method}` as never) }}
        </p>
        <div v-if="method === 'ROLLED'">
          <BaseButton
            icon="aktion-wuerfeln"
            @click="roll"
          >
            {{ pool.length ? t("characters.wizard.rollAgain") : t("characters.wizard.roll") }}
          </BaseButton>
          <p
            v-if="pool.length"
            class="meta mt-2"
          >
            {{ t("characters.wizard.rolled", { values: pool.join(", ") }) }}
          </p>
        </div>
        <div
          v-if="method !== 'ROLLED' || pool.length"
          class="grid gap-3 md:grid-cols-2"
        >
          <div
            v-for="ability in ABILITIES"
            :key="ability"
            class="card-sunk flex items-end justify-between gap-3 p-3"
          >
            <div
              v-if="method === 'FREE'"
              class="flex flex-col gap-1"
            >
              <span
                aria-hidden="true"
                class="text-[0.875rem] font-semibold"
              >{{ rules.ability(ability) }}</span>
              <NumberStepper
                :label="rules.ability(ability)"
                :model-value="build.abilities[ability]"
                :min="1"
                :max="30"
                @update:model-value="setScore(ability, $event)"
              />
            </div>
            <FormField
              v-else
              :label="rules.ability(ability)"
            >
              <template #default="{ id }">
                <SelectInput
                  :id="id"
                  :model-value="build.abilities[ability]"
                  :options="poolOptions"
                  @update:model-value="$event !== '' && setScore(ability, Number($event))"
                />
              </template>
            </FormField>
            <p
              v-if="finalScore(ability)"
              class="text-right"
            >
              <span class="block font-display text-[1.375rem]">{{ finalScore(ability)!.score }}</span>
              <span class="meta">
                {{ signed(modifierOf(finalScore(ability)!.score)) }}
                <template v-if="finalScore(ability)!.increase">
                  · {{ t("characters.wizard.increase", { value: signed(finalScore(ability)!.increase) }) }}
                </template>
              </span>
            </p>
          </div>
        </div>
      </section>

      <section
        v-else-if="current === 'choices'"
        class="flex flex-col gap-4"
      >
        <p class="text-[0.875rem] text-ink-2">
          {{ openCount ? t("characters.wizard.choicesOpen", openCount, { count: openCount }) : t("characters.wizard.choicesDone") }}
        </p>
        <WizardSavingThrows
          v-if="sheet"
          :sheet="sheet"
        />
        <ChoiceField
          v-for="choice in choices"
          :key="choice.id"
          :choice="choice"
          :campaign-id="campaignId ?? ''"
          :source-name="sourceName(choice)"
          :selected="answersOf(build, choice)"
          :allocation="choice.allocation ? allocationOf(build, choice) : undefined"
          :disabled="choicesStale"
          @answer="answer(choice, $event)"
          @allocate="distribute(choice, $event)"
        />
      </section>

      <section
        v-else-if="current === 'spells'"
        class="flex flex-col gap-8 @container"
      >
        <WizardSpells
          v-for="casting in castings"
          :key="casting.classKey"
          :campaign-id="campaignId ?? ''"
          :casting="casting"
          :build="build"
          @change="build = $event"
        />
      </section>

      <section
        v-else-if="current === 'equipment'"
        class="flex flex-col gap-4 @container"
      >
        <p class="text-ink-2">
          {{ t("characters.equipment.intro") }}
        </p>
        <WizardEquipment
          v-model="equipment"
          :campaign-id="campaignId ?? ''"
          :class-asset-id="startingClassId"
          :background-asset-id="backgroundId"
        />
      </section>

      <section
        v-else-if="current === 'details'"
        class="flex flex-col gap-4"
      >
        <FormField
          :label="t('characters.fields.name')"
          required
          :error="nameError"
        >
          <template #default="{ id, describedby, invalid }">
            <TextInput
              :id="id"
              v-model="name"
              :aria-describedby="describedby"
              aria-required="true"
              :invalid="invalid"
              maxlength="200"
            />
          </template>
        </FormField>
        <FormField :label="t('characters.fields.summary')">
          <template #default="{ id, describedby }">
            <TextInput
              :id="id"
              v-model="summary"
              :aria-describedby="describedby"
              maxlength="500"
            />
          </template>
        </FormField>
        <FormField
          v-if="gameMaster"
          :label="t('characters.fields.player')"
          :hint="t('characters.wizard.playerHint')"
        >
          <template #default="{ id, describedby }">
            <SelectInput
              :id="id"
              v-model="playerId"
              :options="playerOptions"
              :placeholder="t('characters.noPlayer')"
              :aria-describedby="describedby"
            />
          </template>
        </FormField>
      </section>
    </template>
    <template #footer-extra>
      <BaseButton
        v-if="nextSection"
        variant="ghost"
        icon-right="ui-chevron-right"
        @click="section = nextSection.id"
      >
        {{ t("characters.wizard.next", { step: nextSection.label }) }}
      </BaseButton>
      <Badge
        v-else-if="openCount"
        tone="warn"
      >
        {{ t("characters.wizard.choicesOpen", openCount, { count: openCount }) }}
      </Badge>
    </template>
  </EditorDrawer>
</template>
