/**
 * What a character is built of, as the wizard edits it, and the pure rules for writing answers into
 * it. The server describes every choice (`POST …/characters/preview`) with the path its answers
 * go to; nothing here knows a rule of a species, class or background.
 */
import { ABILITIES, type Ability } from "@/core/rules/vocabulary";

import type { CharacterChoice, FullCharacter, PreviewCharacterBody } from "./api";

type Required<T> = { [K in keyof T]-?: Exclude<T[K], undefined> };
export type Build = Required<Omit<PreviewCharacterBody, "characterId">>;
type BuildFeat = Build["feats"][number];
type BuildBackground = NonNullable<Build["background"]>;
export type BuildClass = Build["classes"][number];
export type AbilityScores = Build["abilities"];
export type AbilityMethod = FullCharacter["abilityMethod"];

export const ABILITY_METHODS: readonly AbilityMethod[] = ["STANDARD_ARRAY", "ROLLED", "FREE"];
/** The standard array of the rules, each value given to one ability. */
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;
export const MAX_LEVEL = 20;
export const MAX_CLASSES = 3;
export const MAX_FEATS = 30;

export function blankBuild(): Build {
  return {
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    species: null,
    background: null,
    classes: [],
    feats: [],
    overrides: {},
  };
}

/** The build of a stored character (a copy, so the wizard never changes the cached answer). */
export function buildOf(character: FullCharacter): Build {
  return clone({
    abilities: character.abilities,
    species: character.species,
    background: character.background,
    classes: character.classes,
    feats: character.feats,
    overrides: character.overrides,
  });
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Choosing another species starts its answers anew (variants, size and feature answers belong to the old one). */
export function withSpecies(build: Build, speciesAssetId: string | null): Build {
  if ((build.species?.speciesAssetId ?? null) === speciesAssetId) return build;
  return {
    ...build,
    species: speciesAssetId ? { speciesAssetId, variantAssetIds: [], size: null, choices: [] } : null,
  };
}

export function withBackground(build: Build, backgroundAssetId: string | null): Build {
  if ((build.background?.backgroundAssetId ?? null) === backgroundAssetId) return build;
  return {
    ...build,
    background: backgroundAssetId
      ? { backgroundAssetId, abilityAllocations: {}, proficiencyChoices: {}, featChoices: {}, featFeatChoices: {}, featureChoices: [] }
      : null,
  };
}

/** A row key (`class_2`) no row of the list has. */
function freeKey(rows: readonly { key: string }[], name: string): string {
  const keys = new Set(rows.map((row) => row.key));
  let index = rows.length + 1;
  while (keys.has(`${name}_${index}`)) index += 1;
  return `${name}_${index}`;
}

/** Chooses the feat at `index` (one past the last adds a row); another feat starts its answers anew, null removes the row. */
export function withFeat(build: Build, index: number, featAssetId: string | null): Build {
  if (featAssetId === null) return { ...build, feats: build.feats.filter((_, at) => at !== index) };
  if (build.feats[index]?.featAssetId === featAssetId) return build;
  const row: BuildFeat = { key: freeKey(build.feats, "feat"), featAssetId, choices: {}, featureChoices: [] };
  return { ...build, feats: index < build.feats.length ? build.feats.map((feat, at) => (at === index ? row : feat)) : [...build.feats, row] };
}

/** A new class row with a key free among the build's classes. */
export function newClass(build: Build, classAssetId: string, level = 1): BuildClass {
  return {
    key: freeKey(build.classes, "class"),
    classAssetId,
    level,
    subclassAssetId: null,
    choices: {},
    proficiencyChoices: {},
    featureChoices: [],
    subclassChoices: {},
    subclassFeatureChoices: [],
    hitPointRolls: [],
    cantrips: [],
    spells: [],
  };
}

/** Changes one class row; another class starts its answers anew, the level keeps them. */
export function withClass(build: Build, index: number, change: { classAssetId?: string; level?: number }): Build {
  const classes = build.classes.map((row, at) => {
    if (at !== index) return row;
    const fresh = change.classAssetId && change.classAssetId !== row.classAssetId ? newClass(build, change.classAssetId, row.level) : row;
    return { ...fresh, key: row.key, level: change.level ?? row.level };
  });
  return { ...build, classes };
}

export function withoutClass(build: Build, index: number): Build {
  return { ...build, classes: build.classes.filter((_, at) => at !== index) };
}

export const totalLevel = (build: Pick<Build, "classes">) => build.classes.reduce((sum, row) => sum + row.level, 0);

type Path = readonly (string | number)[];

function getIn(target: unknown, path: Path): unknown {
  let current = target;
  for (const segment of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string | number, unknown>)[segment];
  }
  return current;
}

