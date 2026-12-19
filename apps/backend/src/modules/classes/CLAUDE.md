# classes (backend module)

`CLASS` (`kind: "RULE"`). Follows the rule module pattern in `apps/backend/CLAUDE.md` (Module patterns).

## Definition rules

- `validateClassDefinition`: exactly one subclass choice at `subclassSelectionLevel`, levels 1..`maximumLevel`.
- Bindings from a class choice (`CLASS_CHOICE`), checked by `choiceBindingProblems`:
  - a binding fills one value only (at most one selection);
  - an `ASSET_REF` only from options that all link content (or the compendium);
  - a `TEXT` only from plain options;
  - an option linking content hands the feature that content, not its code.
- References are checked with `AssetsService.collectReferenceIssues` (expected types per field), bindings against `FeaturesService.listParameters`.
- A choice with `countTrackKey` (an `INTEGER` track of the same definition) takes its number of selections from that track at the class level (`choicesDueAt`; no value yet: not due), e.g. invocations.
- A `SUBCLASS` choice lists no options.
- Proficiency bonus comes from the ruleset.

## Catalog and views

- Archived classes stay in the catalog only while used (`selectable: false`; `requireSelectableClass` 409).
- Player view: a hidden grant also hides the choices it asks for.
- Read models `domain/ClassViews.ts` (module-internal; re-exported from `index.ts` once actor modules need them).
- Catalog filters `hitDie`, `spellcastingType`, `primaryAbility` take several values, `assetId` finds a search hit.
- List entries carry `savingThrows` (fixed ones of a starting class).

## Fork

- `POST …/catalog/classes/:id/fork` copies a class (next free code, unreleased, pictures kept) and runs the registered fork steps (`ClassesService.registerForkStep`).
- The subclasses module registers one: it copies every non-archived subclass the campaign may use (unreleased, drafts stay drafts) with its pictures, so the dependency keeps pointing from subclasses to classes.

## For other modules

- `ClassesService.castingSpellListIdsQuery`: the spell list a class casts from (visibility of released sources, see content kernel).
- `ClassesService.lockForDependent` (asset, then row, shared): used by subclasses' verification.
- `ClassSelectionService`: selection for characters.
- Realtime: `PublishClassChangesHandler` (resource `classes`, shared with subclasses).
