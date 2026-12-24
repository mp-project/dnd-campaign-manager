import { z } from "zod";

import { defineLogEvent } from "#core/log/events/definition";

/**
 * Every log event that is not a history action: writes without history, security, slow requests,
 * jobs, realtime, outgoing messages, the system and errors. Defined only here; modules and core
 * code write them with `logEvent(LOG_EVENTS.<group>.<event>, …)`. Contents carry ids, enums,
 * numbers and field names, never text, addresses (masked at most) or tokens.
 */

const id = z.string();
const ids = z.array(z.string());

/** Exports of a campaign as a ZIP file: asked for, built by the worker, deleted after a week. */
const campaignExport = {
  requested: defineLogEvent({
    type: "campaignExport.requested",
    category: "change",
    subject: "campaignExport",
    schema: z.object({ id, includeMedia: z.boolean() }),
  }),
  completed: defineLogEvent({
    type: "campaignExport.completed",
    category: "change",
    subject: "campaignExport",
    schema: z.object({
      id,
      files: z.number().int(),
      records: z.number().int(),
      mediaFiles: z.number().int(),
      sizeBytes: z.number().int(),
      durationMs: z.number().int(),
    }),
  }),
  failed: defineLogEvent({
    type: "campaignExport.failed",
    category: "change",
    subject: "campaignExport",
    level: "error",
    schema: z.object({ id, failure: z.string() }),
  }),
  deleted: defineLogEvent({ type: "campaignExport.deleted", category: "change", subject: "campaignExport", schema: z.object({ ids }) }),
};

/**
 * Imports of one kind of content: the file uploaded, checked by the worker (a preview per entry),
 * written after the decision, dropped after a day (undecided) or a week (done).
 */
const campaignImport = {
  requested: defineLogEvent({
    type: "campaignImport.requested",
    category: "change",
    subject: "campaignImport",
    schema: z.object({ id, contentType: z.string(), sizeBytes: z.number().int() }),
  }),
  checked: defineLogEvent({
    type: "campaignImport.checked",
    category: "change",
    subject: "campaignImport",
    schema: z.object({ id, entries: z.number().int(), duplicates: z.number().int(), invalid: z.number().int(), durationMs: z.number().int() }),
  }),
  completed: defineLogEvent({
    type: "campaignImport.completed",
    category: "change",
    subject: "campaignImport",
    schema: z.object({
      id,
      created: z.number().int(),
      updated: z.number().int(),
      skipped: z.number().int(),
      failed: z.number().int(),
      mediaFiles: z.number().int(),
      durationMs: z.number().int(),
    }),
  }),
  failed: defineLogEvent({
    type: "campaignImport.failed",
    category: "change",
    subject: "campaignImport",
    // Mostly a file that isn't one of ours; unexpected failures are reported on their own.
    level: "warn",
    schema: z.object({ id, failure: z.string() }),
  }),
  /** A write cut off (its worker killed or restarted) goes on from its journal. */
  resumed: defineLogEvent({
    type: "campaignImport.resumed",
    category: "change",
    subject: "campaignImport",
    level: "warn",
    schema: z.object({ id }),
  }),
  /** A write cut off more often than it starts again by itself waits for the person to go on. */
  paused: defineLogEvent({
    type: "campaignImport.paused",
    category: "change",
    subject: "campaignImport",
    level: "warn",
    schema: z.object({ id, runs: z.number().int() }),
  }),
  deleted: defineLogEvent({ type: "campaignImport.deleted", category: "change", subject: "campaignImport", schema: z.object({ ids }) }),
};

/**
 * Official releases (a version of a ruleset's official package, frozen as a file) and update
 * offers to campaigns holding an older version of a package.
 */
const officialRelease = {
  released: defineLogEvent({
    type: "officialRelease.released",
    category: "change",
    subject: "officialRelease",
    schema: z.object({ id, rulesetId: id, records: z.number().int(), sizeBytes: z.number().int() }),
  }),
  failed: defineLogEvent({
    type: "officialRelease.failed",
    category: "change",
    subject: "officialRelease",
    level: "warn",
    schema: z.object({ id, rulesetId: id, failure: z.string() }),
  }),
};

const contentUpdate = {
  offered: defineLogEvent({
    type: "contentUpdate.offered",
    category: "change",
    subject: "contentUpdate",
    schema: z.object({ sourceKind: z.string(), sourceId: id, versionId: id, campaigns: z.number().int() }),
  }),
};

