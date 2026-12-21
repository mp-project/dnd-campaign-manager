import type { AppDatabase } from "#core/db/pool";
import { AppError } from "#core/error/AppError";
import { ConflictError, NotFoundError, ValidationError } from "#core/error/http/index";
import { ABILITIES, type Ability } from "#core/rules/vocabulary";
import type { AssetRow, ContentAccess } from "#src/modules/assets/index";
import type { BackgroundsModuleDependencies } from "#src/modules/backgrounds/index";
import { readBackgroundDefinition } from "#src/modules/backgrounds/index";
import {
  type CharacterSpell,
  checkClassSpells,
  type ClassCasting,
  type ClassCastingInput,
  preparedByAbility,
  type SpellFacts,
} from "#src/modules/characters/domain/CharacterSpells";
import { type SlotCasting, type SpellSlotLimits, spellSlotsOf } from "#src/modules/characters/domain/SpellSlots";
import {
  computeSheet,
  type ComputedSheet,
  type SheetClassLevels,
  type SheetProficiency,
} from "#src/modules/characters/domain/CharacterSheet";
import type { CharacterRow } from "#src/modules/characters/domain/repository/CharactersRepository";
import {
  type InventoryItem,
  inventoryValues,
  type InventoryValues,
  itemProficienciesOf,
  type SheetAttack,
  type SheetItemSpell,
  withAttackBonuses, withItemTotals,
} from "#src/modules/characters/domain/CharacterInventory";
import { type ItemInstanceRow, type ItemsModuleDependencies, type ItemWithAsset, type ResolvedItem, withBaseItem } from "#src/modules/items/index";
import type { ClassesModuleDependencies, ProgressionIssue } from "#src/modules/classes/index";
import type { FeatsModuleDependencies } from "#src/modules/feats/index";
import { type FeatAbilityIncrease, featAnswersOf, readFeatDefinition } from "#src/modules/feats/index";
import type {
  ActorSnapshot,
  FeatureInstance,
  FeaturesModuleDependencies,
  ResponseResolvedFeatureDto,
} from "#src/modules/features/index";
import type { RulesetModuleDependencies } from "#src/modules/ruleset/index";
import type { SpeciesModuleDependencies } from "#src/modules/species/index";
import type { SpellsModuleDependencies } from "#src/modules/spells/index";
import type { SubclassesModuleDependencies } from "#src/modules/subclasses/index";

/** The parts a character is built of; a write names those it changes, which are then checked strictly. */
export type CharacterPart = "species" | "background" | "classes" | "feats";

/** What the sheet is computed from: the stored character or a build that is not stored (preview). */
export type CharacterBuild = Pick<CharacterRow, CharacterPart | "abilities" | "overrides">;

export const CHARACTER_PARTS: ReadonlySet<CharacterPart> = new Set(["species", "background", "classes", "feats"]);

type SheetFeatureSource = "SPECIES" | "BACKGROUND" | "CLASS" | "SUBCLASS" | "FEAT" | "ITEM";

/** An item the character holds: its instance, its definition (null: gone) and what it gives (null: not resolvable). */
export type HeldItem = {
  row: ItemInstanceRow;
  found: ItemWithAsset | null;
  /** What it is made of, when one was chosen. */
  base: ItemWithAsset | null;
  resolved: ResolvedItem | null;
};

/** A feature the character has, with where it comes from and its resolution (null when not applied). */
type SheetFeature = {
  source: SheetFeatureSource;
  sourceAssetId: string;
  grantKey: string;
  featureAssetId: string;
  /** The class level (classes) or character level (others) from which it applies; null: from the start. */
  level: number | null;
  status: string;
  resolved: ResponseResolvedFeatureDto | null;
};

/** A spell a feat or feature gives, with what the character has it from. */
type GivenSpell = { spellAssetId: string; source: Exclude<SheetFeatureSource, "ITEM">; sourceAssetId: string };

/** Something on the sheet to look at: an open choice or a stored answer that no longer fits. Never refuses a read. */
type SheetIssue = { path: (string | number)[]; code: string; message: string };

export type ResolvedCharacter = {
  sheet: ComputedSheet;
  size: string | null;
  creatureType: string | null;
  features: SheetFeature[];
  /** The casting of each casting class at its level, with its spell save DC and attack bonus. */
  spellcasting: (ClassCasting & { spellListId: string | null; saveDc: number | null; attackBonus: number | null })[];
  /** Cantrips, known and spellbook spells of the classes, and spells subclasses, feats and features give. */
  spells: CharacterSpell[];
  /** Spell slots per spell level and pact slots, from the castings and the ruleset. */
  spellSlots: SpellSlotLimits;
  /** Edition year of the campaign's ruleset (rests differ between 2014 and 2024). */
  editionYear: number;
  /** The items the character holds, oldest first; empty for a build that isn't stored. */
  items: HeldItem[];
  /** Experience each level needs, from the campaign's ruleset. */
  levelThresholds: { level: number; experience: number | null }[];
  /** Code, hit die and fixed hit points per level of each class row the build resolved (by its key). */
  classHitPoints: { key: string; code: string; hitDie: string; fixed: number }[];
  /** What the background's equipment option asked for gives (only when one was named). */
  backgroundEquipment: { items: { itemAssetId: string; quantity: number; entryKey: string }[]; coins: Record<string, number> } | null;
  /** Attacks of equipped weapons. */
  attacks: SheetAttack[];
  /** Spells items let the character cast in their state. */
  itemSpells: SheetItemSpell[];
  /** Pounds carried and how much the character can carry. */
  carrying: InventoryValues["carrying"];
  issues: SheetIssue[];
};

