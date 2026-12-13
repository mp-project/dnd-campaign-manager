<script setup lang="ts">
/**
 * "Charakter zuweisen" (game master and editors): which character goes to which player, or back to
 * nobody. Opened from a player's card (player chosen) or a character's menu (character chosen).
 * Saves the character's `playerId` with both versions; a change in between is a 412, shown here.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";

import { type CharacterListItem, updateCharacter } from "../api";

type FullRow = Extract<CharacterListItem, { view: "FULL" }>;
const NOBODY = "";

const props = defineProps<{
  campaignId: string;
  characters: FullRow[];
  players: { userId: string; displayName: string }[];
  playerId?: string | null;
  characterId?: string | null;
}>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const errorText = useErrorText();
const toast = useToast();
const queryClient = useQueryClient();

const form = reactive({ characterId: props.characterId ?? "", playerId: props.playerId ?? NOBODY });
const error = ref("");
const busy = ref(false);
const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) emit("close");
  },
});

const nameOf = (userId: string | null) => props.players.find((player) => player.userId === userId)?.displayName ?? t("characters.unknownPlayer");
const characterOptions = computed(() =>
  props.characters.map((row) => ({
    value: row.id,
    label: row.playerId ? t("characters.assign.characterWithPlayer", { name: row.name, player: nameOf(row.playerId) }) : row.name,
  })),
);
const playerOptions = computed(() => [
  { value: NOBODY, label: t("characters.noPlayer") },
  ...props.players.map((player) => ({ value: player.userId, label: player.displayName })),
]);
const chosen = computed(() => props.characters.find((row) => row.id === form.characterId) ?? null);
const unchanged = computed(() => !chosen.value || (chosen.value.playerId ?? NOBODY) === form.playerId);

const mutation = useMutation({ mutationFn: (args: Parameters<typeof updateCharacter>) => updateCharacter(...args) });
async function save(): Promise<void> {
  const row = chosen.value;
  if (!row || unchanged.value) return;
  error.value = "";
  busy.value = true;
  try {
    await mutation.mutateAsync([
      props.campaignId,
      row.id,
      { playerId: form.playerId || null, expectedVersion: row.version, expectedAssetVersion: row.assetVersion },
    ]);
    toast.show(
      form.playerId
        ? t("characters.assign.done", { name: row.name, player: nameOf(form.playerId) })
        : t("characters.assign.released", { name: row.name }),
    );
    busy.value = false;
    emit("close");
  } catch (failure) {
    error.value = errorText(failure);
  } finally {
    busy.value = false;
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "characters") });
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('characters.assign.title')"
    :busy="busy"
  >
    <form
      class="flex flex-col gap-4"
      novalidate
      @submit.prevent="save"
    >
      <FormField
        v-slot="field"
        :label="t('characters.assign.character')"
        required
      >
        <SelectInput
          :id="field.id"
          v-model="form.characterId"
          :options="characterOptions"
          :placeholder="t('characters.assign.chooseCharacter')"
          :aria-describedby="field.describedby"
          :aria-required="field.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="field"
        :label="t('characters.assign.player')"
        :hint="t('characters.assign.hint')"
      >
        <SelectInput
          :id="field.id"
          v-model="form.playerId"
          :options="playerOptions"
          :aria-describedby="field.describedby"
        />
      </FormField>
      <InfoNote
        v-if="error"
        tone="danger"
        announce
      >
        {{ error }}
      </InfoNote>
    </form>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="emit('close')"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="ui-check"
        :loading="busy"
        :disabled="unchanged"
        @click="save"
      >
        {{ t("characters.assign.submit") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
