import type { ContentTranslations } from "#core/content/translations";
import { CHALLENGE_RATINGS, challengeValue, type ChallengeRating } from "#core/rules/vocabulary";
import type { ExportRecord } from "#src/modules/import-export/exports/CampaignExports";

/** A value a preview carries: what the stored row holds, never a text written for one language. */
type PreviewValue = string | number | boolean | null | PreviewValue[] | { [key: string]: PreviewValue };

/**
 * One piece of content as a package's page shows it before anybody takes it over: its name, short
 * text, the values that tell what it is (`facts`, per kind, codes and numbers the page words) and its
 * description. Game master notes and secrets stay out; `secret` only says that there is one.
 */
export type PackagePreview = {
  assetId: string;
  name: string;
  summary: string | null;
  facts: Record<string, PreviewValue>;
  /** Markdown with mentions turned into plain names, cut to `DESCRIPTION_LIMIT` characters. */
  description: string | null;
  secret: boolean;
  /** Name, summary and description in the languages the content is translated into; null where the original stands. */
  translations?: Partial<Record<string, { name: string | null; summary: string | null; description: string | null }>>;
};

/** What a whole campaign holds, so its page tells whether it is worth taking over. */
export type PackageOverview = {
  challenge: { min: string; max: string } | null;
  levels: { min: number; max: number } | null;
  quests: Record<string, number>;
  encounters: number;
  storylines: number;
  acts: number;
  scenes: number;
  endings: number;
};

const DESCRIPTION_LIMIT = 1_500;
const MENTION = /@\[([^\]]+)\]\([^)]*\)/g;

/** Names of content the previews name (a person's place, a background's feat), by asset id. */
type PreviewLookup = {
  nameOf: (assetId: unknown) => string | null;
  /** A row of another file by its id (a monster's stat block in `actors`). */
  related: (file: string, id: unknown) => ExportRecord | undefined;
  /** A row of another file naming this asset (a person's stat block). */
  byAsset: (file: string, assetId: string) => ExportRecord | undefined;
};

function text(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const plain = value.replace(MENTION, "$1").trim();

  return plain.length > DESCRIPTION_LIMIT ? `${plain.slice(0, DESCRIPTION_LIMIT).trimEnd()} …` : plain;
}

const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? (value.filter((entry) => entry && typeof entry === "object") as Record<string, unknown>[]) : [];
const object = (value: unknown): Record<string, unknown> => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});

/** The dice of an expression at its lowest level: a constant, or the constant a sum starts with. */
function baseCount(expression: unknown): number | null {
  const node = object(expression);

  if (node.type === "CONST" && typeof node.value === "number") return node.value;
  if (node.type === "ADD") return baseCount(list(node.args)[0]);
  return null;
}

function spellFacts(record: ExportRecord): Record<string, PreviewValue> {
  const effects = list(record.effects);
  const dice = (type: string) =>
    effects.flatMap((effect) => {
      const payload = object(effect.payload);
      const roll = object(payload.dice);
      const count = baseCount(roll.count);

      return payload.type === type && count !== null && typeof roll.faces === "number"
        ? [{ count, faces: roll.faces, damageType: (payload.damageType as string | undefined) ?? null }]
        : [];
    });
  const area = list(record.targets).map((target) => object(target.area)).find((candidate) => candidate.shape);
  const save = effects.find((effect) => effect.resolution === "SAVING_THROW");

  return {
    level: record.level as number,
    school: record.school as string,
    castingTimeType: record.castingTimeType as string,
    castingTimeAmount: (record.castingTimeAmount as number | null) ?? null,
    isRitual: Boolean(record.isRitual),
    rangeType: record.rangeType as string,
    rangeDistance: (record.rangeDistance as number | null) ?? null,
    rangeUnit: (record.rangeUnit as string | null) ?? null,
    durationType: record.durationType as string,
    durationAmount: (record.durationAmount as number | null) ?? null,
    durationUnit: (record.durationUnit as string | null) ?? null,
    requiresConcentration: Boolean(record.requiresConcentration),
    componentVerbal: Boolean(record.componentVerbal),
    componentSomatic: Boolean(record.componentSomatic),
    componentMaterial: Boolean(record.componentMaterial),
    damage: dice("DAMAGE"),
    healing: dice("HEAL"),
    saveAbility: (save?.saveAbility as string | undefined) ?? null,
    attack: effects.some((effect) => String(effect.resolution).endsWith("SPELL_ATTACK")),
    area: area ? { shape: area.shape as string, size: (area.size as number | null) ?? null, unit: (area.unit as string | null) ?? null } : null,
    higherLevels: text(record.higherLevelDescription),
  };
}

