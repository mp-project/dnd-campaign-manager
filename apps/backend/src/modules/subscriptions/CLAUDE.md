# subscriptions (backend module)

The one plan source behind entitlements (`registerPlanSource`, see `apps/backend/CLAUDE.md`, Module system). Table `subscriptions`: one row per account with another plan than Free, untracked.

- Set only by the admin website through the kernel (`setPlan`), later by payment webhooks.
- Cached 30 s per account (tag, dropped on change).
- A change sends realtime `account` and publishes `subscriptions.plan.changed` (in-process, live updates only).
- A plan running out by its date is announced the same way once by the worker's scheduled task `subscriptions.expiry` (every 5 min; `expiry_announced_at` claimed atomically, cleared when the plan is set again; logs `subscription.changed` with `source` `EXPIRED`), so read-only campaigns close their invitations as after a downgrade.
- `GET /me/subscription` (own only, `no-store`): plan, values, usage (per account, per own campaign incl. archived) and every plan to compare, all from the catalog.
- Nobody else learns an account's plan.
