# campaign-state (frontend module)

Story flags ("Story-Merker") of a campaign, GM/editors only. One page with a dialog, no content type; other modules (storylines) read the flags from here.

## Page

- `/k/<campaign>/abenteuer/merker` (after "Encounter" in "Abenteuer").
- A table of the flags: name with description, set or not as a switch saving at once with "Rückgängig", since when, last change.
- Search, filter set/unset, sort name/last change.

## Dialog and deleting

- "Merker anlegen" and the menu's "Bearbeiten" open `FlagDialog` (`useVersionedForm`): name and description.
- The name is unique regardless of case: checked at the field before sending and as 409 `nameTaken`.
- `suggestedName` + `created` let other dialogs create a missing flag in place (storylines' condition editor and effects).
- Deleting asks and, refused with 409 `flagInUse`, names the storylines using it as links (`flagEditing.ts`).

## Data

- `campaignFlagsQuery` gives the campaign's flags to other modules; realtime `campaign-state` reloads them.
