<script setup lang="ts">
/**
 * Appearance: the app's text size, whether the sidebar starts collapsed and whether seasonal
 * decoration shows, saved to the account and applied on every device (`app/profileSettings`).
 * The switches save at once; the text size saves with the button (the page would change size under
 * the slider while it is being dragged), and the preview shows the chosen size before. The button also sends a switch that didn't go through.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import FieldSaveState from "@/components/base/FieldSaveState.vue";
import RangeField from "@/components/base/RangeField.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { type Me, meQuery, useMe } from "@/core/auth/session";
import { useAppI18n } from "@/core/i18n";
import { FONT_SCALE, previewFontSize } from "@/core/ui/fontScale";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { updateSettings } from "../api";

const { t } = useAppI18n();
const queryClient = useQueryClient();
const me = useMe();

const settingsMutation = useMutation({ mutationFn: (changes: Parameters<typeof updateSettings>[0]) => updateSettings(changes) });

function valuesOf(profile: Me) {
  return {
    fontScale: profile.settings.fontScale,
    sidebarCollapsed: profile.settings.sidebarCollapsed,
    seasonalDecor: profile.settings.seasonalDecor,
  };
}

/** Newer profile data only replaces untouched fields; leaving with an unsaved size asks first. */
const editing = useVersionedForm({
  stored: () => (me.data.value ? valuesOf(me.data.value) : null),
  blank: () => ({ fontScale: FONT_SCALE.default as number, sidebarCollapsed: false, seasonalDecor: true }),
  // The profile watcher applies sidebar and decoration from the answer.
  instant: {
    keys: ["sidebarCollapsed", "seasonalDecor"],
    send: async (key, value) =>
      queryClient.setQueryData(meQuery.queryKey, await settingsMutation.mutateAsync({ [key]: value })),
    // The settings have no version; there is no 412 to reload after.
    reload: async () => undefined,
  },
});
const { form, saved, failure, busy } = editing;
// Another tab or page asks first while the input isn't saved.
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

/** The page already shows the saved size, so the preview scales relative to it. */
const previewSize = computed(() => {
  const current = me.data.value?.settings.fontScale ?? FONT_SCALE.default;
  return previewFontSize(form.fontScale, current);
});

async function save(): Promise<void> {
  if (!me.data.value) return;
  await editing.submit(
    async () => {
      // Read after a switch still on its way is stored: only what is left goes out.
      const profile = me.data.value;
      if (!profile) return;
      const changes = {
        ...(form.fontScale !== profile.settings.fontScale ? { fontScale: form.fontScale } : {}),
        ...(form.sidebarCollapsed !== profile.settings.sidebarCollapsed ? { sidebarCollapsed: form.sidebarCollapsed } : {}),
        ...(form.seasonalDecor !== profile.settings.seasonalDecor ? { seasonalDecor: form.seasonalDecor } : {}),
      };
      // The profile watcher applies text size and sidebar from here.
      if (Object.keys(changes).length > 0) {
        queryClient.setQueryData(meQuery.queryKey, await settingsMutation.mutateAsync(changes));
      }
    },
    { reload: async () => undefined },
  );
}
</script>

<template>
  <form
    v-if="me.data.value"
    novalidate
    @submit.prevent="save"
  >
    <section
      class="card p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
      :aria-label="t('users.appearance.title')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
        <h2 class="section-title hidden text-brand lg:block">
          {{ t("users.appearance.title") }}
        </h2>
        <p class="text-ink-2">
          {{ t("users.appearance.intro") }}
        </p>
      </div>

      <div class="flex flex-col gap-4 pt-4 lg:pt-0 lg:pl-6">
        <div class="flex flex-col gap-2">
          <RangeField
            v-model="form.fontScale"
            :label="t('users.appearance.fontScale')"
            :min="FONT_SCALE.min"
            :max="FONT_SCALE.max"
            :step="FONT_SCALE.step"
          />
          <p class="text-ink-2">
            {{ t("users.appearance.fontScaleHint") }}
          </p>
          <figure class="rounded-card border border-line bg-parchment-card p-3">
            <figcaption class="meta mb-1">
              {{ t("users.appearance.previewTitle") }}
            </figcaption>
            <p
              class="text-ink"
              :style="{ fontSize: previewSize }"
            >
              {{ t("users.appearance.previewText") }}
            </p>
          </figure>
        </div>
        <div class="flex flex-col gap-1 border-t border-line pt-4">
          <ToggleSwitch
            v-model="form.sidebarCollapsed"
            :label="t('users.appearance.sidebarCollapsed')"
            :description="t('users.appearance.sidebarCollapsedHint')"
          />
          <FieldSaveState name="sidebarCollapsed" />
        </div>
        <div class="flex flex-col gap-1 border-t border-line pt-4">
          <ToggleSwitch
            v-model="form.seasonalDecor"
            :label="t('users.appearance.seasonalDecor')"
            :description="t('users.appearance.seasonalDecorHint')"
          />
          <FieldSaveState name="seasonalDecor" />
        </div>
      </div>
    </section>

    <div class="mt-4 flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("users.appearance.saved") }}
      </InfoNote>
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </div>
    <FormFooter
      :save-label="t('users.appearance.save')"
      :busy="busy"
      :unchanged="!editing.dirty.value"
      @discard="editing.discard()"
    />
  </form>
  <SkeletonSwitch
    v-else-if="me.isPending.value"
    loading
  >
    <template #skeleton>
      <FormSkeleton :fields="3" />
    </template>
  </SkeletonSwitch>
  <InfoNote
    v-else
    tone="danger"
  >
    {{ t(errorMessageKey(me.error.value)) }}
  </InfoNote>
  <UnsavedChangesDialog :guard="leaveGuard" />
</template>
