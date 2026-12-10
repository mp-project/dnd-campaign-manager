import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto } from "#core/http/dto";
import { CHALLENGE_RATINGS, type ChallengeRating } from "#core/rules/vocabulary";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import {
  type ResponseStatBlockDto,
  ResponseStatBlockSchema,
  type ResponseTraitDto,
  ResponseTraitSchema,
} from "#src/modules/actors/index";
import { MonsterBaseSchema, MonsterLootSchema } from "#src/modules/monsters/domain/dto/BaseMonsterDto";
import type { MonsterWithAsset } from "#src/modules/monsters/domain/repository/MonstersRepository";

/** HTML rendered by the server from Markdown; raw HTML and script links never get through. */
const htmlDto = z.string();

/** The loot as stored, each item with its current name (null when it no longer exists). */
const ResponseMonsterLootSchema = MonsterLootSchema.extend({
  items: z.array(
    MonsterLootSchema.shape.items.unwrap().element.extend({ name: z.string().nullable() }),
  ),
});

/**
 * View for GMs, editors and administrators. `version` and the audit fields belong to the monster,
 * `assetVersion` to its asset and `statBlock.version` to its stat block; changes send them back.
 * `experience` is the one that counts: the given experience points or those of the challenge rating.
 */
export const ResponseMonsterFullSchema = baseEntityResponseDto
  .extend(
    MonsterBaseSchema.pick({
      assetId: true,
      campaignId: true,
      name: true,
      summary: true,
      status: true,
      challengeRating: true,
      experiencePoints: true,
      habitats: true,
      epithet: true,
      description: true,
      gmNotes: true,
      sourceRef: true,
      knowledge: true,
      revealedSections: true,
    }).shape,
  )
  .extend({
    view: z.literal("FULL"),
    assetVersion: z.number().int().positive(),
    experience: z.number().int().min(0),
    descriptionHtml: htmlDto,
    loot: ResponseMonsterLootSchema,
    statBlock: ResponseStatBlockSchema,
  });

export const ResponseUpdateMonsterSchema = ResponseMonsterFullSchema.extend({
  merged: z.array(z.string()),
});

const statBlockShape = ResponseStatBlockSchema.shape;

/**
 * What players read of the stat block at `FULL` knowledge: each area only once revealed (else
 * null). Hit points, ability scores and the rest never leave the server.
 */
const PlayerStatBlockSchema = z.strictObject({
  armorClass: z.strictObject({ value: z.number().int(), note: z.string().nullable() }).nullable(),
  defenses: statBlockShape.defenses.nullable(),
  speeds: statBlockShape.speeds.nullable(),
  senses: statBlockShape.senses.nullable(),
  traits: z.array(ResponseTraitSchema).nullable(),
  actions: z.array(ResponseTraitSchema).nullable(),
  legendaryActions: z.number().int().nullable(),
});

/**
 * View for players, also the content of a share. Strict, so nothing else can leave the server.
 * Size and type are what anybody sees; `KNOWN` adds what the creature is (alignment, challenge
 * rating, habitats, languages), `FULL` the revealed areas of its stat block.
 */
const ResponseMonsterPlayerSchema = MonsterBaseSchema.pick({
  id: true,
  assetId: true,
  name: true,
  summary: true,
  epithet: true,
  knowledge: true,
})
  .extend({
    view: z.literal("PLAYER"),
    updatedAt: isoDateTimeDto,
    descriptionHtml: htmlDto,
    size: statBlockShape.size,
    creatureType: statBlockShape.creatureType,
    creatureSubtype: statBlockShape.creatureSubtype,
    /** From `KNOWN` on; null before. */
    alignment: statBlockShape.alignment,
    challengeRating: MonsterBaseSchema.shape.challengeRating.nullable(),
    habitats: MonsterBaseSchema.shape.habitats.nullable(),
    languages: statBlockShape.languages.nullable(),
    /** At `FULL` knowledge; null before. */
    statBlock: PlayerStatBlockSchema.nullable(),
  });

export const ResponseMonsterSchema = z.discriminatedUnion("view", [
  ResponseMonsterFullSchema,
  ResponseMonsterPlayerSchema,
]);

/** List entry for GMs and editors: enough to show, filter and act. */
const ResponseMonsterListItemFullSchema = ResponseMonsterFullSchema.pick({
  view: true,
  id: true,
  version: true,
  updatedAt: true,
  assetId: true,
  assetVersion: true,
  name: true,
  summary: true,
  status: true,
  challengeRating: true,
  experience: true,
  habitats: true,
  epithet: true,
  knowledge: true,
}).extend({
  size: statBlockShape.size,
  creatureType: statBlockShape.creatureType,
  armorClass: z.number().int(),
  hitPoints: z.number().int().nullable(),
});

const ResponseMonsterListItemPlayerSchema = ResponseMonsterPlayerSchema.pick({
  view: true,
  id: true,
  updatedAt: true,
  assetId: true,
  name: true,
  summary: true,
  epithet: true,
  knowledge: true,
  size: true,
  creatureType: true,
  challengeRating: true,
  habitats: true,
});

/** Every monster the viewer reads in one answer, by name. */
export const ResponseMonsterListSchema = z.strictObject({
  data: z.array(
    z.discriminatedUnion("view", [ResponseMonsterListItemFullSchema, ResponseMonsterListItemPlayerSchema]),
  ),
});

/** The player view on its own, for shares (`ContentPlayerView.schema`). */
export const MonsterPlayerViewSchema = ResponseMonsterPlayerSchema;

