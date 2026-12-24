import { SIGN_UP_MODE } from "@/core/auth/signUpMode";

/**
 * The public pages under the current `SIGN_UP_MODE`: where the calls to action lead and their German
 * label, and the button of header and phone menu (the sign-in while sign-up is open).
 */
export const SIGN_UP =
  SIGN_UP_MODE === "open"
    ? { de: "/registrieren", en: "/registrieren", label: "Registrieren", header: { de: "/login", en: "/login", label: "Anmelden" } }
    : { de: "/warteliste", en: "/en/warteliste", label: "Vorab registrieren", header: { de: "/warteliste", en: "/en/warteliste", label: "Vorab registrieren" } };
