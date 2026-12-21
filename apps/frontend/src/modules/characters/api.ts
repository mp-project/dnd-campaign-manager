import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type CharacterListItem = ApiData<"listCharacters">["data"][number];
type Character = ApiData<"getCharacter">;
export type FullCharacter = Extract<Character, { view: "FULL" }>;
type CharacterPreview = ApiData<"previewCharacter">;
export type CharacterChoice = CharacterPreview["choices"][number];
export type CharacterSheet = CharacterPreview["computed"]["sheet"];
export type SheetValue = CharacterSheet["armorClass"];

type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type CreateCharacterBody = BodyOf<"createCharacter">;
export type UpdateCharacterBody = BodyOf<"updateCharacter">;
export type PreviewCharacterBody = BodyOf<"previewCharacter">;
export type CharacterState = FullCharacter["state"];
export type CharacterCasting = FullCharacter["computed"]["spellcasting"][number];
export type CharacterSpell = FullCharacter["computed"]["spells"][number];
type ResolveSpellBody = BodyOf<"resolveSpell">;
export type StateCommand = BodyOf<"changeCharacterState">;
type GroupRestBody = BodyOf<"restCharacterGroup">;
export type InventoryEntry = FullCharacter["inventory"][number];
export type SheetAttack = FullCharacter["computed"]["attacks"][number];
type AddInventoryBody = BodyOf<"addCharacterInventoryItem">;
export type InventoryCommand = BodyOf<"changeCharacterInventoryItem">;

type ListQuery = NonNullable<operations["listCharacters"]["parameters"]["query"]>;

/** The campaign's characters; those of other players in the group's short view. */
export function listCharacters(campaignId: string, query: ListQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/characters", { params: { path: { campaignId }, query } }));
}

export function getCharacter(campaignId: string, characterId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/characters/{characterId}", { params: { path: { campaignId, characterId } } }),
  );
}

/** Computes a build without storing it: names, sheet and every choice it asks. */
export function previewCharacter(campaignId: string, body: PreviewCharacterBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/characters/preview", { params: { path: { campaignId } }, body }));
}

export function createCharacter(campaignId: string, body: CreateCharacterBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/characters", { params: { path: { campaignId } }, body }));
}

/** Sends both versions of the last answer: the character's and its asset's. */
export function updateCharacter(campaignId: string, characterId: string, body: UpdateCharacterBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/characters/{characterId}", {
      params: { path: { campaignId, characterId } },
      body,
    }),
  );
}

/** Archives a character; it can be restored. */
export function archiveCharacter(campaignId: string, characterId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/characters/{characterId}", {
      params: { path: { campaignId, characterId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreCharacter(campaignId: string, characterId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/characters/{characterId}/restore", {
      params: { path: { campaignId, characterId } },
      body: { expectedAssetVersion },
    }),
  );
}

/** One change of a character's live state (amounts are deltas); answers the new state. */
export function changeCharacterState(campaignId: string, characterId: string, body: StateCommand) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/characters/{characterId}/state", {
      params: { path: { campaignId, characterId } },
      body,
    }),
  );
}

/** The game master lets the group's characters rest; dead ones are left out. */
export function restGroup(campaignId: string, body: GroupRestBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/characters/rest", { params: { path: { campaignId } }, body }));
}

/** What a spell does when cast at a slot level by this caster (dice, damage, healing); stores nothing. */
export function resolveSpell(campaignId: string, spellId: string, body: ResolveSpellBody) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/catalog/spells/{spellId}/resolve", { params: { path: { campaignId, spellId } }, body }),
  );
}

/** An item of the compendium into the character's inventory; answers the whole character. */
export function addInventoryItem(campaignId: string, characterId: string, body: AddInventoryBody) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/characters/{characterId}/inventory", {
      params: { path: { campaignId, characterId } },
      body,
    }),
  );
}

/** One change of an item the character holds (with the item's version); answers the whole character. */
export function changeInventoryItem(campaignId: string, characterId: string, instanceId: string, body: InventoryCommand) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/characters/{characterId}/inventory/{instanceId}", {
      params: { path: { campaignId, characterId, instanceId } },
      body,
    }),
  );
}

export type LevelUpBody = BodyOf<"levelUpCharacter">;
type AwardBody = BodyOf<"awardCharacterExperience">;
type MilestoneBody = BodyOf<"grantCharacterMilestone">;

/** One level more (one class a level higher or a new class) with the new level's hit points; answers the whole character. */
export function levelUpCharacter(campaignId: string, characterId: string, body: LevelUpBody) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/characters/{characterId}/level-up", {
      params: { path: { campaignId, characterId } },
      body,
    }),
  );
}

/** Experience for characters (game master and editors); negative takes back, never below 0. */
export function awardExperience(campaignId: string, body: AwardBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/characters/experience", { params: { path: { campaignId } }, body }));
}

/** A level released by milestone for every active character or the ones named (game master and editors). */
export function grantMilestone(campaignId: string, body: MilestoneBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/characters/milestone", { params: { path: { campaignId } }, body }));
}
