<script setup lang="ts">
/**
 * Creating a character (`…/charaktere/neu`), led step by step: one step at a time with "back" and
 * "next", the character growing beside it, a summary before it is created. "Next" names what is
 * missing and goes there; what isn't required may be chosen later and stays open on the sheet. The
 * step is in the address (`?schritt=`), so the browser's back works too. Everything entered is kept
 * as a draft in this browser (`characterDraft.ts`) and offered when the wizard opens again; a reload
 * goes on at once. A stored character changes in `CharacterBuildEditor`.
 */
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import CloseButton from "@/components/base/CloseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import NumberStepper from "@/components/base/NumberStepper.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useMe } from "@/core/auth/session";
import { campaignHomePath, useCampaignEdition, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useReferences } from "@/core/content/references";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n, useGlossary } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { flowFor } from "@/core/motion/effects";
import { useCan } from "@/core/permissions/useCan";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES } from "@/core/rules/vocabulary";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useShellStore } from "@/core/ui/shell";
import { useToast } from "@/core/ui/toast";
import { membersQuery } from "@/modules/campaign-memberships/queries";
import { settingsQuery } from "@/modules/campaign-settings/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import { templateKey } from "@/modules/guides/templates/catalog";
import { readTemplate, TemplateReadError } from "@/modules/guides/templates/readTemplate";

import { createCharacter } from "../api";
import { blankBuild, MAX_LEVEL, newClass, scoresFromPool, STANDARD_ARRAY, totalLevel, withBackground, withClass, withoutClass, withSpecies } from "../build";
import { carriedBody, type CarriedSheet, stillLostSpells, stillOpen } from "../carriedSheet";
import { type BuildState, isOpen, useCharacterBuild } from "../characterBuild";
import { type CharacterDraft, dropDraft, readDraft, writeDraft } from "../characterDraft";
import { writtenCharacter } from "../characterTemplate";
import { characterFromTemplate } from "../characterTemplateImport";
import { useChoiceText } from "../choiceText";
import BuildAbilities from "../components/BuildAbilities.vue";
import BuildChoices from "../components/BuildChoices.vue";
import BuildClasses from "../components/BuildClasses.vue";
import BuildFeats from "../components/BuildFeats.vue";
import RandomCharacterDialog from "../components/wizard/RandomCharacterDialog.vue";
import OptionPicker from "../components/wizard/OptionPicker.vue";
import WizardCarried from "../components/wizard/WizardCarried.vue";
import WizardCharacter from "../components/wizard/WizardCharacter.vue";
import WizardProgress from "../components/wizard/WizardProgress.vue";
import WizardSummary from "../components/wizard/WizardSummary.vue";
import WizardEquipment from "../components/WizardEquipment.vue";
import WizardSavingThrows from "../components/WizardSavingThrows.vue";
import WizardSpells from "../components/WizardSpells.vue";
import { startingBackgroundQuery, startingClassQuery } from "../queries";
import { generateCharacter, type RandomWishes } from "../random/generator";
import { listRouteName, sheetRoute } from "../routes";
import { backgroundEquipment, classEquipment, type StartingChoice, startingEquipmentBody } from "../startingEquipment";
import { useBuildOptions } from "../wizardOptions";
import { choiceAnchor, FEATS_FROM_LEVEL, isWizardStep, type Missing, stepOfChoice, stepStates, WIZARD_STEPS, type WizardStep } from "../wizardSteps";

const { t } = useAppI18n();
const { term: glossary } = useGlossary();
const { list, relative } = useFormat();
const rules = useRuleLabels();
const errorText = useErrorText();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const me = useMe();
const { role } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();
const edition = useCampaignEdition();

const area = computed(() => (route.meta.area === "player" ? "player" : "campaign"));
const campaignOrNull = () => campaignId.value ?? null;
const closeTo = computed(() => ({
  name: listRouteName(area.value),
  params: { campaign: segment.value ?? "" },
  query: { ...route.query, schritt: undefined },
}));
const readOnly = computed(() => !!campaign.value?.readOnly);

const blankState = (): BuildState => ({
  build: { ...blankBuild(), abilities: scoresFromPool(STANDARD_ARRAY) },
  method: "STANDARD_ARRAY",
  pool: [...STANDARD_ARRAY],
});
const noEquipment = (): StartingChoice => ({ class: null, background: null });
const builder = useCharacterBuild(campaignOrNull, () => null, blankState());
const equipment = ref<StartingChoice>(noEquipment());
const name = ref("");
const summary = ref("");
const playerId = ref("");
/** What the PDF sheet the character was begun from brings beside the build. */
const carried = ref<CarriedSheet | null>(null);
const visited = ref<WizardStep[]>(["species"]);

