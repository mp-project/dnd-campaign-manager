import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, nextTick, onScopeDispose, reactive, ref, watch } from "vue";

import { useReferences } from "@/core/content/references";
import { ABILITIES, type Ability } from "@/core/rules/vocabulary";

import type { CharacterChoice } from "./api";
import {
  type AbilityMethod,
  allocate,
  allocationOf,
  answerChoice,
  answersOf,
  assignScore,
  type Build,
  buildShape,
  pruneAnswers,
  rollAbility,
  scoresFromPool,
  STANDARD_ARRAY,
} from "./build";
import { characterPreviewQuery } from "./queries";

/** A build as it is edited: the parts, how its scores came about and the values they were dealt from. */
export type BuildState = { build: Build; method: AbilityMethod; pool: number[] };

/** Typing a level or ticking boxes asks the server once, this long after the last change. */
const SETTLE_MS = 250;

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The values a method deals from, given the scores already stored. */
export const poolOf = (method: AbilityMethod, scores: Build["abilities"]): number[] =>
  method === "ROLLED" ? ABILITIES.map((ability) => scores[ability]) : method === "STANDARD_ARRAY" ? [...STANDARD_ARRAY] : [];

/** Whether a choice of the build still misses answers. */
export function isOpen(build: Build, choice: CharacterChoice): boolean {
  return choice.allocation
    ? Object.values(allocationOf(build, choice)).reduce((sum, value) => sum + (value ?? 0), 0) < choice.allocation.total
    : answersOf(build, choice).length < choice.minimum;
}

/**
 * Edits the build of a character, for the wizard of a new one and the editor of a stored one. The
 * server computes it after each change (`POST …/characters/preview`) and describes every choice, so
 * no rule lives here.
 */
export function useCharacterBuild(campaignId: () => string | null, characterId: () => string | null, start: BuildState) {
  const queryClient = useQueryClient();
  const build = ref<Build>(copy(start.build));
  const method = ref<AbilityMethod>(start.method);
  const pool = ref<number[]>([...start.pool]);

  const settled = ref<Build>(copy(build.value));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const settleNow = () => {
    clearTimeout(timer);
    settled.value = copy(build.value);
  };
  watch(
    build,
    () => {
      clearTimeout(timer);
      timer = setTimeout(settleNow, SETTLE_MS);
    },
    { deep: true },
  );
  onScopeDispose(() => clearTimeout(timer));

  const preview = useQuery(
    computed(() => ({ ...characterPreviewQuery(campaignId() ?? "", settled.value, characterId()), enabled: !!campaignId() })),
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
  const stale = computed(() => preview.isPlaceholderData.value && previewShape.value !== buildShape(build.value));
  const open = computed(() => choices.value.filter((choice) => isOpen(build.value, choice)));
  const sources = useReferences(campaignId, () => choices.value.map((choice) => choice.sourceAssetId));

  function change(next: Build): void {
    build.value = next;
  }

  /** Replaces everything at once; the scores stay as given, whatever the method. */
  function load(state: BuildState): void {
    build.value = copy(state.build);
    method.value = state.method;
    pool.value = [...state.pool];
  }

  function setMethod(value: AbilityMethod): void {
    if (value === method.value) return;
    method.value = value;
    if (value === "STANDARD_ARRAY") {
      pool.value = [...STANDARD_ARRAY];
      change({ ...build.value, abilities: scoresFromPool(STANDARD_ARRAY) });
    } else if (value === "ROLLED") pool.value = [];
  }

  function roll(): void {
    pool.value = ABILITIES.map(() => rollAbility()).sort((left, right) => right - left);
    change({ ...build.value, abilities: scoresFromPool(pool.value) });
  }

  function setScore(ability: Ability, value: number): void {
    change({
      ...build.value,
      abilities:
        method.value === "FREE" ? { ...build.value.abilities, [ability]: value } : assignScore(build.value.abilities, pool.value, ability, value),
    });
  }

  /** Asks the server about the build as it is this moment; rejects when it refuses. */
  async function settle() {
    settleNow();
    const data = await queryClient.fetchQuery(characterPreviewQuery(campaignId() ?? "", settled.value, characterId()));
    await nextTick();
    return data;
  }

  /**
   * The build as it is saved: answers no choice asks any more (a lower level, another subclass) are
   * left out, judged on this very build.
   */
  async function savedParts() {
    const edited = copy(build.value);
    const { abilities, species, background, classes, feats } = pruneAnswers(edited, (await settle()).choices);
    return { abilityMethod: method.value, abilities, species, background, classes, feats };
  }

  return reactive({
    build,
    method,
    pool,
    choices,
    /** The choices shown belong to a build of another shape (a class or source changed): they wait for the next preview. */
    stale,
    open,
    sheet: computed(() => preview.data.value?.computed.sheet ?? null),
    computed: computed(() => preview.data.value?.computed ?? null),
    /** Casting classes of the build as the server computed it. */
    castings: computed(() => preview.data.value?.computed.spellcasting ?? []),
    loading: computed(() => preview.isPending.value),
    fetching: computed(() => preview.isFetching.value),
    error: computed(() => preview.error.value),
    /** Rolled scores need a roll; the scores of another method don't count as rolled. */
    needsRoll: computed(() => method.value === "ROLLED" && pool.value.length === 0),
    sourceName: (choice: CharacterChoice) => {
      const state = sources.get(choice.sourceAssetId);
      return state?.available ? state.name : null;
    },
    change,
    load,
    setMethod,
    roll,
    setScore,
    answer: (choice: CharacterChoice, values: string[]) => change(answerChoice(build.value, choice, values)),
    distribute: (choice: CharacterChoice, points: Partial<Record<Ability, number>>) => change(allocate(build.value, choice, points)),
    settle,
    savedParts,
  });
}

export type CharacterBuilder = ReturnType<typeof useCharacterBuild>;
