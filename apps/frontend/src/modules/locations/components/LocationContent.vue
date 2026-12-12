<script setup lang="ts">
/**
 * One place to look at, in the view the viewer gets. Top: kind, where it lies (the places above,
 * each opening its own view), the name players use, badges and the short description. Below, each
 * under its own heading: how one gets in, the description, the secret (players once revealed), the
 * ways to other places and, for the full view, the game master's notes. Shared by the list's
 * dialog, peeks and pinned windows.
 */
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import InvolvedEncounters from "@/modules/encounters/components/InvolvedEncounters.vue";
import InvolvedScenes from "@/modules/storylines/components/InvolvedScenes.vue";
import InvolvedQuests from "@/modules/quests/components/InvolvedQuests.vue";
import SubjectReputation from "@/modules/reputation/components/SubjectReputation.vue";
import ContentMusic from "@/modules/audio/components/ContentMusic.vue";

import type { LocationWay } from "../api";
import { useLocationFormat } from "../format";
import { LOCATION_ACCESSIBILITY_LOOK, LOCATION_CONDITION_TONE, LOCATION_TYPE_LOOK } from "../model";
import { locationQuery } from "../queries";

const props = defineProps<{
  campaignId: string;
  locationId: string;
}>();

// i18n-dynamic: locations.types.*, locations.accessibility.*, locations.conditions.*, locations.wayKinds.*, locations.dialog.accessCondition.*
const { t } = useAppI18n();
const sectionId = useId();
const format = useLocationFormat();
const opener = useContentOpener();
const query = useCampaignQuery(() => props.campaignId, (id) => locationQuery(id, props.locationId));
const place = computed(() => query.data.value);

const openerOf = (assetId: string) => {
  const asset = { id: assetId, assetType: "LOCATION" };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};