/** Sets a value deep in the copy, creating objects on the way; `undefined` deletes the entry. */
function setIn(target: Record<string, unknown>, path: Path, value: unknown): void {
  let current: Record<string | number, unknown> = target;
  for (const segment of path.slice(0, -1)) {
    const next = current[segment];
    if (next === null || typeof next !== "object") current[segment] = {};
    current = current[segment] as Record<string | number, unknown>;
  }
  const last = path[path.length - 1]!;
  if (value === undefined) delete current[last];
  else current[last] = value;
}

/**
 * What the choices of a preview depend on: sources and their rows. A preview computed for another
 * shape names rows by indexes that point elsewhere now.
 */
export function buildShape(build: Build): string {
  return JSON.stringify([
    build.species?.speciesAssetId ?? null,
    build.background?.backgroundAssetId ?? null,
    build.classes.map((row) => [row.key, row.classAssetId]),
    build.feats.map((row) => [row.key, row.featAssetId]),
  ]);
}

/** The part of the build a choice's answer goes into (the species, the background, a class or feat row) exists. */
function rowOf(build: Build, path: Path): boolean {
  const row = getIn(build, path.slice(0, typeof path[1] === "number" ? 2 : 1));
  return row !== null && typeof row === "object";
}

/**
 * Writes the answers of one choice into a copy of the build, where the server said they go. A choice
 * of an older preview whose row is gone (a class removed meanwhile) changes nothing, never creating a row.
 */
export function answerChoice(build: Build, choice: CharacterChoice, values: readonly string[]): Build {
  const path = choice.path;
  if (!rowOf(build, path)) return build;
  const next = clone(build) as unknown as Record<string, unknown>;

  switch (choice.kind) {
    case "SIZE":
    case "SUBCLASS":
      setIn(next, path, values[0] ?? null);
      if (choice.kind === "SUBCLASS") {
        // Another subclass asks other questions.
        const row = path.slice(0, -1);
        setIn(next, [...row, "subclassChoices"], {});
        setIn(next, [...row, "subclassFeatureChoices"], []);
      }
      break;
    case "VARIANTS": {
      // The path is the species's whole variant list; only this group's entries are replaced.
      const own = new Set(choice.options.map((option) => option.value));
      const current = (getIn(next, path) as string[] | undefined) ?? [];
      setIn(next, path, [...current.filter((value) => !own.has(value)), ...values]);
      break;
    }
    case "FEATURE": {
      const target = choice.featureChoice!;
      const rows = ((getIn(next, path) as { grantKey: string; choiceKey: string; values: string[] }[] | undefined) ?? []).filter(
        (row) => row.grantKey !== target.grantKey || row.choiceKey !== target.choiceKey,
      );
      setIn(next, path, values.length ? [...rows, { ...target, values: [...values] }] : rows);
      break;
    }
    case "FEAT":
      // Another feat asks its own questions: the answers to the one before go (keys may collide).
      if (path[0] === "background" && path[1] === "featChoices" && getIn(next, path) !== (values[0] ?? undefined)) {
        setIn(next, ["background", "featFeatChoices", path[2]!], undefined);
      }
      setIn(next, path, values[0] ?? undefined);
      break;
    case "ABILITY_INCREASE":
      throw new Error("Ability increases are allocated, see allocate()");
    default:
      setIn(next, path, values.length ? [...values] : undefined);
      for (const key of choice.resets) setIn(next, [...path.slice(0, -1), key], undefined);
  }

  return next as unknown as Build;
}

/**
 * The answers a choice has in the build as edited, not as the server last saw it: quick answers in
 * a row must build on each other, not on a preview still on its way.
 */
export function answersOf(build: Build, choice: CharacterChoice): string[] {
  const value = getIn(build, choice.path);
  switch (choice.kind) {
    case "SIZE":
    case "SUBCLASS":
    case "FEAT":
      return typeof value === "string" ? [value] : [];
    case "VARIANTS": {
      const own = new Set(choice.options.map((option) => option.value));
      return ((value as string[] | undefined) ?? []).filter((entry) => own.has(entry));
    }
    case "FEATURE": {
      const target = choice.featureChoice!;
      const row = ((value as { grantKey: string; choiceKey: string; values: string[] }[] | undefined) ?? []).find(
        (entry) => entry.grantKey === target.grantKey && entry.choiceKey === target.choiceKey,
      );
      return row ? [...row.values] : [];
    }
    case "ABILITY_INCREASE":
      return Object.keys((value as Record<string, number> | undefined) ?? {});
    default:
      return Array.isArray(value) ? [...(value as string[])] : [];
  }
}

