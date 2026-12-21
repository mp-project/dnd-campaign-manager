import type { ActorSnapshot } from "#src/modules/features/index";
import type {
  ClassChoice,
  FeatureGrant,
  ProgressionTrack,
} from "#src/modules/classes/domain/dto/ClassDefinitionDto";

/**
 * What a class or subclass gives a character at one class level: the grants up to that level, the
 * values of its progression tracks, and which of its choices are due. Pure; shared by classes and
 * subclasses, which store levels, tracks and choices alike.
 */
export type ClassProgressionPart = {
  levels: readonly { level: number; featureGrants: readonly FeatureGrant[] }[];
  progressionTracks: readonly ProgressionTrack[];
  choices: readonly ClassChoice[];
};

/** The answers a character gave: per choice key the chosen option codes or asset ids. */
export type ClassAnswers = {
  choices: Readonly<Record<string, readonly string[]>>;
  /** Answers to choices of granted features, by grant key. */
  featureChoices: readonly { grantKey: string; choiceKey: string; values: readonly string[] }[];
};

export type ProgressionIssue = { path: (string | number)[]; code: string; message: string };

/** What a choice must be to fill one parameter of a granted feature (`choiceBindingProblems`). */
export type BindableChoice = Pick<ClassChoice, "key" | "maximumSelections" | "countTrackKey" | "optionFilter" | "options">;

/**
 * Why a choice can never fill a parameter of this type, else nothing: it gives one value, so at
 * most one selection; an `ASSET_REF` takes content, so every option must link some (or the choice
 * offers the compendium only); a `TEXT` takes the option's code, so no option links content and
 * there is no compendium filter (its answers would be ids).
 */
export function choiceBindingProblems(choice: BindableChoice, valueType: "TEXT" | "ASSET_REF"): string[] {
  const problems: string[] = [];

  if (choice.maximumSelections > 1 || choice.countTrackKey) {
    problems.push(`Choice '${choice.key}' allows several selections, but a parameter takes one value`);
  }

  if (valueType === "ASSET_REF" && choice.options.some((option) => option.linkedAssetId === null)) {
    problems.push(`Every option of choice '${choice.key}' must link content to fill an ASSET_REF parameter`);
  }

  if (valueType === "TEXT" && (choice.optionFilter !== null || choice.options.some((option) => option.linkedAssetId !== null))) {
    problems.push(`Choice '${choice.key}' offers content, which can't fill a TEXT parameter`);
  }

  return problems;
}

/** A grant that applies at the class level, with the parameter values and feature choices it gets. */
export type DueGrant = {
  grant: FeatureGrant;
  level: number;
  parameters: Record<string, unknown>;
  choices: Record<string, string[]>;
};

/** Each track's value at the class level: the entry of the highest level at or below it. */
export function trackValuesAt(tracks: readonly ProgressionTrack[], classLevel: number): Record<string, unknown> {
  const values: Record<string, unknown> = {};

  for (const track of tracks) {
    let best: { level: number; value: unknown } | null = null;

    for (const entry of track.values as readonly { level: number; value: unknown }[]) {
      if (entry.level <= classLevel && (best === null || entry.level > best.level)) {
        best = entry;
      }
    }

    if (best !== null) {
      values[track.key] = best.value;
    }
  }

  return values;
}

/**
 * Choices made at or below the class level; choices at the start (`level` null) count from level 1.
 * One counted by a track takes the track's value at the level as minimum and maximum (none: not due).
 */
export function choicesDueAt(part: Pick<ClassProgressionPart, "choices" | "progressionTracks">, classLevel: number): ClassChoice[] {
  const counts = trackValuesAt(part.progressionTracks, classLevel);

  return part.choices.flatMap((choice) => {
    if ((choice.level ?? 1) > classLevel || choice.choiceType === "SUBCLASS") return [];
    if (!choice.countTrackKey) return [choice];
    const count = Number(counts[choice.countTrackKey] ?? 0);

    return count > 0 ? [{ ...choice, minimumSelections: count, maximumSelections: count }] : [];
  });
}

/**
 * A grant tied to a choice applies once an answer of that choice picks it: the answer is the grant's
 * key or its feature, or an option whose linked asset is the grant's feature.
 */
