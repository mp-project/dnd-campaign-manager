import type { EmailPort } from "#core/email/port";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { reportErrorInContext } from "#core/log/reportError";
import type { RealtimeBroker } from "#core/realtime/broker";
import type { MarketplaceRepository } from "#src/modules/marketplace/domain/repository/MarketplaceRepository";
import {
  type MarketplaceNews,
  marketplacePush,
  renderMarketplaceEmail,
} from "#src/modules/marketplace/email/MarketplaceMessages";
import {
  MARKETPLACE_PACKAGE_DECIDED_EVENT,
  type MarketplacePackageDecidedEvent,
} from "#src/modules/marketplace/events/MarketplaceEvents";
import type { AppDatabase } from "#core/db/pool";
import type { NotificationsModuleDependencies } from "#src/modules/notifications/index";
import type { UsersModuleDependencies } from "#src/modules/users/index";

/** Where the author's packages open in the app. */
const OWN_PACKAGES_PATH = "/konto/marktplatz";

const LETTERS: Record<MarketplaceNews, { kind: "MARKETPLACE_APPROVED" | "MARKETPLACE_REJECTED" | "MARKETPLACE_LOCKED"; messageKey: string }> = {
  approved: { kind: "MARKETPLACE_APPROVED", messageKey: "notifications.letters.marketplaceApproved" },
  rejected: { kind: "MARKETPLACE_REJECTED", messageKey: "notifications.letters.marketplaceRejected" },
  revoked: { kind: "MARKETPLACE_REJECTED", messageKey: "notifications.letters.marketplaceRevoked" },
  locked: { kind: "MARKETPLACE_LOCKED", messageKey: "notifications.letters.marketplaceLocked" },
};

/**
 * Tells the author of a package what a reviewer decided: their marketplace pages reload, and but
 * for an unlock a letter in the app, push and mail as the account chose (`marketplace`). One letter per event (`sourceEventId`), so a repeated job sends
 * nothing twice; push and mail are hints next to the letter, a failed mail is reported.
 */
@EventHandler(MARKETPLACE_PACKAGE_DECIDED_EVENT, { durable: true })
export class InformPackageAuthorHandler extends AbstractEventHandler<MarketplacePackageDecidedEvent> {
  constructor(
    private readonly db: AppDatabase,
    private readonly repository: MarketplaceRepository,
    private readonly notifications: NotificationsModuleDependencies["service"],
    private readonly users: UsersModuleDependencies["service"],
    private readonly emailPort: EmailPort | null,
    private readonly realtime: RealtimeBroker,
    private readonly frontendOrigin: string,
  ) {
    super();
  }

  async handle(event: MarketplacePackageDecidedEvent): Promise<void> {
    const row = await this.repository.findPackage(this.db, event.payload.packageId);
    if (!row) return;
    this.realtime.invalidate({ kind: "user", userId: row.authorId }, { resource: "marketplace", campaignId: null });
    if (event.payload.news === "unlocked") return;

    const version = event.payload.versionId ? await this.repository.findVersion(this.db, event.payload.versionId) : null;
    const recipient = await this.users.recipientOf(row.authorId);
    if (!recipient || recipient.status !== "ACTIVE") return;

    const news = event.payload.news;
    const letter = LETTERS[news];
    const input = {
      news,
      packageTitle: version?.title ?? row.title,
      versionLabel: version?.label ?? null,
      reason: news === "locked" ? row.lockReason : (version?.reviewReason ?? null),
      url: `${this.frontendOrigin}${OWN_PACKAGES_PATH}`,
    };
    const delivered = await this.notifications.deliver({
      userId: row.authorId,
      campaignId: null,
      kind: letter.kind,
      messageKey: letter.messageKey,
      params: { packageTitle: input.packageTitle, versionLabel: input.versionLabel, reason: input.reason },
      subjectId: row.id,
      sourceEventId: event.id,
      push: (locale) => marketplacePush({ ...input, locale }),
    });

    // A repeat of a delivered letter: its mail went out with it.
    if (!delivered || !this.emailPort || !recipient.emailVerified || !recipient.channels.marketplace.email) return;

    const message = renderMarketplaceEmail({ ...input, locale: recipient.audience.locale, siteOrigin: this.frontendOrigin });

    try {
      await this.emailPort.send({
        purpose: `marketplace.${news}`,
        to: recipient.email,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
    } catch (error) {
      // The letter is in the app; the mail port logged `email.failed` already.
      reportErrorInContext(error, "Could not mail the author of a package", { task: "marketplace.inform", userId: row.authorId });
    }
  }
}