/**
 * Marketplace packages: a version submitted (its file built by the worker), decided by a reviewer,
 * a package locked or unlocked, deleted by its author, reported, adopted.
 */
const marketplace = {
  submitted: defineLogEvent({
    type: "marketplacePackage.submitted",
    category: "change",
    subject: "marketplacePackage",
    schema: z.object({ id, versionId: id, kind: z.string(), visibility: z.string(), assets: z.number().int() }),
  }),
  built: defineLogEvent({
    type: "marketplacePackage.built",
    category: "change",
    subject: "marketplacePackage",
    schema: z.object({ id, versionId: id, records: z.number().int(), sizeBytes: z.number().int(), durationMs: z.number().int() }),
  }),
  buildFailed: defineLogEvent({
    type: "marketplacePackage.buildFailed",
    category: "change",
    subject: "marketplacePackage",
    level: "warn",
    schema: z.object({ id, versionId: id, failure: z.string() }),
  }),
  deleted: defineLogEvent({
    type: "marketplacePackage.deleted",
    category: "change",
    subject: "marketplacePackage",
    schema: z.object({ id, visibility: z.string(), versions: z.number().int() }),
  }),
  reported: defineLogEvent({
    type: "marketplacePackage.reported",
    category: "change",
    subject: "marketplacePackage",
    schema: z.object({ id, reason: z.string() }),
  }),
  adopted: defineLogEvent({
    type: "marketplacePackage.adopted",
    category: "change",
    subject: "marketplacePackage",
    schema: z.object({ id, versionId: id, importId: id, intoCampaign: z.boolean() }),
  }),
  /** An administrator offered an official package to new campaigns, or stopped offering it. */
  offered: defineLogEvent({
    type: "marketplacePackage.offered",
    category: "change",
    subject: "marketplacePackage",
    schema: z.object({ id, offered: z.boolean() }),
  }),
  savedToLibrary: defineLogEvent({
    type: "campaignImport.savedToLibrary",
    category: "change",
    subject: "campaignImport",
    schema: z.object({ id, assets: z.number().int() }),
  }),
};

/** A campaign deleted for good: with its history gone, this line is what remains of it. */
const campaign = {
  deleted: defineLogEvent({
    type: "campaign.deleted",
    category: "change",
    subject: "campaign",
    security: true,
    schema: z.object({ id, members: z.number().int() }),
  }),
  /** The game master chose the campaign's picture (`removed`: took it away). */
  pictureChanged: defineLogEvent({
    type: "campaign.pictureChanged",
    category: "change",
    subject: "campaign",
    schema: z.object({ id, removed: z.boolean() }),
  }),
  /** An administrator opened a campaign they don't belong to (`editing`: with changes unlocked); once an hour. */
  supportOpened: defineLogEvent({
    type: "campaign.supportOpened",
    category: "change",
    subject: "campaign",
    security: true,
    schema: z.object({ id, editing: z.boolean() }),
  }),
};

/** A report of an account to the team (bug, feedback, help); `log`: the browser's log came along. */
const feedback = {
  submitted: defineLogEvent({
    type: "feedback.submitted",
    category: "change",
    subject: "feedback",
    schema: z.object({ id, kind: z.string(), log: z.boolean() }),
  }),
};

const campaignInvitation = {
  created: defineLogEvent({
    type: "campaignInvitation.created",
    category: "change",
    subject: "campaignInvitation",
    // By tag the account; by email only that it was one, the address stays out.
    schema: z.object({ id, role: z.string(), via: z.enum(["TAG", "EMAIL"]), targetUserId: id.nullable() }),
  }),
  revoked: defineLogEvent({
    type: "campaignInvitation.revoked",
    category: "change",
    subject: "campaignInvitation",
    schema: z.object({ id, reason: z.enum(["revoked", "mailFailed", "joined", "campaignReadOnly"]).optional() }),
  }),
  accepted: defineLogEvent({
    type: "campaignInvitation.accepted",
    category: "change",
    subject: "campaignInvitation",
    schema: z.object({ id }),
  }),
  declined: defineLogEvent({
    type: "campaignInvitation.declined",
    category: "change",
    subject: "campaignInvitation",
    schema: z.object({ id }),
  }),
};

const contentShare = {
  created: defineLogEvent({ type: "contentShare.created", category: "change", subject: "contentShare", schema: z.object({ id }) }),
  updated: defineLogEvent({ type: "contentShare.updated", category: "change", subject: "contentShare", schema: z.object({ id }) }),
  revoked: defineLogEvent({ type: "contentShare.revoked", category: "change", subject: "contentShare", schema: z.object({ id }) }),
  expired: defineLogEvent({ type: "contentShare.expired", category: "change", subject: "contentShare", schema: z.object({ ids }) }),
};