function picks(grant: FeatureGrant, choice: ClassChoice | undefined, answers: readonly string[]): boolean {
  return answers.some(
    (answer) =>
      answer === grant.key ||
      answer === grant.featureAssetId ||
      choice?.options.some((option) => option.code === answer && option.linkedAssetId === grant.featureAssetId) === true,
  );
}

function contextValue(key: string, actor: ActorSnapshot): number | undefined {
  if (key === "level.character") return actor.characterLevel;
  if (key === "level.class" || key === "level.source") return actor.classLevel;
  if (key === "proficiencyBonus") return actor.proficiencyBonus;

  const ability = /^ability\.([a-z]{3})(\.modifier)?$/.exec(key);
  const score = ability ? actor.abilities?.[ability[1] as keyof NonNullable<ActorSnapshot["abilities"]>] : undefined;

  if (score === undefined) return undefined;

  return ability?.[2] ? Math.floor((score - 10) / 2) : score;
}

/**
 * The grants due at the class level, in level and display order, with their bindings filled in:
 * fixed values, the answers of class choices, track values at the level and context values of the
 * actor (a value the actor doesn't know is left out, so the feature's default applies).
 */
export function grantsDueAt(
  part: ClassProgressionPart,
  classLevel: number,
  answers: ClassAnswers,
  actor: ActorSnapshot,
): DueGrant[] {
  const choices = new Map(part.choices.map((choice) => [choice.key, choice]));
  const tracks = trackValuesAt(part.progressionTracks, classLevel);
  const due: DueGrant[] = [];

  for (const entry of [...part.levels].sort((a, b) => a.level - b.level)) {
    if (entry.level > classLevel) continue;

    for (const grant of [...entry.featureGrants].sort((a, b) => a.displayOrder - b.displayOrder)) {
      if (grant.choiceKey !== null && !picks(grant, choices.get(grant.choiceKey), answers.choices[grant.choiceKey] ?? [])) {
        continue;
      }

      const parameters: Record<string, unknown> = {};

      for (const binding of grant.bindings) {
        switch (binding.bindingSource) {
          case "STATIC":
            parameters[binding.parameterKey] = binding.staticValue;
            break;
          case "CLASS_CHOICE": {
            // An option linking content stands for that content; compendium answers are ids already.
            const choice = choices.get(binding.choiceKey ?? "");
            const values = (answers.choices[binding.choiceKey ?? ""] ?? []).map(
              (value) => choice?.options.find((option) => option.code === value)?.linkedAssetId ?? value,
            );
            if (values.length > 0) parameters[binding.parameterKey] = values.length === 1 ? values[0] : [...values];
            break;
          }
          case "PROGRESSION_TRACK":
            if (binding.trackKey !== null && binding.trackKey in tracks) parameters[binding.parameterKey] = tracks[binding.trackKey];
            break;
          case "CONTEXT": {
            const value = contextValue(binding.contextKey ?? "", actor);
            if (value !== undefined) parameters[binding.parameterKey] = value;
            break;
          }
        }
      }

      due.push({
        grant,
        level: entry.level,
        parameters,
        choices: Object.fromEntries(
          answers.featureChoices
            .filter((answer) => answer.grantKey === grant.key)
            .map((answer) => [answer.choiceKey, [...answer.values]]),
        ),
      });
    }
  }

  return due;
}

/**
 * Checks the answers against the choices due at the class level: every answered choice must exist
 * and be due, take at most its maximum and only its own options (codes, or any asset id for a
 * choice with a filter, which the caller checks against the campaign); a due choice answered with
 * fewer than its minimum is open, not wrong, so a character can be saved half made.
 */
