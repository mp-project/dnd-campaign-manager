# auth (backend module)

Clerk sign-in and the mapping of identities to `users`. The `authenticate` hook, the account cache, route access declarations and permissions are described in `apps/backend/CLAUDE.md` (Auth, permissions, campaign context). Decisions: `copilot-docs/auth-clerk-entscheidungen-und-umbau.md`.

## Account creation on the first request

- The first request of a new identity creates the account (`identityPort.loadUser`, outside the request transaction, `on conflict do nothing`): name from Clerk or address; `locale`/`timezone` from Clerk or sign-up `unsafeMetadata`, invalid values dropped.
- A local account with the same verified address and no Clerk id is linked instead. A Clerk-deleted one stays DISABLED until an admin activates it, also when its address was never confirmed.
- Unverified addresses or accounts linked to another Clerk user are refused.
- An active pre-Clerk account with an unconfirmed address is retired (soft-deleted).
- An identity without account isn't asked about at Clerk again for 5 min (in-process).
- `BOOTSTRAP_MAINTAINER_EMAIL` makes that verified address the first `SYSTEM_MAINTAINER` while none exists; the bootstrap address counts only active maintainers.

## Clerk webhook

- `POST /webhooks/clerk` (public, Standard Webhooks signature, raw body; 503 without secret, 400 bad signature):
  - `user.created/updated` reload the current state from Clerk (create the account or copy a new verified address; the display name stays the app's);
  - `user.deleted` → `DISABLED` + unlink;
  - `session.created` → `last_login_at`.
- Idempotent and order-safe; no history, logs `account.*` events.

## Accounts

- Accounts are managed in the admin website (`docs/admin-website.md`: role, status, name, Clerk ban, plan, the user history, the account's activity). This app has no route for it and shows the users history to nobody (`trackedUser` `hiddenFrom`).
- Noting a sign-in (`lastLoginAt`) doesn't raise `users.version`, so an admin's change locked on it isn't refused for that; profile changes still raise it.
- `PATCH /me` takes no `email` (addresses change at Clerk).
- Invitations match emails only when verified.
- People are found through `GET /search` (never by address).
