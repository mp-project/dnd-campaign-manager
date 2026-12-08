import { eq, or } from "drizzle-orm";

import type { PublicService } from "#core/app/publicService";
import { PLANS, type Plan } from "#core/entitlements/index";
import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { getEnv } from "#core/env";
import { runScript } from "#core/log/processErrors";
import { createScriptLogger } from "#core/log/scriptLogger";
import { buildApp } from "#src/app";
import { users } from "#core/db/schema";
import { defaultAppModules } from "#src/modules/index";
import {
  SUBSCRIPTIONS_MODULE_DEPENDENCIES,
  type SubscriptionsModuleDependencies,
} from "#src/modules/subscriptions/index";
import type { SubscriptionsService } from "#src/modules/subscriptions/service/SubscriptionsService";

const logger = createScriptLogger();

const USAGE = "npm run subscription:set -- <user id or user tag> <FREE|PLUS|PRO> [--until YYYY-MM-DD]";

/**
 * Gives an account a plan, until payments do (`FREE` ends it). Builds the app's wiring, so the
 * cached plan is dropped and the account's open pages reload, with Redis in every process.
 */
async function runSetSubscription(): Promise<void> {
  const [who, planArgument, ...rest] = process.argv.slice(2);
  const plan = planArgument?.toUpperCase() as Plan | undefined;

  if (!who || !plan || !PLANS.includes(plan)) {
    throw new Error(`Usage: ${USAGE}`);
  }

  const untilIndex = rest.indexOf("--until");
  const until = untilIndex >= 0 ? rest[untilIndex + 1] : undefined;
  const expiresAt = until ? new Date(`${until}T23:59:59.999Z`) : null;

  if (expiresAt && Number.isNaN(expiresAt.getTime())) {
    throw new Error(`Not a date: ${until}. Usage: ${USAGE}`);
  }

  const env = getEnv();
  const pool = createPgPool(env.DATABASE_URL);
  let service: PublicService<SubscriptionsService> | undefined;
  const app = buildApp({
    env: { ...env, CONTENT_REINDEX_ON_START: false, DEFAULT_RULESETS_ON_START: false },
    logger,
    modules: [
      ...defaultAppModules,
      {
        name: "subscription-script",
        dependencies: ["subscriptions"],
        register: (_app, container) => {
          service = container.dependencies.require<SubscriptionsModuleDependencies>(
            SUBSCRIPTIONS_MODULE_DEPENDENCIES,
          ).service;
        },
      },
    ],
  });

  try {
    await app.ready();

    const subscriptions = service as PublicService<SubscriptionsService>;
    const isId = /^[0-9a-f-]{36}$/i.test(who);
    const [account] = await createDrizzleDb(pool)
      .select({ id: users.id })
      .from(users)
      .where(isId ? or(eq(users.id, who), eq(users.userTag, who)) : eq(users.userTag, who))
      .limit(1);

    if (!account) {
      throw new Error(`No account with id or tag '${who}'`);
    }

    await subscriptions.setPlan({ userId: account.id, plan, expiresAt });
    logger.info({ userId: account.id, plan, expiresAt: expiresAt?.toISOString() ?? null }, "Plan set");
  } finally {
    await app.close();
    await pool.end();
  }
}

void runScript(logger, "subscription-set", runSetSubscription);
