# feedback (backend module)

Reports of signed-in accounts to the team: bug, feedback, help. Untracked table `feedback_reports`; written here, read and worked on only in the admin website (`docs/admin-website.md`). Visitors without an account use `contact`.

- `POST /me/feedback` (`kind`, `message`, `page` without query, `client`, optional `log` ≤200 lines, `campaignId` kept only for members), then `PUT /me/feedback/:reportId/screenshot` (octet-stream, the bytes decide the type, once, within 15 min, 5 MiB): two requests so a failing picture never loses the text. Both `SENSITIVE_ROUTE_RATE_LIMIT`; nobody reads reports through this API.
- Screenshots may show private content (private notes too), so they lie outside `media` under `feedback/<report>/…`, count towards no plan limit and leave the storage only through the admin website.
- Durable `NotifyTeamHandler` mails a notice without log and screenshot to `CONTACT_EMAIL_TO`. Writes notify the admin website (`notifyAdminChange`, resource `feedback`).
- Scheduled `feedback.cleanup` (worker): log and screenshot go after 90 days, reports after a year, pictures of deleted accounts' reports as orphans. The privacy policy and the dialog name these periods; change them together.