const speciesId = computed({
  get: () => builder.build.species?.speciesAssetId ?? null,
  set: (value) => builder.change(withSpecies(builder.build, value)),
});
const startingClassId = computed({
  get: () => builder.build.classes[0]?.classAssetId ?? null,
  set: (value) => {
    const { build } = builder;
    if (!value) return builder.change(withoutClass(build, 0));
    equipment.value = { ...equipment.value, class: value === build.classes[0]?.classAssetId ? equipment.value.class : null };
    const others = build.classes.filter((row, index) => index === 0 || row.classAssetId !== value);
    if (!build.classes.length) builder.change({ ...build, classes: [newClass(build, value)] });
    else builder.change(withClass({ ...build, classes: others }, 0, { classAssetId: value }));
  },
});
const backgroundId = computed({
  get: () => builder.build.background?.backgroundAssetId ?? null,
  set: (value) => {
    if (value !== builder.build.background?.backgroundAssetId) equipment.value = { ...equipment.value, background: null };
    builder.change(withBackground(builder.build, value));
  },
});
const startingLevel = computed(() => builder.build.classes[0]?.level ?? 1);
const levelMax = computed(() => MAX_LEVEL - totalLevel(builder.build) + startingLevel.value);

const offered = {
  species: useBuildOptions("species", campaignOrNull),
  classes: useBuildOptions("classes", campaignOrNull),
  background: useBuildOptions("background", campaignOrNull),
};
const choicesOf = (step: WizardStep) => builder.choices.filter((choice) => stepOfChoice(choice) === step);
/** What a source brings by itself, as the server computed it. */
const featuresOf = (assetId: string | null) => [
  ...new Set(
    (builder.computed?.features ?? [])
      .filter((feature) => feature.sourceAssetId === assetId && feature.status === "APPLIED")
      .map((feature) => feature.featureAssetId),
  ),
];

const startingClass = useQuery(
  computed(() => ({ ...startingClassQuery(campaignId.value ?? "", startingClassId.value ?? ""), enabled: !!campaignId.value && !!startingClassId.value })),
);
const startingBackground = useQuery(
  computed(() => ({ ...startingBackgroundQuery(campaignId.value ?? "", backgroundId.value ?? ""), enabled: !!campaignId.value && !!backgroundId.value })),
);
const equipmentParts = computed(() => ({
  class: startingClassId.value ? classEquipment(startingClass.data.value?.startingEquipment ?? [], equipment.value.class) : ("none" as const),
  background: backgroundId.value ? backgroundEquipment(startingBackground.data.value?.equipmentOptions ?? [], equipment.value.background) : ("none" as const),
}));

// The steps --------------------------------------------------------------------------------------
const speciesTerm = computed(() => glossary("species", edition.value));
const steps = computed(() =>
  [
    { id: "species" as const, label: speciesTerm.value },
    { id: "classes" as const, label: t("characters.guide.class") },
    { id: "background" as const, label: t("characters.wizard.background") },
    { id: "abilities" as const, label: t("characters.wizard.abilities") },
    { id: "feats" as const, label: t("characters.wizard.feats") },
    { id: "spells" as const, label: t("characters.wizard.spells") },
    { id: "equipment" as const, label: t("characters.wizard.equipment") },
    { id: "details" as const, label: t("characters.fields.name") },
    { id: "summary" as const, label: t("characters.guide.summary") },
  ].filter(
    ({ id }) =>
      (id !== "feats" || totalLevel(builder.build) >= FEATS_FROM_LEVEL || builder.build.feats.length > 0) &&
      (id !== "spells" || builder.castings.length > 0),
  ),
);

const choiceText = useChoiceText(campaignOrNull, () => []);
const anchorOf = (step: WizardStep) => `wizard-${step}`;
const missing = computed<Record<WizardStep, Missing[]>>(() => {
  const required = (step: WizardStep, label: string): Missing => ({ anchor: anchorOf(step), label, required: true });
  const later = (step: WizardStep, label: string): Missing => ({ anchor: anchorOf(step), label, required: false });
  const open = (step: WizardStep) =>
    choicesOf(step)
      .filter((choice) => isOpen(builder.build, choice))
      .map((choice): Missing => ({ anchor: choiceAnchor(choice), label: choiceText.title(choice), required: false }));
  const spells = builder.castings.flatMap((casting) => {
    const row = builder.build.classes.find((entry) => entry.key === casting.classKey);
    return [
      ...((row?.cantrips?.length ?? 0) < (casting.cantripsKnown ?? 0) ? [later("spells", t("characters.guide.cantrips"))] : []),
      ...(casting.preparationMode === "KNOWN" && (row?.spells?.length ?? 0) < (casting.spellsKnown ?? 0) ? [later("spells", t("characters.wizard.spells"))] : []),
    ];
  });
  const parts = Object.values(equipmentParts.value);
  return {
    species: speciesId.value ? open("species") : [required("species", speciesTerm.value)],
    classes: startingClassId.value ? open("classes") : [required("classes", t("characters.guide.class"))],
    background: backgroundId.value ? open("background") : [later("background", t("characters.wizard.background"))],
    abilities: builder.needsRoll ? [required("abilities", t("characters.guide.roll"))] : [],
    feats: open("feats"),
    spells,
    equipment: parts.includes("incomplete")
      ? [required("equipment", t("characters.guide.equipmentIncomplete"))]
      : parts.includes("nothing") && !carried.value?.items.length
        ? [later("equipment", t("characters.wizard.equipment"))]
        : [],
    details: name.value.trim() ? [] : [required("details", t("characters.fields.name"))],
    summary: [],
  };
});

