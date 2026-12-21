import type { AppDatabase } from "#core/db/pool";
import type { ContentAccess } from "#src/modules/assets/index";
import { readBackgroundDefinition, type BackgroundsModuleDependencies } from "#src/modules/backgrounds/index";
import type { CharacterBuild as CharacterRow, ResolvedCharacter } from "#src/modules/characters/service/CharacterSheetService";
import { choicesDueAt, type ClassesModuleDependencies } from "#src/modules/classes/index";
import { type FeatDefinition, type FeatsModuleDependencies, offeredOptions, readFeatDefinition } from "#src/modules/feats/index";
import type { FeaturesModuleDependencies } from "#src/modules/features/index";
import type { SpeciesModuleDependencies } from "#src/modules/species/index";
import type { SubclassesModuleDependencies } from "#src/modules/subclasses/index";

type ChoiceSource = "SPECIES" | "BACKGROUND" | "CLASS" | "SUBCLASS" | "FEAT";

/**
 * - `SIZE`: the species's size (one value at `path`).
 * - `VARIANTS`: variants of one group; `path` is the species's whole variant list, the group's
 *   options say which entries belong to it.
 * - `SUBCLASS`: the class's subclass (one asset id at `path`).
 * - `OPTIONS`: a choice of the class, subclass or feat itself (a list at `path`).
 * - `PROFICIENCY`: proficiencies to choose (`choiceType` names the kind; no options: any of it).
 * - `ABILITY_INCREASE`: the background's increases, an allocation at `path` (`allocation`).
 * - `FEAT`: the feat a background grant lets the character choose (one asset id at `path`).
 * - `FEATURE`: a choice inside a granted feature; `path` is the list of answer rows, `featureChoice`
 *   the row that holds these answers.
 */
type ChoiceKind = "SIZE" | "VARIANTS" | "SUBCLASS" | "OPTIONS" | "PROFICIENCY" | "ABILITY_INCREASE" | "FEAT" | "FEATURE";

export type CharacterChoice = {
  /** Stable within the build: where the answers go, and for features the row. */
  id: string;
  source: ChoiceSource;
  sourceAssetId: string;
  kind: ChoiceKind;
  path: (string | number)[];
  featureChoice: { grantKey: string; choiceKey: string } | null;
  /** The choice's own name (variant group, feat choice) or the feature's; null where the kind says it. */
  label: string | null;
  choiceType: string | null;
  /** Class level (classes, subclasses) or character level (species grants) it is made at. */
  level: number | null;
  minimum: number;
  maximum: number;
  options: { value: string; label: string | null; assetId: string | null }[];
  /** Compendium content of these types answers it as well, chosen through the search. */
  assetTypes: string[];
  /** `FEAT`: the categories the feat is taken from. */
  featCategories: string[];
  /** `ABILITY_INCREASE`: how much is distributed in all and at most on one ability. */
  allocation: { total: number; maximumPerAbility: number } | null;
  selected: string[];
  /** Keys of the choices beside this one whose options depend on its answer: changing it empties them. */
  resets: string[];
  /** Fewer answers than the minimum: still to choose. */
  open: boolean;
};

type Deps = {
  species: SpeciesModuleDependencies;
  backgrounds: BackgroundsModuleDependencies;
  classes: ClassesModuleDependencies;
  subclasses: SubclassesModuleDependencies;
  feats: FeatsModuleDependencies;
  features: FeaturesModuleDependencies;
};

type Draft = Omit<CharacterChoice, "id" | "open" | "featureChoice" | "label" | "choiceType" | "level" | "assetTypes" | "featCategories" | "allocation" | "resets"> &
  Partial<Pick<CharacterChoice, "featureChoice" | "label" | "choiceType" | "level" | "assetTypes" | "featCategories" | "allocation" | "resets">>;