/** Where the scenes of a storyline lie on its canvases: layout without history, the last write wins. */
const storyline = {
  positionsSaved: defineLogEvent({
    type: "storyline.positionsSaved",
    category: "change",
    subject: "storyline",
    schema: z.object({ id, view: z.enum(["BOARD", "FOCUS"]), count: z.number().int() }),
  }),
};

/**
 * The live state of a character at the table (hit points, conditions, resources, slots, rests):
 * changed often and without history, so each change is one line naming what was done, never values.
 */
const character = {
  stateChanged: defineLogEvent({
    type: "character.stateChanged",
    category: "change",
    subject: "character",
    schema: z.object({ id, action: z.string() }),
  }),
  groupRested: defineLogEvent({
    type: "character.groupRested",
    category: "change",
    subject: "character",
    schema: z.object({ kind: z.enum(["SHORT", "LONG"]), count: z.number().int() }),
  }),
};

/** A participant answered the invitation to a session; answers have no history, this line is their record. */
const session = {
  responded: defineLogEvent({
    type: "session.responded",
    category: "change",
    subject: "session",
    schema: z.object({ id, response: z.enum(["YES", "MAYBE", "NO"]) }),
  }),
  /**
   * A reminder to participants was recorded: `START` before the session to those who said yes,
   * `ANSWER` to those without an answer; `manual` when the game master asked for it.
   */
  reminded: defineLogEvent({
    type: "session.reminded",
    category: "change",
    subject: "session",
    schema: z.object({ id, reminder: z.enum(["START", "ANSWER"]), count: z.number().int(), manual: z.boolean() }),
  }),
};

/**
 * What happens at the game table (the scene played, its outcome, where characters are, pauses, who is
 * there) has no history of its own: each change is one line naming what was done, never content.
 */
const gameTable = {
  changed: defineLogEvent({
    type: "gameTable.changed",
    category: "change",
    subject: "session",
    schema: z.object({
      id: id.nullable(),
      action: z.enum(["PAUSE", "RESUME", "PRESENT", "SCENE", "FREE_PLAY", "SCENE_BACK", "OUTCOME", "STEP", "WHEREABOUTS", "BOARD"]),
    }),
  }),
};

/** Chronicle entries have no history: these lines are the record of written ones (recorded ones aren't logged). */
const chronicle = {
  entryCreated: defineLogEvent({
    type: "chronicle.entryCreated",
    category: "change",
    subject: "chronicleEntry",
    schema: z.object({ id, kind: z.string() }),
  }),
  entryChanged: defineLogEvent({
    type: "chronicle.entryChanged",
    category: "change",
    subject: "chronicleEntry",
    schema: z.object({ id, fields: z.array(z.string()) }),
  }),
  entryDeleted: defineLogEvent({
    type: "chronicle.entryDeleted",
    category: "change",
    subject: "chronicleEntry",
    schema: z.object({ id }),
  }),
};

const LETTER = z.object({ id, kind: z.string().optional() });

/** Letters (in-app messages) belong to their recipient; these lines are their whole record. */
const letter = {
  delivered: defineLogEvent({ type: "letter.delivered", category: "change", subject: "letter", schema: LETTER }),
  read: defineLogEvent({ type: "letter.read", category: "change", subject: "letter", schema: LETTER }),
  archived: defineLogEvent({ type: "letter.archived", category: "change", subject: "letter", schema: LETTER }),
  restored: defineLogEvent({ type: "letter.restored", category: "change", subject: "letter", schema: LETTER }),
  deleted: defineLogEvent({ type: "letter.deleted", category: "change", subject: "letter", schema: LETTER }),
};

const FILE = z.object({ id, mimeType: z.string().optional(), sizeBytes: z.number().int().optional() });

