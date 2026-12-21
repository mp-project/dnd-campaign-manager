import type { FullSession } from "@/modules/sessions/api";

import type { GameTableActions } from "../actions";
import type { GameTable } from "../api";

/** What every chapter of the game table gets, however the table is shown. */
export type ChapterProps = {
  campaignId: string;
  table: GameTable;
  session: FullSession | null;
  actions: GameTableActions;
  /** The content of scene and session stands beside the chapter already (flags, wheel). */
  flagged?: boolean;
  /** Phones: the smaller copies of pictures. */
  light?: boolean;
};

export type ChapterEmits = { pick: []; enter: [placeAssetId: string | null] };