function choice(draft: Draft): CharacterChoice {
  const featureChoice = draft.featureChoice ?? null;

  return {
    featureChoice,
    label: null,
    choiceType: null,
    level: null,
    assetTypes: [],
    featCategories: [],
    allocation: null,
    resets: [],
    ...draft,
    id: [...draft.path, ...(featureChoice ? [featureChoice.grantKey, featureChoice.choiceKey] : [])].join("."),
    open: draft.selected.length < draft.minimum,
  };
}

const answersOf = (rows: readonly { grantKey: string; choiceKey: string; values: readonly string[] }[], grantKey: string, choiceKey: string) =>
  [...(rows.find((row) => row.grantKey === grantKey && row.choiceKey === choiceKey)?.values ?? [])];

/** A feat's choices; one that depends on another appears once that one is answered, with the options its answer offers. */
function featChoicesOf(
  definition: FeatDefinition,
  answers: Readonly<Record<string, readonly string[]>>,
  featAssetId: string,
  path: (string | number)[],
): CharacterChoice[] {
  const dependentsOf = (key: string): string[] =>
    definition.choices.filter((entry) => entry.dependsOnChoiceKey === key).flatMap((entry) => [entry.key, ...dependentsOf(entry.key)]);

  return definition.choices
    .filter((entry) => entry.dependsOnChoiceKey === null || (answers[entry.dependsOnChoiceKey] ?? []).length > 0)
    .map((entry) =>
      choice({
        source: "FEAT",
        sourceAssetId: featAssetId,
        kind: "OPTIONS",
        path: [...path, entry.key],
        label: entry.label,
        choiceType: entry.choiceType,
        minimum: entry.minimumSelections,
        maximum: entry.maximumSelections,
        options: offeredOptions(entry, answers).map((option) => ({ value: option.code, label: option.label, assetId: option.linkedAssetId })),
        assetTypes: [...(entry.optionFilter?.assetTypes ?? [])],
        selected: [...(answers[entry.key] ?? [])],
        resets: dependentsOf(entry.key),
      }),
    );
}

/**
 * Every choice a character's build asks, with its options and the answers given, for the wizard
 * and the sheet: the sources' own choices (size, variants, subclass, class and feat choices,
 * proficiencies, ability increases, background feats) and the choices inside the features the
 * character has. Reads what the viewer may read (`CATALOG`); runs outside transactions.
 */
export class CharacterChoicesService {
  constructor(private readonly deps: Deps) {}

  async describe(row: CharacterRow, resolved: ResolvedCharacter, access: ContentAccess, db: AppDatabase): Promise<CharacterChoice[]> {
    const choices: CharacterChoice[] = [];
    const characterLevel = Math.min(20, Math.max(1, row.classes.reduce((sum, entry) => sum + entry.level, 0)));

    await this.describeSpecies(row, access, db, choices);
    await this.describeBackground(row, db, choices);
    await this.describeClasses(row, access, db, choices);
    await this.describeFeats(row, db, choices);
    await this.describeFeatures(row, resolved, characterLevel, db, choices);

    return choices;
  }

  private async describeSpecies(row: CharacterRow, access: ContentAccess, db: AppDatabase, choices: CharacterChoice[]) {
    const stored = row.species;
    if (!stored) return;

    const found = (await this.deps.species.service.findByAssetIds(db, [stored.speciesAssetId])).get(stored.speciesAssetId);
    if (!found) return;

    const readable = await this.deps.species.variants.listReadable(access, found.species.id, "CATALOG", db);
    const offered = this.deps.species.selection.offeredVariants(readable, () => true);
    const options = this.deps.species.selection.getCreationOptions(found, offered);
    const base = { source: "SPECIES" as const, sourceAssetId: found.asset.id };

    if (options.sizeOptions.length > 1) {
      choices.push(
        choice({
          ...base,
          kind: "SIZE",
          path: ["species", "size"],
          minimum: options.defaultSize === null ? 1 : 0,
          maximum: 1,
          options: options.sizeOptions.map((option) => ({ value: option.size, label: null, assetId: null })),
          selected: stored.size ? [stored.size] : [],
        }),
      );
    }

    for (const group of options.variantGroups) {
      const members = new Set(group.variants.map((variant) => variant.assetId));

      choices.push(
        choice({
          ...base,
          kind: "VARIANTS",
          path: ["species", "variantAssetIds"],
          label: group.name,
          choiceType: group.code,
          minimum: group.minimumSelections,
          maximum: group.maximumSelections,
          options: group.variants
            .filter((variant) => variant.selectable || stored.variantAssetIds.includes(variant.assetId))
            .map((variant) => ({ value: variant.assetId, label: variant.name, assetId: variant.assetId })),
          selected: stored.variantAssetIds.filter((assetId) => members.has(assetId)),
        }),
      );
    }
  }

