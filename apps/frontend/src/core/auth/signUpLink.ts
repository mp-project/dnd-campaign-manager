import { DEFAULT_LOCALE, matchLocale } from "@dnd/i18n";
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { localizedRouteName } from "@/core/i18n/localizedRoutes";

import { SIGN_UP_MODE, type SignUpMode } from "./signUpMode";

const SIGN_UP_PAGES = {
  waitlist: { route: "auth-waitlist", localized: true, label: "common.signUp.waitlist", invitation: "common.signUp.invitation.waitlist" },
  open: { route: "auth-register", localized: false, label: "common.signUp.open", invitation: "common.signUp.invitation.open" },
} as const satisfies Record<SignUpMode, { route: string; localized: boolean; label: MessageKey; invitation: MessageKey }>;

/**
 * The public pages' way to an account as `SIGN_UP_MODE` sets it: the page in the active language,
 * the button's label, the sentence inviting to it and the mode (tracking detail).
 */
export function useSignUpLink() {
  const { t, locale } = useAppI18n();
  const page = SIGN_UP_PAGES[SIGN_UP_MODE];
  return computed(() => ({
    to: { name: page.localized ? localizedRouteName(page.route, matchLocale(String(locale.value)) ?? DEFAULT_LOCALE) : page.route },
    label: t(page.label),
    invitation: t(page.invitation),
    mode: SIGN_UP_MODE,
  }));
}
