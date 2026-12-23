<script setup lang="ts">
/**
 * Terms of use: contract basis of the account, rules for content (Art. 14 DSA), moderation,
 * reports and points of contact (Art. 11, 12, 16, 17 DSA). Not an eRecht24 text; written for
 * Questaria in the same formal style.
 */
import LegalDocument, { type LegalSection } from "../components/LegalDocument.vue";

const sections: LegalSection[] = [
  { id: "scope", title: "legal.terms.scope.title", body: "legal.terms.scope.body" },
  { id: "service", title: "legal.terms.service.title", body: "legal.terms.service.body" },
  { id: "account", title: "legal.terms.account.title", body: "legal.terms.account.body" },
  { id: "plans", title: "legal.terms.plans.title", body: "legal.terms.plans.body" },
  { id: "paid", title: "legal.terms.paid.title", body: "legal.terms.paid.body" },
  { id: "content", title: "legal.terms.content.title", body: "legal.terms.content.body" },
  { id: "rules", title: "legal.terms.rules.title", body: "legal.terms.rules.body" },
  { id: "marketplace", title: "legal.terms.marketplace.title", body: "legal.terms.marketplace.body" },
  { id: "moderation", title: "legal.terms.moderation.title", body: "legal.terms.moderation.body" },
  { id: "reports", title: "legal.terms.reports.title", body: "legal.terms.reports.body" },
  { id: "availability", title: "legal.terms.availability.title", body: "legal.terms.availability.body" },
  { id: "termination", title: "legal.terms.termination.title", body: "legal.terms.termination.body" },
  { id: "liability", title: "legal.terms.liability.title", body: "legal.terms.liability.body" },
  { id: "indemnity", title: "legal.terms.indemnity.title", body: "legal.terms.indemnity.body" },
  { id: "trademark", title: "legal.terms.trademark.title", body: "legal.terms.trademark.body" },
  { id: "changes", title: "legal.terms.changes.title", body: "legal.terms.changes.body" },
  { id: "final", title: "legal.terms.final.title", body: "legal.terms.final.body" },
];
</script>

<template>
  <LegalDocument
    title="legal.terms.title"
    subtitle="legal.terms.subtitle"
    description="legal.terms.description"
    :sections="sections"
  />
</template>
