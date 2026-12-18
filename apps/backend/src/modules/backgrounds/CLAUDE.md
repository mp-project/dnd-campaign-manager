# backgrounds (backend module)

`BACKGROUND` (`kind: "RULE"`). Follows the rule module pattern in `apps/backend/CLAUDE.md` (Module patterns).

- `validateBackgroundDefinition`: grant keys unique across proficiency, feat, feature grants.
- `validateBackgroundEdition`: `CHOOSE_2024` only and required from 2024, customization only before, origin feats only from 2024.
- `forbids` via `collectRuleReferences`: tools are `TOOL` items, feat categories, no class-level/ability-raising features from 2024, item filters; feats/items report `FEAT_CATEGORY_*`, `ITEM_CATEGORY_*`, `TOOL_CATEGORY_*`.
- Player view:
  - `gmOnly` sections never reach players;
  - a proficiency grant whose options are all hidden is dropped;
  - an equipment option with a hidden entry is dropped.
- List filter ability takes several values (`enumListQueryDto`: backgrounds naming any of them); list entries carry `skills` (the fixed skill grants); `POST …/catalog/backgrounds/:id/fork`.
- Assignment (`character_background_assignments`) comes with actor modules via `BackgroundsModuleDependencies` (`service.requireSelectableBackground`, `selection.resolveBackground`); characters check starting equipment by the background's `equipmentChoice`.
- Realtime: `PublishBackgroundChangesHandler` (resource `backgrounds`).