function itemFacts(record: ExportRecord): Record<string, PreviewValue> {
  const pick = (...keys: string[]) => Object.fromEntries(keys.map((key) => [key, (record[key] ?? null) as PreviewValue]));

  return {
    ...pick(
      "category",
      "rarity",
      "isMagical",
      "attunementMode",
      "costAmount",
      "costCurrency",
      "weight",
      "damageDiceCount",
      "damageDiceFaces",
      "damageFixed",
      "damageType",
      "weaponProperties",
      "rangeNormal",
      "rangeLong",
      "armorCategory",
      "baseArmorClass",
      "magicBonus",
      "chargesMaximum",
    ),
    effects: list(record.effects).length,
  };
}

function monsterFacts(record: ExportRecord, lookup: PreviewLookup): Record<string, PreviewValue> {
  const actor = lookup.related("actors", record.actorId);
  const combat = object(actor?.combat);
  const walk = list(actor?.speeds).find((speed) => speed.mode === "WALK");

  return {
    challengeRating: record.challengeRating as string,
    habitats: (record.habitats as string[] | null) ?? [],
    epithet: (record.epithet as string | null) ?? null,
    size: (actor?.size as string | undefined) ?? null,
    creatureType: (actor?.creatureType as string | undefined) ?? null,
    alignment: (actor?.alignment as string | undefined) ?? null,
    armorClass: (combat.armorClass as number | undefined) ?? null,
    hitPoints: (combat.hitPointMaximum as number | undefined) ?? null,
    hitPointFormula: (combat.hitPointFormula as string | undefined) ?? null,
    speed: (walk?.feet as number | undefined) ?? null,
    otherSpeeds: list(actor?.speeds)
      .filter((speed) => speed.mode !== "WALK" && typeof speed.feet === "number" && speed.feet > 0)
      .map((speed) => ({ mode: speed.mode as string, feet: speed.feet as number })),
  };
}

function npcFacts(record: ExportRecord, lookup: PreviewLookup): Record<string, PreviewValue> {
  return {
    role: record.role as string,
    roleLabel: (record.roleLabel as string | null) ?? null,
    epithet: (record.epithet as string | null) ?? null,
    species: lookup.nameOf(record.speciesAssetId) ?? ((record.speciesText as string | null) ?? null),
    location: lookup.nameOf(record.locationAssetId),
    appearance: text(record.appearance),
    statBlock: Boolean(lookup.byAsset("actors", record.assetId as string)),
    level: (record.level as number | null) ?? null,
  };
}

function questFacts(record: ExportRecord, lookup: PreviewLookup): Record<string, PreviewValue> {
  const levels = list(record.prerequisites).filter((entry) => entry.kind === "LEVEL" && typeof entry.level === "number");

  return {
    type: record.type as string,
    giver: lookup.nameOf(record.giverAssetId),
    location: lookup.nameOf(record.locationAssetId),
    goals: list(record.goals).filter((goal) => !goal.hidden).length,
    level: levels.length ? Math.max(...levels.map((entry) => entry.level as number)) : null,
    experience: (object(record.rewards).experience as number | undefined) ?? null,
    repeatable: Boolean(record.repeatable),
  };
}

function encounterFacts(record: ExportRecord, lookup: PreviewLookup): Record<string, PreviewValue> {
  return {
    type: record.type as string,
    location: lookup.nameOf(record.locationAssetId),
    opponents: list(record.monsters).reduce((sum, entry) => sum + (typeof entry.count === "number" ? entry.count : 0), 0),
    challenges: list(record.challenges).length,
    phases: list(record.phases).length,
  };
}

function backgroundFacts(record: ExportRecord, lookup: PreviewLookup): Record<string, PreviewValue> {
  const skills = list(record.proficiencyGrants)
    .filter((grant) => grant.type === "SKILL" && grant.selectionMode === "FIXED")
    .flatMap((grant) => list(grant.options).map((option) => option.code as string));
  const feat = list(record.featGrants).find((grant) => grant.featAssetId);

  return {
    abilities: (object(record.abilityRule).allowedAbilities as string[] | undefined) ?? [],
    skills,
    feat: feat ? lookup.nameOf(feat.featAssetId) : null,
  };
}

function classFacts(record: ExportRecord): Record<string, PreviewValue> {
  const spellcasting = object(record.spellcasting);

  return {
    hitDie: record.hitDie as number,
    primaryAbilities: (object(record.primaryAbilities).abilities as string[] | undefined) ?? [],
    maximumLevel: record.maximumLevel as number,
    subclassLevel: (record.subclassSelectionLevel as number | null) ?? null,
    castingType: (spellcasting.castingType as string | undefined) ?? null,
    castingAbility: (spellcasting.spellcastingAbility as string | undefined) ?? null,
  };
}

