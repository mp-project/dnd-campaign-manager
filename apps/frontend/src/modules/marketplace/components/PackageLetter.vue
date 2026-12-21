<script setup lang="ts">
/**
 * Below a letter about a decision on one of the author's packages (approved, rejected, approval
 * taken back, locked): the version with where it stands now, the reviewers' reason set apart, and
 * the way to the package (while it is in the marketplace) and to the library, where its versions stand.
 */
import { toRefSegment } from "@dnd/contracts";
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import { useAppI18n } from "@/core/i18n";
import type { LetterSubject } from "@/core/letters";

import { useLetterPackage } from "../letter";

const props = defineProps<{ letter: LetterSubject }>();
const emit = defineEmits<{ done: [] }>();

const { t } = useAppI18n();
const { entry, version } = useLetterPackage(() => props.letter);

const reason = computed(() => (typeof props.letter.params.reason === "string" ? props.letter.params.reason : ""));
const state = computed(() => {
  if (!entry.value) return null;
  if (entry.value.lockedAt) return { tone: "danger", icon: "ui-lock", label: t("marketplace.own.locked") } as const;
  if (entry.value.withdrawnAt) return { tone: "neutral", icon: "ui-eye-off", label: t("marketplace.own.withdrawn") } as const;
  if (entry.value.listed) return { tone: "ok", icon: "ui-check", label: t("marketplace.own.listed") } as const;
  return { tone: "neutral", icon: "ui-hourglass", label: t("marketplace.own.notListed") } as const;
});
</script>

<template>
  <div class="grid gap-5">
    <section
      v-if="reason"
      class="rounded-control border-l-4 p-4"
      :class="letter.kind === 'MARKETPLACE_APPROVED' ? 'border-gold bg-parchment-sunk' : 'border-danger bg-danger-soft'"
    >
      <h4 class="dialog-heading mb-1">
        {{ letter.kind === "MARKETPLACE_APPROVED" ? t("marketplace.letter.note") : t("marketplace.letter.reason") }}
      </h4>
      <p class="wrap-break-word whitespace-pre-line">
        {{ reason }}
      </p>
    </section>
    <section
      v-if="entry"
      class="grid gap-2 rounded-control bg-parchment-sunk p-4"
    >
      <div class="flex flex-wrap items-center gap-2">
        <h4 class="font-heading text-[1.1875rem] font-bold text-heading">
          {{ entry.title }}
        </h4>
        <Badge
          v-if="letter.params.versionLabel"
          tone="outline"
        >
          {{ t("marketplace.letter.version", { version: String(letter.params.versionLabel) }) }}
        </Badge>
        <Badge
          v-if="state"
          :tone="state.tone"
          :icon="state.icon"
        >
          {{ state.label }}
        </Badge>
      </div>
      <p class="text-ink-2">
        {{ entry.summary }}
      </p>
      <div v-if="version?.changelog">
        <h5 class="meta">
          {{ t("marketplace.letter.changelog") }}
        </h5>
        <p class="whitespace-pre-line">
          {{ version.changelog }}
        </p>
      </div>
    </section>
    <p
      v-if="letter.kind === 'MARKETPLACE_REJECTED'"
      class="text-ink-2"
    >
      {{ t("marketplace.letter.next") }}
    </p>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        v-if="entry?.listed && !entry.lockedAt"
        variant="primary"
        icon="nav-marketplace"
        data-track="marketplace.own.packageFromLetter"
        :to="{ name: 'marketplace-package', params: { package: toRefSegment(entry.id) } }"
        @click="emit('done')"
      >
        {{ t("marketplace.own.view") }}
      </BaseButton>
      <BaseButton
        :variant="entry?.listed && !entry.lockedAt ? 'secondary' : 'primary'"
        icon="nav-bibliothek"
        data-track="marketplace.own.fromLetter"
        :to="{ name: 'library' }"
        @click="emit('done')"
      >
        {{ t("marketplace.own.fromLetter") }}
      </BaseButton>
    </div>
  </div>
</template>