  private async describeBackground(row: CharacterRow, db: AppDatabase, choices: CharacterChoice[]) {
    const stored = row.background;
    if (!stored) return;

    const found = (await this.deps.backgrounds.service.findByAssetIds(db, [stored.backgroundAssetId])).get(stored.backgroundAssetId);
    if (!found) return;

    const definition = readBackgroundDefinition(found.background);
    const base = { source: "BACKGROUND" as const, sourceAssetId: found.asset.id };
    const rule = definition.abilityRule;

    if (rule.mode === "CHOOSE_2024") {
      const given = Object.entries(stored.abilityAllocations).filter(([, amount]) => (amount ?? 0) > 0);

      choices.push(
        choice({
          ...base,
          kind: "ABILITY_INCREASE",
          path: ["background", "abilityAllocations"],
          minimum: 1,
          maximum: rule.allowedAbilities.length,
          options: rule.allowedAbilities.map((ability) => ({ value: ability, label: null, assetId: null })),
          allocation: { total: rule.totalIncrease, maximumPerAbility: rule.maximumPerAbility },
          // Counted as answered once the whole increase is distributed.
          selected: given.reduce((sum, [, amount]) => sum + (amount ?? 0), 0) === rule.totalIncrease ? given.map(([ability]) => ability) : [],
        }),
      );
    }

    for (const grant of definition.proficiencyGrants) {
      if (grant.selectionMode !== "CHOOSE") continue;
      const count = grant.choiceCount ?? 1;

      choices.push(
        choice({
          ...base,
          kind: "PROFICIENCY",
          path: ["background", "proficiencyChoices", grant.key],
          choiceType: grant.type,
          minimum: count,
          maximum: count,
          options: grant.options.map((option) => ({
            value: option.code ?? option.assetId ?? "",
            label: null,
            assetId: option.assetId,
          })),
          assetTypes: grant.type === "TOOL" && grant.options.length === 0 ? ["ITEM"] : [],
          selected: [...(stored.proficiencyChoices[grant.key] ?? [])],
        }),
      );
    }

    const feats = definition.featGrants.flatMap((grant) => {
      const featAssetId = grant.featAssetId ?? stored.featChoices[grant.key] ?? null;
      return featAssetId ? [{ grantKey: grant.key, featAssetId }] : [];
    });

    for (const grant of definition.featGrants) {
      if (grant.selectionMode !== "CHOOSE" || grant.optionFilter === null) continue;
      const chosen = stored.featChoices[grant.key];

      choices.push(
        choice({
          ...base,
          kind: "FEAT",
          path: ["background", "featChoices", grant.key],
          minimum: 1,
          maximum: 1,
          options: grant.optionFilter.featAssetIds.map((assetId) => ({ value: assetId, label: null, assetId })),
          assetTypes: ["FEAT"],
          featCategories: [...grant.optionFilter.categories],
          selected: chosen ? [chosen] : [],
        }),
      );
    }

    const featRows = await this.deps.feats.service.findByAssetIds(db, feats.map((feat) => feat.featAssetId));

    for (const feat of feats) {
      const featRow = featRows.get(feat.featAssetId);
      if (!featRow) continue;

      choices.push(...featChoicesOf(readFeatDefinition(featRow.feat), stored.featFeatChoices[feat.grantKey] ?? {}, feat.featAssetId, ["background", "featFeatChoices", feat.grantKey]));
    }
  }

