import { type QueryClient, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";
import { campaignFlagsQuery } from "@/modules/campaign-state/queries";
import { sessionQuery } from "@/modules/sessions/queries";
import { storylineQuery, storylineSectionQuery } from "@/modules/storylines/queries";

import { type GameTable, getGameBoard, getGameTable, getGameTableOpening } from "./api";

/** The campaign's game table: the running session, the current scene, the playthrough, who is where. */
export function gameTableQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "game-table", "table"),
    queryFn: () => getGameTable(campaignId),
    ...cachePolicy("live"),
  });
}

/** The players' board: the running session and what the game master shows. */
export function gameBoardQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "game-board"),
    queryFn: () => getGameBoard(campaignId),
    ...cachePolicy("live"),
  });
}

/**
 * `gameTableQuery` for the table's own page: the first time it brings the session, scene, storyline
 * and flags along and puts them where their own queries look, later only the table.
 */
export function openedGameTableQuery(campaignId: string) {
  const query = gameTableQuery(campaignId);

  return queryOptions({
    ...query,
    queryFn: ({ client }) => (client.getQueryData(query.queryKey) ? getGameTable(campaignId) : openTable(client, campaignId)),
  });
}

async function openTable(client: QueryClient, campaignId: string): Promise<GameTable> {
  const { table, session, section, storyline, flags } = await getGameTableOpening(campaignId);

  client.setQueryData(campaignFlagsQuery(campaignId).queryKey, flags);
  if (session) client.setQueryData(sessionQuery(campaignId, session.id).queryKey, session);
  if (storyline) client.setQueryData(storylineQuery(campaignId, storyline.id).queryKey, storyline);
  if (section) client.setQueryData(storylineSectionQuery(campaignId, section.storylineId, section.id).queryKey, section);

  return table;
}
