# subscriptions (frontend module)

Plan UI.

- Tab `/konto/abo` of the account page (route in `users`): plan, `UsageMeter`s, plans compared.
- Over the campaign limit: the choice of writable campaigns (`WritableCampaignsCard`).
- Labels per entitlement key in `entitlements.ts` (typed by the API's keys, so a new catalog entry needs a name).
- Never hard-code plan values in the frontend.