  private async describeClasses(row: CharacterRow, access: ContentAccess, db: AppDatabase, choices: CharacterChoice[]) {
    const classRows = await this.deps.classes.service.findByAssetIds(db, row.classes.map((entry) => entry.classAssetId));
    const subclassRows = await this.deps.subclasses.service.findByAssetIds(
      db,
      row.classes.flatMap((entry) => (entry.subclassAssetId ? [entry.subclassAssetId] : [])),
    );

    for (const [index, entry] of row.classes.entries()) {
      const found = classRows.get(entry.classAssetId);
      if (!found) continue;

      const definition = this.deps.classes.selection.definitionOf(found);
      const level = Math.min(entry.level, found.characterClass.maximumLevel);
      const base = { source: "CLASS" as const, sourceAssetId: found.asset.id };

      if (level >= found.characterClass.subclassSelectionLevel) {
        const subclasses = await this.deps.subclasses.service.listReadableForClass(access, found.characterClass.id, "CATALOG", db);

        choices.push(
          choice({
            ...base,
            kind: "SUBCLASS",
            path: ["classes", index, "subclassAssetId"],
            level: found.characterClass.subclassSelectionLevel,
            minimum: 1,
            maximum: 1,
            options: subclasses
              .filter(({ asset }) => asset.status === "ACTIVE" || asset.id === entry.subclassAssetId)
              .map(({ asset }) => ({ value: asset.id, label: asset.title, assetId: asset.id })),
            selected: entry.subclassAssetId ? [entry.subclassAssetId] : [],
          }),
        );
      }

      for (const due of choicesDueAt(definition, level)) {
        choices.push(
          choice({
            ...base,
            kind: "OPTIONS",
            path: ["classes", index, "choices", due.key],
            choiceType: due.choiceType,
            level: due.level,
            minimum: due.minimumSelections,
            maximum: due.maximumSelections,
            options: due.options.map((option) => ({ value: option.code, label: option.label, assetId: option.linkedAssetId })),
            assetTypes: [...(due.optionFilter?.assetTypes ?? [])],
            selected: [...(entry.choices[due.key] ?? [])],
          }),
        );
      }

      const mode = index === 0 ? "STARTING_CLASS" : "MULTICLASS";

      for (const rule of definition.proficiencies) {
        if (rule.acquisitionMode !== mode || rule.selectionMode !== "CHOOSE") continue;
        const count = rule.choiceCount ?? 1;

        choices.push(
          choice({
            ...base,
            kind: "PROFICIENCY",
            path: ["classes", index, "proficiencyChoices", rule.key],
            choiceType: rule.proficiencyType,
            minimum: count,
            maximum: count,
            options: rule.options.map((option) => ({ value: option.code ?? option.assetId ?? "", label: null, assetId: option.assetId })),
            selected: [...(entry.proficiencyChoices[rule.key] ?? [])],
          }),
        );
      }

      const subclassFound = entry.subclassAssetId ? subclassRows.get(entry.subclassAssetId) : undefined;

      if (subclassFound && subclassFound.base.classAssetId === found.asset.id && level >= subclassFound.base.selectionLevel) {
        const part = await this.deps.subclasses.service.selectionPartOf(
          subclassFound,
          access,
          { choices: entry.subclassChoices, featureChoices: entry.subclassFeatureChoices },
          db,
        );

        for (const due of choicesDueAt(part, level)) {
          choices.push(
            choice({
              source: "SUBCLASS",
              sourceAssetId: subclassFound.asset.id,
              kind: "OPTIONS",
              path: ["classes", index, "subclassChoices", due.key],
              choiceType: due.choiceType,
              level: due.level,
              minimum: due.minimumSelections,
              maximum: due.maximumSelections,
              options: due.options.map((option) => ({ value: option.code, label: option.label, assetId: option.linkedAssetId })),
              assetTypes: [...(due.optionFilter?.assetTypes ?? [])],
              selected: [...(entry.subclassChoices[due.key] ?? [])],
            }),
          );
        }
      }
    }
  }