const wanted = computed<WizardStep>(() => (isWizardStep(route.query.schritt) ? route.query.schritt : "species"));
const step = computed<WizardStep>(() => (steps.value.some((entry) => entry.id === wanted.value) ? wanted.value : "species"));
const shownSteps = computed(() => stepStates(steps.value, step.value, visited.value, missing.value));
const index = computed(() => steps.value.findIndex((entry) => entry.id === step.value));
const lacking = computed(() => missing.value[step.value]);
const mustChoose = computed(() => lacking.value.some((entry) => entry.required));

/** On phones the wizard takes the room of the campaign's bars, like an open editor. */
const shell = useShellStore();
onMounted(shell.editorOpened);
onBeforeUnmount(shell.editorClosed);

const body = ref<HTMLElement>();
const heading = ref<HTMLElement>();
/** "Next" was pressed with something missing: the foot names it. */
const asked = ref(false);
const checking = ref(false);
const failure = ref("");

async function go(target: WizardStep, replace = false): Promise<void> {
  if (!visited.value.includes(target)) visited.value = [...visited.value, target];
  await router[replace ? "replace" : "push"]({ query: { ...route.query, schritt: target } });
}
const goBack = () => index.value > 0 && go(steps.value[index.value - 1]!.id);
const goOn = () => go(steps.value[index.value + 1]!.id);

async function showMissing(entry: Missing | undefined): Promise<void> {
  await nextTick();
  const element = entry && document.getElementById(entry.anchor);
  if (!element) return;
  element.scrollIntoView({ block: "center" });
  element.querySelector<HTMLElement>("input, button, [tabindex]")?.focus({ preventScroll: true });
}

/** Judges the build as it is now, not the preview shown a moment ago. */
async function upToDate(): Promise<boolean> {
  failure.value = "";
  checking.value = true;
  try {
    await builder.settle();
    return true;
  } catch (error) {
    failure.value = errorText(error);
    return false;
  } finally {
    checking.value = false;
  }
}
async function next(): Promise<void> {
  if (checking.value || !(await upToDate())) return;
  if (!lacking.value.length) return void (await goOn());
  asked.value = true;
  await showMissing(lacking.value[0]);
}

watch(step, async (current, before) => {
  asked.value = false;
  failure.value = "";
  await nextTick();
  body.value?.closest("main")?.scrollTo({ top: 0 });
  heading.value?.focus({ preventScroll: true });
  const at = (id: WizardStep) => steps.value.findIndex((entry) => entry.id === id);
  if (body.value) flowFor("section")?.section(body.value, at(current) > at(before) ? 1 : -1);
});

// The draft --------------------------------------------------------------------------------------
const draft = ref<CharacterDraft | null>(null);
/** A draft was found: the wizard asks whether to go on with it. */
const resuming = ref(false);
const ready = ref(false);
const kept = ref(true);
const created = ref(false);
const begun = computed(
  () => !!speciesId.value || !!startingClassId.value || !!backgroundId.value || !!name.value.trim() || !!summary.value.trim() || visited.value.length > 1 || !!carried.value,
);

