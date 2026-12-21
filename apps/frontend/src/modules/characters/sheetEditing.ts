import { useQueryClient } from "@tanstack/vue-query";
import type { Ref } from "vue";

import { campaignKey } from "@/core/api/queryClient";

import { type FullCharacter, updateCharacter, type UpdateCharacterBody } from "./api";
import type { CharacterSheet, SheetValue } from "./api";

type Patch = Omit<UpdateCharacterBody, "expectedVersion" | "expectedAssetVersion">;
type Overrides = FullCharacter["overrides"];
type PlainOverride = "armorClass" | "maxHitPoints" | "initiative" | "speed" | "proficiencyBonus" | "passivePerception";

/**
 * Single values of the sheet, changed in the value editor: each change sends what it changes with
 * both versions of the character shown, and the answer replaces the cached sheet. A change by
 * somebody else in between is a 412, which the value editor shows.
 */
export function useCharacterPatch(campaignId: Ref<string | null>, character: Ref<FullCharacter | null>) {
  const queryClient = useQueryClient();

  async function patch(body: Patch): Promise<void> {
    const current = character.value;
    const id = campaignId.value;
    if (!current || !id) return;
    const done = await updateCharacter(id, current.id, {
      ...body,
      expectedVersion: current.version,
      expectedAssetVersion: current.assetVersion,
    });
    queryClient.setQueryData(campaignKey(id, "characters", "detail", current.id), done);
    await queryClient.invalidateQueries({ queryKey: campaignKey(id, "characters", "list") });
  }

  /** Sets (a number) or clears (null) one override; the rest stay. */
  function override(key: PlainOverride, value: number | null): Promise<void> {
    const overrides: Overrides = { ...character.value?.overrides };
    if (value === null) delete overrides[key];
    else overrides[key] = value;
    return patch({ overrides });
  }

  function overrideIn(group: "savingThrows" | "skills", key: string, value: number | null): Promise<void> {
    const overrides: Overrides = { ...character.value?.overrides };
    const entries: Record<string, number> = { ...overrides[group] };
    if (value === null) delete entries[key];
    else entries[key] = value;
    if (Object.keys(entries).length) (overrides as Record<string, unknown>)[group] = entries;
    else delete overrides[group];
    return patch({ overrides });
  }

  return { patch, override, overrideIn };
}

/** The computed sheet's values that may be overridden, with their override key. */
export function plainValues(sheet: CharacterSheet): { key: PlainOverride; value: SheetValue | null }[] {
  return [
    { key: "armorClass", value: sheet.armorClass },
    { key: "maxHitPoints", value: sheet.hitPoints.max },
    { key: "initiative", value: sheet.initiative },
    { key: "speed", value: sheet.speed.walk },
    { key: "proficiencyBonus", value: sheet.proficiencyBonus },
    { key: "passivePerception", value: sheet.passivePerception },
  ];
}