export type ResponseMonsterFullDto = z.infer<typeof ResponseMonsterFullSchema>;
export type ResponseMonsterPlayerDto = z.infer<typeof ResponseMonsterPlayerSchema>;
export type ResponseMonsterDto = z.infer<typeof ResponseMonsterSchema>;
export type ResponseMonsterListDto = z.infer<typeof ResponseMonsterListSchema>;

/** A monster with its stat block (as answers carry it) and the names of its loot items. */
export type MonsterView = MonsterWithAsset & { statBlock: ResponseStatBlockDto; itemNames: ReadonlyMap<string, string> };

/** The experience a defeated monster is worth. */
export function experienceOf(monster: MonsterWithAsset["monster"]): number {
  return monster.experiencePoints ?? CHALLENGE_RATINGS[monster.challengeRating as ChallengeRating].experience;
}

function lootOf(view: MonsterView): ResponseMonsterFullDto["loot"] {
  const loot = MonsterLootSchema.parse(view.monster.loot);

  return {
    items: loot.items.map((item) => ({ ...item, name: view.itemNames.get(item.itemAssetId) ?? null })),
    coins: loot.coins,
  };
}

export function toMonsterFullResponse(view: MonsterView): ResponseMonsterFullDto {
  const { monster, asset } = view;

  return {
    view: "FULL",
    id: monster.id,
    version: monster.version,
    createdAt: monster.createdAt.toISOString(),
    updatedAt: monster.updatedAt.toISOString(),
    deletedAt: monster.deletedAt?.toISOString() ?? null,
    createdBy: monster.createdBy,
    updatedBy: monster.updatedBy,
    assetId: monster.assetId,
    assetVersion: asset.version,
    campaignId: monster.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    challengeRating: monster.challengeRating as ChallengeRating,
    experiencePoints: monster.experiencePoints,
    experience: experienceOf(monster),
    habitats: monster.habitats as ResponseMonsterFullDto["habitats"],
    epithet: monster.epithet,
    description: monster.description,
    descriptionHtml: renderSafeMarkdown("MARKDOWN", monster.description),
    gmNotes: monster.gmNotes,
    loot: lootOf(view),
    sourceRef: monster.sourceRef as ResponseMonsterFullDto["sourceRef"],
    knowledge: monster.knowledge,
    revealedSections: monster.revealedSections as ResponseMonsterFullDto["revealedSections"],
    statBlock: view.statBlock,
  };
}

function playerStatBlockOf(view: MonsterView): ResponseMonsterPlayerDto["statBlock"] {
  if (view.monster.knowledge !== "FULL") {
    return null;
  }

  const block = view.statBlock;
  const revealed = new Set(view.monster.revealedSections);
  const traitsOf = (wanted: (trait: ResponseTraitDto) => boolean) => block.traits.filter(wanted);

  return {
    armorClass: revealed.has("ARMOR_CLASS")
      ? { value: block.derived.armorClass, note: block.combat.armorClassNote }
      : null,
    defenses: revealed.has("DEFENSES") ? block.defenses : null,
    speeds: revealed.has("SPEEDS_SENSES") ? block.speeds : null,
    senses: revealed.has("SPEEDS_SENSES") ? block.senses : null,
    traits: revealed.has("TRAITS") ? traitsOf((trait) => trait.kind === "TRAIT") : null,
    actions: revealed.has("ACTIONS") ? traitsOf((trait) => trait.kind !== "TRAIT") : null,
    legendaryActions: revealed.has("ACTIONS") ? block.combat.legendaryActions : null,
  };
}

export function toMonsterPlayerResponse(view: MonsterView): ResponseMonsterPlayerDto {
  const { monster, asset, statBlock } = view;
  const known = monster.knowledge !== "APPEARANCE";

  return {
    view: "PLAYER",
    id: monster.id,
    assetId: monster.assetId,
    name: asset.title,
    summary: asset.summary,
    epithet: monster.epithet,
    knowledge: monster.knowledge,
    updatedAt: monster.updatedAt.toISOString(),
    descriptionHtml: renderSafeMarkdown("MARKDOWN", monster.description),
    size: statBlock.size,
    creatureType: statBlock.creatureType,
    creatureSubtype: statBlock.creatureSubtype,
    alignment: known ? statBlock.alignment : null,
    challengeRating: known ? (monster.challengeRating as ChallengeRating) : null,
    habitats: known ? (monster.habitats as ResponseMonsterFullDto["habitats"]) : null,
    languages: known ? statBlock.languages : null,
    statBlock: playerStatBlockOf(view),
  };
}

export function toMonsterListItemFull(view: MonsterView): ResponseMonsterListDto["data"][number] {
  const { monster, asset, statBlock } = view;

  return {
    view: "FULL",
    id: monster.id,
    version: monster.version,
    updatedAt: monster.updatedAt.toISOString(),
    assetId: monster.assetId,
    assetVersion: asset.version,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    challengeRating: monster.challengeRating as ChallengeRating,
    experience: experienceOf(monster),
    habitats: monster.habitats as ResponseMonsterFullDto["habitats"],
    epithet: monster.epithet,
    knowledge: monster.knowledge,
    size: statBlock.size,
    creatureType: statBlock.creatureType,
    armorClass: statBlock.derived.armorClass,
    hitPoints: statBlock.derived.hitPoints,
  };
}

export function toMonsterListItemPlayer(view: MonsterView): ResponseMonsterListDto["data"][number] {
  const player = toMonsterPlayerResponse(view);

  return {
    view: "PLAYER",
    id: player.id,
    updatedAt: player.updatedAt,
    assetId: player.assetId,
    name: player.name,
    summary: player.summary,
    epithet: player.epithet,
    knowledge: player.knowledge,
    size: player.size,
    creatureType: player.creatureType,
    challengeRating: player.challengeRating,
    habitats: player.habitats,
  };
}
