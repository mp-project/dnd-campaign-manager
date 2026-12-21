import type { CampaignInvitation } from "./api";

/** Whom an invitation went to: by user tag the account (its address stays private), by email the address; null when the account is gone. */
export function invitationTarget(invitation: Pick<CampaignInvitation, "userTag" | "email">): string | null {
  return invitation.userTag ?? invitation.email ?? null;
}