function speciesFacts(record: ExportRecord): Record<string, PreviewValue> {
  const base = list(record.movementModes).find((mode) => mode.isBase) ?? list(record.movementModes).find((mode) => mode.mode === "WALK");

  return {
    creatureType: (record.creatureType as string | null) ?? null,
    sizes: list(record.sizeOptions).map((option) => option.size as string),
    speed: (base?.distanceFeet as number | undefined) ?? null,
  };
}

/** The values a kind shows; kinds without own values show name, short text and description. */
function factsOf(file: string, record: ExportRecord, lookup: PreviewLookup): Record<string, PreviewValue> {
  switch (file) {
    case "spells":
      return spellFacts(record);
    case "items":
      return itemFacts(record);
    case "monsters":
      return monsterFacts(record, lookup);
    case "npcs":
      return npcFacts(record, lookup);
    case "locations":
      return { type: record.locationType as string, epithet: (record.epithet as string | null) ?? null, parent: lookup.nameOf(lookup.related("locations", record.parentId)?.assetId) };
    case "factions":
      return {
        type: record.type as string,
        epithet: (record.epithet as string | null) ?? null,
        motto: (record.motto as string | null) ?? null,
        approxMembers: (record.approxMembers as number | null) ?? null,
        seat: lookup.nameOf(record.seatLocationAssetId),
      };
    case "quests":
      return questFacts(record, lookup);
    case "encounters":
      return encounterFacts(record, lookup);
    case "feats":
      return {
        category: record.category as string,
        minimumLevel: (record.minimumCharacterLevel as number | null) ?? null,
        repeatable: object(record.repeatability).mode !== "ONCE",
      };
    case "backgrounds":
      return backgroundFacts(record, lookup);
    case "classes":
      return classFacts(record);
    case "species":
      return speciesFacts(record);
    case "spell-lists":
      return { spells: Array.isArray(record.spellIds) ? record.spellIds.length : 0 };
    case "storylines":
      return { structure: record.structure as string, acts: list(record.acts).length };
    case "storyline-sections":
      return { kind: record.kind as string, endKind: (record.endKind as string | null) ?? null };
    case "playlists":
      return { mood: (record.mood as string | null) ?? null };
    case "sounds":
      return { kind: record.kind as string };
    case "features":
      return { featureType: (record.featureType as string | null) ?? null };
    default:
      return {};
  }
}

/** The preview of one record of a content file. */
export function previewOf(
  file: string,
  record: ExportRecord,
  asset: { name: string; summary: string | null; translations: ContentTranslations },
  lookup: PreviewLookup,
): PackagePreview {
  const translations = Object.entries(asset.translations).flatMap(([language, translation]) =>
    translation ? [[language, { name: translation.title, summary: translation.summary, description: text(translation.texts.description) }] as const] : [],
  );

  return {
    assetId: record.assetId as string,
    name: asset.name,
    summary: asset.summary,
    facts: factsOf(file, record, lookup),
    description: text(record.description),
    secret: typeof record.secret === "string" && record.secret.trim().length > 0,
    ...(translations.length > 0 ? { translations: Object.fromEntries(translations) } : {}),
  };
}

/** What a campaign's content adds up to: challenge and level range, quests by kind, the plot's size. */
export function overviewOf(rows: ReadonlyMap<string, readonly ExportRecord[]>): PackageOverview {
  const ratings = (rows.get("monsters") ?? [])
    .map((row) => row.challengeRating as string)
    .filter((rating): rating is ChallengeRating => rating in CHALLENGE_RATINGS)
    .sort((left, right) => challengeValue(left) - challengeValue(right));
  const levels = (rows.get("quests") ?? []).flatMap((row) =>
    list(row.prerequisites).flatMap((entry) => (entry.kind === "LEVEL" && typeof entry.level === "number" ? [entry.level] : [])),
  );
  const quests: Record<string, number> = {};

  for (const row of rows.get("quests") ?? []) quests[row.type as string] = (quests[row.type as string] ?? 0) + 1;
  const sections = rows.get("storyline-sections") ?? [];

  return {
    challenge: ratings.length ? { min: ratings[0] as string, max: ratings[ratings.length - 1] as string } : null,
    levels: levels.length ? { min: Math.min(...levels), max: Math.max(...levels) } : null,
    quests,
    encounters: (rows.get("encounters") ?? []).length,
    storylines: (rows.get("storylines") ?? []).length,
    acts: (rows.get("storylines") ?? []).reduce((sum, row) => sum + list(row.acts).length, 0),
    scenes: sections.filter((row) => row.kind !== "END").length,
    endings: sections.filter((row) => row.kind === "END").length,
  };
}
