<script setup lang="ts">
/**
 * One piece of content of a package as its page previews it: picture, name, short text, the values
 * of its kind and its description. Game master notes and secrets aren't part of a preview; a secret
 * is only named. Opens over the package's dialog, closing leads back to it.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";

import type { PackageEntry } from "../api";
import { usePackageFacts } from "../facts";
import { contentFileIcon } from "../model";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ entry: PackageEntry | null; file: string; picture: string | null }>();

const { t } = useAppI18n();
const facts = usePackageFacts();
const rows = computed(() => (props.entry ? facts.rows(props.file, props.entry.facts) : []));
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="entry?.name ?? t('marketplace.entry.title')"
    width="620px"
  >
    <div
      v-if="entry"
      class="grid gap-4"
    >
      <div class="flex items-start gap-4">
        <img
          v-if="picture"
          :src="picture"
          alt=""
          class="size-28 shrink-0 rounded-card border border-line object-cover"
        >
        <span
          v-else
          class="flex size-20 shrink-0 items-center justify-center rounded-card bg-navy-900 text-gold-light"
          aria-hidden="true"
        ><Icon
          :name="contentFileIcon(file)"
          :size="32"
        /></span>
        <div class="grid min-w-0 gap-1">
          <p
            v-if="entry.summary"
            class="text-[1.0625rem]"
          >
            {{ entry.summary }}
          </p>
        </div>
      </div>

      <section v-if="rows.length">
        <h3 class="section-title mb-2">
          {{ t("marketplace.entry.values") }}
        </h3>
        <dl class="grid gap-y-1.5 text-[0.9375rem]">
          <div
            v-for="row in rows"
            :key="row.label"
            class="grid grid-cols-[9.5rem_1fr] gap-3"
          >
            <dt class="text-ink-2">
              {{ row.label }}
            </dt>
            <dd>{{ row.value }}</dd>
          </div>
        </dl>
      </section>

      <section v-if="entry.descriptionHtml">
        <h3 class="section-title mb-2">
          {{ t("marketplace.entry.description") }}
        </h3>
        <SafeHtml :html="entry.descriptionHtml" />
      </section>

      <InfoNote v-if="entry.secret">
        {{ t("marketplace.entry.secret") }}
      </InfoNote>
    </div>
  </ModalDialog>
</template>