/** Asset types each part names, for the strict check of what a write chooses anew. */
type SourceType = "SPECIES" | "SPECIES_VARIANT" | "BACKGROUND" | "CLASS" | "SUBCLASS" | "FEAT" | "SPELL";

type Deps = {
  species: SpeciesModuleDependencies;
  backgrounds: BackgroundsModuleDependencies;
  classes: ClassesModuleDependencies;
  subclasses: SubclassesModuleDependencies;
  feats: FeatsModuleDependencies;
  features: FeaturesModuleDependencies;
  spells: SpellsModuleDependencies;
  ruleset: RulesetModuleDependencies;
  items: ItemsModuleDependencies;
  findAssets(ids: readonly string[], db: AppDatabase): Promise<Map<string, AssetRow>>;
};

type ResolveInput = {
  access: ContentAccess;
  db: AppDatabase;
  strict?: ReadonlySet<CharacterPart> | undefined;
  /** The stored state before the write, so only what is chosen anew has to be active. */
  previous?: CharacterBuild | null | undefined;
  /** Parts whose newly named sources must be readable and active; the strict ones by default. */
  checkAnew?: ReadonlySet<CharacterPart> | undefined;
  /** The stored character's asset, whose items count; none for a build that isn't stored. */
  owner?: { campaignId: string; assetId: string } | null | undefined;
  /** The background's equipment option the new character takes, checked by the background. */
  backgroundEquipment?: { optionCode: string; itemChoices: Record<string, string> } | null | undefined;
};

/**
 * The computed sheet of a character: resolves its species, background, classes (with subclasses)
 * and feats through their modules, combines the effects of every applied feature and computes the
 * values (`computeSheet`).
 *
 * Reading never fails on what is stored: a source that is gone or answers that no longer fit
 * become `issues`, and that source adds nothing. A write passes the parts it changes as `strict`:
 * there what is chosen anew must be content the writer may use (readable in the catalog, active),
 * and an answer that doesn't fit refuses the write (409, the path starting with the part).
 */
export class CharacterSheetService {
  constructor(private readonly deps: Deps) {}

  /**
   * Features may read ability scores the build itself raises (a species' bonus, an increase), so a
   * build whose scores differ from its base scores is resolved once more with the computed ones.
   */
  async resolve(row: CharacterBuild, input: ResolveInput): Promise<ResolvedCharacter> {
    const first = await this.resolveWithScores(row, input, row.abilities);
    const computed = Object.fromEntries(first.character.sheet.abilities.map((entry) => [entry.ability, entry.score]));
    const unchanged = ABILITIES.every((ability) => computed[ability] === (row.abilities[ability] ?? 10));

    return unchanged || !first.readsScores ? first.character : (await this.resolveWithScores(row, input, computed)).character;
  }

