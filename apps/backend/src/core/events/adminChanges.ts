import { setTimeout as sleep } from "node:timers/promises";

import { sql } from "drizzle-orm";
import type { Pool, PoolClient } from "pg";

import type { AppDatabase } from "#core/db/pool";
import type { AppLogger } from "#core/log/logger";
import { warnFallback } from "#core/log/warnFallback";

/**
 * The channel the admin website listens on (`LISTEN`) to show what changed without a reload. Writes
 * the review cares about notify on it; PostgreSQL delivers at the commit, nothing on a rollback.
 */
const ADMIN_CHANGES_CHANNEL = "admin_changes";

/** What changed, by reference only (the admin website loads the rest itself). */
export type AdminChange =
  | {
      resource: "marketplace";
      /** The package concerned; null when several or none. */
      packageId: string | null;
    }
  | {
      /** Accounts' activity: what they did, or what was done to them or in their campaigns. */
      resource: "account";
      accountIds: string[];
      /** Campaigns an administrator changed through the support view (their leaders' activity). */
      campaignIds: string[];
    }
  | {
      /** A report of an account to the team came in or got its screenshot, or the team worked on it. */
      resource: "feedback";
      reportId: string;
    };

const ids = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : []);

/** Notifies the admin website; inside a transaction it arrives with the commit. */
export async function notifyAdminChange(db: AppDatabase, change: AdminChange): Promise<void> {
  await db.execute(sql`select pg_notify(${ADMIN_CHANGES_CHANNEL}, ${JSON.stringify(change)})`);
}

/** Tells the admin website that these accounts' activity changed (nothing when no account is named). */
export async function notifyAccountActivity(
  db: AppDatabase,
  accountIds: ReadonlyArray<string | null | undefined>,
  campaignIds: readonly string[] = [],
): Promise<void> {
  const named = [...new Set(accountIds.filter((id): id is string => typeof id === "string"))];
  if (named.length === 0 && campaignIds.length === 0) return;
  await notifyAdminChange(db, { resource: "account", accountIds: named, campaignIds: [...new Set(campaignIds)] });
}

/** A notification's payload as `AdminChange`, else null (unknown or damaged payloads are ignored). */
function parseAdminChange(payload: string | undefined): AdminChange | null {
  if (!payload) return null;
  try {
    const value = JSON.parse(payload) as { resource?: unknown; packageId?: unknown; accountIds?: unknown; campaignIds?: unknown; reportId?: unknown };
    if (value.resource === "marketplace") {
      return { resource: "marketplace", packageId: typeof value.packageId === "string" ? value.packageId : null };
    }
    if (value.resource === "account") {
      return { resource: "account", accountIds: ids(value.accountIds), campaignIds: ids(value.campaignIds) };
    }
    if (value.resource === "feedback" && typeof value.reportId === "string") {
      return { resource: "feedback", reportId: value.reportId };
    }
    return null;
  } catch (error) {
    // A damaged payload changes nothing the admin website shows; it reloads on the next one.
    warnFallback(error, "Admin change notification not readable", { channel: ADMIN_CHANGES_CHANNEL });
    return null;
  }
}

/** Pause before listening again after the connection was lost. */
const RECONNECT_DELAY_MS = 5_000;

/**
 * Holds one pool connection that `LISTEN`s on `ADMIN_CHANGES_CHANNEL` and hands every change to
 * `onChange` (the admin website's live updates). A lost connection is logged once and opened
 * again; listening again reports a change of everything (`packageId` null), since some may have
 * gone by meanwhile.
 */
export class AdminChangeListener {
  private client: PoolClient | undefined;
  private closed = false;
  private failing = false;

  constructor(
    private readonly pool: Pool,
    private readonly logger: AppLogger,
    private readonly onChange: (change: AdminChange) => void,
  ) {}

  /** Starts listening in the background; returns at once. */
  start(): void {
    void this.listen();
  }

  async close(): Promise<void> {
    this.closed = true;
    const client = this.client;
    this.client = undefined;
    if (!client) return;
    // The pool ends right after; a connection that is already gone is released all the same.
    await client.query(`unlisten ${ADMIN_CHANGES_CHANNEL}`).catch((error: unknown) => {
      this.logger.warn({ err: error, channel: ADMIN_CHANGES_CHANNEL }, "Could not stop listening for admin changes");
    });
    client.release();
  }

  private async listen(): Promise<void> {
    while (!this.closed) {
      let client: PoolClient | undefined;
      try {
        client = await this.pool.connect();
        client.on("notification", (message) => {
          const change = parseAdminChange(message.payload);
          if (change) this.onChange(change);
        });
        client.on("error", (error) => this.lost(error));
        await client.query(`listen ${ADMIN_CHANGES_CHANNEL}`);
        if (this.closed) {
          client.release();
          return;
        }
        this.client = client;
        if (this.failing) {
          this.logger.info({ channel: ADMIN_CHANGES_CHANNEL }, "Listening for admin changes again");
          this.failing = false;
          this.onChange({ resource: "marketplace", packageId: null });
        }
        return;
      } catch (error) {
        client?.release(true);
        if (!this.failing) {
          this.logger.warn({ err: error, channel: ADMIN_CHANGES_CHANNEL }, "Could not listen for admin changes");
          this.failing = true;
        }
        await sleep(RECONNECT_DELAY_MS);
      }
    }
  }

  private lost(error: Error): void {
    const client = this.client;
    if (!client || this.closed) return;
    this.client = undefined;
    // The connection is broken; destroy it instead of returning it to the pool.
    client.release(error);
    this.logger.warn({ err: error, channel: ADMIN_CHANGES_CHANNEL }, "Lost the admin change listener; listening again");
    this.failing = true;
    void sleep(RECONNECT_DELAY_MS).then(() => this.listen());
  }
}