  private async describeFeats(row: CharacterRow, db: AppDatabase, choices: CharacterChoice[]) {
    const featRows = await this.deps.feats.service.findByAssetIds(db, row.feats.map((feat) => feat.featAssetId));

    for (const [index, feat] of row.feats.entries()) {
      const found = featRows.get(feat.featAssetId);
      if (!found) continue;

      choices.push(...featChoicesOf(readFeatDefinition(found.feat), feat.choices, found.asset.id, ["feats", index, "choices"]));
    }
  }

  /** The choices inside the features the character has, answered in the rows of their source. */
  private async describeFeatures(
    row: CharacterRow,
    resolved: ResolvedCharacter,
    characterLevel: number,
    db: AppDatabase,
    choices: CharacterChoice[],
  ) {
    const applied = resolved.features.filter((feature) => feature.status === "APPLIED");
    const graphs = await this.deps.features.service.choicesOf(db, [...new Set(applied.map((feature) => feature.featureAssetId))]);

    for (const feature of applied) {
      const answers = this.featureAnswersOf(row, feature);
      const graph = graphs.get(feature.featureAssetId);
      if (!answers || !graph) continue;

      for (const featureChoice of graph.choices) {
        choices.push(
          choice({
            source: feature.source as ChoiceSource,
            sourceAssetId: feature.sourceAssetId,
            kind: "FEATURE",
            path: answers.path,
            featureChoice: { grantKey: feature.grantKey, choiceKey: featureChoice.key },
            label: graph.name,
            choiceType: featureChoice.choiceType,
            level: feature.level ?? (feature.source === "SPECIES" ? characterLevel : null),
            minimum: featureChoice.minimumSelections,
            maximum: featureChoice.maximumSelections,
            options: featureChoice.options.map((option) => ({ value: option.code, label: option.label, assetId: option.linkedAssetId })),
            assetTypes: [...(featureChoice.optionFilter?.assetTypes ?? [])],
            selected: answersOf(answers.rows, feature.grantKey, featureChoice.key),
          }),
        );
      }
    }
  }

  /**
   * Where a feature's answers are stored: the answer rows of the species, the background, the
   * class or subclass entry, or the feat that grants it. Features of a background's feat have no
   * rows of their own (null).
   */
  private featureAnswersOf(
    row: CharacterRow,
    feature: ResolvedCharacter["features"][number],
  ): { path: (string | number)[]; rows: readonly { grantKey: string; choiceKey: string; values: readonly string[] }[] } | null {
    switch (feature.source) {
      case "SPECIES":
        return row.species ? { path: ["species", "choices"], rows: row.species.choices } : null;
      case "BACKGROUND":
        return row.background ? { path: ["background", "featureChoices"], rows: row.background.featureChoices } : null;
      case "CLASS": {
        const index = row.classes.findIndex((entry) => entry.classAssetId === feature.sourceAssetId);
        return index < 0 ? null : { path: ["classes", index, "featureChoices"], rows: row.classes[index]!.featureChoices };
      }
      case "SUBCLASS": {
        const index = row.classes.findIndex((entry) => entry.subclassAssetId === feature.sourceAssetId);
        return index < 0 ? null : { path: ["classes", index, "subclassFeatureChoices"], rows: row.classes[index]!.subclassFeatureChoices };
      }
      case "FEAT": {
        const index = row.feats.findIndex((feat) => feat.featAssetId === feature.sourceAssetId);
        return index < 0 ? null : { path: ["feats", index, "featureChoices"], rows: row.feats[index]!.featureChoices };
      }
      // Features of items take no answers: the item binds what they need.
      case "ITEM":
        return null;
    }
  }
}