  private async resolveWithScores(
    row: CharacterBuild,
    input: ResolveInput,
    abilities: CharacterBuild["abilities"],
  ): Promise<{ character: ResolvedCharacter; readsScores: boolean }> {
    const { access, db } = input;
    const strict = input.strict ?? new Set<CharacterPart>();
    const issues: SheetIssue[] = [];
    const instances: FeatureInstance[] = [];
    const collect = (instance: FeatureInstance) => instances.push(instance);
    const features: SheetFeature[] = [];
    /**
     * Features replaced by an applied replacement of any source (a background or feat may replace
     * what the species or a class gives): they don't count, wherever they come from.
     */
    const replacing = new Set<string>();
    const featSpells: { spellAssetId: string; sourceAssetId: string }[] = [];
    const proficiencies: SheetProficiency[] = [];
    const abilityIncreases: Partial<Record<Ability, number>> = {};
    const cappedIncreases: FeatAbilityIncrease[] = [];
    const totalLevel = row.classes.reduce((sum, entry) => sum + entry.level, 0);
    const characterLevel = Math.min(20, Math.max(1, totalLevel));
    const ruleset = await this.deps.ruleset.service.loadAggregate(db, access.viewer.rulesetId);
    const rulesetProficiencyBonus =
      totalLevel > 0 ? (ruleset.levelProgressions.find((entry) => entry.characterLevel === characterLevel)?.proficiencyBonus ?? null) : null;
    const actor: ActorSnapshot = {
      characterLevel,
      sourceLevel: characterLevel,
      ...(rulesetProficiencyBonus !== null ? { proficiencyBonus: rulesetProficiencyBonus } : {}),
      abilities,
    };

    await this.assertChosenAnew(row, input.previous ?? null, input.checkAnew ?? strict, access, db);

    /** Runs one source: strict parts throw with the part's path, others become issues. */
    const guarded = async <T>(part: CharacterPart, path: (string | number)[], work: () => Promise<T>): Promise<T | null> => {
      try {
        return await work();
      } catch (error) {
        const found = issuesOf(error);

        if (found === null) throw error;

        const prefixed = found.map((issue) => ({ ...issue, path: [...path, ...issue.path] }));

        if (strict.has(part)) {
          throw new ConflictError("The character's choices are invalid", { issues: prefixed }, { cause: error });
        }

        issues.push(...prefixed);
        return null;
      }
    };

    // Species ------------------------------------------------------------------------------
    let size: string | null = null;
    let creatureType: string | null = null;
    let walkingSpeed: number | null = null;
    let movement: { mode: string; distance: number | null }[] = [];

    if (row.species) {
      const stored = row.species;
      const found = (await this.deps.species.service.findByAssetIds(db, [stored.speciesAssetId])).get(stored.speciesAssetId);

      if (!found) {
        issues.push(gone(["species", "speciesAssetId"]));
      } else {
        const variants = [...(await this.deps.species.service.findVariantsByAssetIds(db, stored.variantAssetIds)).values()].filter(
          (variant) => variant.variant.speciesId === found.species.id,
        );
        const result = await guarded("species", ["species"], () =>
          this.deps.species.selection.resolveSpeciesSelection(found, {
            access,
            isVisible: () => true,
            offered: this.deps.species.selection.offeredVariants(variants, () => true),
            selection: {
              variantAssetIds: stored.variantAssetIds,
              ...(stored.size ? { size: stored.size as never } : {}),
              characterLevel,
              choices: stored.choices,
              actor: withoutLevels(actor),
            },
            db,
            collect,
            stored: !strict.has("species"),
            answersOpen: true,
          }),
        );

        if (result) {
          size = result.size;
          creatureType = result.creatureType;
          const base = result.movementModes.find((mode) => mode.isBase) ?? result.movementModes.find((mode) => mode.mode === "WALK");
          walkingSpeed = base?.distanceFeet ?? null;
          movement = result.movementModes.map((mode) => ({ mode: mode.mode, distance: mode.distanceFeet }));
          features.push(
            ...result.grants.map((grant) => ({
              source: "SPECIES" as const,
              sourceAssetId: grant.sourceAssetId,
              grantKey: grant.key,
              featureAssetId: grant.featureAssetId,
              level: grant.minimumCharacterLevel,
              status: grant.status,
              resolved: grant.resolved,
            })),
          );
        }
      }
    }

    // Background ---------------------------------------------------------------------------
    let backgroundEquipment: ResolvedCharacter["backgroundEquipment"] = null;

    if (row.background) {
      const stored = row.background;
      const found = (await this.deps.backgrounds.service.findByAssetIds(db, [stored.backgroundAssetId])).get(stored.backgroundAssetId);

      if (!found) {
        issues.push(gone(["background", "backgroundAssetId"]));
      } else {
        const result = await guarded("background", ["background"], async () =>
          this.deps.backgrounds.selection.resolveBackground(found, {
            access,
            definition: readBackgroundDefinition(found.background),
            command: {
              characterLevel,
              abilityAllocations: stored.abilityAllocations,
              proficiencyChoices: stored.proficiencyChoices,
              featChoices: stored.featChoices,
              existingFeatAssetIds: row.feats.map((feat) => feat.featAssetId),
              equipmentChoice: input.backgroundEquipment ?? null,
              promptSelections: [],
              customization: null,
              featureChoices: stored.featureChoices,
              actor: withoutLevels(actor),
            },
            db,
            collect,
            stored: !strict.has("background"),
            answersOpen: true,
          }),
        );

        if (result) {
          if (result.equipment) {
            backgroundEquipment = {
              items: result.equipment.items.map((item) => ({ itemAssetId: item.itemAssetId, quantity: item.quantity, entryKey: item.entryKey })),
              coins: { ...(result.equipment.walletDelta ?? {}) } as Record<string, number>,
            };
          }

          for (const [ability, amount] of Object.entries(result.abilityIncreases)) {
            abilityIncreases[ability as Ability] = (abilityIncreases[ability as Ability] ?? 0) + (amount ?? 0);
          }

          proficiencies.push(
            ...result.proficiencies.map((entry) => ({
              proficiencyType: entry.type,
              code: entry.code,
              assetId: entry.assetId,
              source: found.asset.id,
            })),
          );
          noteReplacements(replacing, result.features);
          features.push(
            ...result.features.map((grant) => ({
              source: "BACKGROUND" as const,
              sourceAssetId: grant.sourceAssetId,
              grantKey: grant.key,
              featureAssetId: grant.featureAssetId,
              level: null,
              status: grant.status,
              resolved: grant.resolved,
            })),
          );

          for (const feat of result.feats) {
            await this.resolveFeat(
              { featAssetId: feat.featAssetId, choices: stored.featFeatChoices[feat.grantKey] ?? {}, featureChoices: [] },
              ["background", "featFeatChoices", feat.grantKey],
              { part: "background", guarded, characterLevel, actor, access, db, collect, features, replacing, strict, issues, featSpells, proficiencies, cappedIncreases },
            );
          }
        }
      }
    }

    // Classes ------------------------------------------------------------------------------
    const classLevels: SheetClassLevels[] = [];
    const classHitPoints: ResolvedCharacter["classHitPoints"] = [];
    const castingInputs: ClassCastingInput[] = [];
    const castings: SlotCasting[] = [];
    const classRows = await this.deps.classes.service.findByAssetIds(db, row.classes.map((entry) => entry.classAssetId));
    const subclassRows = await this.deps.subclasses.service.findByAssetIds(
      db,
      row.classes.flatMap((entry) => (entry.subclassAssetId ? [entry.subclassAssetId] : [])),
    );

    for (const [index, entry] of row.classes.entries()) {
      const path = ["classes", index];
      const found = classRows.get(entry.classAssetId);

      if (!found) {
        issues.push(gone([...path, "classAssetId"]));
        continue;
      }

      const subclassFound = entry.subclassAssetId ? subclassRows.get(entry.subclassAssetId) : undefined;

      if (entry.subclassAssetId && !subclassFound) {
        issues.push(gone([...path, "subclassAssetId"]));
      }

      if (subclassFound && subclassFound.base.classAssetId !== found.asset.id) {
        const issue = { path: [...path, "subclassAssetId"], code: "WRONG_CLASS", message: "The subclass belongs to another class" };
        if (strict.has("classes")) throw new ConflictError("The character's choices are invalid", { issues: [issue] });
        issues.push(issue);
      }

      const subclass =
        subclassFound && subclassFound.base.classAssetId === found.asset.id
          ? await this.deps.subclasses.service.selectionPartOf(
              subclassFound,
              access,
              { choices: entry.subclassChoices, featureChoices: entry.subclassFeatureChoices },
              db,
            )
          : null;
      const resolved = await this.deps.classes.selection.resolveAssignment(found, {
        access,
        assignment: {
          level: entry.level,
          isStarting: index === 0,
          choices: entry.choices,
          featureChoices: entry.featureChoices,
          proficiencyChoices: entry.proficiencyChoices,
        },
        subclass,
        actor,
        pathPrefix: path,
        db,
        collect,
      });

      if (strict.has("classes") && resolved.issues.length > 0) {
        throw new ConflictError("The character's choices are invalid", { issues: resolved.issues });
      }

      issues.push(...resolved.issues.map(toSheetIssue));
      classHitPoints.push({ key: entry.key, code: found.characterClass.code, hitDie: resolved.hitDie, fixed: resolved.fixedHitPointsPerLevel });
      classLevels.push({
        hitDie: resolved.hitDie,
        level: resolved.level,
        firstLevelHitPoints: resolved.firstLevelHitPoints,
        fixedHitPointsPerLevel: resolved.fixedHitPointsPerLevel,
        hitPointRolls: entry.hitPointRolls,
      });
      proficiencies.push(
        ...resolved.proficiencies.map((entry) => ({
          proficiencyType: entry.proficiencyType,
          code: entry.code,
          assetId: entry.assetId,
          source: found.asset.id,
        })),
      );
      noteReplacements(replacing, resolved.features);
      features.push(
        ...resolved.features.map((feature) => ({
          source: feature.source,
          sourceAssetId: feature.sourceAssetId,
          grantKey: feature.grantKey,
          featureAssetId: feature.featureAssetId,
          level: feature.level,
          status: feature.status,
          resolved: feature.resolved,
        })),
      );
      castings.push(...resolved.spellcasting.map((entry) => ({ ...entry.profile, classLevel: entry.classLevel })));

      // The class's own casting, else its subclass's (a third caster), takes the spells the build chose.
      const primary = resolved.spellcasting.find((casting) => casting.source === "CLASS") ?? resolved.spellcasting[0];
      const previousEntry = input.previous?.classes.find((other) => other.key === entry.key) ?? null;
      if (primary) {
        castingInputs.push({
          classKey: entry.key,
          classIndex: index,
          source: primary.source,
          sourceAssetId: primary.sourceAssetId,
          classLevel: primary.classLevel,
          profile: primary.profile,
          cantrips: entry.cantrips ?? [],
          spells: entry.spells ?? [],
          grants: (subclass?.spellGrants ?? [])
            .filter((grant) => grant.level <= entry.level)
            .map((grant) => ({ spellAssetId: grant.spellAssetId, mode: grant.mode, sourceAssetId: subclass?.assetId ?? "" })),
          previous: previousEntry ? { cantrips: previousEntry.cantrips ?? [], spells: previousEntry.spells ?? [] } : null,
        });
      } else if ((entry.cantrips ?? []).length > 0 || (entry.spells ?? []).length > 0) {
        const issue = { path: [...path, "spells"], code: "NO_SPELLCASTING", message: "The class casts no spells" };
        if (strict.has("classes") && previousEntry === null) throw new ConflictError("The character's choices are invalid", { issues: [issue] });
        issues.push(issue);
      }
    }

    // Feats --------------------------------------------------------------------------------
    for (const [index, feat] of row.feats.entries()) {
      await this.resolveFeat(feat, ["feats", index], {
        part: "feats",
        guarded,
        characterLevel,
        actor,
        access,
        db,
        collect,
        features,
        replacing,
        strict,
        issues,
        featSpells,
        proficiencies,
        cappedIncreases,
      });
    }

    // Replacements across sources: the replaced features neither show as applied nor work.
    if (replacing.size > 0) {
      for (const [index, feature] of features.entries()) {
        if (feature.status === "APPLIED" && replacing.has(feature.featureAssetId)) features[index] = { ...feature, status: "REPLACED", resolved: null };
      }
      instances.splice(0, instances.length, ...instances.filter((instance) => !replacing.has(instance.found.asset.id)));
    }

    const featureSpells = await this.contentOfFeatures(instances, features, proficiencies, db);

    // The sheet without items first: its ability scores and proficiencies are what the items are
    // calculated with. Then the items' effects and granted features count, worn armor sets the
    // armor class, and the sheet is computed again.
    const sheetOf = (
      totals: ReturnType<FeaturesModuleDependencies["service"]["evaluateEffects"]>["totals"],
      values: InventoryValues | null,
    ) =>
      computeSheet({
        abilities: Object.fromEntries(ABILITIES.map((ability) => [ability, row.abilities[ability] ?? 10])) as Record<Ability, number>,
        abilityIncreases,
        cappedIncreases,
        totals,
        proficiencies,
        expertise: totals.grants
          .filter((grant) => grant.grantType === "EXPERTISE" && grant.value.startsWith("skill."))
          .map((grant) => grant.value.slice("skill.".length)),
        classes: classLevels,
        rulesetProficiencyBonus,
        walkingSpeed,
        movement,
        overrides: row.overrides,
        armor: values?.armor,
        speedPenalty: values?.speedPenalty,
      });
    const featureTotals = this.deps.features.service.evaluateEffects(instances).totals;
    const withoutItems = sheetOf(featureTotals, null);
    let sheet = withoutItems;
    let items: HeldItem[] = [];
    let values: InventoryValues = inventoryValues([], { strength: scoreOf(withoutItems, "str") });

    if (input.owner) {
      const itemInstances: FeatureInstance[] = [];
      const held = await this.resolveItems(input.owner, withoutItems, featureTotals, { characterLevel, access, db, issues, collect: (instance) => itemInstances.push(instance) });
      items = held.items;
      features.push(...held.features);
      values = inventoryValues(inventoryItemsOf(items), { strength: scoreOf(withoutItems, "str") });
      const totals = withItemTotals(this.deps.features.service.evaluateEffects([...instances, ...itemInstances]).totals, values.totals);
      sheet = sheetOf(totals, values);

      // Items that change strength or dexterity change what armor and weapons give: calculated again with them.
      if (scoreOf(sheet, "str") !== scoreOf(withoutItems, "str") || scoreOf(sheet, "dex") !== scoreOf(withoutItems, "dex")) {
        items = (await this.resolveItems(input.owner, sheet, totals, { characterLevel, access, db, issues: [] })).items;
        values = { ...inventoryValues(inventoryItemsOf(items), { strength: scoreOf(sheet, "str") }), totals: values.totals };
        sheet = sheetOf(totals, values);
      }
    }

    const spellPart = await this.resolveSpells(castingInputs, [...featSpells.map((entry) => ({ ...entry, source: "FEAT" as const })), ...featureSpells], sheet, {
      access,
      db,
      strict: strict.has("classes"),
      editionYear: ruleset.ruleset.editionYear,
    });
    issues.push(...spellPart.issues);

    const character: ResolvedCharacter = {
      sheet,
      size,
      creatureType,
      features,
      spellcasting: spellPart.spellcasting,
      spells: spellPart.spells,
      spellSlots: spellSlotsOf(castings, ruleset.spellSlotProgressions),
      editionYear: ruleset.ruleset.editionYear,
      items,
      classHitPoints,
      levelThresholds: ruleset.levelProgressions.map((entry) => ({ level: entry.characterLevel, experience: entry.experienceThreshold })),
      backgroundEquipment,
      attacks: withAttackBonuses(values.attacks, sheet.attackBonuses),
      itemSpells: values.itemSpells,
      carrying: values.carrying,
      issues,
    };

    return { character, readsScores: this.deps.features.service.readsAbilityScores(instances) };
  }

