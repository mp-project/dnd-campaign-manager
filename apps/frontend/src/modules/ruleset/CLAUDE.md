# ruleset (frontend module)

Rules lookup; frontend only (static texts, no API of its own).

## Pages

- GM/editors `/k/<campaign>/regelwerk` (section "play"), players `…/spiel/regelwerk`; the old `…/spiel/tischregeln` redirects to its chapter.
- Chapters (`rulebook.ts`: `SECTION_IDS`, `CHAPTERS` with URL slugs; `?kapitel=<slug>&abschnitt=<id>` scrolls to `regel-<id>`): Spielgrundlagen, Attribute & Fertigkeiten, Kampf, Zauberwirken, Rasten, Zustände (every `CONDITIONS` code), Tischregeln (the campaign's `TableRulesDisplay`, edit link for `campaignSettings.update`).

## Texts

- Texts are this module's messages: `ruleset.sections.<id>.title|text`, `ruleset.conditions.<CODE>`.
- `RuleText`: paragraphs split by blank lines, lines starting "- " a list.
- The 2024 wording is the base, 2014 differences under `ruleset.editions.2014.*` (`useRulebook` through `useEditionI18n` with the campaign's edition).

## Search and conditions

- A search over every section and condition marks hits (`MarkedText`, `highlightParts` ignoring case and accents).
- `ConditionInfo` makes a condition's name explain itself in a dialog with the way to its section (character live state: conditions and exhaustion).
- Every section and condition is a page entry of the search palette.