function load(state: Omit<CharacterDraft, "savedAt" | "step">): void {
  builder.load(state);
  equipment.value = state.equipment;
  name.value = state.name;
  summary.value = state.summary;
  playerId.value = state.playerId;
  visited.value = state.visited;
  carried.value = state.carried ?? null;
}
watch(
  [() => me.data.value?.id, campaignId],
  async ([account, id]) => {
    if (!account || !id || ready.value) return;
    draft.value = readDraft(account, id);
    if (draft.value) load(draft.value);
    if (draft.value && !route.query.schritt) resuming.value = true;
    else if (!visited.value.includes(wanted.value)) await go("species", true);
    ready.value = true;
  },
  { immediate: true },
);
watch(
  () => ({ build: builder.build, method: builder.method, pool: builder.pool, equipment: equipment.value, name: name.value, summary: summary.value, playerId: playerId.value, visited: visited.value, carried: carried.value, step: wanted.value }),
  (state) => {
    const account = me.data.value?.id;
    if (!ready.value || resuming.value || created.value || !account || !campaignId.value || !begun.value) return;
    kept.value = writeDraft(account, campaignId.value, { ...state, savedAt: new Date().toISOString() });
  },
  { deep: true },
);
const guard = useLeaveGuard(() => !kept.value && begun.value && !created.value, { keepsInput: (to, from) => to.name === from.name });

async function resume(): Promise<void> {
  resuming.value = false;
  await go(draft.value?.step ?? "species", true);
}
const restarting = ref(false);
async function startAnew(): Promise<void> {
  restarting.value = false;
  if (me.data.value && campaignId.value) dropDraft(me.data.value.id, campaignId.value);
  load({ ...blankState(), equipment: noEquipment(), name: "", summary: "", playerId: "", visited: ["species"] });
  resuming.value = false;
  rolled.value = null;
  await go("species", true);
}

// At random --------------------------------------------------------------------------------------
const canRoll = computed(() => offered.species.options.value.length > 0 && offered.classes.options.value.length > 0);
const randomOpen = ref(false);
const rolling = ref(false);
const rollFailure = ref("");
/** The last roll and what it gave, to tell whether something was changed since. */
const rolled = ref<{ wishes: RandomWishes; state: string } | null>(null);
const stateNow = () => JSON.stringify([builder.build, builder.method, equipment.value, name.value, summary.value]);

function openRandom(): void {
  rollFailure.value = "";
  randomOpen.value = true;
}
async function roll(wishes: RandomWishes): Promise<void> {
  if (rolling.value || !campaignId.value) return;
  rolling.value = true;
  rollFailure.value = "";
  try {
    const result = await generateCharacter(queryClient, campaignId.value, wishes);
    if (!result) {
      rollFailure.value = t("characters.random.nothing");
      return;
    }
    load({ ...result, summary: "", playerId: playerId.value, visited: [...WIZARD_STEPS] });
    await builder.settle();
    rolled.value = { wishes, state: stateNow() };
    randomOpen.value = false;
    await go("summary");
  } catch (error) {
    rollFailure.value = errorText(error);
    randomOpen.value = true;
  } finally {
    rolling.value = false;
  }
}
/** Rolls with the same wishes; what was changed by hand since goes only after asking. */
function rollAgain(): void {
  if (rolled.value && rolled.value.state === stateNow()) void roll(rolled.value.wishes);
  else openRandom();
}

// From a PDF sheet -------------------------------------------------------------------------------
const sheetFile = ref<HTMLInputElement | null>(null);
const reading = ref(false);

function onSheetChosen(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void takeOverSheet(file);
}
/** Fills the wizard with a filled character sheet and shows the summary; nothing is saved yet. */
async function takeOverSheet(file: File): Promise<void> {
  const id = campaignId.value;
  if (!id || reading.value) return;
  reading.value = true;
  try {
    const written = writtenCharacter((await readTemplate(file, "characterSheet")).values);
    const rights = gameMaster.value ? null : (await queryClient.ensureQueryData(settingsQuery(id))).playerRights;
    const { state, carried: rest } = await characterFromTemplate(queryClient, id, written, {
      languageName: rules.language,
      skillName: rules.skill,
      currencyName: rules.currency,
      atHand: t("characters.template.atHand"),
      mayCarryItems: rights?.manageInventory ?? true,
      mayChangeState: rights?.changeHitPoints ?? true,
    });
    load({ ...state, equipment: noEquipment(), name: written.name, summary: "", playerId: playerId.value, visited: [...WIZARD_STEPS], carried: rest });
    rolled.value = null;
    await builder.settle();
    await go("summary");
  } catch (error) {
    toast.show(sheetProblem(error), { tone: "danger" });
  } finally {
    reading.value = false;
  }
}
function sheetProblem(error: unknown): string {
  // i18n-dynamic: characters.template.errors.*
  if (error instanceof TemplateReadError) return t(`characters.template.errors.${error.problem}`, { template: error.template ? t(templateKey(error.template, "name")) : "" });
  return t(errorMessageKey(error));
}
const openInSheet = computed(() => (carried.value ? stillOpen(carried.value, builder.build) : []));
const lostInSheet = computed(() => (carried.value ? [...carried.value.lostItems, ...stillLostSpells(carried.value, builder.computed?.spells ?? [])] : []));
/** Increases still to choose come on top of the scores, which already are the sheet's. */
const increasesOpen = computed(() => builder.open.some((choice) => choice.kind === "ABILITY_INCREASE" || choice.choiceType === "ABILITY"));
/** The sheet's hit point maximum, where the app computes another one. */
const overrides = computed(() => {
  const { maxHitPoints, ...others } = builder.build.overrides;
  return maxHitPoints === undefined || maxHitPoints === builder.sheet?.hitPoints.max.computed ? others : { ...others, maxHitPoints };
});