  /**
   * What the applied features of the build give beyond effects: skills, languages and items the
   * character is proficient with join `proficiencies`; the spells are returned, each with the
   * source that grants its feature.
   */
  private async contentOfFeatures(
    instances: readonly FeatureInstance[],
    features: readonly SheetFeature[],
    proficiencies: SheetProficiency[],
    db: AppDatabase,
  ): Promise<GivenSpell[]> {
    const given = await this.deps.features.service.contentGivenBy(instances, db);
    const items = await this.deps.items.service.findByAssetIds(db, [...new Set([...given.values()].flatMap((entry) => entry.itemAssetIds))]);
    const spells: GivenSpell[] = [];

    for (const [featureAssetId, entry] of given) {
      const granting = features.find((feature) => feature.featureAssetId === featureAssetId && feature.status !== "REPLACED");
      const proficient = (proficiencyType: SheetProficiency["proficiencyType"], code: string | null, assetId: string | null) =>
        proficiencies.push({ proficiencyType, code, assetId, source: granting?.sourceAssetId ?? featureAssetId });

      entry.skills.forEach((code) => proficient("SKILL", code, null));
      entry.languages.forEach((code) => proficient("LANGUAGE", code, null));
      entry.itemAssetIds.forEach((assetId) => {
        const category = items.get(assetId)?.item.category;
        if (category) proficient(category === "WEAPON" ? "WEAPON" : category === "ARMOR" || category === "SHIELD" ? "ARMOR" : "TOOL", null, assetId);
      });

      if (granting && granting.source !== "ITEM") {
        const { source, sourceAssetId } = granting;
        spells.push(...entry.spellAssetIds.map((spellAssetId) => ({ spellAssetId, source, sourceAssetId })));
      }
    }

    return spells.filter((spell, index) => spells.findIndex((other) => other.spellAssetId === spell.spellAssetId) === index);
  }