const media = {
  uploadStarted: defineLogEvent({ type: "media.uploadStarted", category: "change", subject: "upload", schema: FILE }),
  uploadCompleted: defineLogEvent({
    type: "media.uploadCompleted",
    category: "change",
    subject: "upload",
    schema: FILE.extend({ fileId: id }),
  }),
  uploadAborted: defineLogEvent({ type: "media.uploadAborted", category: "change", subject: "upload", schema: z.object({ id }) }),
  fileDeleted: defineLogEvent({ type: "media.fileDeleted", category: "change", subject: "file", schema: z.object({ id }) }),
  variantsCreated: defineLogEvent({
    type: "media.variantsCreated",
    category: "job",
    subject: "file",
    schema: z.object({ id, variants: ids }),
  }),
  variantsFailed: defineLogEvent({
    type: "media.variantsFailed",
    category: "job",
    subject: "file",
    level: "warn",
    schema: z.object({ id: id.nullable(), variants: ids, retried: z.boolean() }),
  }),
  /** The virus scan of a file: clean, or refused (object deleted). */
  scanned: defineLogEvent({
    type: "media.scanned",
    category: "job",
    subject: "file",
    schema: z.object({ id, verdict: z.enum(["CLEAN", "INFECTED"]), signature: z.string().optional() }),
  }),
  /** The scanner couldn't be reached; the file waits and is tried again. */
  scanDeferred: defineLogEvent({
    type: "media.scanDeferred",
    category: "job",
    subject: "file",
    level: "warn",
    schema: z.object({ id, attempts: z.number().int() }),
  }),
  /**
   * A file was released WITHOUT a complete virus scan although a scanner is configured: the
   * scanner stayed unreachable for an hour, or the file is larger than it reads. Level error and
   * kept like security events, so Grafana and Sentry can alert on it (a Sentry issue per reason
   * goes out as well, `UnscannedFileReleasedError`).
   */
  releasedUnscanned: defineLogEvent({
    type: "media.releasedUnscanned",
    category: "job",
    subject: "file",
    level: "error",
    security: true,
    schema: z.object({
      id,
      reason: z.enum(["SCANNER_UNAVAILABLE", "TOO_LARGE"]),
      sizeBytes: z.number().int(),
      attempts: z.number().int(),
    }),
  }),
  cleanupCompleted: defineLogEvent({
    type: "media.cleanupCompleted",
    category: "job",
    subject: "cleanup",
    schema: z.object({
      objectsOfDeletedFiles: z.number().int(),
      expiredUploads: z.number().int(),
      orphanedObjects: z.number().int(),
    }),
  }),
};

const ACCOUNT = z.object({ id, fields: z.array(z.string()).optional() });

/** The local account behind a Clerk identity: created, linked, retired, disabled. */
const account = {
  created: defineLogEvent({ type: "account.created", category: "auth", subject: "account", security: true, schema: ACCOUNT }),
  linked: defineLogEvent({ type: "account.linked", category: "auth", subject: "account", security: true, schema: ACCOUNT }),
  retired: defineLogEvent({ type: "account.retired", category: "auth", subject: "account", security: true, schema: ACCOUNT }),
  disabled: defineLogEvent({ type: "account.disabled", category: "auth", subject: "account", security: true, schema: ACCOUNT }),
  emailSynced: defineLogEvent({ type: "account.emailSynced", category: "auth", subject: "account", schema: ACCOUNT }),
  /** The first request of a new session (`session`: a hash of Clerk's session id). */
  signedIn: defineLogEvent({
    type: "account.signedIn",
    category: "auth",
    subject: "account",
    security: true,
    schema: z.object({ id, session: z.string() }),
  }),
  profileUpdated: defineLogEvent({ type: "account.profileUpdated", category: "change", subject: "account", schema: ACCOUNT }),
  settingsUpdated: defineLogEvent({ type: "account.settingsUpdated", category: "change", subject: "account", schema: ACCOUNT }),
  /** The account agreed to a version of the terms of use (kept as evidence of the agreement). */
  termsAccepted: defineLogEvent({
    type: "account.termsAccepted",
    category: "change",
    subject: "account",
    security: true,
    schema: z.object({ id, version: z.string() }),
  }),
  /** The account closed the test-phase note after its first sign-in. */
  betaNoticeSeen: defineLogEvent({ type: "account.betaNoticeSeen", category: "change", subject: "account", schema: ACCOUNT }),
  /** Deletion asked for (`by`: the account itself, the identity provider or an administrator); blocked from then on. */
  deletionRequested: defineLogEvent({
    type: "account.deletionRequested",
    category: "auth",
    subject: "account",
    security: true,
    schema: z.object({ id, by: z.enum(["self", "provider", "admin"]) }),
  }),
  /** The account's content and profile deleted (`campaigns`: own campaigns deleted with it). */
  erased: defineLogEvent({
    type: "account.erased",
    category: "change",
    subject: "account",
    security: true,
    schema: z.object({ id, campaigns: z.number().int() }),
  }),
  /** Address, own history and sign-ins removed after the retention period; the row stays anonymous. */
  anonymized: defineLogEvent({ type: "account.anonymized", category: "change", subject: "account", security: true, schema: ACCOUNT }),
};

