<script setup lang="ts">
/**
 * The game table (`/k/<campaign>/spieltisch`): the chapters of the running session as an open book,
 * as one sheet to scroll (the campaign's settings choose) or, on phones, like an app. Without a
 * running session the next ones to start. Content opened here slides in from the right beside the
 * chapter (not on phones), where the index flags ride along.
 */
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";

import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ParchmentFrame from "@/components/layout/ParchmentFrame.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentMentions } from "@/core/content/contentMentions";
import { useContentPeekPlace } from "@/core/content/contentPeek";
import { useAppI18n } from "@/core/i18n";
import { settingsQuery } from "@/modules/campaign-settings/queries";
import { useParticipantNames } from "@/modules/sessions/participants";
import { sessionQuery } from "@/modules/sessions/queries";

import { useGameTableActions } from "../actions";
import { changeScene } from "../api";
import TableBook from "../book/TableBook.vue";
import { useTableChapters } from "../chapters";
import PlaceDialog from "../components/PlaceDialog.vue";
import ScenePickerDialog from "../components/ScenePickerDialog.vue";
import TableSheet from "../components/TableSheet.vue";
import TableStart from "../components/TableStart.vue";
import TableApp from "../mobile/TableApp.vue";
import { openedGameTableQuery } from "../queries";
import { useTableReferences } from "../references";

const { t } = useAppI18n();
const { campaignId } = useCurrentCampaign();
const names = useParticipantNames(() => campaignId.value);
provideContentMentions(campaignId, () => names.members.value.map((member) => ({ userId: member.userId, displayName: member.name })));

const query = useCampaignQuery(campaignId, openedGameTableQuery);
const table = computed(() => query.data.value ?? null);
const actions = useGameTableActions(() => campaignId.value ?? "");
const session = useCampaignQuery(
  campaignId,
  (id) => sessionQuery(id, table.value?.session?.id ?? ""),
  () => !!table.value?.session,
);
const full = computed(() => (session.data.value?.view === "FULL" ? session.data.value : null));
const settings = useCampaignQuery(campaignId, settingsQuery);
const references = useTableReferences(() => campaignId.value, () => table.value, () => full.value);
const chapters = useTableChapters(() => campaignId.value, () => (table.value?.session ? table.value : null));

// Another arrangement, not only another style; the same breakpoint as the shells (`md`).
const narrow = window.matchMedia("(max-width: 767px)");
const mobile = ref(narrow.matches);
const onNarrow = (event: MediaQueryListEvent) => (mobile.value = event.matches);
narrow.addEventListener("change", onNarrow);
onBeforeUnmount(() => narrow.removeEventListener("change", onNarrow));
const layout = computed(() => (mobile.value ? "app" : settings.data.value?.gameTable.view === "SCROLL" ? "sheet" : "book"));
const loading = computed(() => query.isPending.value || (!mobile.value && settings.isPending.value));

/** Where opened content slides in, from the fold of the book, so the left page stays readable; a dialog over the table keeps its references to itself. */
const beside = useTemplateRef<HTMLElement>("beside");
const showPeeksIn = useContentPeekPlace();
watch(beside, (element) => showPeeksIn(element, () => !element?.closest("[inert]")), { flush: "post" });

const chapter = computed(() => chapters.components[chapters.current.value]);
const picking = ref(false);
/** The place dialog, with the place when it was chosen already. */
const entering = ref<{ placeAssetId: string | null } | null>(null);
const chapterProps = computed(() => ({
  campaignId: campaignId.value!,
  table: table.value!,
  session: full.value,
  actions,
  flagged: layout.value !== "sheet",
  light: mobile.value,
  onPick: () => (picking.value = true),
  onEnter: (placeAssetId: string | null) => (entering.value = { placeAssetId }),
}));

async function pick(sectionId: string): Promise<void> {
  const changed = await actions.run((id) => changeScene(id, { sectionId, expectedVisitId: table.value?.scene?.visitId ?? null }));
  if (changed) picking.value = false;
}
</script>

<template>
  <div
    v-if="loading || !table?.session || !campaignId"
    class="scroll-thin-light h-full overflow-x-hidden overflow-y-auto p-1.5 md:p-1"
  >
    <ParchmentFrame class="min-h-full px-4 pt-4 pb-6 md:px-8 md:pt-5 md:pb-8">
      <SkeletonSwitch :loading="loading">
        <template #skeleton>
          <div class="grid gap-4">
            <Skeleton shape="heading" />
            <Skeleton
              shape="block"
              height="12rem"
            />
          </div>
        </template>
        <InfoNote
          v-if="query.isError.value && !table"
          tone="danger"
        >
          {{ t(errorMessageKey(query.error.value)) }}
        </InfoNote>
        <TableStart
          v-else-if="table && campaignId"
          :campaign-id="campaignId"
        />
      </SkeletonSwitch>
    </ParchmentFrame>
  </div>
  <template v-else>
    <TableApp
      v-if="layout === 'app'"
      :chapters="chapters"
      :references="references"
      :visit-id="table.scene?.visitId ?? null"
    >
      <component
        :is="chapter"
        v-bind="chapterProps"
      />
    </TableApp>
    <TableSheet
      v-else-if="layout === 'sheet'"
      :campaign-id="campaignId"
      :table="table"
      :session="full"
      :actions="actions"
      :chapters="chapters"
      @enter="entering = { placeAssetId: null }"
    >
      <component
        :is="chapter"
        v-bind="chapterProps"
      />
    </TableSheet>
    <TableBook
      v-else
      :chapters="chapters"
      :references="references"
      :visit-id="table.scene?.visitId ?? null"
    >
      <component
        :is="chapter"
        v-bind="chapterProps"
      />
    </TableBook>
    <div
      v-if="layout !== 'app'"
      ref="beside"
      data-peek-place
      class="pointer-events-none absolute inset-y-0 right-0 z-30 w-[min(clamp(30rem,50%-3.75rem,46rem),100%-7rem)]"
    />
    <ScenePickerDialog
      v-if="picking"
      :campaign-id="campaignId"
      :storyline-id="table.scene?.storylineId"
      :current-id="table.scene?.sectionId"
      :busy="actions.busy.value"
      @close="picking = false"
      @pick="pick"
    />
    <PlaceDialog
      v-if="entering"
      :campaign-id="campaignId"
      :table="table"
      :place-asset-id="entering.placeAssetId"
      @close="entering = null"
    />
  </template>
</template>
