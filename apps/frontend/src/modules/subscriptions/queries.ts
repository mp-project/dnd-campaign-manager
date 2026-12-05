import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { meKey } from "@/core/api/queryClient";

import { getMySubscription } from "./api";

/** Under `me`: a changed plan arrives as realtime `account`, which loads every `me` query again. */
export const mySubscriptionQuery = queryOptions({
  queryKey: meKey("subscription"),
  queryFn: getMySubscription,
  ...cachePolicy("private"),
});
