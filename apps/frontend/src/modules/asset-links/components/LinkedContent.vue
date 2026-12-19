<script setup lang="ts">
/**
 * What a content links to, as chips that open the linked content (through the route its module
 * gives for the view). With `editable` each chip can be removed and "Verknüpfen" opens the
 * `LinkPicker` over the campaign search; what the viewer may not read is never found or shown.
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import LinkPicker, { type LinkCandidate } from "@/components/editor/LinkPicker.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { kindOfHit, useSearchContentKinds } from "@/core/search/entries";
import { useSearch } from "@/core/search/useSearch";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import { useContentLanguage } from "@/modules/campaign-settings/contentLanguage";

import { linkAssets, unlinkAssets } from "../api";
import { usagesQuery } from "../queries";

const props = defineProps<{ campaignId: string; assetId: string; editable?: boolean }>();

const { t } = useAppI18n();
const route = useRoute();
const queryClient = useQueryClient();
const kinds = useSearchContentKinds();

const usages = useQuery(computed(() => usagesQuery(props.campaignId, props.assetId)));
// Only plain links: relations with a meaning of their own (relationships of persons) have their own section.
const links = computed(() => (usages.data.value?.outgoing ?? []).filter((item) => item.assetId && item.type === "RELATED_TO"));

const view = computed(() => (route.meta.area === "player" ? "player" : "campaign"));
const kindOf = (assetType: string | null, facet: string | null = null) =>
  assetType ? kindOfHit(kinds, { assetType, facet }) : undefined;
function routeOf(assetType: string | null, assetId: string | null) {
  const name = kindOf(assetType)?.routes[view.value];
  const campaign = route.params.campaign;
  return name && assetId && typeof campaign === "string" ? { name, params: { campaign, asset: toRefSegment(assetId) } } : null;
}

const picking = ref(false);
const term = ref("");
const shown = useContentLanguage(() => props.campaignId);
const search = useSearch({
  campaignId: computed(() => (picking.value && shown.ready.value ? props.campaignId : null)),
  term,
  language: shown.language,
  limit: 12,
});
const candidates = computed<LinkCandidate[]>(() => {
  const linked = new Set(links.value.map((item) => item.assetId));
  return search.hits.value
    .filter((hit) => hit.id !== props.assetId && !linked.has(hit.id))
    .map((hit) => {
      const kind = kindOf(hit.assetType, hit.facet);
      return {
        id: hit.id,
        name: hit.name,
        ...(kind ? { icon: kind.icon, detail: t(kind.label) } : {}),
      };
    });
});

const linkMutation = useMutation({ mutationFn: (targetId: string) => linkAssets(props.campaignId, props.assetId, targetId) });
const unlinkMutation = useMutation({ mutationFn: (linkId: string) => unlinkAssets(props.campaignId, props.assetId, linkId) });

const busy = ref(false);
const failure = ref("");
async function change(work: () => Promise<unknown>): Promise<void> {
  busy.value = true;
  failure.value = "";
  try {
    await work();
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = false;
    await queryClient.invalidateQueries({ queryKey: usagesQuery(props.campaignId, props.assetId).queryKey });
  }
}

const add = (candidate: LinkCandidate) =>
  change(async () => {
    await linkMutation.mutateAsync(candidate.id);
    term.value = "";
  });
const remove = (linkId: string) => change(() => unlinkMutation.mutateAsync(linkId));
</script>

<template>
  <section :aria-label="t('common.links.title')">
    <p class="label">
      {{ t("common.links.title") }}
    </p>
    <div class="mt-2 flex flex-wrap items-center gap-2">
      <span
        v-for="item in links"
        :key="item.id"
        class="inline-flex items-center"
      >
        <Badge
          tone="outline"
          :icon="kindOf(item.assetType)?.icon ?? 'ui-link'"
        >
          <RouterLink
            v-if="routeOf(item.assetType, item.assetId)"
            :to="routeOf(item.assetType, item.assetId)!"
            class="hover:text-brand hover:underline"
          >{{ item.label }}</RouterLink>
          <template v-else>{{ item.label }}</template>
          <IconButton
            v-if="editable"
            icon="aktion-schliessen"
            :label="t('common.links.remove', { name: item.label ?? '' })"
            size="xs"
            :icon-size="12"
            class="-mr-1.5 ml-0.5 rounded-full"
            :disabled="busy"
            @click="remove(item.id)"
          />
        </Badge>
      </span>
      <span
        v-if="!links.length && !editable"
        class="meta"
      >{{ t("common.links.none") }}</span>
      <BaseButton
        v-if="editable"
        variant="ghost"
        size="sm"
        :icon="picking ? 'ui-check' : 'aktion-hinzufuegen'"
        :aria-expanded="picking"
        @click="picking = !picking"
      >
        {{ picking ? t("common.links.close") : t("common.links.add") }}
      </BaseButton>
    </div>
    <div
      v-if="editable && picking"
      class="mt-3 rounded-control border border-line p-3"
    >
      <LinkPicker
        :id="`links-${assetId}`"
        v-model:term="term"
        :hits="candidates"
        :searching="search.pending.value"
        autofocus
        @pick="add"
      >
        <template
          v-if="shown.switchable.value"
          #footer
        >
          <ContentLanguageSwitch
            :campaign-id="campaignId"
            size="sm"
          />
        </template>
      </LinkPicker>
    </div>
    <InfoNote
      v-if="failure"
      tone="danger"
      class="mt-2"
    >
      {{ failure }}
    </InfoNote>
  </section>
</template>
