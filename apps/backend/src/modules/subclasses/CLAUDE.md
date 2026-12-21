# subclasses (backend module)

`SUBCLASS` (`kind: "RULE"`), own module on `ClassesModuleDependencies`. Follows the rule module pattern in `apps/backend/CLAUDE.md` (Module patterns); the UI lives in the frontend module `classes`.

- A subclass names its class (`classId`, set once); custom ones may belong to global classes.
- Selection level and maximum level come from the class.
- `validateSubclassAgainstClass`; verification locks the class (`ClassesService.lockForDependent`: asset, then row, shared).
- The class reference is `dependent`:
  - a class change breaking a subclass is a 409 naming it;
  - active subclasses block archiving the class.
- Codes are unique per class.
- `POST /campaigns/:campaignId/subclasses/:subclassId/purge` deletes a custom subclass for good, active or archived, only while nothing uses or links it (kernel delete guards, like species variants).
- `GET …/catalog/subclasses?assetId=` finds one by its asset (peeks, search hits).
- Registers a class fork step (copies of a class's subclasses, see `../classes/CLAUDE.md`) and its spell list source (`registerSpellListSource`).
- Actor modules use `SubclassesModuleDependencies.service`: `validateSelection`, `requireSelectableSubclass`, `listReadableForClass`, `definitionFor`, and `selectionPartOf` (gives `spellGrants`).
- Read models `domain/SubclassViews.ts` (module-internal until actor modules need them).
- Realtime: `PublishSubclassChangesHandler` (resource `classes`).
