<script setup lang="ts">
/**
 * One spell list to look at, in the view the viewer gets: source, status, short description,
 * description and the spells it holds that the viewer may read (by level, then code), each linking
 * to its spell dialog.
 */
import { computed, useId } from "vue";
import type { RouteLocationRaw } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignInfiniteQuery, useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";

import type { SpellListItem } from "../api";
import { useSpellFormat } from "../format";
import { SPELL_SCHOOL_ICON } from "../model";
import { spellListQuery, spellsOfListQuery } from "../queries";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  spellListId: string;
  /** Where a spell of the list opens (its dialog). */
  spellTo: (spell: SpellListItem) => RouteLocationRaw;
  /** Where the editor of this list is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const sectionId = useId();
const format = useSpellFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => spellListQuery(id, props.spellListId));
const list = computed(() => query.data.value);
const spells = useCampaignInfiniteQuery(() => props.campaignId, (id) => spellsOfListQuery(id, props.spellListId));
const rows = computed(() => spells.data.value?.pages.flatMap((page) => page.data) ?? []);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="list?.name ?? t('spells.lists.dialogTitle')"
    width="640px"
  >
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid gap-3">
          <Skeleton shape="chip" />
          <Skeleton
            shape="text"
            :lines="2"
          />
          <Skeleton
            shape="block"
            height="10rem"
          />
        </div>
      </template>
      <InfoNote
        v-if="query.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(query.error.value)) }}
      </InfoNote>
      <div
        v-else-if="list"
        class="grid gap-6"
      >
        <div class="flex flex-col gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <Badge
              :tone="list.scope === 'SYSTEM' ? 'gold' : 'violet'"
              :icon="list.scope === 'SYSTEM' ? 'orig-buch' : 'aktion-bearbeiten'"
            >
              {{ t(`spells.source.${list.scope}`) }}
            </Badge>
            <StatusBadge
              v-if="list.view === 'FULL' && list.status !== 'ACTIVE'"
              :status="list.status"
            />
          </div>
          <p
            v-if="list.summary"
            class="border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
          >
            {{ list.summary }}
          </p>
        </div>

        <section
          v-if="list.descriptionHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("spells.dialog.description") }}
          </h3>
          <SafeHtml :html="list.descriptionHtml" />
        </section>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-spells`"
        >
          <h3
            :id="`${sectionId}-spells`"
            class="dialog-heading"
          >
            {{ t("spells.lists.spells") }}
          </h3>
          <SkeletonSwitch :loading="spells.isPending.value">
            <template #skeleton>
              <Skeleton
                shape="text"
                :lines="4"
              />
            </template>
            <InfoNote
              v-if="spells.isError.value"
              tone="danger"
            >
              {{ t(errorMessageKey(spells.error.value)) }}
            </InfoNote>
            <p
              v-else-if="rows.length === 0"
              class="text-ink-2"
            >
              {{ t("spells.lists.noSpells") }}
            </p>
            <ul
              v-else
              class="grid gap-x-6 sm:grid-cols-2"
            >
              <li
                v-for="spell in rows"
                :key="spell.id"
                class="flex items-center gap-2 border-b border-line py-1.5"
              >
                <Icon
                  :name="SPELL_SCHOOL_ICON[spell.school]"
                  :size="16"
                  class="shrink-0 text-brand"
                />
                <RouterLink
                  :to="spellTo(spell)"
                  class="name-link min-w-0 flex-1 truncate hover:underline"
                >
                  {{ spell.name }}
                </RouterLink>
                <Badge
                  tone="blue"
                  class="num min-w-9 justify-center"
                  :title="format.level(spell.level)"
                >
                  {{ format.levelShort(spell.level) }}
                </Badge>
              </li>
            </ul>
            <div
              v-if="spells.hasNextPage.value"
              class="mt-3 flex justify-center"
            >
              <BaseButton
                :loading="spells.isFetchingNextPage.value"
                @click="spells.fetchNextPage()"
              >
                {{ t("spells.loadMore") }}
              </BaseButton>
            </div>
          </SkeletonSwitch>
        </section>
      </div>
    </SkeletonSwitch>
    <template #footer>
      <BaseButton
        v-if="editTo && list?.view === 'FULL' && list.scope === 'CAMPAIGN' && list.status !== 'ARCHIVED'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("spells.lists.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

<style scoped>
/* Section heads like the spell dialog's: serif in the brand colour over a fine golden rule. */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
