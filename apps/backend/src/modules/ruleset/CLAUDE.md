# ruleset (backend module)

Rulesets with their level and spell slot progressions (progression tables untracked).

- Default rulesets (D&D 5E 2014 and 2024 with level and spell slot progressions, `src/modules/ruleset/defaults`) are created at app start (`DEFAULT_RULESETS_ON_START`, off in tests) once per `DEFAULT_RULESETS_VERSION` (stored in `system_runtime_state`), only for codes that never existed (a deleted default doesn't return). **Raise the version when a default ruleset is added.**
- Rulesets are written only through the official module (`RulesetModuleDependencies.writes`, administrators); others read `GET /ruleset`.
- A ruleset that campaigns (archived ones too) or global content name can't be deleted (409 `rulesetInUse` with `campaigns`/`content` counts); modules register what they count with `RulesetService.registerUsage`.
- Edition years: `RulesetEditionPort` (`#core/ruleset/rulesetEditions`, implemented by `RulesetService`).
