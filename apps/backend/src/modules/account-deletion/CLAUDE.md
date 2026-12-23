# account-deletion (backend module)

Deleting accounts. No tables of its own: the marks are columns of `users` (`deletion_requested_at`, `retain_until`, `retain_reason`, `anonymized_at`), written through `AuthModuleDependencies.accounts`.

## Asking

- `POST /me/deletion` (`accountDeletion.requestOwn`, body `confirmName` = current display name, else 400 `details.reason` `confirmName`): blocked at once (`DISABLED`, cache dropped, connections ended), 204.
- Clerk's `user.deleted` (dashboard, or the run's own deletion) counts the same (`AccountService.markDeleted`); the admin website calls `accounts.requestDeletion(id, "admin")` through the kernel.
- While asked and not yet erased, the address gets no account (neither linked nor new).

## `accounts.deletion` (scheduled, hourly, worker)

1. **Erasure** of accounts asked for and not held (`retain_until` past or null), 20 per run:
   - the Clerk user first (a failure leaves everything for the next run);
   - every `CAMPAIGN` and the `LIBRARY` the account owns, through `CampaignsModuleDependencies.discard` with `reason: "accountDeleted"` (letters say the game master's account was deleted, no name);
   - one transaction: `AccountErasure.run` (every module's step, see below), then the profile (`Gelöschtes Konto`, tag `deleted#…`, no Clerk id, `deletedAt`, which frees the address);
   - after commit: the steps' storage work, Pusher devices, the presence mark. Logs `account.erased`.
2. **Anonymizing** 90 days after the erasure (and after `retain_until`): address `<id>@deleted.invalid`, the `user` history, sign-ins. Logs `account.anonymized`.

## Steps (`#core/account/accountErasure`, code in each module's `erase/` folder)

- Every module with rows naming an account outside the account's own campaigns registers `container.accountErasure.register({ module, erase(tx, accountId) })` (reverse registration order, like `CampaignPurge`).
- Content of the account in other campaigns (characters by `player_id`, notes by author) is deleted with `accountErasure.removeAssets(tx, assetIds)`; modules with rows hanging off assets register `registerAssetRemoval` (items: carried instances; media: assignments; tags; asset-links; assets last, with the history by root).
- What stays: the anonymous `users` row, marketplace reports the account made (`reporter_id` null, kept for their own retention), revoked memberships, `created_by`/`updated_by`/history `actor_id` in other campaigns, files other content still shows.
- `tests/integration/account-deletion.http.test.ts` scans every uuid column for the account's id; **a new table naming accounts needs its step** or that test fails.