/** The game master's note of a way (the full view only has it). */
const noteOf = (way: LocationWay) => ("note" in way ? way.note : null);
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid content-start gap-3">
          <Skeleton shape="chip" />
          <Skeleton
            shape="text"
            :lines="2"
          />
          <Skeleton
            shape="block"
            height="6rem"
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
        v-else-if="place"
        class="grid gap-6"
      >
        <div class="flex min-w-0 flex-col gap-3">
          <p class="eyebrow flex flex-wrap items-center gap-1.5 text-gold">
            <Icon
              :name="LOCATION_TYPE_LOOK[place.type].icon"
              :size="16"
            />
            {{ t(`locations.types.${place.type}`) }}
          </p>
          <nav
            v-if="place.path.length"
            :aria-label="t('locations.dialog.path')"
            class="text-[0.9375rem] text-ink-2"
          >
            <ol class="flex flex-wrap items-center gap-x-1.5">
              <li
                v-for="(above, index) in place.path"
                :key="above.id"
                class="inline-flex items-center gap-1.5"
              >
                <Icon
                  v-if="index > 0"
                  name="ui-chevron-right"
                  :size="16"
                  class="text-ink-3"
                />
                <ReferenceName
                  :name="above.name"
                  :open="openerOf(above.assetId)"
                />
              </li>
            </ol>
          </nav>
          <p
            v-if="place.epithet"
            class="font-heading text-[1.0625rem] text-ink-2 italic"
          >
            {{ t("locations.dialog.epithet", { epithet: place.epithet }) }}
          </p>
          <div class="flex flex-wrap gap-2">
            <Badge
              :tone="LOCATION_ACCESSIBILITY_LOOK[place.accessibility].tone"
              :icon="LOCATION_ACCESSIBILITY_LOOK[place.accessibility].icon"
            >
              {{ t(`locations.accessibility.${place.accessibility}`) }}
            </Badge>
            <Badge
              v-if="place.condition !== 'INTACT'"
              :tone="LOCATION_CONDITION_TONE[place.condition]"
            >
              {{ t(`locations.conditions.${place.condition}`) }}
            </Badge>
            <StatusBadge
              v-if="place.view === 'FULL' && place.status !== 'ACTIVE'"
              :status="place.status"
            />
          </div>
          <p
            v-if="place.summary"
            class="border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
          >
            {{ place.summary }}
          </p>
        </div>

        <ContentMusic
          v-if="place.view === 'FULL'"
          :campaign-id="campaignId"
          :sound-asset-ids="place.ambienceAssetIds"
        />

        <section
          v-if="place.accessibility !== 'OPEN' && place.accessCondition"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-access`"
        >
          <h3
            :id="`${sectionId}-access`"
            class="dialog-heading"
          >
            {{ t(`locations.dialog.accessCondition.${place.accessibility}`) }}
          </h3>
          <p class="whitespace-pre-line">
            {{ place.accessCondition }}
          </p>
        </section>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("locations.dialog.description") }}
          </h3>
          <SafeHtml
            v-if="place.descriptionHtml"
            :html="place.descriptionHtml"
          />
          <p
            v-else
            class="text-ink-2"
          >
            {{ t("locations.dialog.noDescription") }}
          </p>
        </section>

        <section
          v-if="place.secretHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-secret`"
        >
          <h3
            :id="`${sectionId}-secret`"
            class="dialog-heading flex flex-wrap items-center gap-2"
          >
            {{ t("locations.dialog.secret") }}
            <Badge
              v-if="place.view === 'FULL'"
              :tone="place.secretRevealedAt ? 'ok' : 'warn'"
              :icon="place.secretRevealedAt ? 'ui-eye' : 'ui-lock'"
            >
              {{ place.secretRevealedAt ? t("locations.dialog.revealed") : t("locations.dialog.notRevealed") }}
            </Badge>
          </h3>
          <SafeHtml :html="place.secretHtml" />
        </section>

        <section
          v-if="place.ways.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-ways`"
        >
          <h3
            :id="`${sectionId}-ways`"
            class="dialog-heading"
          >
            {{ t("locations.dialog.ways") }}
          </h3>
          <ul class="grid gap-2">
            <li
              v-for="way in place.ways"
              :key="`${way.direction}-${way.place.id}-${way.key}`"
              class="card-sunk grid gap-1 px-3 py-2"
            >
              <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Icon
                  :name="LOCATION_TYPE_LOOK[way.place.type].icon"
                  :size="16"
                  class="text-earth"
                />
                <span class="sr-only">{{ way.direction === "OUT" ? t("locations.dialog.wayTo") : t("locations.dialog.wayFrom") }}</span>
                <Icon
                  :name="way.direction === 'OUT' ? 'ui-chevron-right' : 'ui-chevron-left'"
                  :size="16"
                  class="text-ink-2"
                />
                <ReferenceName
                  :name="way.place.name"
                  :open="openerOf(way.place.assetId)"
                />
                <Badge tone="outline">
                  {{ t(`locations.wayKinds.${way.kind}`) }}
                </Badge>
              </p>
              <p
                v-if="format.wayFacts(way)"
                class="meta"
              >
                {{ format.wayFacts(way) }}
              </p>
              <p
                v-if="noteOf(way)"
                class="text-[0.875rem] whitespace-pre-line text-ink-2"
              >
                {{ noteOf(way) }}
              </p>
            </li>
          </ul>
        </section>

        <InvolvedQuests
          :campaign-id="campaignId"
          :asset-id="place.assetId"
        />
        <InvolvedEncounters
          :campaign-id="campaignId"
          :asset-id="place.assetId"
        />
        <InvolvedScenes
          v-if="place.view === 'FULL'"
          :campaign-id="campaignId"
          :asset-id="place.assetId"
        />

        <SubjectReputation
          v-if="place.view === 'FULL'"
          :campaign-id="campaignId"
          :subject="{ assetId: place.assetId, type: 'LOCATION', locationType: place.type }"
        />

        <section
          v-if="place.view === 'FULL' && place.gmNotes"
          class="rounded-card border border-line bg-parchment-sunk px-4 py-3"
          :aria-labelledby="`${sectionId}-notes`"
        >
          <h3
            :id="`${sectionId}-notes`"
            class="mb-1.5 flex items-center gap-1.5 text-[0.875rem] font-semibold text-ink-2"
          >
            <Icon
              name="ui-lock"
              :size="16"
            />
            {{ t("locations.dialog.gmNotes") }}
          </h3>
          <p class="whitespace-pre-line">
            {{ place.gmNotes }}
          </p>
        </section>
      </div>
    </SkeletonSwitch>
  </div>
</template>

<style scoped>
/* Section heads of the dialog: serif in the brand colour over a fine golden rule (like items). */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
