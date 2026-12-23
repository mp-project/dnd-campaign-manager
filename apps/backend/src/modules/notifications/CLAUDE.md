# notifications (backend module)

"Letters": in-app messages to one account (table `notifications`, no history).

- A letter has a `kind` (`CAMPAIGN_INVITATION`, `CAMPAIGN_DELETED`, `SESSION_INVITATION`, `SESSION_RESCHEDULED`, `SESSION_CANCELLED`, `MARKETPLACE_*`, `CONTENT_UPDATE`, `ADMIN_MESSAGE`), its text as `messageKey` + `params`, and a `subjectId` looked up live; one per account and `sourceEventId`.
- Modules decide recipients in a **durable** event handler and call `NotificationsModuleDependencies.service.deliver`.
  - When the subject vanishes with the action: `writeLetters(tx, …)` in the action and `announce` from the handler.
  - Delivering also sends realtime `notifications` and best-effort push per `user_settings.notification_channels`; the letter always comes.
  - `pushHint`: a push without letter (reputation tier changes); `withdrawLetters`: takes letters back (closed invitations).
- An email invitation always mails; a tag invitation respects the mail setting.
- Sources in this module: `NotifyInvitedAccountHandler` (on `campaign-invitations.invitation.created`) and `NotifyConfirmedAddressHandler` (on `auth.account.addressConfirmed`); invitation letters derive `sourceEventId` from the invitation (`nameBasedUuid`).
- Team messages (`ADMIN_MESSAGE`, params `subject`/`body` as typed, shown as "Questaria-Team" with the reminder that the team never asks for passwords or personal data): the admin website writes them with `writeAdminLetter` (optional `termsVersion`: the letter asks to agree to that version of the terms of use, frontend `users` `TermsAgreementLetter`, `POST /me/terms-acceptance`) and records `notifications.adminMessage.sent` in its transaction; `AnnounceAdminMessageHandler` announces them (push per `adminMessages`). It takes back unread ones with `withdrawUnreadAdminLetter` + `withdrawn`, and sends their mail itself (`renderAdminMessageEmail`, `renderSignInLinkEmail` for one-time Clerk sign-in links, `IdentityPort.createSignInToken`).
- Routes under `/me/notifications` (others' letters 404); `POST /me/notifications/read` marks every unread letter that isn't archived read.
- Content shares are no letters.