  /**
   * The items the character holds, each resolved for it in its state (held, equipped, attuned,
   * charges left) with the abilities and proficiencies of `sheet`; the features they grant while
   * they work go to `collect`. An item whose definition is gone or no longer parses gives nothing
   * and is an issue; so is one whose granted features refuse to resolve.
   */
  private async resolveItems(
    owner: { campaignId: string; assetId: string },
    sheet: ComputedSheet,
    totals: { grants: { grantType: string; value: string }[] },
    input: {
      characterLevel: number;
      access: ContentAccess;
      db: AppDatabase;
      issues: SheetIssue[];
      collect?: (instance: FeatureInstance) => void;
    },
  ): Promise<{ items: HeldItem[]; features: SheetFeature[] }> {
    const { db } = input;
    const rows = await this.deps.items.instances.listOwnedBy(db, { campaignId: owner.campaignId, ownerAssetId: owner.assetId });
    const definitions = await this.deps.items.service.findByAssetIds(
      db,
      rows.flatMap((row) => (row.baseItemAssetId === null ? [row.itemAssetId] : [row.itemAssetId, row.baseItemAssetId])),
    );
    const actor: ActorSnapshot = {
      characterLevel: input.characterLevel,
      sourceLevel: input.characterLevel,
      proficiencyBonus: sheet.proficiencyBonus.value,
      abilities: Object.fromEntries(sheet.abilities.map((entry) => [entry.ability, entry.score])),
      proficiencies: itemProficienciesOf({ armor: sheet.proficiencies.armor, weapons: sheet.proficiencies.weapons, grants: totals.grants }),
    };
    const items: HeldItem[] = [];
    const features: SheetFeature[] = [];

    for (const row of rows) {
      const found = definitions.get(row.itemAssetId) ?? null;
      const base = (row.baseItemAssetId && definitions.get(row.baseItemAssetId)) || null;
      const definition = found ? this.deps.items.service.definitionPartsOf(found) : null;
      const path = ["items", row.id];

      if (!found || !definition) {
        input.issues.push(found ? { path, code: "ITEM_INVALID", message: "The item's definition no longer parses" } : gone(path));
        items.push({ row, found, base, resolved: null });
        continue;
      }

      let resolved: ResolvedItem | null = null;
      try {
        resolved = await this.deps.items.service.resolve(found, {
          actor,
          state: { carried: true, equipped: row.equipped, attuned: row.attuned, currentCharges: row.currentCharges },
          attack: { twoHanded: false },
          definition,
          base,
          access: input.access,
          isVisible: () => true,
          db,
          collect: input.collect,
        });
      } catch (error) {
        // A granted feature that refuses to resolve leaves the item without effect, like a source of the build.
        const found = issuesOf(error);
        if (found === null) throw error;
        input.issues.push(...found.map((issue) => ({ ...issue, path: [...path, ...issue.path] })));
      }

      items.push({ row, found, base, resolved });

      for (const grant of resolved?.featureGrants ?? []) {
        if (!grant.active || !grant.resolved) continue;
        features.push({
          source: "ITEM",
          sourceAssetId: found.asset.id,
          grantKey: grant.key,
          featureAssetId: grant.featureAssetId,
          level: null,
          status: "APPLIED",
          resolved: grant.resolved,
        });
      }
    }

    return { items, features };
  }

