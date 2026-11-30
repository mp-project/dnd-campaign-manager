import { infiniteQueryOptions, type QueryClient, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { meKey } from "@/core/api/queryClient";

import { countUnreadLetters, listLetters, type LetterTab } from "./api";

/** The letters of one tab, page after page (cursor). */
export function lettersQuery(tab: LetterTab) {
  return infiniteQueryOptions({
    queryKey: meKey("notifications", tab),
    queryFn: ({ pageParam }) => listLetters(tab, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("private"),
  });
}

/**
 * Unread current letters: the number on the inbox button. A key of its own, so a new letter can
 * count only once it is ready to show (`ready.ts`).
 */
export const unreadLettersQuery = queryOptions({
  queryKey: meKey("notifications-unread"),
  queryFn: countUnreadLetters,
  ...cachePolicy("private"),
});

/** After the own change of a letter (read, archive, restore, delete): lists and number again. */
export async function reloadLetters(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: meKey("notifications") }),
    queryClient.invalidateQueries({ queryKey: unreadLettersQuery.queryKey }),
  ]);
}
