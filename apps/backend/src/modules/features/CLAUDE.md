# features (backend module)

`FEATURE` (`kind: "RULE"`): the declarative rule graph other rule content grants. Follows the rule module pattern in `apps/backend/CLAUDE.md` (Module patterns).

- Graph parts: parameters, choices, resources, scaling, activations, effects, supersedes.
- `validateFeatureDefinition` checks:
  - unique keys and cross-part references;
  - whitelisted variables like `level.class`, `param.<key>`, `scale.<key>`, `resource.<key>.max`;
  - expression limits.
- Resolve results are cached in-process by feature and asset version (handler `features/events/InvalidateFeatureResolutionsHandler`).
- For other modules:
  - `FeaturesService.evaluateEffects` combines features for source modules;
  - `inspectFeatures`, `listParameters` serve other modules.
- Expression/payload contracts live in `#core/rules`.
- Realtime: `PublishFeatureChangesHandler` (resource `features`, also reloads characters).
