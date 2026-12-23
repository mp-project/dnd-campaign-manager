<script setup lang="ts">
/**
 * Below a team letter that asks for agreement to the terms of use (`params.termsVersion`): the way
 * to the terms and the button to agree, or when the account agreed. A letter asking for an older
 * version than the current one says so and offers the current terms instead.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { meQuery, useMe } from "@/core/auth/session";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useLocalizedPage } from "@/core/i18n/localizedRoutes";
import type { LetterSubject } from "@/core/letters";

import { acceptTerms } from "../api";

const props = defineProps<{ letter: LetterSubject }>();

const { t } = useAppI18n();
const { date } = useFormat();
const queryClient = useQueryClient();
const me = useMe();
const termsPage = useLocalizedPage("legal-terms");
const failure = ref("");

const asked = computed(() => (typeof props.letter.params.termsVersion === "string" ? props.letter.params.termsVersion : null));
const terms = computed(() => me.data.value?.terms ?? null);
const agreed = computed(() => !!terms.value && terms.value.acceptedVersion === terms.value.current);
const outdated = computed(() => !!terms.value && !!asked.value && asked.value !== terms.value.current);

const mutation = useMutation({
  mutationFn: (version: string) => acceptTerms(version),
  onSuccess: (updated) => queryClient.setQueryData(meQuery.queryKey, updated),
});

async function agree(): Promise<void> {
  if (!terms.value) return;
  failure.value = "";
  try {
    await mutation.mutateAsync(terms.value.current);
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  }
}
</script>

<template>
  <section
    v-if="asked && terms"
    class="grid gap-3 rounded-control bg-parchment-sunk p-4"
  >
    <h4 class="dialog-heading">
      {{ t("users.terms.title") }}
    </h4>
    <InfoNote
      v-if="agreed && terms.acceptedAt"
      tone="ok"
      announce
    >
      {{ t("users.terms.agreed", { when: date(terms.acceptedAt, "dateTime") }) }}
    </InfoNote>
    <template v-else>
      <p class="text-ink-2">
        {{ t(outdated ? "users.terms.outdated" : "users.terms.ask") }}
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <BaseButton
          variant="primary"
          icon="ui-check"
          data-track="terms.accept"
          :loading="mutation.isPending.value"
          @click="agree"
        >
          {{ t("users.terms.accept") }}
        </BaseButton>
        <RouterLink
          :to="termsPage"
          target="_blank"
          rel="noopener"
          class="underline"
        >
          {{ t("users.terms.read") }}
        </RouterLink>
      </div>
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </template>
  </section>
</template>
