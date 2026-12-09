<script setup lang="ts">
/**
 * One faction to look at, in the view the viewer gets. Top: emblem, kind, name players use, badges,
 * seat and leadership (each opening its own view), then the short description. Below, each under its
 * own heading: motto, emblem, goals, description, the secret (players once revealed), members,
 * relationships with other factions and, for the full view, the game master's notes. Shared by the
 * list's dialog, peeks and pinned windows.
 */
import { useQuery } from "@tanstack/vue-query";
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
import { aroundName, NAME_MARK } from "@/core/i18n/nameInSentence";
import { useFormat } from "@/core/i18n/format";
import { assetCoversQuery } from "@/modules/media/queries";
import InvolvedQuests from "@/modules/quests/components/InvolvedQuests.vue";
import SubjectReputation from "@/modules/reputation/components/SubjectReputation.vue";

import { FACTION_STATE_TONE, FACTION_TYPE_TONE, orderRelationships, relationshipKey } from "../model";
import { factionQuery } from "../queries";
import FactionEmblem from "./FactionEmblem.vue";

const props = defineProps<{
  campaignId: string;
  factionId: string;
}>();

// i18n-dynamic: factions.types.*, factions.states.*, factions.memberRoles.*, factions.relationshipLines.*
const { t } = useAppI18n();
const format = useFormat();
const sectionId = useId();
const opener = useContentOpener();
const query = useCampaignQuery(() => props.campaignId, (id) => factionQuery(id, props.factionId));
const faction = computed(() => query.data.value);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, faction.value ? [faction.value.assetId] : []),
    enabled: !!faction.value,
  })),
);
const cover = computed(() => (faction.value ? (covers.data.value?.get(faction.value.assetId) ?? null) : null));

/** Opens named content where the viewer may (null: shown as plain text). */
const openerOf = (assetId: string, assetType: string) => {
  const asset = { id: assetId, assetType };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};

/** A coloured dot before each relationship, from close (green) to hostile (red). */
const RELATION_DOT = {
  ALLIED: "bg-ok",
  TRADE_PARTNER: "bg-info",
  NEUTRAL: "bg-neutral-ink",
  RIVAL: "bg-warn",
  HOSTILE: "bg-danger",
} as const;

const leaders = computed(() => (faction.value?.members ?? []).filter((member) => member.role === "LEADER"));

