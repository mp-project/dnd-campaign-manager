# contact (backend module)

Public contact form; no table, no permission.

- `POST /contact` (public, `SENSITIVE_ROUTE_RATE_LIMIT`) mails plain text to `CONTACT_EMAIL_TO` (503 without it) with the sender as `replyTo`; nothing is stored.
- Spam protection: ALTCHA v2 proof of work (`ContactChallengeService`, `altcha-lib`).
  - `GET /contact/challenge` (public, `no-store`) is signed with `CONTACT_CHALLENGE_SECRET` (else random per process, so multiple API instances need it).
  - A challenge is valid 10 min; younger than 3 s or reused → 400 `details.challenge`.
  - A filled `website` honeypot answers 202 without sending.
