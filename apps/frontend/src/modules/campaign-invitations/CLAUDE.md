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
