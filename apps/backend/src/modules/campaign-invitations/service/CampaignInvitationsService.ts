import { findPgErrorCode } from "#core/db/findPgErrorCode";
import { createHash, randomBytes, randomUUID } from "node:crypto";

import type { PublicService } from "#core/app/publicService";
import type { CampaignReadOnly, CampaignWritesPort } from "#core/campaign/campaignWrites";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { authorized } from "#core/history/authorization";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { EmailPort } from "#core/email/index";
import { DEFAULT_MESSAGE_AUDIENCE, type MessageAudience } from "#core/email/locale";
import type { EventBus } from "#core/events/EventBus";
import {
  ConflictError,
  ForbiddenError,
  InternalError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { CampaignInvitationRole } from "#src/modules/campaign-invitations/domain/dto/BaseCampaignInvitationDto";
import type { CreateCampaignInvitationDto } from "#src/modules/campaign-invitations/domain/dto/CreateCampaignInvitationDto";
import {
  buildCampaignInvitationAcceptUrl,
  renderCampaignInvitationEmail,
} from "#src/modules/campaign-invitations/email/CampaignInvitationEmailTemplate";
import type { AcceptCampaignInvitationResponseDto } from "#src/modules/campaign-invitations/domain/dto/ResponseCampaignInvitationDto";
import type { CampaignInvitationCreatedEvent } from "#src/modules/campaign-invitations/events/CampaignInvitationCreatedEvent";
import type {
  CampaignInvitationRow,
  CampaignInvitationsRepository,
} from "#src/modules/campaign-invitations/domain/repository/CampaignInvitationsRepository";
import type { CampaignMembershipsService } from "#src/modules/campaign-memberships/service/CampaignMembershipsService";
import { CAMPAIGN_MEMBERSHIP_ACTIONS } from "#src/modules/campaigns/history/TrackedCampaignMembership";
import type { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";
import type { UsersModuleDependencies } from "#src/modules/users/index";

type CampaignInvitationTarget = {
  email: string;
  userId: string | null;
  userTag: string | null;
};

/** Loads the invitation to accept or decline, locked for the action (by token or by id). */
/** An invitation as the invitee names it: by the token of its email, or by id from the own list. */
type InvitationRef = { token: string } | { invitationId: string };

/**
 * Why accepting conflicts (`details.reason` of the 409), so clients can say what happened:
 * expired, answered or taken back meanwhile, or its campaign became read-only (archived, or over
 * its owner's plan), which closes its invitations for good. (A member accepting gets the membership.)
 */
type AcceptConflictReason = "expired" | "changed" | "campaignReadOnly";

/**
 * What an invitation's prepared character needs from the module that owns characters (registered
 * by it, `registerCharacterSlot`): the check when inviting, the assignment when accepting, names.
 */
type InvitationCharacterSlot = {
  /** Throws (404 / 409 with a reason) unless the character is the campaign's, active and without a player. */
  assertFree(db: AppDatabase, input: { campaignId: string; characterId: string }): Promise<void>;
  /** Gives the character to the new member in the accepting action, if it is still free; whether it did. */
  assign(scope: ActionScope, input: { campaignId: string; characterId: string; userId: string }): Promise<boolean>;
  /** Names of the campaign's characters among the ids (missing ones left out). */
  namesOf(db: AppDatabase, campaignId: string, characterIds: readonly string[]): Promise<Map<string, string>>;
};

/** How long a closed invitation (and the address it names) is kept. */
const CLOSED_INVITATION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Shared invitation logic for the use cases: access checks, target resolution, tokens and
 * access to the campaign, membership and user modules.
 */
export class CampaignInvitationsService {
  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: CampaignInvitationsRepository,
    private readonly campaignsService: PublicService<CampaignsService>,
    private readonly membershipsService: PublicService<CampaignMembershipsService>,
    private readonly usersDependencies: UsersModuleDependencies,
    private readonly emailPort: EmailPort | undefined,
    private readonly frontendOrigin: string,
    private readonly eventBus: EventBus,
    private readonly notifications: PublicService<NotificationsService>,
    /** Read when asked: the campaigns module provides it. */
    private readonly campaignWrites: () => CampaignWritesPort | undefined,
  ) {}

  private characterSlot: InvitationCharacterSlot | null = null;

  /**
   * Deletes invitations closed for `CLOSED_INVITATION_RETENTION_MS` (`campaignInvitations.retention`,
   * daily): the invited address is kept only while it serves the invitation.
   */
  async deleteClosed(now: Date): Promise<void> {
    const deleted = await this.repository.deleteClosedBefore(this.db, new Date(now.getTime() - CLOSED_INVITATION_RETENTION_MS));
    if (deleted > 0) logEvent(LOG_EVENTS.job.retentionApplied, { name: "campaignInvitations.retention", deleted });
  }

  /** The characters module names how an invitation's prepared character is checked and handed over. */
  registerCharacterSlot(slot: InvitationCharacterSlot): void {
    this.characterSlot = slot;
  }

  /**
   * Checks the prepared character of a new invitation in its transaction: the campaign's, active,
   * without a player, and not offered by another open invitation (409 `characterInvited`).
   */
  async assertCharacterInvitable(tx: AppDatabase, campaignId: string, characterId: string): Promise<void> {
    if (!this.characterSlot) throw new ValidationError("Invitations can't name characters", { reason: "characterUnsupported" });
    await this.characterSlot.assertFree(tx, { campaignId, characterId });
    if (await this.repository.findPendingByCharacter(tx, campaignId, characterId)) {
      throw new ConflictError("Another open invitation offers this character", { reason: "characterInvited" });
    }
  }

  /** Names of the prepared characters the invitations offer, by character id. */
  async characterNamesOf(invitations: readonly CampaignInvitationRow[], db: AppDatabase = this.db): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    if (!this.characterSlot) return names;
    const byCampaign = new Map<string, string[]>();
    for (const invitation of invitations) {
      if (!invitation.characterId) continue;
      byCampaign.set(invitation.campaignId, [...(byCampaign.get(invitation.campaignId) ?? []), invitation.characterId]);
    }
    for (const [campaignId, ids] of byCampaign) {
      for (const [id, name] of await this.characterSlot.namesOf(db, campaignId, ids)) names.set(id, name);
    }
    return names;
  }

  /** The invitation a reference names, without a lock (null if unknown). */
  findInvitation(db: AppDatabase, ref: InvitationRef): Promise<CampaignInvitationRow | null> {
    return "token" in ref ? this.repository.findByTokenHash(db, this.hashToken(ref.token)) : this.repository.findById(db, ref.invitationId);
  }

  private lockInvitation(tx: AppDatabase, ref: InvitationRef): Promise<CampaignInvitationRow | null> {
    return "token" in ref
      ? this.repository.findByTokenHashForUpdate(tx, this.hashToken(ref.token))
      : this.repository.findByIdForUpdate(tx, ref.invitationId);
  }

  /** Read-only state per campaign (missing = writable); asks with its own connection, so outside transactions. */
  private async readOnlyOf(campaignIds: readonly string[]): Promise<Map<string, CampaignReadOnly>> {
    const port = this.campaignWrites();
    const states = new Map<string, CampaignReadOnly>();

    if (!port) return states;
    for (const campaignId of new Set(campaignIds)) {
      const readOnly = await port.readOnlyOf(campaignId);
      if (readOnly) states.set(campaignId, readOnly);
    }

    return states;
  }

  /**
   * Closes the pending invitations of those campaigns that are read-only now (archived, or over
   * their owner's plan): they are taken back (`REVOKED`, logged with reason `campaignReadOnly`),
   * their letters deleted, the recipients' open apps told. Invitations that are not answerable
   * stay closed even if the campaign becomes writable again; the game master invites anew.
   * Repeating it finds nothing more to do.
   */
  async closeForReadOnlyCampaigns(campaignIds: readonly string[], actorId: string | null): Promise<void> {
    const readOnly = await this.readOnlyOf(campaignIds);
    const now = new Date();

    for (const campaignId of readOnly.keys()) {
      const { revoked, letters } = await this.transactionManager.inTransaction(async (tx) => {
        const pending = await this.repository.listPendingByCampaign(tx, campaignId, now);
        const closed: CampaignInvitationRow[] = [];

        for (const invitation of pending) {
          const row = await this.repository.updateStatus(tx, {
            status: "REVOKED",
            campaignId,
            invitationId: invitation.id,
            // Who made the campaign read-only, else (a plan running out) the game master who invited.
            actorId: actorId ?? invitation.createdBy,
            now,
          });
          if (row) closed.push(row);
        }

        const withdrawn = await this.notifications.withdrawLetters(
          tx,
          "CAMPAIGN_INVITATION",
          closed.map((invitation) => invitation.id),
        );
        return { revoked: closed, letters: withdrawn };
      });

      for (const invitation of revoked) {
        this.logChange("revoked", { invitationId: invitation.id, campaignId, reason: "campaignReadOnly" });
      }
      this.notifications.withdrawn(letters);
    }
  }

  /** The owner's campaigns that have pending invitations and are read-only now: closed (see above). */
  async closeForReadOnlyCampaignsOf(ownerUserId: string): Promise<void> {
    const campaignIds = await this.repository.listCampaignsWithPendingCreatedBy(this.db, ownerUserId, new Date());
    await this.closeForReadOnlyCampaigns(campaignIds, ownerUserId);
  }

  /**
   * Reports a sent invitation (after its mail went out): written to the outbox, so the letter of a
   * durable handler can't get lost, then published.
   */
  async announceCreated(invitation: CampaignInvitationRow, actorId: string): Promise<void> {
    const event: CampaignInvitationCreatedEvent = {
      id: randomUUID(),
      name: "campaign-invitations.invitation.created",
      occurredAt: new Date(),
      campaignId: invitation.campaignId,
      actorId,
      payload: { invitationId: invitation.id },
    };

    await this.eventBus.record(this.db, [event]);
    await this.eventBus.publish([event]);
  }

  /**
   * Who gets the letter of an invitation, and what it says; null when nobody gets one: the
   * invitation is no longer open, it names no active account (by email: no account with that
   * verified address), or the account is a member already.
   */
  async describeLetter(invitationId: string, now: Date) {
    const invitation = await this.repository.findById(this.db, invitationId);

    if (!invitation || this.closedReason(invitation, now, (await this.readOnlyOf([invitation.campaignId])).has(invitation.campaignId))) {
      return null;
    }

    const user =
      invitation.targetUserId !== null
        ? await this.usersDependencies.service.getOneBy({ userId: invitation.targetUserId })
        : await this.usersDependencies.service.getOneBy({ email: invitation.email });

    if (!user || user.status !== "ACTIVE" || !this.isAddressedTo(invitation, user)) {
      return null;
    }

    const [letter] = await this.lettersFor(user.id, [invitation]);

    return letter ?? null;
  }

  /**
   * The letters of an account's open invitations, for an account that just got its verified address
   * (registered after being invited by email, or changed its address): what was sent to the address
   * reaches the account now. Invitations to campaigns it is a member of get none.
   */
  async describeLettersForAccount(userId: string, now: Date) {
    const user = await this.usersDependencies.service.getOneBy({ userId });

    if (!user || user.status !== "ACTIVE" || !user.emailVerifiedAt) {
      return [];
    }

    const pending = await this.repository.listPendingForUser(this.db, {
      userId,
      email: user.email.toLowerCase(),
      now,
    });

    return this.lettersFor(userId, await this.openOnly(pending, now));
  }

  private async lettersFor(userId: string, invitations: CampaignInvitationRow[]) {
    const open: CampaignInvitationRow[] = [];

    for (const invitation of invitations) {
      if (!(await this.membershipsService.getActiveByUser(invitation.campaignId, userId))) {
        open.push(invitation);
      }
    }

    const described = await this.describeForInvitee(open);

    return described.map((entry) => ({ ...entry, userId }));
  }

  async assertOwnerOrSysAdmin(
    context: RequestContext,
    campaignId: string,
  ): Promise<{ actorId: string; actorEmail: string; campaignName: string; kind: "CAMPAIGN" | "WORKBENCH" | "OFFICIAL" | "LIBRARY" }> {
    const user = await this.requireAuthenticatedUser(context);
    const campaign = await this.campaignsService.findMembershipCampaign(this.db, campaignId);

    if (!campaign) {
      throw new NotFoundError("Campaign not found");
    }

    if (!isSysAdminRole(context.systemRole) && campaign.ownerUserId !== user.id) {
      throw new NotFoundError("Campaign not found");
    }

    return { actorId: user.id, actorEmail: user.email, campaignName: campaign.name, kind: campaign.kind };
  }

  async requireAuthenticatedUser(context: RequestContext) {
    if (!context.actorId) {
      throw new UnauthenticatedError("Authentication required");
    }

    const user = await this.usersDependencies.useCases.getOneUserBy.execute({
      userId: context.actorId,
    });

    if (!user) {
      throw new UnauthenticatedError("Authenticated user not found");
    }

    return user;
  }

  async findActiveUserByTag(userTag: string) {
    const user = await this.usersDependencies.service.getOneByUserTag(userTag);

    if (!user || user.status !== "ACTIVE") {
      throw new NotFoundError("User not found");
    }

    return user;
  }

  async resolveTarget(input: CreateCampaignInvitationDto): Promise<CampaignInvitationTarget> {
    if (input.userTag) {
      const user = await this.findActiveUserByTag(input.userTag);

      return {
        email: user.email.toLowerCase(),
        userId: user.id,
        userTag: user.userTag,
      };
    }

    const email = input.email?.trim().toLowerCase();

    if (!email) {
      throw new ConflictError("Invitation target is required");
    }

    // By email no account is looked up: whether the address has one (active, locked, already a
    // member) must not show in the answer. Whoever has the address accepts; a member gets their
    // membership back.
    return {
      email,
      userId: null,
      userTag: null,
    };
  }

  async listUserTagsById(userIds: string[]): Promise<Map<string, string>> {
    const summaries = await this.usersDependencies.service.listPublicSummaries(userIds);
    return new Map(summaries.map((summary) => [summary.id, summary.userTag]));
  }

  /**
   * Nobody invites themselves, by user tag or by their own address (400, `details.reason` `self`).
   * Only the inviting account's own data is compared, so the answer tells nothing about others.
   */
  assertNotSelf(
    target: { userId: string | null; email: string },
    actor: { actorId: string; actorEmail: string },
  ): void {
    if (target.userId === actor.actorId || target.email === actor.actorEmail.toLowerCase()) {
      throw new ValidationError("You can't invite yourself", { reason: "self" });
    }
  }

  async assertNotMember(campaignId: string, userId: string): Promise<void> {
    if (await this.membershipsService.getActiveByUser(campaignId, userId)) {
      throw new ConflictError("User is already a campaign member");
    }
  }

  findActiveMembership(campaignId: string, userId: string, db: AppDatabase) {
    return this.membershipsService.getActiveByUser(campaignId, userId, db);
  }

  createMembershipFromInvitation(
    scope: ActionScope,
    input: { campaignId: string; userId: string; role: CampaignInvitationRole },
  ) {
    return this.membershipsService.createActiveFromInvitation(scope, input);
  }

  findCampaign(db: AppDatabase, campaignId: string) {
    return this.campaignsService.findMembershipCampaign(db, campaignId);
  }

  /**
   * Invitations have no history; every committed change of one gets its log line here. A taken
   * back invitation says why (`revoked` by the game master, `mailFailed`, `joined` when its account
   * joined through another one).
   */
  logChange(
    change: "accepted" | "declined" | "revoked",
    params: { invitationId: string; campaignId: string; reason?: "revoked" | "mailFailed" | "joined" | "campaignReadOnly" },
  ): void {
    logEvent(
      LOG_EVENTS.campaignInvitation[change],
      { id: params.invitationId, ...(change === "revoked" && params.reason ? { reason: params.reason } : {}) },
      { campaignId: params.campaignId },
    );
  }

  /**
   * Accepts the invitation `ref` names (locked, by token or by id) for the authenticated
   * user, if it is theirs (`isAddressedTo`); accepting needs a verified email (403, `details.reason`
   * `unverified`). Creates the membership and uses up the account's other pending invitations to
   * the campaign. An account that is a member already gets its membership with `alreadyMember`,
   * whatever the invitation's state (a pending one is used up). A foreign or unknown invitation is
   * 404 before anything else; an own one that can't be answered any more is 409 with
   * `details.reason` (`closedReason`).
   */
  async acceptInvitation(
    history: HistoryPort,
    context: RequestContext,
    ref: InvitationRef,
  ): Promise<AcceptCampaignInvitationResponseDto> {
    const user = await this.requireAuthenticatedUser(context);

    if (!user.emailVerifiedAt) {
      throw new ForbiddenError("A verified email is required to accept a campaign invitation", {
        reason: "unverified",
      });
    }

    const now = new Date();
    const readOnly = await this.readOnlyOfOwn(ref, user);
    const outcome = await history.runAction(
      {
        action: CAMPAIGN_MEMBERSHIP_ACTIONS.join,
        context,
        // The actor is checked above, the invitation (token or id) and the email against the locked row below.
        authorize: async () => authorized(),
      },
      async (scope) => {
        const { tx } = scope;
        const invitation = await this.lockInvitation(tx, ref);

        // Not this account's invitation: 404 before anything else, so expiry or status of
        // foreign invitations stays unknown and nothing is written for them.
        if (!invitation || !this.isAddressedTo(invitation, user)) {
          return { error: "not_found" as const };
        }

        // Already a member (accepted through the letter, the dashboard or another invitation): every
        // own invitation leads to the campaign. A pending one is used up, since a member can't be
        // invited again; its status says it was taken back without effect.
        const existing = await this.findActiveMembership(invitation.campaignId, user.id, tx);

        if (existing) {
          const usedUp =
            invitation.status === "PENDING" &&
            (await this.repository.updateStatus(tx, {
              status: "REVOKED",
              campaignId: invitation.campaignId,
              invitationId: invitation.id,
              actorId: user.id,
              now,
            }));

          return { invitation, membership: existing, alreadyMember: true, usedUp: Boolean(usedUp), characterAssigned: false };
        }

        const closed = this.closedReason(invitation, now, readOnly);
        if (closed) {
          if (invitation.status === "PENDING") await this.repository.updateExpired(tx, now, invitation.campaignId);
          return { error: closed };
        }

        if (!(await this.findCampaign(tx, invitation.campaignId))) {
          return { error: "not_found" as const };
        }

        const membership = await this.createMembershipFromInvitation(scope, {
          campaignId: invitation.campaignId,
          userId: user.id,
          role: invitation.role,
        });
        scope.describe({ userId: user.id, to: invitation.role });

        // A prepared character goes to the new member while it is still free (else nothing happens).
        const characterAssigned =
          invitation.characterId && this.characterSlot
            ? await this.characterSlot.assign(scope, { campaignId: invitation.campaignId, characterId: invitation.characterId, userId: user.id })
            : false;

        const accepted = await this.repository.updateStatus(tx, {
          status: "ACCEPTED",
          invitationId: invitation.id,
          actorId: user.id,
          now,
        });

        if (!accepted) {
          // Can't happen under the row lock; kept so a changed row never counts as accepted.
          throw this.closedError("changed");
        }

        // Other pending invitations of this account to the campaign (by tag and by email) are
        // used up as well: a member can't be invited again.
        await this.repository.revokeOtherPendingForAccount(tx, {
          campaignId: invitation.campaignId,
          exceptInvitationId: invitation.id,
          userId: user.id,
          email: user.email.toLowerCase(),
          now,
        });

        return { invitation, membership, alreadyMember: false, usedUp: false, characterAssigned };
      },
    );

    if ("error" in outcome) {
      if (outcome.error !== "not_found") {
        throw this.closedError(outcome.error);
      }

      throw new NotFoundError("Campaign invitation not found");
    }

    if (outcome.usedUp) {
      this.logChange("revoked", {
        invitationId: outcome.invitation.id,
        campaignId: outcome.invitation.campaignId,
        reason: "joined",
      });
    }

    // The membership has its own line from the history (`campaignMembership.joined`); this one is the invitation's.
    if (!outcome.alreadyMember) {
      this.logChange("accepted", { invitationId: outcome.invitation.id, campaignId: outcome.invitation.campaignId });
    }

    return {
      campaignId: outcome.invitation.campaignId,
      membershipId: outcome.membership.id,
      role: outcome.membership.role,
      alreadyMember: outcome.alreadyMember,
      characterId: outcome.characterAssigned ? outcome.invitation.characterId : null,
    };
  }

  /**
   * Declines the invitation `ref` names (by token or by id) for the authenticated user,
   * if it is theirs (`isAddressedTo`). It ends like a revoked one (`REVOKED`, the invited account
   * as `updatedBy`): the campaign's list shows only pending invitations, and the game master may
   * invite again. Like accepting: a foreign or unknown invitation is 404 before anything else, an
   * own one that can't be answered any more a 409 with `details.reason`.
   */
  async declineInvitation(context: RequestContext, ref: InvitationRef): Promise<void> {
    const user = await this.requireAuthenticatedUser(context);
    const now = new Date();
    const readOnly = await this.readOnlyOfOwn(ref, user);

    const outcome = await this.transactionManager.inTransaction(async (tx) => {
      const invitation = await this.lockInvitation(tx, ref);

      if (!invitation || !this.isAddressedTo(invitation, user)) {
        return "not_found" as const;
      }

      const closed = this.closedReason(invitation, now, readOnly);
      if (closed) return closed;

      const declined = await this.repository.updateStatus(tx, {
        status: "REVOKED",
        campaignId: invitation.campaignId,
        invitationId: invitation.id,
        actorId: user.id,
        now,
      });
      return declined ? { invitationId: invitation.id, campaignId: invitation.campaignId } : ("changed" as const);
    });

    if (outcome === "not_found") {
      throw new NotFoundError("Campaign invitation not found");
    }
    if (typeof outcome === "string") {
      throw this.closedError(outcome);
    }

    this.logChange("declined", outcome);
  }

  /**
   * What the link of an invitation email shows before anybody signs in: campaign, who invited, role
   * and until when, or only why it can't be answered any more. Unknown tokens (and invitations to a
   * campaign that is gone) are null. Says nothing about accounts: the address it went to and
   * whether an account has it stay out.
   */
  async previewByToken(token: string, now: Date) {
    const invitation = await this.repository.findByTokenHash(this.db, this.hashToken(token));
    if (!invitation) return null;

    const closed = this.closedReason(invitation, now, (await this.readOnlyOf([invitation.campaignId])).has(invitation.campaignId));
    if (closed) return { state: "closed" as const, reason: closed };

    const [described] = await this.describeForInvitee([invitation]);
    if (!described) return null;
    return {
      state: "open" as const,
      campaignName: described.campaignName,
      invitedByName: described.invitedByName,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      characterName: invitation.characterId ? ((await this.characterNamesOf([invitation])).get(invitation.characterId) ?? null) : null,
    };
  }

  /**
   * Why an own invitation can't be answered any more, or null while it is pending and valid:
   * `expired` (also once marked so), `changed` (taken back, declined or accepted meanwhile),
   * `campaignReadOnly` (its campaign is read-only; the caller asks that before any transaction,
   * since the check uses its own connection).
   */
  closedReason(invitation: CampaignInvitationRow, now: Date, campaignReadOnly = false): AcceptConflictReason | null {
    if (invitation.status === "EXPIRED" || (invitation.status === "PENDING" && invitation.expiresAt <= now)) return "expired";
    if (invitation.status !== "PENDING") return "changed";
    return campaignReadOnly ? "campaignReadOnly" : null;
  }

  /** The invitations still answerable: neither closed nor of a read-only campaign. */
  async openOnly(invitations: CampaignInvitationRow[], now: Date): Promise<CampaignInvitationRow[]> {
    const readOnly = await this.readOnlyOf(invitations.map((invitation) => invitation.campaignId));
    return invitations.filter((invitation) => !this.closedReason(invitation, now, readOnly.has(invitation.campaignId)));
  }

  /** Whether the campaign of the account's own pending invitation is read-only (before the transaction). */
  private async readOnlyOfOwn(ref: InvitationRef, user: { id: string; email: string; emailVerifiedAt: Date | null }): Promise<boolean> {
    const invitation = await this.findInvitation(this.db, ref);
    if (!invitation || invitation.status !== "PENDING" || !this.isAddressedTo(invitation, user)) return false;
    return (await this.readOnlyOf([invitation.campaignId])).has(invitation.campaignId);
  }

  /** The 409 for an own invitation that can't be answered any more, with its reason. */
  closedError(reason: AcceptConflictReason): ConflictError {
    const message = {
      expired: "Campaign invitation has expired",
      changed: "Campaign invitation was answered or taken back",
      campaignReadOnly: "The campaign of the invitation is read-only",
    }[reason];
    return new ConflictError(message, { reason });
  }

  /**
   * Leaves out invitations to campaigns the account belongs to already: they can't be accepted,
   * and one by email the game master sent without knowing must not show.
   */
  async withoutMemberships(invitations: CampaignInvitationRow[], userId: string): Promise<CampaignInvitationRow[]> {
    const campaignIds = [...new Set(invitations.map((invitation) => invitation.campaignId))];
    const memberships = await Promise.all(campaignIds.map((id) => this.membershipsService.getActiveByUser(id, userId)));
    const member = new Set(campaignIds.filter((_id, index) => memberships[index]));
    return invitations.filter((invitation) => !member.has(invitation.campaignId));
  }

  /**
   * Whether an invitation is meant for this account; the one rule for its own list (the SQL of
   * `listPendingForUser`), accepting and declining. An invitation by user tag (`targetUserId`)
   * belongs to that account, also after it changed its address; one by email address belongs to
   * whoever has that address, once it is verified.
   */
  isAddressedTo(
    invitation: CampaignInvitationRow,
    user: { id: string; email: string; emailVerifiedAt: Date | null },
  ): boolean {
    if (invitation.targetUserId !== null) return invitation.targetUserId === user.id;
    return Boolean(user.emailVerifiedAt) && invitation.email.toLowerCase() === user.email.toLowerCase();
  }

  /** Name of each campaign and of each inviting account for the account's own list. */
  async describeForInvitee(invitations: CampaignInvitationRow[]) {
    const campaignIds = [...new Set(invitations.map((invitation) => invitation.campaignId))];
    const campaigns = await Promise.all(campaignIds.map((id) => this.campaignsService.findMembershipCampaign(this.db, id)));
    const campaignOf = new Map(campaigns.flatMap((campaign) => (campaign ? [[campaign.id, campaign] as const] : [])));
    const inviters = await this.usersDependencies.service.listPublicSummaries([
      ...new Set(invitations.map((invitation) => invitation.invitedBy)),
    ]);
    const inviterName = new Map(inviters.map((summary) => [summary.id, summary.displayName]));

    // A campaign that is gone can't be joined: its invitations drop out of the list.
    return invitations.flatMap((invitation) => {
      const campaign = campaignOf.get(invitation.campaignId);
      return campaign
        ? [{
            invitation,
            campaignName: campaign.name,
            description: campaign.description,
            rulesetId: campaign.rulesetId,
            invitedByName: inviterName.get(invitation.invitedBy) ?? null,
          }]
        : [];
    });
  }

  assertEmailAvailable(): void {
    this.requireEmailPort();
  }

  /**
   * Whether the invitation goes out by mail, and in which language and time zone. By user tag the
   * invited account decides (it may want only the letter); by email address the mail always goes,
   * in the language of the account with that verified address if there is one (the mail's language
   * shows nobody whether it exists), else in the inviter's.
   */
  async planInvitationMail(
    target: CampaignInvitationTarget,
    inviterId: string,
  ): Promise<{ send: boolean; audience: MessageAudience; inviterName: string | null }> {
    const [inviter] = await this.usersDependencies.service.listPublicSummaries([inviterId]);
    const inviterName = inviter?.displayName ?? null;

    if (target.userId) {
      const recipient = await this.usersDependencies.service.recipientOf(target.userId);

      return {
        send: recipient?.channels.campaignInvitation.email ?? true,
        audience: recipient?.audience ?? DEFAULT_MESSAGE_AUDIENCE,
        inviterName,
      };
    }

    const audience =
      (await this.usersDependencies.service.audienceOfVerifiedAddress(target.email)) ??
      (await this.usersDependencies.service.recipientOf(inviterId))?.audience ??
      DEFAULT_MESSAGE_AUDIENCE;

    return { send: true, audience, inviterName };
  }

  async sendInvitationEmail(input: {
    to: string;
    campaignName: string;
    inviterName: string | null;
    role: CampaignInvitationRole;
    expiresAt: Date;
    token: string;
    audience: MessageAudience;
  }): Promise<void> {
    const emailPort = this.requireEmailPort();
    const message = renderCampaignInvitationEmail({
      audience: input.audience,
      siteOrigin: this.frontendOrigin,
      campaignName: input.campaignName,
      inviterName: input.inviterName,
      role: input.role,
      expiresAt: input.expiresAt,
      acceptUrl: buildCampaignInvitationAcceptUrl({
        frontendOrigin: this.frontendOrigin,
        token: input.token,
      }),
    });

    await emailPort.send({
      purpose: "campaignInvitations.invite",
      to: input.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  }

  createToken(): { token: string; tokenHash: string } {
    const token = randomBytes(32).toString("base64url");
    return { token, tokenHash: this.hashToken(token) };
  }

  hashToken(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex");
  }

  isUniqueViolation(error: unknown): boolean {
    // drizzle wraps the driver's error: the code sits on its `cause`.
    return findPgErrorCode(error) === "23505";
  }

  private requireEmailPort(): EmailPort {
    if (!this.emailPort) {
      throw new InternalError("Email service unavailable");
    }

    return this.emailPort;
  }
}