// Who it is, in words ----------------------------------------------------------------------------
const named = useReferences(campaignOrNull, () =>
  [speciesId.value, backgroundId.value, ...builder.build.classes.map((row) => row.classAssetId), ...builder.build.feats.map((row) => row.featAssetId)].filter(
    (id): id is string => !!id,
  ),
);
const nameOf = (id: string | null) => {
  const state = id ? named.get(id) : undefined;
  return state?.available ? state.name : id ? "…" : "";
};
const classText = computed(() => builder.build.classes.map((row) => `${nameOf(row.classAssetId)} ${row.level}`).join(" / "));
const identity = computed(() => [nameOf(speciesId.value), classText.value, nameOf(backgroundId.value)].filter(Boolean).join(" · "));

const gameMaster = computed(() => role.value !== "PLAYER");
const members = useCampaignQuery(campaignId, (id) => membersQuery(id), () => gameMaster.value);
const playerOptions = computed(() =>
  (members.data.value?.data ?? []).filter((member) => member.role === "PLAYER").map((member) => ({ value: member.userId, label: member.displayName })),
);

const summaryRows = computed(() => {
  const none = t("characters.guide.notChosen");
  const spellCount = builder.build.classes.reduce((sum, row) => sum + (row.cantrips?.length ?? 0) + (row.spells?.length ?? 0), 0);
  const parts = Object.values(equipmentParts.value);
  const value: Record<WizardStep, string> = {
    species: nameOf(speciesId.value) || none,
    classes: classText.value || none,
    background: nameOf(backgroundId.value) || none,
    abilities: builder.sheet ? builder.sheet.abilities.map((row) => `${rules.ability(row.ability)} ${row.score}`).join(" · ") : ABILITIES.map((ability) => `${rules.ability(ability)} ${builder.build.abilities[ability]}`).join(" · "),
    feats: list(builder.build.feats.map((row) => nameOf(row.featAssetId))) || t("characters.guide.noFeats"),
    spells: t("characters.guide.spellCount", spellCount, { count: spellCount }),
    equipment:
      [
        parts.includes("complete") ? t("characters.guide.equipmentTaken") : "",
        carried.value?.items.length ? t("characters.template.items", carried.value.items.length, { count: carried.value.items.length }) : "",
      ]
        .filter(Boolean)
        .join(" · ") || t("characters.equipment.nothing"),
    details: name.value.trim() || none,
    summary: "",
  };
  return steps.value.filter((entry) => entry.id !== "summary").map((entry) => ({ ...entry, value: value[entry.id], missing: missing.value[entry.id] }));
});
const openAtEnd = computed(() => summaryRows.value.flatMap((row) => row.missing).length);

const busy = ref(false);
async function create(): Promise<void> {
  const id = campaignId.value;
  if (!id || busy.value) return;
  failure.value = "";
  const blocked = summaryRows.value.find((row) => row.missing.some((entry) => entry.required));
  if (blocked) {
    await go(blocked.id);
    return;
  }
  busy.value = true;
  try {
    const startingEquipment = startingEquipmentBody(equipment.value);
    const build = await builder.savedParts();
    const done = await createCharacter(id, {
      ...build,
      ...(carried.value
        ? { overrides: overrides.value, ...carriedBody(carried.value, builder.build, builder.castings, lostInSheet.value, t("characters.template.lostHeading")) }
        : {}),
      name: name.value.trim(),
      ...(summary.value.trim() ? { summary: summary.value.trim() } : {}),
      ...(gameMaster.value && playerId.value ? { playerId: playerId.value } : {}),
      ...(startingEquipment ? { startingEquipment } : {}),
    });
    created.value = true;
    if (me.data.value) dropDraft(me.data.value.id, id);
    toast.show(t("characters.toast.created", { name: done.name }));
    await queryClient.invalidateQueries({ queryKey: campaignKey(id, "characters") });
    await router.replace(sheetRoute(area.value, segment.value ?? "", done.id));
  } catch (error) {
    failure.value = errorText(error);
  } finally {
    busy.value = false;
  }
}

