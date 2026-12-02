import { toRefSegment } from "@dnd/contracts";
import { type MaybeRefOrGetter, onScopeDispose, provide, shallowReactive, toValue, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { api, unwrap } from "@/core/api/client";
import { logger } from "@/core/log";
import { MENTION_OPENER, MENTION_RESOLVER, type MentionRef, type MentionTarget } from "@/core/content/mentions";
import { useAppI18n } from "@/core/i18n";
import type { SearchContentKind } from "@/core/modules";
import { kindOfHit, useSearchContentKinds } from "@/core/search/entries";

type Found = { name: string; assetType: string; summary: string | null; facet: string | null } | null;

const BATCH = 100;
const LOOKUP_DELAY_MS = 10;

/**
 * Lets the mentions of a page resolve against the campaign (`MENTION_RESOLVER`, `MENTION_OPENER`):
 * the ids a page shows within a few milliseconds go to `POST …/assets/lookup` together, which names
 * only what the viewer may read. Read ones show their current name and open through the route the
 * module of their kind gives for the view (`content` in `defineFrontendModule`); the others stay
 * plain text. Members (`user:<id>`) come from the member list the page passes. Call it in the page
 * that shows mentioned text.
 */
export function provideContentMentions(
  campaignId: MaybeRefOrGetter<string | null>,
  /** Members of the campaign, for mentions of people (`user:<id>`); one who left stays plain text. */
  members: MaybeRefOrGetter<readonly { userId: string; displayName: string }[]> = [],
): void {
  const { t } = useAppI18n();
  const route = useRoute();
  const router = useRouter();
  const kinds = useSearchContentKinds();
  const found = shallowReactive(new Map<string, Found>());
  const waiting = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  // Another campaign knows other content.
  watch(
    () => toValue(campaignId),
    () => found.clear(),
  );
  // A lookup still planned when the page goes would answer nobody.
  onScopeDispose(() => {
    if (timer) clearTimeout(timer);
  });

  async function lookup(): Promise<void> {
    timer = null;
    const id = toValue(campaignId);
    const ids = [...waiting];
    waiting.clear();
    if (!id) return;
    for (let index = 0; index < ids.length; index += BATCH) {
      const chunk = ids.slice(index, index + BATCH);
      try {
        const answer = await unwrap(
          api.POST("/api/v1/campaigns/{campaignId}/assets/lookup", { params: { path: { campaignId: id } }, body: { ids: chunk } }),
        );
        // The page moved to another campaign meanwhile: these names belong to the old one.
        if (toValue(campaignId) !== id) return;
        const named = new Map(answer.items.map((item) => [item.id, item]));
        for (const asset of chunk) {
          const item = named.get(asset);
          found.set(asset, item ? { name: item.name, assetType: item.assetType, summary: item.summary, facet: item.facet } : null);
        }
      } catch (error) {
        // The stored names stay; the ids are no longer waiting, so the next render asks again.
        logger.warn("Mentions could not be resolved", { error });
      }
    }
  }

  const kindOf = (asset: NonNullable<Found>): SearchContentKind | undefined => kindOfHit(kinds, asset);
  const view = () => (route.meta.area === "player" ? "player" : "campaign");

  provide(MENTION_RESOLVER, (mention: MentionRef): MentionTarget | null | undefined => {
    if (mention.type === "user") {
      const list = toValue(members);
      // While the member list loads the stored name shows; afterwards a former member is plain text.
      if (list.length === 0) return undefined;
      const member = list.find((entry) => entry.userId === mention.id);
      return member
        ? { name: member.displayName, typeLabel: t("common.mention.member"), icon: "ui-user", round: true, static: true }
        : null;
    }
    if (!found.has(mention.id)) {
      if (!waiting.has(mention.id)) {
        waiting.add(mention.id);
        timer ??= setTimeout(() => void lookup(), LOOKUP_DELAY_MS);
      }
      return undefined;
    }
    const asset = found.get(mention.id);
    if (!asset) return null;
    const kind = kindOf(asset);
    return {
      name: asset.name,
      typeLabel: kind ? t(kind.label) : "",
      ...(asset.summary ? { summary: asset.summary } : {}),
      ...(kind ? { icon: kind.icon } : {}),
    };
  });

  provide(MENTION_OPENER, (mention: MentionRef) => {
    const asset = found.get(mention.id);
    const name = asset ? kindOf(asset)?.routes[view()] : undefined;
    const segment = route.params.campaign;
    if (!name || typeof segment !== "string") return;
    void router.push({ name, params: { campaign: segment, asset: toRefSegment(mention.id) } });
  });
}
