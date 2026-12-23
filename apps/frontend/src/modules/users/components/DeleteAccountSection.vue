<script setup lang="ts">
/**
 * The danger zone of the profile: deleting the own account after typing its display name. The
 * account is blocked at once and its content goes within the hour, so the browser signs out
 * and lands on the start page with a note.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey, isApiError } from "@/core/api/errors";
import { meQuery, signOut } from "@/core/auth/session";
import { useAppI18n } from "@/core/i18n";
import { useHomePath } from "@/core/i18n/localizedRoutes";
import { useToast } from "@/core/ui/toast";

import { requestAccountDeletion } from "../api";

const props = defineProps<{ name: string }>();

const { t } = useAppI18n();
const toast = useToast();
const router = useRouter();
const queryClient = useQueryClient();
const homePath = useHomePath();
const open = ref(false);
const typed = ref("");
const busy = ref(false);
const failure = ref("");
const matches = computed(() => typed.value.trim() === props.name);

watch(open, (isOpen) => {
  if (!isOpen) return;
  typed.value = "";
  failure.value = "";
});

const deletion = useMutation({ mutationFn: (confirmName: string) => requestAccountDeletion(confirmName) });

async function confirm(): Promise<void> {
  if (!matches.value) return;
  busy.value = true;
  failure.value = "";
  try {
    await deletion.mutateAsync(props.name);
  } catch (error) {
    if (isApiError(error) && (error.details as { reason?: unknown } | null)?.reason === "confirmName") {
      failure.value = t("users.deletion.renamed");
      typed.value = "";
      await queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
    } else {
      failure.value = t(errorMessageKey(error));
    }
    busy.value = false;
    return;
  }
  await signOut(queryClient).catch(() => undefined);
  open.value = false;
  busy.value = false;
  await router.push(homePath.value);
  toast.show(t("users.deletion.done"), { duration: null });
}
</script>

<template>
  <section
    class="card mt-6 border-danger p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
    :aria-label="t('users.deletion.title')"
  >
    <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
      <h2 class="section-title text-danger">
        {{ t("users.deletion.title") }}
      </h2>
    </div>
    <div class="flex flex-col items-start gap-3 pt-4 lg:pt-0 lg:pl-6">
      <p class="text-ink-2">
        {{ t("users.deletion.intro") }}
      </p>
      <p class="font-semibold text-danger">
        {{ t("users.deletion.irreversible") }}
      </p>
      <BaseButton
        variant="danger"
        icon="aktion-loeschen"
        @click="open = true"
      >
        {{ t("users.deletion.action") }}
      </BaseButton>
    </div>
  </section>

  <ModalDialog
    v-model="open"
    :title="t('users.deletion.confirmTitle')"
    :busy="busy"
  >
    <form
      id="delete-account"
      novalidate
      class="flex flex-col gap-3"
      @submit.prevent="confirm"
    >
      <InfoNote tone="danger">
        {{ t("users.deletion.warning") }}
      </InfoNote>
      <ul class="ml-5 list-disc text-ink-2">
        <li>{{ t("users.deletion.campaigns") }}</li>
        <li>{{ t("users.deletion.others") }}</li>
        <li>{{ t("users.deletion.kept") }}</li>
      </ul>
      <FormField
        v-slot="field"
        :label="t('users.deletion.typeName', { name })"
      >
        <TextInput
          :id="field.id"
          v-model="typed"
          autocomplete="off"
          spellcheck="false"
        />
      </FormField>
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </form>
    <template #footer>
      <BaseButton
        variant="ghost"
        :disabled="busy"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        type="submit"
        form="delete-account"
        icon="aktion-loeschen"
        :disabled="!matches"
        :loading="busy"
      >
        {{ t("users.deletion.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
