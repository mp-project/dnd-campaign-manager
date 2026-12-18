# feats (backend module)

`FEAT` (`kind: "RULE"`). Follows the rule module pattern in `apps/backend/CLAUDE.md` (Module patterns).

- `category` enum `ORIGIN`/`GENERAL`/`FIGHTING_STYLE`/`EPIC_BOON`; non-`GENERAL` only from 2024 (`featCategoriesFor`). The ruleset's categories: `GET …/catalog/feats/categories`.
- Prerequisite tree (indexed as `PREREQUISITE`), cycles refused.
- `POST eligibility-check` is three-valued (`UNKNOWN` + `unknownFacts`).
- Player views null hidden references.
- Feats report `FEAT_CATEGORY_<x>` as properties other content's references may forbid.
- For other modules: `FeatsModuleDependencies` (`service`, `selection`).
- Realtime: `PublishFeatChangesHandler` (resource `feats`).
