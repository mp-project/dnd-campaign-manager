# feats (frontend module)

Feats (`FEAT`) of the compendium. Follows the list page, view, editor and rule content patterns in `apps/frontend/CLAUDE.md` (Content module patterns).

## Pages and list

- GM/editors `/k/<campaign>/kompendium/talente`, players `…/spiel/kompendium/talente`.
- Menu as for spells; the copy goes through `POST …/catalog/feats/:id/fork` (next free code, pictures kept).
- `ListToolbar` filters: category (the ruleset's, `GET …/catalog/feats/categories`; several values via `enumListQueryDto`), repeatable, source.
- Columns: name (cover or feats icon), category, prerequisites (minimum level, "further conditions"), repeatability, source.

## View

- `FeatDialog` (`…/:feat`): cover, category, badges, summary, prerequisites as one sentence, choices, granted features, description.
- Prerequisite texts in `format.ts` (`useFeatFormat`): referenced classes/species/feats by current name, hidden ones named as such.

## Editor

- Own feats: `…/neu`, `…/:feat/bearbeiten`.
- Sections:
  - Grunddaten: category of the ruleset, minimum level, repeatability with maximum or the choice that must differ;
  - Bild;
  - Voraussetzungen (`PrerequisiteGroup`, `featPrerequisites.ts`): a tree of conditions with groups "all"/"one of" up to three levels and "not" per row; a single condition is sent without group;
  - Wahlen: fixed options, abilities/damage types offered, or "from the compendium" as `optionFilter` for linkable types; `dependsOnChoiceKey`, then per option the answers it is offered for (`forAnswers`);
  - Merkmale: `FeatureGrantRow` with bindings fixed, from the character or from a choice of the feat;
  - Beschreibung, Verknüpfungen.
- `featEditing.ts`: one flat form; a change to one definition part sends all four (prerequisites, repeatability, choices, grants); checks mirror `validateFeatDefinition` at the field.

## Realtime

- Changes send realtime `feats` to the members (`PublishFeatChangesHandler`, no ids); every feats query sits below `campaignKey(…, "feats")`.
