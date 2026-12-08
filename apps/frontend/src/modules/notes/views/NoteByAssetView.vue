<script setup lang="ts">
/**
 * Opens the note of a search hit (`…/notizen/inhalt/:asset`): the search names the asset, the note
 * pages the note. Looks the note up among the ones the viewer reads and replaces the address with
 * its page: the editor drawer for game master and editors, the note in the player view.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

import { listNotes } from "../api";
import NoteCardSkeleton from "../components/NoteCardSkeleton.vue";

const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const { campaignId, segment } = useCurrentCampaign();
const failure = ref("");

onMounted(async () => {
  const asset = typeof route.params.asset === "string" ? parseRefSegment(route.params.asset)?.id : undefined;
  const player = route.meta.area === "player";
  try {
    const page = asset && campaignId.value ? await listNotes(campaignId.value, { assetId: asset, limit: 1 }) : null;
    const note = page?.data[0];
    if (!note) {
      failure.value = t("errors.NOT_FOUND");
      return;
    }
    const params = { campaign: segment.value ?? "" };
    await router.replace(
      player
        ? { name: "player-notes", params, query: { notiz: toRefSegment(note.id), ...(note.view === "PLAYER" ? { bereich: "geteilt" } : {}) } }
        : { name: "campaign-notes-edit", params: { ...params, note: toRefSegment(note.id) } },
    );
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  }
});
</script>

<template>
  <InfoNote
    v-if="failure"
    tone="danger"
  >
    {{ failure }}
  </InfoNote>
  <SkeletonSwitch
    v-else
    loading
  >
    <template #skeleton>
      <NoteCardSkeleton
        list
        :count="1"
      />
    </template>
  </SkeletonSwitch>
</template>
