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
