import { defineActionEvent } from "#core/log/events/index";

/**
 * Log events of the actions only tests run, on entities of their own (`probe`, `child`, `readonly`
 * in the history tests). The app's actions are defined in the catalog (`#core/log/catalog`); an
 * action without a log event throws in tests.
 */
const TEST_ACTIONS: Readonly<Record<string, readonly string[]>> = {
  probe: ["create", "update", "rename", "delete", "damage", "notify", "check", "named", "badname", "broken", "rollback"],
  child: ["create", "update", "delete"],
  readonly: ["create", "update"],
  sample: ["update"],
};

for (const [subject, verbs] of Object.entries(TEST_ACTIONS)) {
  for (const verb of verbs) {
    defineActionEvent({ type: `${subject}.${verb}Done`, action: `${subject}.${verb}`, subject });
  }
}

defineActionEvent({ type: "test.assetWritten", action: "test.asset", subject: "asset" });
defineActionEvent({ type: "test.retired", action: "test.retire", subject: "feature" });