/** Relationships as sentences ("Verfeindet mit der Nordtorwache"), close ones first. */
const relationships = computed(() =>
  orderRelationships(faction.value?.relationships ?? []).map((relation) => ({
    ...relation,
    ...aroundName(t(relationshipKey(relation.kind), { name: NAME_MARK })),
  })),
);
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid content-start gap-3">
          <div class="flex items-center gap-4">
            <Skeleton
              shape="circle"
              size="7rem"
            />
            <Skeleton
              shape="text"
              :lines="2"
            />
          </div>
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
        v-else-if="faction"
        class="grid gap-6"
      >
        <div class="flex flex-col gap-4 @md:flex-row @md:items-start">
          <FactionEmblem
            :campaign-id="campaignId"
            :cover="cover"
            :size="112"
            variant="display"
            :alt="cover?.altText ?? ''"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-3">
            <p class="eyebrow flex flex-wrap items-center gap-1.5 text-gold">
              <Icon
                name="nav-fraktionen"
                :size="16"
              />
              {{ t("factions.dialog.title") }}
            </p>
            <!-- The game master learns it is the name players know; players simply read it. -->
            <p
              v-if="faction.epithet"
              class="font-heading text-[1.0625rem] text-ink-2 italic"
            >
              {{ faction.view === "FULL" ? t("factions.dialog.epithet", { epithet: faction.epithet }) : faction.epithet }}
            </p>
            <div class="flex flex-wrap gap-2">
              <Badge :tone="FACTION_TYPE_TONE[faction.type]">
                {{ t(`factions.types.${faction.type}`) }}
              </Badge>
              <template v-if="faction.view === 'FULL'">
                <Badge
                  v-if="faction.state !== 'ACTIVE'"
                  :tone="FACTION_STATE_TONE[faction.state]"
                >
                  {{ t(`factions.states.${faction.state}`) }}
                </Badge>
                <StatusBadge
                  v-if="faction.status !== 'ACTIVE'"
                  :status="faction.status"
                />
              </template>
            </div>
            <dl
              v-if="faction.seat || leaders.length || (faction.view === 'FULL' && faction.approxMembers !== null)"
              class="grid gap-x-6 gap-y-1 @md:grid-cols-[auto_1fr]"
            >
              <template v-if="faction.seat">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("factions.dialog.seat") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  <ReferenceName
                    :name="faction.seat.name"
                    :open="openerOf(faction.seat.assetId, 'LOCATION')"
                  />
                </dd>
              </template>
              <template v-if="leaders.length">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("factions.dialog.leaders") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  <template
                    v-for="(leader, index) in leaders"
                    :key="leader.linkId"
                  >
                    <span v-if="index > 0">, </span>
                    <ReferenceName
                      :name="leader.person.name"
                      :open="openerOf(leader.person.assetId, 'NPC')"
                    />
                  </template>
                </dd>
              </template>
              <template v-if="faction.view === 'FULL' && faction.approxMembers !== null">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("factions.dialog.approxMembers") }}
                </dt>
                <dd class="num mb-1 @md:mb-0">
                  {{ t("factions.dialog.approxMembersValue", { count: format.number(faction.approxMembers) }) }}
                </dd>
              </template>
            </dl>
          </div>
        </div>
        <p
          v-if="faction.summary"
          class="-mt-2 border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
        >
          {{ faction.summary }}
        </p>

        <blockquote
          v-if="faction.motto"
          class="border-l-2 border-gold pl-3 font-heading text-[1.0625rem] text-ink-2 italic"
        >
          <span class="sr-only">{{ t("factions.dialog.motto") }}: </span>{{ t("factions.dialog.mottoQuoted", { motto: faction.motto }) }}
        </blockquote>

        <section
          v-if="faction.emblem"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-emblem`"
        >
          <h3
            :id="`${sectionId}-emblem`"
            class="dialog-heading"
          >
            {{ t("factions.dialog.emblem") }}
          </h3>
          <p class="whitespace-pre-line">
            {{ faction.emblem }}
          </p>
        </section>

        <section
          v-if="faction.goalsHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-goals`"
        >
          <h3
            :id="`${sectionId}-goals`"
            class="dialog-heading"
          >
            {{ t("factions.dialog.goals") }}
          </h3>
          <SafeHtml :html="faction.goalsHtml" />
        </section>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("factions.dialog.description") }}
          </h3>
          <SafeHtml
            v-if="faction.descriptionHtml"
            :html="faction.descriptionHtml"
          />
          <p
            v-else
            class="text-ink-2"
          >
            {{ t("factions.dialog.noDescription") }}
          </p>
        </section>

        <section
          v-if="faction.secretHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-secret`"
        >
          <h3
            :id="`${sectionId}-secret`"
            class="dialog-heading flex flex-wrap items-center gap-2"
          >
            {{ t("factions.dialog.secret") }}
            <Badge
              v-if="faction.view === 'FULL'"
              :tone="faction.secretRevealedAt ? 'ok' : 'warn'"
              :icon="faction.secretRevealedAt ? 'ui-eye' : 'ui-lock'"
            >
              {{ faction.secretRevealedAt ? t("factions.dialog.revealed") : t("factions.dialog.notRevealed") }}
            </Badge>
          </h3>
          <SafeHtml :html="faction.secretHtml" />
        </section>

        <section
          v-if="faction.members.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-members`"
        >
          <h3
            :id="`${sectionId}-members`"
            class="dialog-heading"
          >
            {{ t("factions.dialog.members") }}
          </h3>
          <ul class="grid gap-2 @md:grid-cols-2">
            <li
              v-for="member in faction.members"
              :key="member.linkId"
              class="card-sunk flex items-center justify-between gap-2 px-3 py-2"
            >
              <ReferenceName
                :name="member.person.name"
                :open="openerOf(member.person.assetId, 'NPC')"
              />
              <Badge
                v-if="member.role === 'LEADER'"
                tone="gold"
              >
                {{ t(`factions.memberRoles.${member.role}`) }}
              </Badge>
            </li>
          </ul>
        </section>

        <section
          v-if="relationships.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-relationships`"
        >
          <h3
            :id="`${sectionId}-relationships`"
            class="dialog-heading"
          >
            {{ t("factions.dialog.relationships") }}
          </h3>
          <ul class="grid gap-2">
            <li
              v-for="relation in relationships"
              :key="relation.linkId"
              class="card-sunk flex items-center gap-2 px-3 py-2"
            >
              <span
                class="size-2.5 shrink-0 rounded-full"
                :class="RELATION_DOT[relation.kind]"
                aria-hidden="true"
              />
              <span>{{ relation.before }}<ReferenceName
                :name="relation.faction.name"
                :open="openerOf(relation.faction.assetId, 'FACTION')"
              />{{ relation.after }}</span>
            </li>
          </ul>
        </section>

        <InvolvedQuests
          :campaign-id="campaignId"
          :asset-id="faction.assetId"
        />

        <SubjectReputation
          v-if="faction.view === 'FULL'"
          :campaign-id="campaignId"
          :subject="{ assetId: faction.assetId, type: 'FACTION' }"
        />

        <section
          v-if="faction.view === 'FULL' && faction.gmNotes"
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
            {{ t("factions.dialog.gmNotes") }}
          </h3>
          <p class="whitespace-pre-line">
            {{ faction.gmNotes }}
          </p>
        </section>
      </div>
    </SkeletonSwitch>
  </div>
</template>

<style scoped>
/* Section heads of the dialog: serif in the brand colour over a fine golden rule (like persons). */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
