<script setup lang="ts">
/** A scene played earlier: how it turned out, changeable at any time, its suggestions, and the scene to read. */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import { useGameTableActions } from "../actions";
import type { TableCharacter, TableVisit } from "../api";
import { useSceneData } from "../sceneData";
import OutcomeChoice from "./OutcomeChoice.vue";
import SceneSuggestions from "./SceneSuggestions.vue";

const props = defineProps<{ campaignId: string; visit: TableVisit; characters: readonly TableCharacter[] }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const { date } = useFormat();
const opener = useContentOpener();
const actions = useGameTableActions(() => props.campaignId);
const data = useSceneData(() => props.campaignId, () => props.visit);
const asset = computed(() => ({ id: props.visit.sectionAssetId, assetType: "STORYLINE_SECTION" }));
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="visit.sectionName ?? t('common.reference.unknown')"
    width="640px"
    @update:model-value="emit('close')"
  >
    <div class="grid gap-4">
      <p class="meta">
        {{ t("game-table.path.entered", { date: date(visit.enteredAt, "dateTime") }) }}
      </p>
      <SkeletonSwitch :loading="data.loading.value">
        <template #skeleton>
          <Skeleton
            shape="block"
            height="5rem"
          />
        </template>
        <InfoNote
          v-if="data.error.value"
          tone="danger"
        >
          {{ t(errorMessageKey(data.error.value)) }}
        </InfoNote>
        <div
          v-else-if="data.section.value"
          class="grid gap-4"
        >
          <OutcomeChoice
            v-if="data.section.value.outcomes.length"
            :actions="actions"
            :visit="visit"
            :outcomes="data.section.value.outcomes"
          />
          <p
            v-else
            class="text-ink-2"
          >
            {{ t("game-table.outcome.none") }}
          </p>
          <SceneSuggestions
            :actions="actions"
            :visit="visit"
            :effects="data.section.value.effects"
            :names="data.effectNames.value"
            :characters="characters"
          />
        </div>
      </SkeletonSwitch>
    </div>
    <template #footer>
      <BaseButton
        v-if="opener.canOpen(asset)"
        icon="aktion-ansehen"
        @click="opener.open(asset)"
      >
        {{ t("game-table.path.view") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        @click="emit('close')"
      >
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
