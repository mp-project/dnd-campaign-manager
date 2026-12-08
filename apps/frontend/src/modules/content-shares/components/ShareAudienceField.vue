<script setup lang="ts">
/**
 * Who sees a piece of story content, in its editor: game master only, every player, or the chosen
 * players (the content's share, saved with the content). `legend` names the content ("Wer den Ort
 * sieht"), `note` says what players read of it. A `draft` is never shared: the choice gives way to
 * a note saying so, and comes back once the content is set active again.
 */
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { VISIBILITY } from "@/core/ui/visibility";

import type { ContentAudience } from "../api";

const audience = defineModel<ContentAudience>("audience", { required: true });
const recipients = defineModel<string[]>("recipients", { required: true });
defineProps<{
  /** Group name of the radio cards, unique on the page. */
  name: string;
  legend: string;
  note?: string;
  /** The players the content can be shared with (membership id and name). */
  players: readonly { id: string; name: string }[];
  /** Error of the chosen players (none chosen), named `recipientMemberIds` in the form. */
  error?: string;
  /** The content is (to be saved as) a draft: nobody but the game master sees it, nothing is shared. */
  draft?: boolean;
}>();

const { t } = useAppI18n();

// i18n-dynamic: content-shares.audience.*
const AUDIENCES: { value: ContentAudience; visibility: "gm" | "all" | "selected" }[] = [
  { value: "GM", visibility: "gm" },
  { value: "ALL_PLAYERS", visibility: "all" },
  { value: "SELECTED_PLAYERS", visibility: "selected" },
];

function toggle(id: string, chosen: boolean): void {
  const ids = recipients.value.filter((other) => other !== id);
  recipients.value = chosen ? [...ids, id] : ids;
}
</script>

<template>
  <InfoNote
    v-if="draft"
    icon="ui-eye"
  >
    {{ t("content-shares.draft") }}
  </InfoNote>
  <div
    v-else
    class="flex flex-col gap-4"
  >
    <fieldset class="flex flex-col gap-2">
      <legend class="label mb-1">
        {{ legend }}
      </legend>
      <RadioCard
        v-for="option in AUDIENCES"
        :key="option.value"
        v-model="audience"
        :name="name"
        :value="option.value"
        :icon="VISIBILITY[option.visibility].icon"
        :label="t(`content-shares.audience.${option.value}.label`)"
        :description="t(`content-shares.audience.${option.value}.hint`)"
      />
    </fieldset>
    <FormField
      v-if="audience === 'SELECTED_PLAYERS'"
      :label="t('content-shares.recipients')"
      name="recipientMemberIds"
      :error="error"
    >
      <p
        v-if="players.length === 0"
        class="meta"
      >
        {{ t("content-shares.noPlayers") }}
      </p>
      <div
        v-else
        class="flex flex-col"
      >
        <CheckBox
          v-for="player in players"
          :key="player.id"
          :model-value="recipients.includes(player.id)"
          :label="player.name"
          @update:model-value="toggle(player.id, $event)"
        />
      </div>
    </FormField>
    <InfoNote
      v-if="note"
      icon="ui-eye"
    >
      {{ note }}
    </InfoNote>
  </div>
</template>
