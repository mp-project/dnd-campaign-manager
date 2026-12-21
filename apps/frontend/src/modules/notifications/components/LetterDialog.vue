<script setup lang="ts">
/**
 * A letter opened from the stack: large in the middle of the page (the whole page on phones), with
 * the other unread letters to leaf through. Putting one away opens the next; after the last the
 * dialog closes.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";

import { useLetterActions } from "../actions";
import type { Letter } from "../api";
import { useLetterStore } from "../store";
import LetterActions from "./LetterActions.vue";
import LetterView from "./LetterView.vue";

const { t } = useAppI18n();
const store = useLetterStore();
const { busy, failure, archive, restore, remove } = useLetterActions();

const letter = computed(() => store.open);
const several = computed(() => store.pile.length > 1);
const visible = computed({
  get: () => letter.value !== null,
  set: (value) => {
    if (!value) store.close();
  },
});

async function putAway(action: (letter: Letter) => Promise<boolean>): Promise<void> {
  if (letter.value && (await action(letter.value))) store.putAway();
}
</script>

<template>
  <ModalDialog
    v-model="visible"
    :title="several ? t('notifications.letter.position', { at: store.position + 1, of: store.pile.length }) : t('notifications.letter.dialog')"
    width="880px"
    full-on-mobile
    sticky-footer
    :busy="busy !== null"
  >
    <template #actions>
      <template v-if="several">
        <IconButton
          icon="ui-chevron-left"
          :label="t('notifications.letter.previous')"
          :disabled="store.position === 0"
          @click="store.leaf(-1)"
        />
        <IconButton
          icon="ui-chevron-right"
          :label="t('notifications.letter.next')"
          :disabled="store.position === store.pile.length - 1"
          @click="store.leaf(1)"
        />
      </template>
    </template>
    <LetterView
      v-if="letter"
      :letter="letter"
      class="rounded-card border border-gold/60 bg-parchment-card p-4 md:p-7"
      @done="store.close()"
    />
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
      class="mt-3"
    >
      {{ failure }}
    </InfoNote>
    <template #footer>
      <LetterActions
        v-if="letter"
        :letter="letter"
        :busy="busy !== null"
        @archive="putAway(archive)"
        @restore="putAway(restore)"
        @remove="putAway(remove)"
      />
      <BaseButton
        variant="ghost"
        icon="ui-mail"
        class="max-md:hidden"
        :to="{ name: 'inbox' }"
        @click="store.close()"
      >
        {{ t("notifications.letter.toInbox") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
