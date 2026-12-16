import { computed } from "vue";

import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { membersQuery } from "@/modules/campaign-memberships/queries";

/**
 * The campaign's active members as people a session can invite (players first, then by name), and
 * their names by account; an account no longer a member is named as such.
 */
export function useParticipantNames(campaignId: () => string | null) {
  const { t } = useAppI18n();
  const members = useCampaignQuery(campaignId, membersQuery);
  const active = computed(() =>
    (members.data.value?.data ?? [])
      .filter((member) => !("status" in member) || member.status === "ACTIVE")
      .map((member) => ({
        userId: member.userId,
        name: member.displayName,
        // The owner is a member with role EDITOR; it is the game master.
        role: "isOwner" in member && member.isOwner ? ("OWNER" as const) : member.role,
      }))
      .sort((a, b) => Number(b.role === "PLAYER") - Number(a.role === "PLAYER") || a.name.localeCompare(b.name)),
  );
  const byUser = computed(() => new Map(active.value.map((member) => [member.userId, member.name])));

  return {
    members: active,
    loading: computed(() => members.isPending.value),
    nameOf: (userId: string) => byUser.value.get(userId) ?? t("sessions.formerMember"),
  };
}
