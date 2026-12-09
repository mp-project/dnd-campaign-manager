import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useCampaignFeatures } from "@/core/campaign/campaignFeatures";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

import type { ReputationAccountItem } from "./api";
import { REPUTATION_LOCATION_TYPES } from "./model";
import { reputationAccountsQuery } from "./queries";

/** Content the group can have a reputation with, as the content's own view names it. */
export type ReputationSubjectRef = {
  assetId: string;
  type: "FACTION" | "NPC" | "LOCATION";
  /** For places: their kind; only some kinds have a reputation. */
  locationType?: string | null;
};

/**
 * Whether the group's reputation is shown at all here: the campaign keeps it, the viewer is game
 * master or editor (players never learn of it) and the content is of a kind that can have one.
 */
export function useReputationShown(subject: MaybeRefOrGetter<ReputationSubjectRef | null>) {
  const features = useCampaignFeatures();
  const { can } = useCan();
  return computed(() => {
    const value = toValue(subject);
    if (!value || !features.isOn("reputation") || !can("reputation.read")) return false;
    return value.type !== "LOCATION" || (REPUTATION_LOCATION_TYPES as readonly string[]).includes(value.locationType ?? "");
  });
}

/**
 * The accounts of the campaign by subject asset, loaded only while `when` holds (one request,
 * shared with the reputation page's list).
 */
export function useReputationAccounts(when: () => boolean) {
  const { campaignId } = useCurrentCampaign();
  const query = useCampaignQuery(campaignId, (id) => reputationAccountsQuery(id), when);
  const bySubject = computed(
    () => new Map<string, ReputationAccountItem>((query.data.value ?? []).map((account) => [account.subjectAssetId, account])),
  );
  return { query, bySubject };
}

/** The editor section "Ruf der Gruppe" for stored content that can have a reputation (else none). */
export function useReputationSection(subject: MaybeRefOrGetter<ReputationSubjectRef | null>) {
  const { t } = useAppI18n();
  const shown = useReputationShown(subject);
  return computed(() =>
    shown.value
      ? [{ id: "reputation" as const, label: t("reputation.card.title"), icon: "ui-scale" as const, description: t("reputation.card.sectionHint") }]
      : [],
  );
}
