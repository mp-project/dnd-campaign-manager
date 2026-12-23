# campaign-invitations (frontend module)

The sharing pages of a campaign. This file also covers the members page of `campaign-memberships`.

## Pages

- `/k/<campaign>/freigaben`: the members (`campaign-memberships`).
  - A 412 on a role change reloads the list; changing one's own role reloads the campaign.
- `…/freigaben/einladungen`: invitations, GM only; invite drawer `…/neu`, also `…/einladen` over the overview.
  - A read-only campaign shows `CampaignReadOnlyNote` there instead of "Spieler einladen" and the form.
- `PendingInvitations` lists the pending ones below the members on the campaign overview and the characters page (game master only, nothing while none is pending).
- The characters page opens the same invite drawer below its list (`…/charaktere/einladen`, see `characters`).

## Accepting (`/invitations/accept`, bare)

- Moves the token from the hash into session storage.
- Shows the invitation (public preview) with accept/decline, or sign-in and registration side by side with `redirect`.
- Forgets the token only once it is used up: it is kept after a 404, and another account is offered.
- A damaged/empty token also discards a stored one.

## Errors

- Failures are explained by `campaign-invitations/errors.ts` from status + `details.reason` only.

## Letter

- Letter `CAMPAIGN_INVITATION`: `InvitationLetter` (description, game master, ruleset, role with its rights, deadline, prepared character, from `GET /me/invitations`), `InvitationLetterPicture` (campaign picture), `InvitationLetterAnswer` (accept/decline in the inbox's row).

## View as player (`campaign-memberships`)

- Game master and editors look at the campaign through a player's eyes (backend `x-view-as`, `apps/backend/CLAUDE.md` Auth): `@/core/campaign/viewAs` keeps the choice per tab (`sessionStorage`, one campaign), the API client sends the header on that campaign's requests (`campaignHeaders`), the guard takes `?ansicht=<userId|alle>` from a link and drops it from the address.
- Started from the members page ("Als Spieler ansehen") and the game table's menu, each in a new tab (`useViewAsActions`); `ViewAsChip` in the header switches player, every player, or back to the own view. Writing is refused by the server; the board's quick note is hidden.
