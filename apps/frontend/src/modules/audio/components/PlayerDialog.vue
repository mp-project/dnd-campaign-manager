<script setup lang="ts">
/** The player as a dialog over any page: what plays, the mixer, and the way to "Musik & Sounds". */
import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

import MixerPanel from "./MixerPanel.vue";
import PlayerControls from "./PlayerControls.vue";

const open = defineModel<boolean>({ default: false });
const { t } = useAppI18n();
const { segment } = useCurrentCampaign();
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('audio.player.title')"
    width="32rem"
  >
    <div class="flex flex-col gap-5">
      <PlayerControls hide-idle />
      <MixerPanel />
      <div
        v-if="segment"
        class="flex justify-end"
      >
        <BaseButton
          variant="secondary"
          icon="nav-musik-sounds"
          :to="{ name: 'campaign-audio', params: { campaign: segment } }"
          @click="open = false"
        >
          {{ t("audio.player.toPage") }}
        </BaseButton>
      </div>
    </div>
  </ModalDialog>
</template>
