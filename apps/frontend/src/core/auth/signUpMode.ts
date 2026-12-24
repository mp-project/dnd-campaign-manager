/** How visitors come to an account: through Clerk's waitlist or by registering themselves. */
export type SignUpMode = "waitlist" | "open";

/**
 * The way to an account, kept here by hand in step with Clerk's sign-up mode (Clerk dashboard,
 * Restrictions, for each instance): `"waitlist"` leads the public pages' buttons to the
 * pre-registration (`/warteliste`), `"open"` to the registration (`/registrieren`) and
 * `/warteliste` on there. Public pages are prerendered, so a change takes a new build.
 */
export const SIGN_UP_MODE = "open" as SignUpMode;
