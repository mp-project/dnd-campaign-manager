import type { BadgeTone } from "@/components/base/types";

import type { PlaylistMood } from "./api";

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
