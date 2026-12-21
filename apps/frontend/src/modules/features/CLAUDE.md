# features (frontend module)

Features (`FEATURE`) have no page. The module holds what content granting features shares, the feature's view and its editor, which opens over that view.

## Shared parts

- `FeatureGrantRow` and `grants.ts` (`blankGrant`, `grantedFeatureQuery`): the row every rule editor uses to grant a feature.
- `FeatureContent`: the view of `FEATURE` references.
- `CreateFeatureDialog`: the short editor (name, type, summary, text), offered as "Neues Merkmal anlegen" below the feature search of `FeatureGrantRow` with `features.create` (via `ContentReferenceInput`'s `createLabel`/`create`); the new feature is chosen at once.
- `@/core/ui/formRows` (`numberOf`, `freeKey`): the row helpers of the flat editor forms.

## Editor

- "Bearbeiten" in `FeatureContent` (own features of the campaign, GM/editors, writable campaign) opens the feature editor: `openFeatureEditor`, `FeatureEditorHost` as shell `surface` part.
- It is an `EditorDrawer` with `closeWith` and `layer="top"`, so it lies over dialogs, peeks and pinned windows and closing leads back; a page change closes it.
- Sections:
  - Grunddaten: kind, stacking, status, release;
  - Parameter: typed key `param.<key>`, value type, default, required;
  - Wahlen: own options with linked content or kinds of the compendium;
  - Ressourcen: `resource.<key>.max`, maximum, recovery;
  - Tabellen: `scale.<key>`, values from a level on;
  - Aktivierung: use, trigger, duration, concentration, costs;
  - Wirkungen: templates per kind; effects with a condition kept as stored, only removable;
  - Verbessert (`supersedes`);
  - Beschreibung with own sections;
  - Verknüpfungen.
- `featureParts.ts` + `featureEditing.ts`: one flat form, the rule parts sent together, checks mirror the DTO and `validateFeatureDefinition`.
- Amounts are formulas typed as text (`formula.ts`): numbers, variables, `+ - * /`, `min`/`max`/`floor`/`ceil`, printed back the same; unknown variables refused at the field; renaming a key carries formulas along.
- Grants of `CONTENT_GRANTS` (a spell, proficiency with an item) are picked by search (`ContentReferenceInput`) instead of typed; options of choices are offered as variables `choice.<key>.<code>` by their label.
