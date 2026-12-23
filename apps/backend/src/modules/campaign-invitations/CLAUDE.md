# campaign-invitations (backend module)

Invitations to a campaign by user tag or email. Untracked (no history); the resulting membership is tracked (see `../campaign-memberships/CLAUDE.md`: the owner is a member with role `EDITOR`, marked `isOwner`, can't be demoted/removed; member lists name `userId`).

## Creating

- Always mailed with a one-time token link (`/invitations/accept#token=`); only the owner creates, lists, revokes.
- Self-invites 400 `self`. Members: by tag 409, by email created silently.
- Reads leave expired invitations out by `expiresAt` and write nothing; the stored status turns `EXPIRED` only when creating (before the duplicate check) or answering.

## Privacy

- A tag invitation names the account (`targetUserId`) and shows only the tag.
- An email invitation behaves identically whether the address has an account (mail language from the active verified account, else the inviter's) and shows only the address.
- Duplicates are checked per way (`findPendingByCampaignTarget`, two partial unique indexes), so a refused duplicate never links address to account.

## Answering

- `CampaignInvitationsService.isAddressedTo` is the one rule for `GET /me/invitations` (SQL `listPendingForUser`), accepting by token or id (`acceptInvitation`, needs a verified address, else 403 `unverified`) and declining (→ `REVOKED`, `updatedBy` the invitee).
- `GET /me/invitations` tells the invited account what it needs to decide: description (rendered), ruleset, a signed link to the campaign's picture, the prepared character's name. Only there, never in the public preview.
- Foreign invitations 404 first; closed own ones 409 with `details.reason` `expired`/`changed` (`closedReason`).
- Accepting as a member returns the membership with `alreadyMember: true`. Joining revokes the account's other pending invitations to that campaign.
- `POST /invitations/preview` (public, token in the body, `SENSITIVE_ROUTE_RATE_LIMIT`) shows what the email's link leads to before signing in:
  - open → campaign name, inviter's display name, role, `expiresAt`;
  - closed → only `reason` (`expired`/`changed`); unknown token 404;
  - never the address or an account.
- `POST /invitations/decline` (token) declines for the signed-in addressed account (same rule as by id, `declineInvitation`); without an account an invitation is simply left.

## Read-only campaigns

- A read-only campaign (archived or over the plan) closes its invitations: reads count them as closed (409 / preview `reason` `campaignReadOnly`, left out of `GET /me/invitations` and letters).
- Archiving (durable `CloseInvitationsOfArchivedCampaignHandler` on `history.campaign.changed`) or a plan transition (`campaigns.writableCampaigns.changed`, in-process, `CloseInvitationsOfReadOnlyCampaignsHandler`) revokes them for good and withdraws their letters (`NotificationsService.withdrawLetters`).

## Retention

- `campaignInvitations.retention` (daily, worker) deletes invitations 30 days after they closed: accepted (`acceptedAt`), declined or revoked (`revokedAt`), expired (`expiresAt`, also still `PENDING`), deleted (`deletedAt`). Their letters stay and show the invitation as no longer open; the membership from accepting is its own row. Logs `job.retentionApplied`.

## Prepared character

- An invitation may offer a prepared character (`characterId`, no foreign key; one open invitation per character, partial unique index).
- The characters module registers an `InvitationCharacterSlot` (`registerCharacterSlot`):
  - `assertFree`: 404 `characterNotFound`/409 `characterTaken`, another open offer 409 `characterInvited`;
  - `assign` in the accept action sets the character's `playerId` only while it is still free;
  - `namesOf`.
- Lists and the preview name it (`characterName`); accepting answers `characterId` when it was handed over.