/** The background's ability increases: points per ability, zeros left out. */
export function allocate(build: Build, choice: CharacterChoice, points: Partial<Record<Ability, number>>): Build {
  const next = clone(build) as unknown as Record<string, unknown>;
  setIn(next, choice.path, Object.fromEntries(Object.entries(points).filter(([, value]) => (value ?? 0) > 0)));
  return next as unknown as Build;
}

export function allocationOf(build: Build, choice: CharacterChoice): Partial<Record<Ability, number>> {
  return (getIn(build, choice.path) as Partial<Record<Ability, number>> | undefined) ?? {};
}

/** Answers of record containers and feature rows, by where they lie in the build. */
function answerContainers(build: Build): { path: Path; rows: boolean }[] {
  const list: { path: Path; rows: boolean }[] = [];
  if (build.species) list.push({ path: ["species", "choices"], rows: true });
  if (build.background) {
    list.push(
      { path: ["background", "proficiencyChoices"], rows: false },
      { path: ["background", "featChoices"], rows: false },
      { path: ["background", "featureChoices"], rows: true },
      ...Object.keys(build.background.featFeatChoices ?? {}).map((grant) => ({ path: ["background", "featFeatChoices", grant], rows: false })),
    );
  }
  build.classes.forEach((_, index) => {
    for (const key of ["choices", "proficiencyChoices", "subclassChoices"]) list.push({ path: ["classes", index, key], rows: false });
    for (const key of ["featureChoices", "subclassFeatureChoices"]) list.push({ path: ["classes", index, key], rows: true });
  });
  build.feats.forEach((_, index) => {
    list.push({ path: ["feats", index, "choices"], rows: false }, { path: ["feats", index, "featureChoices"], rows: true });
  });
  return list;
}

/**
 * Drops answers no choice of the build asks any more (a lower level, another subclass), so saving
 * doesn't send answers the server refuses as not due. `choices` must describe this very build.
 */
export function pruneAnswers(build: Build, choices: readonly CharacterChoice[]): Build {
  const asked = new Set(choices.map((choice) => choice.id));
  const next = clone(build) as unknown as Record<string, unknown>;

  for (const { path, rows } of answerContainers(build)) {
    const value = getIn(next, path);
    if (rows && Array.isArray(value)) {
      setIn(
        next,
        path,
        (value as { grantKey: string; choiceKey: string }[]).filter((row) => asked.has([...path, row.grantKey, row.choiceKey].join("."))),
      );
    } else if (!rows && value && typeof value === "object") {
      setIn(next, path, Object.fromEntries(Object.entries(value).filter(([key]) => asked.has([...path, key].join(".")))));
    }
  }
  if (build.background) {
    const nested = (next.background as BuildBackground).featFeatChoices ?? {};
    for (const [grant, answers] of Object.entries(nested)) if (Object.keys(answers).length === 0) delete nested[grant];
  }

  return next as unknown as Build;
}

/** Ability scores given by an array (standard array or rolls): each value goes to one ability. */
export function assignScore(scores: AbilityScores, pool: readonly number[], ability: Ability, value: number): AbilityScores {
  // Swapping keeps every value of the pool in use exactly once.
  const holder = ABILITIES.find((other) => other !== ability && scores[other] === value && pool.includes(value));
  return holder ? { ...scores, [ability]: value, [holder]: scores[ability] } : { ...scores, [ability]: value };
}

/** The scores of a pool in the order of the abilities. */
export function scoresFromPool(pool: readonly number[]): AbilityScores {
  return Object.fromEntries(ABILITIES.map((ability, index) => [ability, pool[index] ?? 10])) as AbilityScores;
}

/** Four six-sided dice, the lowest left out; `random` gives a number in [0, 1). */
export function rollAbility(random: () => number = Math.random): number {
  const dice = Array.from({ length: 4 }, () => Math.floor(random() * 6) + 1).sort((left, right) => left - right);
  return dice[1]! + dice[2]! + dice[3]!;
}

export const modifierOf = (score: number) => Math.floor((score - 10) / 2);

/** A bonus as the sheet writes it: `+2`, `−1`, `+0`. */
/** How a saving throw or skill shows its proficiency; screen readers get words beside it. */
export const PROFICIENCY_MARK = { NONE: "○", PROFICIENT: "●", EXPERTISE: "◆" } as const;

export const signed = (value: number) => (value < 0 ? `−${Math.abs(value)}` : `+${value}`);

/** The cantrips or known (spellbook) spells of one class of the build, by its key. */
export function withClassSpells(build: Build, classKey: string, field: "cantrips" | "spells", ids: readonly string[]): Build {
  return { ...build, classes: build.classes.map((row) => (row.key === classKey ? { ...row, [field]: [...ids] } : row)) };
}
