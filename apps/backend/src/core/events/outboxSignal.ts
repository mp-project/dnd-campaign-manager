import { setTimeout as sleep } from "node:timers/promises";

import type { Pool, PoolClient } from "pg";

import type { AppLogger } from "#core/log/logger";

/**
 * The channel `EventBus.record` notifies on when it writes to the outbox. PostgreSQL delivers the
 * notification at the commit (none on a rollback) and folds equal ones of a transaction into one.
 */
export const OUTBOX_CHANNEL = "event_outbox";

/** Pause before listening again after the connection was lost. */
const RECONNECT_DELAY_MS = 5_000;

/**
 * Lets the outbox relay sleep until something was written instead of asking every second: holds
 * one pool connection that `LISTEN`s on `OUTBOX_CHANNEL`. A lost connection is logged once and
 * opened again; meanwhile `wait` falls back to short pauses, so nothing waits longer than before.
 */
export class OutboxSignal {
  private client: PoolClient | undefined;
  private pending = false;
  private wake: (() => void) | undefined;
  private closed = false;
  private failing = false;

  constructor(
    private readonly pool: Pool,
    private readonly logger: AppLogger,
  ) {}

  /** Starts listening in the background; returns at once. */
  start(): void {
    void this.listen();
  }

  /** Whether notifications currently arrive. */
  get listening(): boolean {
    return this.client !== undefined;
  }

  /**
   * Waits until the outbox was written to since the last call, `idleMs` passed (`fallbackMs` while
   * not listening) or the signal aborts.
   */
  async wait(idleMs: number, fallbackMs: number, signal: AbortSignal): Promise<void> {
    if (this.pending) {
      this.pending = false;
      return;
    }

    const woken = new AbortController();
    const onAbort = () => woken.abort();

    signal.addEventListener("abort", onAbort, { once: true });
    this.wake = () => woken.abort();

    try {
      // Aborting the wait (notification or shutdown) is how it ends early; nothing to handle.
      await sleep(this.listening ? idleMs : fallbackMs, undefined, { signal: woken.signal }).catch(
        () => undefined,
      );
    } finally {
      signal.removeEventListener("abort", onAbort);
      this.wake = undefined;
      this.pending = false;
    }
  }

  async close(): Promise<void> {
    this.closed = true;

    const client = this.client;

    this.client = undefined;

    if (client) {
      // The pool ends right after; a connection that is already gone is released all the same.
      await client.query(`unlisten ${OUTBOX_CHANNEL}`).catch((error: unknown) => {
        this.logger.warn({ err: error, channel: OUTBOX_CHANNEL }, "Could not stop listening for outbox writes");
      });
      client.release();
    }
  }

  private notify(): void {
    if (this.wake) {
      this.wake();
    } else {
      this.pending = true;
    }
  }

  private async listen(): Promise<void> {
    while (!this.closed) {
      let client: PoolClient | undefined;

      try {
        client = await this.pool.connect();
        client.on("notification", () => this.notify());
        client.on("error", (error) => this.lost(error));
        await client.query(`listen ${OUTBOX_CHANNEL}`);

        if (this.closed) {
          client.release();
          return;
        }

        this.client = client;

        if (this.failing) {
          this.logger.info({ channel: OUTBOX_CHANNEL }, "Listening for outbox writes again");
          this.failing = false;
        }

        // Something may have been written while nobody listened.
        this.notify();

        return;
      } catch (error) {
        client?.release(true);

        if (!this.failing) {
          this.logger.warn(
            { err: error, channel: OUTBOX_CHANNEL },
            "Could not listen for outbox writes; relaying at short intervals meanwhile",
          );
          this.failing = true;
        }

        await sleep(RECONNECT_DELAY_MS);
      }
    }
  }

  private lost(error: Error): void {
    const client = this.client;

    if (!client || this.closed) {
      return;
    }

    this.client = undefined;
    // The connection is broken; destroy it instead of returning it to the pool.
    client.release(error);
    this.logger.warn({ err: error, channel: OUTBOX_CHANNEL }, "Lost the outbox listener; listening again");
    this.failing = true;
    void sleep(RECONNECT_DELAY_MS).then(() => this.listen());
  }
}