  /**
   * The spells of the build: each casting class's cantrips and known or spellbook spells checked
   * against its list and table (`checkClassSpells`), spells subclasses give, spells feats and
   * features give or let the character choose; with each casting's save DC and attack bonus from the computed sheet. A
   * strict write refuses what it adds that doesn't fit; the rest are issues.
   */
  private async resolveSpells(
    inputs: readonly ClassCastingInput[],
    givenSpells: readonly GivenSpell[],
    sheet: ComputedSheet,
    run: { access: ContentAccess; db: AppDatabase; strict: boolean; editionYear: number },
  ): Promise<{ spellcasting: ResolvedCharacter["spellcasting"]; spells: CharacterSpell[]; issues: SheetIssue[] }> {
    const ids = [
      ...new Set([
        ...inputs.flatMap((input) => [...input.cantrips, ...input.spells, ...input.grants.map((grant) => grant.spellAssetId)]),
        ...givenSpells.map((entry) => entry.spellAssetId),
      ]),
    ];
    const found = ids.length > 0 ? await this.deps.spells.service.findByAssetIds(run.db, ids) : new Map();
    const lists =
      found.size > 0
        ? await this.deps.spells.service.listsOfSpells(
            [...found.values()],
            (assets) => run.access.readableIds("CATALOG", assets),
            run.db,
          )
        : new Map();
    const facts = new Map<string, SpellFacts>(
      [...found.values()].map(({ spell, asset }) => [
        asset.id,
        {
          spellAssetId: asset.id,
          spellId: spell.id,
          name: asset.title,
          level: spell.level,
          school: spell.school,
          concentration: spell.requiresConcentration,
          ritual: spell.isRitual,
          listAssetIds: (lists.get(asset.id) ?? []).map((list: { assetId: string }) => list.assetId),
        },
      ]),
    );
    const proficiencyBonus = sheet.proficiencyBonus.value;
    const spellcasting: ResolvedCharacter["spellcasting"] = [];
    const spells: CharacterSpell[] = [];
    const issues: SheetIssue[] = [];

    for (const input of inputs) {
      const checked = checkClassSpells(input, facts);
      const refused = checked.issues.filter((issue) => issue.isNew);
      if (run.strict && refused.length > 0) {
        throw new ConflictError("The character's choices are invalid", {
          issues: refused.map(({ path, code, message }) => ({ path, code, message })),
        });
      }
      issues.push(...checked.issues.map(({ path, code, message }) => ({ path, code, message })));
      spells.push(...checked.spells);
      if (checked.casting) {
        const listAssetId = checked.casting.spellListAssetId;
        const list = listAssetId ? await this.deps.spells.service.findReadableListByAsset(run.access, listAssetId, run.db) : null;
        const modifier = sheet.abilities.find((row) => row.ability === checked.casting?.spellcastingAbility)?.modifier ?? null;
        const { preparationMode, preparedSpells, maxSpellLevel } = checked.casting;
        const byAbility =
          preparedSpells === null && run.editionYear < 2024 && (preparationMode === "PREPARED" || preparationMode === "SPELLBOOK") && maxSpellLevel > 0;
        spellcasting.push({
          ...checked.casting,
          preparedSpells: byAbility ? preparedByAbility(input.profile, input.classLevel, modifier ?? 0) : preparedSpells,
          spellListId: list?.spellList.id ?? null,
          saveDc: modifier === null ? null : 8 + proficiencyBonus + modifier + sheet.spellBonuses.saveDc,
          attackBonus: modifier === null ? null : proficiencyBonus + modifier + sheet.spellBonuses.attack,
        });
      }
    }

    for (const entry of givenSpells) {
      const fact = facts.get(entry.spellAssetId);
      if (!fact) continue;
      spells.push({
        spellAssetId: fact.spellAssetId,
        spellId: fact.spellId,
        name: fact.name,
        level: fact.level,
        school: fact.school,
        concentration: fact.concentration,
        ritual: fact.ritual,
        origin: "GRANTED",
        source: entry.source,
        sourceAssetId: entry.sourceAssetId,
        classKey: null,
      });
    }

    return { spellcasting, spells, issues };
  }

