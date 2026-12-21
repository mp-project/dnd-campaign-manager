import { z } from "zod";

import { uuidDto } from "#core/http/dto";

/** At most this many ambience sounds a scene or place names. */
export const AMBIENCE_FIELD_MAX = 5;

/** At most this many sounds (ambience and effects) an encounter names. */
export const ENCOUNTER_SOUNDS_MAX = 12;

/** A field naming a playlist (its asset) of the campaign; null: none. */
export const playlistFieldDto = uuidDto.nullable();

/** A field naming sounds (their assets) of the campaign, each once. */
export function soundsFieldDto(max: number) {
  return z
    .array(uuidDto)
    .max(max)
    .refine((ids) => new Set(ids).size === ids.length, { message: "A sound is named twice" });
}
