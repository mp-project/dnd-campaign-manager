import { defineFrontendModule } from "@/core/modules";

/**
 * Legal notice, privacy policy and terms of use: open to everybody, linked in the footer of the
 * public pages and next to the privacy consent.
 */
export const legalModule = defineFrontendModule({
  name: "legal",
  routes: {
    bare: [
      { path: "impressum", name: "legal-imprint", component: () => import("./views/ImprintView.vue") },
      { path: "datenschutz", name: "legal-privacy", component: () => import("./views/PrivacyView.vue") },
      { path: "nutzungsbedingungen", name: "legal-terms", component: () => import("./views/TermsView.vue") },
    ],
  },
});
