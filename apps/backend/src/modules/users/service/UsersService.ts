import { UnauthenticatedError } from "#core/error/http/index";
import type { CampaignContext, RequestContext } from "#core/http/requestContext";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type { PermissionService } from "#core/permissions/service";
import type { UserRow } from "#src/modules/users/domain/repository/UsersRepository";
import { UsersRepository } from "#src/modules/users/domain/repository/UsersRepository";
import {
  type NotificationChannels,
  notificationChannelsOf,
} from "#src/modules/users/domain/NotificationChannels";
import {
  DEFAULT_MESSAGE_AUDIENCE,
  type MessageAudience,
  messageAudienceOf,
} from "#core/email/locale";

type MessageRecipient = {
  userId: string;
  email: string;
  emailVerified: boolean;
  status: UserRow["status"];
  audience: MessageAudience;
  channels: NotificationChannels;
};

export class UsersService {
  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: UsersRepository,
    private readonly permissionService?: PermissionService,
  ) {}

  async getOneBy(input: { userId: string } | { email: string }): Promise<UserRow | null> {
    if ("userId" in input) {
      return this.repository.findById(this.db, input.userId);
    }

    return this.repository.findByEmail(this.db, normalizeEmail(input.email));
  }
  /** The system account's id; created when missing (a fresh test database empties the users). */
  async systemAccountId(db: AppDatabase = this.db): Promise<string> {
    const found = await this.repository.findSystemAccountId(db);
    if (found) return found;

    await this.repository.createSystemAccount(db);
    const created = await this.repository.findSystemAccountId(db);
    if (!created) throw new Error("The system account could not be created");
    return created;
  }

  async isSystemAccount(accountId: string): Promise<boolean> {
    return (await this.repository.findSystemAccountId(this.db)) === accountId;
  }


  async getOneByUserTag(userTag: string): Promise<UserRow | null> {
    return this.repository.findByUserTag(this.db, userTag);
  }

  listPublicSummaries(userIds: string[]) {
    return this.repository.listPublicSummaries(this.db, userIds);
  }

  /**
   * Language and time zone of the active account with this verified address, for a mail to the
   * address; null when there is none. Changes nothing anybody sees but the mail's language.
   */
  async audienceOfVerifiedAddress(email: string): Promise<MessageAudience | null> {
    const user = await this.repository.findByEmail(this.db, normalizeEmail(email));

    if (!user || user.status !== "ACTIVE" || user.emailVerifiedAt === null) {
      return null;
    }

    return (await this.recipientOf(user.id))?.audience ?? null;
  }

  /**
   * Who a mail or push message to an account reaches: its address, language, time zone and the
   * channels it chose per kind of notification. Null for an unknown account; whether a locked
   * account gets anything is the caller's rule (`status`).
   */
  async recipientOf(userId: string, db: AppDatabase = this.db): Promise<MessageRecipient | null> {
    const user = await this.repository.findById(db, userId);

    if (!user) {
      return null;
    }

    const settings = await this.repository.findSettingsByUserId(db, userId);

    return {
      userId: user.id,
      email: user.email,
      emailVerified: user.emailVerifiedAt !== null,
      status: user.status,
      audience: settings ? messageAudienceOf(settings) : DEFAULT_MESSAGE_AUDIENCE,
      channels: notificationChannelsOf(settings?.notificationChannels),
    };
  }

  listEffectiveGlobalPermissions(context: RequestContext): string[] {
    if (!this.permissionService) {
      return [];
    }

    const globalContext: CampaignContext = {
      actorId: context.actorId,
      systemRole: context.systemRole,
      campaignId: "global",
      rulesetId: "global",
      campaignMemberId: null,
      permissions: [],
    };

    return this.permissionService.listEffectivePermissions(globalContext);
  }

  normalizeEmail(email: string): string {
    return normalizeEmail(email);
  }

  assertAuthenticated(context: RequestContext): string {
    if (!context.actorId) {
      throw new UnauthenticatedError("Authentication required");
    }

    return context.actorId;
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