/** The plan of an account set or ended (by the operators' script, later by the payment provider). */
const subscription = {
  changed: defineLogEvent({
    type: "subscription.changed",
    category: "change",
    subject: "subscription",
    security: true,
    schema: z.object({
      id,
      plan: z.string(),
      previous: z.string(),
      expiresAt: z.string().nullable(),
      source: z.string(),
    }),
  }),
};

/** The seasonal decoration of the whole site, set by an administrator. */
const seasonalTheme = {
  changed: defineLogEvent({
    type: "seasonalTheme.changed",
    category: "change",
    subject: "seasonalTheme",
    schema: z.object({
      theme: z.string(),
      mode: z.string(),
      startsAt: z.string().nullable(),
      endsAt: z.string().nullable(),
    }),
  }),
};

const ROUTE = { method: z.string(), route: z.string().nullable() };

const security = {
  /** 403, and 404 when the rights check hid the target (`hidden`): attempts on foreign content. */
  accessDenied: defineLogEvent({
    type: "security.accessDenied",
    category: "security",
    subject: "access",
    level: "warn",
    schema: z.object({
      ...ROUTE,
      permission: z.string().nullable(),
      status: z.number().int(),
      code: z.string(),
      hidden: z.boolean(),
      reason: z.string().optional(),
      ipHash: z.string().optional(),
    }),
  }),
  rateLimited: defineLogEvent({
    type: "security.rateLimited",
    category: "security",
    subject: "access",
    level: "warn",
    schema: z.object({ ...ROUTE, retryAfterSeconds: z.number().optional(), ipHash: z.string().optional() }),
  }),
  /** A session token the API didn't accept (not verifiable, no active account). */
  tokenRejected: defineLogEvent({
    type: "security.tokenRejected",
    category: "security",
    subject: "token",
    schema: z.object({ reason: z.enum(["not_verified", "no_active_account"]) }),
  }),
};

const REQUEST = z.object({ id, ...ROUTE, status: z.number().int(), durationMs: z.number(), code: z.string().optional() });

const request = {
  /** Took longer than `SLOW_REQUEST_MS`. */
  slow: defineLogEvent({ type: "request.slow", category: "request", subject: "request", level: "warn", schema: REQUEST }),
  /** Every answered request, only with `LOG_REQUESTS` (local troubleshooting). */
  completed: defineLogEvent({ type: "request.completed", category: "request", subject: "request", schema: REQUEST }),
};

const JOB = z.object({
  /** The handler's class name (the job name). */
  name: z.string(),
  event: z.string(),
  attempt: z.number().int(),
  of: z.number().int().optional(),
  durationMs: z.number().optional(),
});

const job = {
  started: defineLogEvent({ type: "job.started", category: "job", subject: "job", level: "debug", schema: JOB }),
  completed: defineLogEvent({ type: "job.completed", category: "job", subject: "job", level: "debug", schema: JOB }),
  /** An attempt failed; `error` when no try is left, else `warn`. */
  failed: defineLogEvent({ type: "job.failed", category: "job", subject: "job", level: "warn", schema: JOB }),
  /** A scheduled job had nothing to do because an integration is missing. */
  skipped: defineLogEvent({ type: "job.skipped", category: "job", subject: "job", schema: z.object({ name: z.string(), reason: z.string() }) }),
  /** A scheduled retention run deleted rows past their keeping time (`name`: the task). */
  retentionApplied: defineLogEvent({
    type: "job.retentionApplied",
    category: "job",
    subject: "job",
    schema: z.object({ name: z.string(), deleted: z.number().int() }),
  }),
  /** Finished rows of the event outbox were deleted. */
  outboxPruned: defineLogEvent({ type: "job.outboxPruned", category: "job", subject: "outbox", schema: z.object({ deleted: z.number().int() }) }),
};

const SOCKET = z.object({ id: z.string() });

