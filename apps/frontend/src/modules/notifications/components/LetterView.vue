<script setup lang="ts">
/**
 * A letter to read, in the dialog and beside the inbox's list: picture, kind, title, sender and
 * time, the text in paragraphs (web addresses as links), and below it what the letter's kind shows
 * about its subject (`LetterKind.component`: an invitation to answer …). Letters of the
 * Questaria team end with their signature and the reminder what the team never asks for. Showing a letter marks it read.
 */
import { computed, watch } from "vue";

import Icon from "@/components/base/Icon.vue";
import LinkedPlainText from "@/components/content/LinkedPlainText.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { letterKind } from "@/core/letters";

import { useLetterActions } from "../actions";
import type { Letter } from "../api";
import { letterSign, useLetterText } from "../letters";
import LetterPicture from "./LetterPicture.vue";

const props = defineProps<{ letter: Letter }>();
const emit = defineEmits<{ done: [] }>();

const { t } = useAppI18n();
const { date, relative } = useFormat();
const textOf = useLetterText();
const { markRead } = useLetterActions();

const content = computed(() => textOf(props.letter));
const paragraphs = computed(() => content.value.body.split(/\n\s*\n/).filter((paragraph) => paragraph.trim()));
const sign = computed(() => letterSign(props.letter.kind));
const subject = computed(() => letterKind(props.letter.kind)?.component);

watch(() => props.letter.id, () => void markRead(props.letter), { immediate: true });
</script>

<template>
  <article class="@container">
    <header class="flex items-start gap-4 border-b border-gold/40 pb-4 @lg:gap-6 @lg:pb-5">
      <LetterPicture
        :letter="letter"
        large
      />
      <div class="min-w-0 flex-1">
        <p class="eyebrow flex items-center gap-1.5 text-brand">
          <Icon
            :name="sign.icon"
            :size="16"
          />
          {{ t(sign.label) }}
        </p>
        <h3 class="mt-1 font-heading text-[1.375rem] leading-tight font-bold wrap-break-word text-heading @lg:text-[1.75rem]">
          {{ content.title }}
        </h3>
        <p class="mt-2 text-[0.9375rem] text-ink-2">
          {{ t("notifications.letter.from", { from: content.from }) }}
          <span class="meta block @lg:inline @lg:before:mx-1.5 @lg:before:content-['·']">{{ date(letter.createdAt, "dateTime") }} ({{ relative(letter.createdAt) }})</span>
        </p>
      </div>
    </header>
    <div class="mt-5 grid max-w-[68ch] gap-3 text-[1.0625rem] leading-relaxed">
      <LinkedPlainText
        v-for="(paragraph, index) in paragraphs"
        :key="index"
        :text="paragraph"
        class="wrap-break-word whitespace-pre-line"
      />
    </div>
    <component
      :is="subject"
      v-if="subject"
      :key="letter.id"
      :letter="letter"
      class="mt-6"
      @done="emit('done')"
    />
    <template v-if="letter.kind === 'ADMIN_MESSAGE'">
      <p class="mt-6 font-heading text-[1.125rem] text-heading italic">
        {{ t("notifications.letter.teamSignature") }}
      </p>
      <p class="mt-5 flex items-start gap-2 border-t border-gold/40 pt-3 text-[0.875rem] text-ink-2">
        <Icon
          name="ui-shield"
          :size="18"
          class="mt-0.5 shrink-0"
        />
        {{ t("notifications.letter.teamSafety") }}
      </p>
    </template>
  </article>
</template>