const leaveLabel = computed(() => t(begun.value ? "characters.guide.pause" : "common.actions.cancel"));
const cardOpen = ref(false);
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t(area.value === "player" ? "characters.nav.group" : "characters.nav.characters"), to: closeTo.value },
  { label: t("characters.wizard.titleNew") },
]);
/** "Zauber" and "Talente" exist only once the build is computed; a reload at one of them waits. */
const waiting = computed(() => !ready.value || (step.value !== wanted.value && builder.loading));
</script>

<template>
  <div class="@container mx-auto max-w-[60rem]">
    <PageHeader
      :title="t('characters.wizard.titleNew')"
      icon="nav-charaktere"
      :breadcrumb="breadcrumb"
    >
      <template
        v-if="!resuming"
        #actions
      >
        <BaseButton
          v-if="!begun && !readOnly"
          variant="ghost"
          icon="ui-scroll"
          :loading="reading"
          :disabled="busy"
          data-track="characters.template.open"
          @click="sheetFile?.click()"
        >
          {{ t("characters.template.button") }}
        </BaseButton>
        <BaseButton
          v-if="canRoll && !begun"
          variant="ghost"
          icon="aktion-wuerfeln"
          :disabled="busy"
          @click="openRandom"
        >
          {{ t("characters.random.button") }}
        </BaseButton>
        <BaseButton
          v-if="begun"
          variant="ghost"
          icon="ui-refresh"
          :disabled="busy"
          @click="restarting = true"
        >
          {{ t("characters.guide.restart") }}
        </BaseButton>
        <BaseButton :to="closeTo">
          {{ leaveLabel }}
        </BaseButton>
      </template>
      <template
        v-if="!resuming"
        #mobile-actions
      >
        <IconButton
          v-if="canRoll && !begun"
          icon="aktion-wuerfeln"
          :label="t('characters.random.button')"
          :disabled="busy"
          @click="openRandom"
        />
        <IconButton
          v-if="begun"
          icon="ui-refresh"
          :label="t('characters.guide.restart')"
          :disabled="busy"
          @click="restarting = true"
        />
        <CloseButton
          :label="leaveLabel"
          @click="router.push(closeTo)"
        />
      </template>
    </PageHeader>
    <input
      ref="sheetFile"
      type="file"
      accept=".pdf,application/pdf"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      @change="onSheetChosen"
    >

    <CampaignReadOnlyNote v-if="readOnly" />
    <SkeletonSwitch
      v-else
      :loading="waiting"
    >
      <template #skeleton>
        <FormSkeleton />
      </template>

      <SectionCard
        v-if="resuming && draft"
        :title="t('characters.guide.resumeTitle')"
        class="max-w-2xl"
      >
        <p class="font-semibold">
          {{ [name.trim(), identity].filter(Boolean).join(" – ") || t("characters.guide.nothingYet") }}
        </p>
        <p class="meta mt-1">
          {{ t("characters.guide.resumeHint", { when: relative(draft.savedAt) }) }}
        </p>
        <div class="mt-4 flex flex-wrap gap-3">
          <BaseButton
            variant="primary"
            icon-right="ui-chevron-right"
            @click="resume"
          >
            {{ t("characters.guide.resume") }}
          </BaseButton>
          <BaseButton @click="startAnew">
            {{ t("characters.guide.restart") }}
          </BaseButton>
        </div>
      </SectionCard>

      <div v-else>
        <WizardProgress
          :steps="shownSteps"
          class="mb-5"
          @go="go"
        />
        <div class="grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_16rem]">
          <div class="min-w-0">
            <div
              ref="body"
              class="@container flex min-w-0 flex-col gap-4"
            >
              <header :id="anchorOf(step)">
                <h2
                  ref="heading"
                  tabindex="-1"
                  class="font-heading text-[1.5rem] leading-tight font-bold text-heading outline-none"
                >
                  <!-- i18n-dynamic: characters.guide.titles.* -->
                  {{ t(`characters.guide.titles.${step}` as never) }}
                </h2>
                <p class="mt-1 text-ink-2">
                  <!-- i18n-dynamic: characters.guide.hints.* -->
                  {{ t(`characters.guide.hints.${step}` as never) }}
                </p>
              </header>
              <BaseButton
                v-if="!begun"
                class="self-start md:hidden"
                icon="ui-scroll"
                :loading="reading"
                :disabled="busy"
                data-track="characters.template.open"
                @click="sheetFile?.click()"
              >
                {{ t("characters.template.button") }}
              </BaseButton>
              <InfoNote
                v-if="builder.error"
                tone="danger"
              >
                {{ errorText(builder.error) }}
              </InfoNote>

              <OptionPicker
                v-if="step === 'species'"
                key="species"
                v-model="speciesId"
                :campaign-id="campaignId ?? ''"
                :label="speciesTerm"
                icon="nav-spezies"
                :offered="offered.species"
                :features="featuresOf(speciesId)"
              >
                <BuildChoices
                  :builder="builder"
                  :campaign-id="campaignId ?? ''"
                  :choices="choicesOf('species')"
                />
              </OptionPicker>
              <OptionPicker
                v-else-if="step === 'classes'"
                key="classes"
                v-model="startingClassId"
                :campaign-id="campaignId ?? ''"
                :label="t('characters.guide.class')"
                icon="nav-klassen"
                :offered="offered.classes"
                :features="featuresOf(startingClassId)"
              >
                <div class="card-sunk flex flex-wrap items-center justify-between gap-3 p-4">
                  <div class="min-w-0 flex-1 basis-60">
                    <p class="font-semibold">
                      {{ t("characters.sheet.level") }}
                    </p>
                    <p class="text-[0.875rem] text-ink-2">
                      {{ t("characters.guide.levelHint") }}
                    </p>
                  </div>
                  <NumberStepper
                    :label="t('characters.sheet.level')"
                    :model-value="startingLevel"
                    :min="1"
                    :max="levelMax"
                    @update:model-value="builder.change(withClass(builder.build, 0, { level: $event }))"
                  />
                </div>
                <BuildChoices
                  :builder="builder"
                  :campaign-id="campaignId ?? ''"
                  :choices="choicesOf('classes')"
                />
                <WizardSavingThrows
                  v-if="builder.sheet"
                  :sheet="builder.sheet"
                />
                <BuildClasses
                  :builder="builder"
                  :campaign-id="campaignId ?? ''"
                  further
                />
              </OptionPicker>
              <OptionPicker
                v-else-if="step === 'background'"
                key="background"
                v-model="backgroundId"
                :campaign-id="campaignId ?? ''"
                :label="t('characters.wizard.background')"
                icon="nav-hintergruende"
                :offered="offered.background"
                :features="featuresOf(backgroundId)"
              >
                <BuildChoices
                  :builder="builder"
                  :campaign-id="campaignId ?? ''"
                  :choices="choicesOf('background')"
                />
              </OptionPicker>
              <BuildAbilities
                v-else-if="step === 'abilities'"
                :builder="builder"
              />
              <BuildFeats
                v-else-if="step === 'feats'"
                :builder="builder"
                :campaign-id="campaignId ?? ''"
              />
              <template v-else-if="step === 'spells'">
                <WizardSpells
                  v-for="casting in builder.castings"
                  :key="casting.classKey"
                  :campaign-id="campaignId ?? ''"
                  :casting="casting"
                  :build="builder.build"
                  @change="builder.change($event)"
                />
              </template>
              <template v-else-if="step === 'equipment'">
                <InfoNote v-if="carried?.items.length">
                  {{ t("characters.template.equipmentHint", carried.items.length, { count: carried.items.length }) }}
                </InfoNote>
                <WizardEquipment
                  v-model="equipment"
                  :campaign-id="campaignId ?? ''"
                  :class-asset-id="startingClassId"
                  :background-asset-id="backgroundId"
                />
              </template>
              <div
                v-else-if="step === 'details'"
                class="flex max-w-2xl flex-col gap-4"
              >
                <FormField
                  :label="t('characters.fields.name')"
                  required
                  :error="asked && mustChoose ? t('characters.wizard.nameRequired') : ''"
                >
                  <template #default="{ id, describedby, invalid }">
                    <TextInput
                      :id="id"
                      v-model="name"
                      :aria-describedby="describedby"
                      aria-required="true"
                      :invalid="invalid"
                      maxlength="200"
                      @keydown.enter="next"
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
              </div>
              <template v-else>
                <div
                  v-if="rolled"
                  class="card-sunk flex flex-wrap items-center justify-between gap-3 p-3"
                >
                  <p class="min-w-0 flex-1 basis-60 text-[0.9375rem] text-ink-2">
                    {{ t("characters.random.rolled") }}
                  </p>
                  <BaseButton
                    icon="aktion-wuerfeln"
                    :loading="rolling"
                    :disabled="busy"
                    @click="rollAgain"
                  >
                    {{ t("characters.random.again") }}
                  </BaseButton>
                </div>
                <WizardCarried
                  v-if="carried"
                  :carried="carried"
                  :open="openInSheet"
                  :lost="lostInSheet"
                  :species-term="speciesTerm"
                  :increases-open="increasesOpen"
                  :max-hit-points="builder.sheet?.hitPoints.max.value ?? null"
                />
                <WizardSummary
                  :rows="summaryRows"
                  @go="go"
                />
                <InfoNote v-if="openAtEnd">
                  {{ t("characters.guide.openLater") }}
                </InfoNote>
              </template>
            </div>
            <footer class="sticky -bottom-1.5 z-20 bg-linear-to-t from-parchment from-70% to-transparent pt-5 pb-2.5 md:-bottom-1">
              <div class="card p-3 shadow-soft">
                <div
                  aria-live="polite"
                  class="empty:hidden"
                >
                  <InfoNote
                    v-if="failure"
                    tone="danger"
                    class="mb-3"
                  >
                    {{ failure }}
                  </InfoNote>
                  <div
                    v-else-if="asked && lacking.length"
                    class="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-card border border-warn bg-warn-soft px-3 py-2"
                  >
                    <p class="min-w-0 flex-1 basis-60">
                      <span class="mr-1.5 font-semibold">{{ t("characters.guide.missing") }}</span>
                      <template
                        v-for="(entry, at) in lacking"
                        :key="entry.anchor + entry.label"
                      >
                        <span
                          v-if="at"
                          aria-hidden="true"
                        > · </span><button
                          type="button"
                          class="underline underline-offset-4 hover:text-brand"
                          @click="showMissing(entry)"
                        >
                          {{ entry.label }}
                        </button>
                      </template>
                    </p>
                    <BaseButton
                      v-if="!mustChoose"
                      @click="goOn"
                    >
                      {{ step === "equipment" ? t("characters.guide.withoutEquipment") : t("characters.guide.later") }}
                    </BaseButton>
                  </div>
                </div>
                <button
                  type="button"
                  class="mb-2 flex w-full items-center gap-2 text-left text-[0.875rem] @4xl:hidden"
                  :aria-expanded="cardOpen"
                  aria-controls="wizard-character"
                  @click="cardOpen = !cardOpen"
                >
                  <span class="shrink-0 font-semibold">{{ t("characters.guide.yours") }}</span>
                  <span class="min-w-0 flex-1 truncate text-ink-2">{{ identity }}</span>
                  <Icon
                    :name="cardOpen ? 'ui-chevron-down' : 'ui-chevron-up'"
                    :size="16"
                  />
                </button>
                <div
                  v-if="cardOpen"
                  id="wizard-character"
                  class="card mb-3 max-h-[50dvh] overflow-y-auto p-4 @4xl:hidden"
                >
                  <WizardCharacter
                    :builder="builder"
                    :name="name"
                    :identity="identity"
                  />
                </div>
                <div class="flex items-center gap-3">
                  <p class="hidden min-w-0 flex-1 truncate pl-1 text-[0.9375rem] text-ink-2 @4xl:block">
                    {{ t("characters.guide.stepOf", { step: index + 1, total: steps.length }) }}
                  </p>
                  <BaseButton
                    v-if="index > 0"
                    icon="ui-chevron-left"
                    :disabled="busy"
                    @click="goBack"
                  >
                    {{ t("common.actions.back") }}
                  </BaseButton>
                  <BaseButton
                    v-if="step === 'summary'"
                    class="@max-4xl:ml-auto"
                    variant="primary"
                    icon="ui-check"
                    :loading="busy"
                    @click="create"
                  >
                    {{ t("characters.wizard.create") }}
                  </BaseButton>
                  <BaseButton
                    v-else
                    class="@max-4xl:ml-auto"
                    variant="primary"
                    icon-right="ui-chevron-right"
                    :loading="checking"
                    @click="next"
                  >
                    {{ t("characters.guide.next") }}
                  </BaseButton>
                </div>
              </div>
            </footer>
          </div>

          <aside class="card sticky top-2 hidden p-4 @4xl:block">
            <h2 class="sr-only">
              {{ t("characters.guide.yours") }}
            </h2>
            <WizardCharacter
              :builder="builder"
              :name="name"
              :identity="identity"
            />
          </aside>
        </div>
      </div>
    </SkeletonSwitch>

    <ModalDialog
      v-model="restarting"
      :title="t('characters.guide.restartTitle')"
      width="480px"
    >
      <p>{{ t("characters.guide.restartText") }}</p>
      <template #footer>
        <BaseButton @click="restarting = false">
          {{ t("common.actions.cancel") }}
        </BaseButton>
        <BaseButton
          variant="danger"
          @click="startAnew"
        >
          {{ t("characters.guide.restart") }}
        </BaseButton>
      </template>
    </ModalDialog>
    <RandomCharacterDialog
      v-model="randomOpen"
      :species="offered.species.options.value"
      :classes="offered.classes.options.value"
      :species-term="speciesTerm"
      :replaces="begun"
      :busy="rolling"
      :failure="rollFailure"
      @roll="roll"
    />
    <UnsavedChangesDialog :guard="guard" />
  </div>
</template>
