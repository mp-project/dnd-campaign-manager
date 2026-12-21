import type { FeedbackReportRow } from "#src/modules/feedback/domain/repository/FeedbackRepository";

const KIND_LABEL: Record<FeedbackReportRow["kind"], string> = {
  BUG: "Fehlermeldung",
  FEEDBACK: "Feedback",
  SUPPORT: "Bitte um Hilfe",
};

/**
 * The team's notice about a new report, as plain text like the contact form's: kind, sender, page
 * and the message. Log and screenshot stay in the admin website.
 */
export function renderFeedbackEmail(report: FeedbackReportRow, senderName: string): { subject: string; text: string } {
  const kind = KIND_LABEL[report.kind];
  const name = senderName.replace(/[\r\n]+/g, " ");

  return {
    subject: `${kind} aus der App – ${name}`,
    text: [
      `${kind} von ${name}`,
      `Seite: ${report.page}`,
      `Version: ${report.client.release}`,
      `Eingegangen: ${report.createdAt.toISOString()}`,
      "",
      report.message,
      "",
      "Bildschirmfoto, Protokoll und Antwort: in der Admin-Website unter „Fehler & Feedback“.",
    ].join("\n"),
  };
}