  private async resolveFeat(
    feat: { featAssetId: string; choices: Record<string, string[]>; featureChoices: { grantKey: string; choiceKey: string; values: string[] }[] },
    path: (string | number)[],
    run: {
      part: CharacterPart;
      guarded: <T>(part: CharacterPart, path: (string | number)[], work: () => Promise<T>) => Promise<T | null>;
      characterLevel: number;
      actor: ActorSnapshot;
      access: ContentAccess;
      db: AppDatabase;
      collect: (instance: FeatureInstance) => void;
      features: SheetFeature[];
      replacing: Set<string>;
      strict: ReadonlySet<CharacterPart>;
      issues: SheetIssue[];
      featSpells: { spellAssetId: string; sourceAssetId: string }[];
      proficiencies: SheetProficiency[];
      cappedIncreases: FeatAbilityIncrease[];
    },
  ): Promise<void> {
    const found = (await this.deps.feats.service.findByAssetIds(run.db, [feat.featAssetId])).get(feat.featAssetId);

    if (!found) {
      run.issues.push(gone([...path, "featAssetId"]));
      return;
    }

    const definition = readFeatDefinition(found.feat);
    const result = await run.guarded(run.part, path, () =>
      this.deps.feats.selection.resolveFeat(found, {
        access: run.access,
        definition,
        isVisible: () => true,
        command: {
          characterLevel: run.characterLevel,
          choices: feat.choices,
          featureChoices: feat.featureChoices,
          actor: withoutLevels(run.actor),
        },
        db: run.db,
        collect: run.collect,
        stored: !run.strict.has(run.part),
        answersOpen: true,
      }),
    );

    if (result) {
      const given = featAnswersOf(definition, feat.choices);
      run.featSpells.push(...given.spellAssetIds.map((spellAssetId) => ({ spellAssetId, sourceAssetId: found.asset.id })));
      run.proficiencies.push(...given.proficiencies.map((entry) => ({ ...entry, source: found.asset.id })));
      run.cappedIncreases.push(...given.abilityIncreases);
    }

    noteReplacements(run.replacing, result?.grants ?? []);
    run.features.push(
      ...(result?.grants ?? []).map((grant) => ({
        source: "FEAT" as const,
        sourceAssetId: found.asset.id,
        grantKey: grant.key,
        featureAssetId: grant.featureAssetId,
        level: null,
        status: grant.status,
        resolved: grant.resolved,
      })),
    );
  }

  /**
   * What a write chooses anew (a species, class, subclass, background, feat not stored before)
   * must be content the writer may use in the campaign: readable in the catalog (404 otherwise)
   * and active (409). What the character keeps may have been archived since.
   */
  private async assertChosenAnew(
    row: CharacterBuild,
    previous: CharacterBuild | null,
    strict: ReadonlySet<CharacterPart>,
    access: ContentAccess,
    db: AppDatabase,
  ): Promise<void> {
    if (strict.size === 0) return;

    const named = (from: CharacterBuild | null) => sourcesOf(from);
    const before = new Set(named(previous).map((source) => source.assetId));
    const anew = named(row).filter((source) => strict.has(source.part) && !before.has(source.assetId));

    if (anew.length === 0) return;

    const assets = await this.deps.findAssets(
      anew.map((source) => source.assetId),
      db,
    );
    const readable = await access.readableIds("CATALOG", [...assets.values()]);

    for (const source of anew) {
      const asset = assets.get(source.assetId);

      if (!asset || !readable.has(asset.id) || asset.assetType !== source.type) {
        throw new NotFoundError("Content not found", { path: source.path });
      }

      if (asset.status !== "ACTIVE") {
        throw new ConflictError("Only active content can be chosen", {
          issues: [{ path: source.path, code: "NOT_ACTIVE", message: "Only active content can be chosen" }],
        });
      }
    }
  }
}