export function checkAnswers(
  part: Pick<ClassProgressionPart, "choices" | "progressionTracks">,
  classLevel: number,
  answers: ClassAnswers,
  pathPrefix: (string | number)[],
): { issues: ProgressionIssue[]; open: ClassChoice[]; assetAnswers: { choiceKey: string; assetId: string; assetTypes: readonly string[] }[] } {
  const due = new Map(choicesDueAt(part, classLevel).map((choice) => [choice.key, choice]));
  const issues: ProgressionIssue[] = [];
  const assetAnswers: { choiceKey: string; assetId: string; assetTypes: readonly string[] }[] = [];
  const open: ClassChoice[] = [];

  for (const [key, values] of Object.entries(answers.choices)) {
    const path = [...pathPrefix, "choices", key];
    const choice = due.get(key);

    if (!choice) {
      if (values.length > 0) issues.push({ path, code: "CHOICE_NOT_DUE", message: `Choice '${key}' isn't due at this level` });
      continue;
    }

    if (new Set(values).size !== values.length) {
      issues.push({ path, code: "CHOICE_DUPLICATE", message: "An option is chosen twice" });
    }

    if (values.length > choice.maximumSelections) {
      issues.push({ path, code: "CHOICE_TOO_MANY", message: `At most ${choice.maximumSelections} options` });
    }

    const codes = new Set(choice.options.map((option) => option.code));

    for (const value of values) {
      if (codes.has(value)) continue;

      if (choice.optionFilter) {
        assetAnswers.push({ choiceKey: key, assetId: value, assetTypes: choice.optionFilter.assetTypes });
      } else {
        issues.push({ path, code: "CHOICE_OPTION", message: `'${value}' is no option of the choice` });
      }
    }
  }

  for (const choice of due.values()) {
    if ((answers.choices[choice.key] ?? []).length < choice.minimumSelections) open.push(choice);
  }

  return { issues, open, assetAnswers };
}

type ProficiencyRuleLike = {
  key: string;
  acquisitionMode: "STARTING_CLASS" | "MULTICLASS";
  proficiencyType: "ARMOR" | "WEAPON" | "TOOL" | "SKILL" | "SAVING_THROW";
  selectionMode: "FIXED" | "CHOOSE";
  choiceCount: number | null;
  options: readonly { code: string | null; assetId: string | null }[];
};

export type GrantedProficiency = {
  ruleKey: string;
  proficiencyType: ProficiencyRuleLike["proficiencyType"];
  code: string | null;
  assetId: string | null;
};

/**
 * The proficiencies a class gives: the rules of the starting class for the first class, those for
 * another class otherwise; fixed rules give every option, chosen ones the answered options (at most
 * `choiceCount`, only its own options; fewer is open, not wrong).
 */
export function proficienciesOf(
  rules: readonly ProficiencyRuleLike[],
  isStarting: boolean,
  answers: Readonly<Record<string, readonly string[]>>,
  pathPrefix: (string | number)[],
): { granted: GrantedProficiency[]; issues: ProgressionIssue[]; open: string[] } {
  const mode = isStarting ? "STARTING_CLASS" : "MULTICLASS";
  const applying = rules.filter((rule) => rule.acquisitionMode === mode);
  const granted: GrantedProficiency[] = [];
  const issues: ProgressionIssue[] = [];
  const open: string[] = [];
  const valueOf = (option: { code: string | null; assetId: string | null }) => option.code ?? option.assetId ?? "";

  for (const [key, values] of Object.entries(answers)) {
    if (values.length > 0 && !applying.some((rule) => rule.key === key && rule.selectionMode === "CHOOSE")) {
      issues.push({ path: [...pathPrefix, "proficiencyChoices", key], code: "CHOICE_NOT_DUE", message: `No choice '${key}'` });
    }
  }

  for (const rule of applying) {
    const of = (option: { code: string | null; assetId: string | null }) => ({
      ruleKey: rule.key,
      proficiencyType: rule.proficiencyType,
      code: option.code,
      assetId: option.assetId,
    });

    if (rule.selectionMode === "FIXED") {
      granted.push(...rule.options.map(of));
      continue;
    }

    const path = [...pathPrefix, "proficiencyChoices", rule.key];
    const values = answers[rule.key] ?? [];
    const count = rule.choiceCount ?? 1;
    const byValue = new Map(rule.options.map((option) => [valueOf(option), option]));

    if (new Set(values).size !== values.length) issues.push({ path, code: "CHOICE_DUPLICATE", message: "An option is chosen twice" });
    if (values.length > count) issues.push({ path, code: "CHOICE_TOO_MANY", message: `At most ${count} options` });
    if (values.length < count) open.push(rule.key);

    for (const value of values) {
      const option = byValue.get(value);

      if (option) granted.push(of(option));
      else issues.push({ path, code: "CHOICE_OPTION", message: `'${value}' is no option of the choice` });
    }
  }

  return { granted, issues, open };
}
