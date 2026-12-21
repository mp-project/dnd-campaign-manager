# feats (backend module)

`FEAT` (`kind: "RULE"`). Follows the rule module pattern in `apps/backend/CLAUDE.md` (Module patterns).

- `category` enum `ORIGIN`/`GENERAL`/`FIGHTING_STYLE`/`EPIC_BOON`; non-`GENERAL` only from 2024 (`featCategoriesFor`). The ruleset's categories: `GET …/catalog/feats/categories`.
- Prerequisite tree (indexed as `PREREQUISITE`), cycles refused.
- `POST eligibility-check` is three-valued (`UNKNOWN` + `unknownFacts`).
- Player views null hidden references.
- Feats report `FEAT_CATEGORY_<x>` as properties other content's references may forbid.
- For other modules: `FeatsModuleDependencies` (`service`, `selection`).
- Realtime: `PublishFeatChangesHandler` (resource `feats`).
- An option of a choice with `dependsOnChoiceKey` may name the answers it is offered for (`forAnswers`, none: always), e.g. the spells of the chosen list (`offeredOptions`).
- What a choice gives by itself, without a granted feature (`featAnswersOf`, read by the character sheet): `ABILITY_SCORE` with `abilityIncrease` (`total` spread evenly over the chosen abilities, none above `maximumScore`; null only names the ability), proficiencies, saving throws, languages, spells. Option codes know no hyphens (`animal_handling` is the skill `animal-handling`); a skill among tool options is a skill.
