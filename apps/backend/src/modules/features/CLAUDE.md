# features (backend module)

`FEATURE` (`kind: "RULE"`): the declarative rule graph other rule content grants. Follows the rule module pattern in `apps/backend/CLAUDE.md` (Module patterns).

- Graph parts: parameters, choices, resources, scaling, activations, effects, supersedes.
- `GRANT` effects of type `SPELL`/`ITEM_PROFICIENCY` (`grantedContentOf`) carry an asset id in `value`: reference kind `GRANT`, wrong type 409, remapped on import; a player's view drops those granting content hidden from them.
- `contentGivenBy(instances)` (`domain/FeatureAnswers.ts`) says what resolved features give a character: skills, languages, spells and items, from `PROFICIENCY`/`LANGUAGE` answers, linked options and those grants.
- `validateFeatureDefinition` checks:
  - unique keys and cross-part references;
  - whitelisted variables like `level.class`, `param.<key>`, `scale.<key>`, `resource.<key>.max`, `choice.<key>.<code>` (1 when that option is chosen, else 0);
  - expression limits.
- Resolve results are cached in-process by feature and asset version (handler `features/events/InvalidateFeatureResolutionsHandler`).
- For other modules:
  - `FeaturesService.evaluateEffects` combines features for source modules;
  - `inspectFeatures`, `listParameters` serve other modules.
- Expression/payload contracts live in `#core/rules`.
- Realtime: `PublishFeatureChangesHandler` (resource `features`, also reloads characters).