const realtime = {
  socketConnected: defineLogEvent({
    type: "realtime.socketConnected",
    category: "realtime",
    subject: "socket",
    level: "debug",
    schema: SOCKET.extend({ recovered: z.boolean() }),
  }),
  socketDisconnected: defineLogEvent({
    type: "realtime.socketDisconnected",
    category: "realtime",
    subject: "socket",
    level: "debug",
    schema: SOCKET.extend({ reason: z.string() }),
  }),
  /** No valid session (`UNAUTHENTICATED`) or the gateway can't serve (`UNAVAILABLE`). */
  socketRefused: defineLogEvent({
    type: "realtime.socketRefused",
    category: "realtime",
    subject: "socket",
    security: true,
    schema: z.object({ code: z.enum(["UNAUTHENTICATED", "UNAVAILABLE"]) }),
  }),
  campaignJoined: defineLogEvent({
    type: "realtime.campaignJoined",
    category: "realtime",
    subject: "socket",
    level: "debug",
    schema: SOCKET.extend({ rooms: z.array(z.string()) }),
  }),
  /** No member, invalid, too many; a `notFound` is a try on a foreign campaign. */
  campaignRefused: defineLogEvent({
    type: "realtime.campaignRefused",
    category: "realtime",
    subject: "socket",
    security: true,
    schema: SOCKET.extend({ reason: z.string() }),
  }),
};

const MAIL = z.object({ purpose: z.string(), to: z.string(), messageId: z.string().optional() });

const message = {
  emailSent: defineLogEvent({ type: "email.sent", category: "message", subject: "email", schema: MAIL }),
  /** The request answers 503; `error` says why. */
  emailFailed: defineLogEvent({ type: "email.failed", category: "message", subject: "email", level: "error", schema: MAIL }),
  /** `MAIL_DRIVER=noop`: a mail that would have gone out. */
  emailSkipped: defineLogEvent({ type: "email.skipped", category: "message", subject: "email", level: "debug", schema: MAIL }),
  pushSent: defineLogEvent({ type: "push.sent", category: "message", subject: "push", schema: z.object({ userId: id }) }),
};

const system = {
  processStarted: defineLogEvent({
    type: "system.processStarted",
    category: "system",
    subject: "process",
    schema: z.object({ service: z.string(), release: z.string().optional(), port: z.number().int().optional() }),
  }),
  processStopped: defineLogEvent({
    type: "system.processStopped",
    category: "system",
    subject: "process",
    schema: z.object({ service: z.string(), reason: z.string() }),
  }),
  /** An integration lacks settings and is switched off (names only, never values). */
  integrationMissing: defineLogEvent({
    type: "system.integrationMissing",
    category: "system",
    subject: "integration",
    level: "warn",
    schema: z.object({ name: z.string(), missing: z.array(z.string()), effect: z.string() }),
  }),
  scriptStarted: defineLogEvent({ type: "system.scriptStarted", category: "system", subject: "script", schema: z.object({ name: z.string() }) }),
  scriptCompleted: defineLogEvent({
    type: "system.scriptCompleted",
    category: "system",
    subject: "script",
    schema: z.object({ name: z.string(), durationMs: z.number() }),
  }),
  migrationsApplied: defineLogEvent({ type: "system.migrationsApplied", category: "system", subject: "database", schema: z.object({}) }),
  /** The default rulesets created at start (codes that never existed). */
  defaultRulesetsCreated: defineLogEvent({ type: "system.defaultRulesetsCreated", category: "system", subject: "rulesets", schema: z.object({ ids }) }),
  /** The content reference index was rebuilt (its version was older than the code's). */
  contentReindexed: defineLogEvent({ type: "system.contentReindexed", category: "system", subject: "index", schema: z.object({}) }),
  /** A Redis connection went away (caches and shared rate limits pause) or came back. */
  redisUnreachable: defineLogEvent({
    type: "system.redisUnreachable",
    category: "system",
    subject: "redis",
    level: "warn",
    schema: z.object({ connection: z.string() }),
  }),
  redisReachable: defineLogEvent({ type: "system.redisReachable", category: "system", subject: "redis", schema: z.object({ connection: z.string() }) }),
};

const error = {
  /**
   * An unexpected error (5xx, a failing job or handler, a crash): what was being done and where
   * (`context`); the error itself with stack and cause is the line's `error`.
   */
  unexpected: defineLogEvent({
    type: "error.unexpected",
    category: "error",
    subject: "context",
    level: "error",
    schema: z.object({ message: z.string() }).catchall(z.union([z.string(), z.number(), z.boolean(), z.null()])),
  }),
};

export const LOG_EVENTS = {
  account,
  campaign,
  campaignExport,
  campaignImport,
  character,
  chronicle,
  gameTable,
  campaignInvitation,
  contentShare,
  contentUpdate,
  error,
  feedback,
  job,
  letter,
  marketplace,
  media,
  message,
  officialRelease,
  realtime,
  request,
  seasonalTheme,
  security,
  session,
  storyline,
  subscription,
  system,
};
