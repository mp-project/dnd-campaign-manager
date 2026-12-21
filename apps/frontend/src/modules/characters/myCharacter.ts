import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { useMe } from "@/core/auth/session";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { logger } from "@/core/log";

import { charactersQuery } from "./queries";

const KEY = "questaria.myCharacter.";

/** The own character last opened in a campaign (this browser), for "Mein Charakter". */
function rememberedCharacter(campaignId: string): string | null {
  try {
    return localStorage.getItem(KEY + campaignId);
  } catch (error) {
    // Storage refused (private mode, quota): "Mein Charakter" falls back to the first own character.
    logger.warn("The own character last opened could not be read", { error });
    return null;
  }
}

export function rememberCharacter(campaignId: string, characterId: string): void {
  try {
    localStorage.setItem(KEY + campaignId, characterId);
  } catch (error) {
    // Storage refused: nothing is remembered, the first own character opens next time.
    logger.warn("The own character last opened could not be remembered", { error });
  }
}

/** The own character last opened here, else the first; null without one. */
export function currentOwnCharacter<Row extends { id: string }>(campaignId: string, own: readonly Row[]): Row | null {
  const remembered = rememberedCharacter(campaignId);
  return own.find((row) => row.id === remembered) ?? own[0] ?? null;
}

/** The signed-in account's active characters of the campaign, by name. */
export function useOwnCharacters(campaignId: MaybeRefOrGetter<string | null | undefined>) {
  const me = useMe();
  const characters = useCampaignQuery(() => toValue(campaignId) ?? null, (id) => charactersQuery(id));
  const own = computed(() =>
    (characters.data.value ?? [])
      .filter((row) => !!me.data.value && row.playerId === me.data.value.id && (row.view !== "FULL" || row.status !== "ARCHIVED"))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
  return { characters, own };
}