/** Every piece of content a character names as one of its sources, with the part and path naming it. */
export function sourcesOf(row: Pick<CharacterRow, CharacterPart> | null): {
  part: CharacterPart;
  type: SourceType;
  assetId: string;
  path: (string | number)[];
}[] {
  if (!row) return [];

  return [
    ...(row.species
      ? [
          { part: "species" as const, type: "SPECIES" as const, assetId: row.species.speciesAssetId, path: ["species", "speciesAssetId"] },
          ...row.species.variantAssetIds.map((assetId, index) => ({
            part: "species" as const,
            type: "SPECIES_VARIANT" as const,
            assetId,
            path: ["species", "variantAssetIds", index],
          })),
        ]
      : []),
    ...(row.background
      ? [
          {
            part: "background" as const,
            type: "BACKGROUND" as const,
            assetId: row.background.backgroundAssetId,
            path: ["background", "backgroundAssetId"],
          },
          ...Object.entries(row.background.featChoices).map(([key, assetId]) => ({
            part: "background" as const,
            type: "FEAT" as const,
            assetId,
            path: ["background", "featChoices", key],
          })),
        ]
      : []),
    ...row.classes.flatMap((entry, index) => [
      { part: "classes" as const, type: "CLASS" as const, assetId: entry.classAssetId, path: ["classes", index, "classAssetId"] },
      ...(entry.subclassAssetId
        ? [
            {
              part: "classes" as const,
              type: "SUBCLASS" as const,
              assetId: entry.subclassAssetId,
              path: ["classes", index, "subclassAssetId"],
            },
          ]
        : []),
      ...(["cantrips", "spells"] as const).flatMap((field) =>
        (entry[field] ?? []).map((assetId, position) => ({
          part: "classes" as const,
          type: "SPELL" as const,
          assetId,
          path: ["classes", index, field, position],
        })),
      ),
    ]),
    ...row.feats.map((feat, index) => ({
      part: "feats" as const,
      type: "FEAT" as const,
      assetId: feat.featAssetId,
      path: ["feats", index, "featAssetId"],
    })),
  ];
}

/** The rule modules' resolve inputs take the actor without the levels they set themselves. */
/** An ability score of a computed sheet. */
function scoreOf(sheet: ComputedSheet, ability: Ability): number {
  return sheet.abilities.find((entry) => entry.ability === ability)?.score ?? 10;
}

/** Held items as the inventory calculation takes them. */
function inventoryItemsOf(items: readonly HeldItem[]): InventoryItem[] {
  return items.flatMap(({ row, found, base, resolved }) => {
    if (!found) return [];
    const item = withBaseItem(found.item, base?.item ?? null);

    return [
      {
        instanceId: row.id,
        itemAssetId: row.itemAssetId,
        name: row.customName ?? found.asset.title,
        quantity: row.quantity,
        equipped: row.equipped,
        weight: item.weight,
        category: item.category,
        versatileDiceFaces: item.versatileDiceFaces,
        resolved,
      },
    ];
  });
}

function withoutLevels(actor: ActorSnapshot): Omit<ActorSnapshot, "characterLevel" | "sourceLevel" | "classLevel"> {
  const rest = { ...actor };
  delete rest.characterLevel;
  delete rest.sourceLevel;
  delete rest.classLevel;
  return rest;
}

function gone(path: (string | number)[]): SheetIssue {
  return { path, code: "SOURCE_MISSING", message: "The content no longer exists" };
}

function toSheetIssue(issue: ProgressionIssue): SheetIssue {
  return issue;
}


/**
 * The issues a rule module's refusal names (409 with `details.issues`, 400 of the features
 * module), as sheet issues; null for any other error, which is passed on.
 */
function issuesOf(error: unknown): SheetIssue[] | null {
  if (!(error instanceof ConflictError) && !(error instanceof ValidationError)) return null;

  const details = (error as AppError).details as { issues?: unknown } | unknown[] | null;
  const list = Array.isArray(details) ? details : Array.isArray((details as { issues?: unknown } | null)?.issues) ? ((details as { issues: unknown[] }).issues) : [];
  const code = error instanceof ConflictError ? "CHOICE_INVALID" : "FEATURE_ANSWERS";

  if (list.length === 0) return [{ path: [], code, message: error.message }];

  return list.map((item) => {
    const issue = item as { path?: unknown; code?: unknown; message?: unknown };
    return {
      path: Array.isArray(issue.path) ? (issue.path as (string | number)[]) : [],
      code: typeof issue.code === "string" ? issue.code : code,
      message: typeof issue.message === "string" ? issue.message : error.message,
    };
  });
}

/** Notes the targets of replacements that apply (resolved); one that can't be resolved replaces nothing. */
function noteReplacements(
  replacing: Set<string>,
  grants: readonly { operation: string; targetFeatureAssetId: string | null; status: string; resolved: unknown }[],
): void {
  for (const grant of grants) {
    if (grant.operation === "REPLACE" && grant.targetFeatureAssetId !== null && grant.status === "APPLIED" && grant.resolved !== null) {
      replacing.add(grant.targetFeatureAssetId);
    }
  }
}
