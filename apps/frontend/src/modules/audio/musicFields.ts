import type { MessageKey } from "@/core/i18n/keys";

/** The codes the API gives for a music field (`AudioService.assertMusicFields`). */
const MUSIC_CODES = ["REFERENCE_MISSING", "REFERENCE_ARCHIVED", "SOUND_KIND"] as const;

/** The text for a refused music field: its code's own, else a general one. */
export function musicIssueKey(code: string): MessageKey {
  // i18n-dynamic: audio.fieldErrors.*
  return (MUSIC_CODES as readonly string[]).includes(code) ? (`audio.fieldErrors.${code}` as MessageKey) : "audio.fieldErrors.rule";
}

/** The music fields of content (scene, place, encounter, storyline). */
const MUSIC_FIELDS = ["playlistAssetId", "ambienceAssetIds", "soundAssetIds"] as const;
export const isMusicField = (field: string | undefined): boolean => (MUSIC_FIELDS as readonly string[]).includes(field ?? "");

/** How many ambience sounds a scene or place names (`AMBIENCE_FIELD_MAX` of the API). */
export const AMBIENCE_MAX = 5;
/** How many sounds an encounter names (`ENCOUNTER_SOUNDS_MAX` of the API). */
export const ENCOUNTER_SOUNDS_MAX = 12;
