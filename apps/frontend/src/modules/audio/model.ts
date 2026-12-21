import type { BadgeTone } from "@/components/base/types";

import type { AudioTrack, PlaylistMood, Sound } from "./api";

/** Only files that passed the virus scan play. */
export const isPlayable = (track: Pick<AudioTrack, "status">): boolean => track.status === "READY";

export const soundPlayable = (sound: Pick<Sound, "file">): boolean => !!sound.file && isPlayable(sound.file);

/** The moods in the order the editor offers them. */
export const PLAYLIST_MOODS: readonly PlaylistMood[] = ["CALM", "TENSION", "MENACING", "COMBAT", "TRAVEL", "FESTIVE", "MYSTERY", "SAD"];

/** The badge colour of a mood. */
export const MOOD_TONES: Record<PlaylistMood, BadgeTone> = {
  CALM: "green",
  TENSION: "violet",
  MENACING: "rose",
  COMBAT: "burgundy",
  TRAVEL: "blue",
  FESTIVE: "gold",
  MYSTERY: "sand",
  SAD: "neutral",
};
