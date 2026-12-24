# subscriptions (frontend module)

Plan UI.

- Tab `/konto/abo` of the account page (route in `users`): plan, `UsageMeter`s, plans compared.
- Over the campaign limit: the choice of writable campaigns (`WritableCampaignsCard`).
- Labels per entitlement key in `entitlements.ts` (typed by the API's keys, so a new catalog entry needs a name).
- In the test phase (`inTestPhase`, `@/core/appVersion`: while a stage is shown) the team gives out plans through the admin website: a note says so, „Abo ändern“ stays off and the comparison is greyed out.
- Never hard-code plan values in the frontend.
