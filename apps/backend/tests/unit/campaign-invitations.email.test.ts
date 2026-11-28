import { formatMessageDateTime, messageAudienceOf, messageLocaleOf } from "#core/email/locale";
import {
  buildCampaignInvitationAcceptUrl,
  campaignInvitationPush,
  renderCampaignInvitationEmail,
} from "#src/modules/campaign-invitations/email/CampaignInvitationEmailTemplate";

const acceptUrl = "https://app.example.test/invitations/accept#token=one-time-token";
const expiresAt = new Date("2026-12-05T14:32:00.000Z");

function render(locale: "de" | "en", overrides: { inviterName?: string | null; campaignName?: string } = {}) {
  return renderCampaignInvitationEmail({
    audience: { locale, timeZone: "Europe/Berlin" },
    siteOrigin: "https://app.example.test",
    campaignName: overrides.campaignName ?? "Northern Reach",
    inviterName: overrides.inviterName === undefined ? "Lea" : overrides.inviterName,
    role: "PLAYER",
    expiresAt,
    acceptUrl,
  });
}

describe("campaign invitation email template", () => {
  it("builds a frontend link with the token in the fragment", () => {
    const url = buildCampaignInvitationAcceptUrl({
      frontendOrigin: "https://app.example.test/",
      token: "one-time-token",
    });

    expect(url).toBe("https://app.example.test/invitations/accept#token=one-time-token");
  });

  it("writes German with inviter, role, local expiry and the accept link", () => {
    const message = render("de");

    expect(message.subject).toBe("Lea hält einen Platz am Spieltisch für dich frei");
    expect(message.text).toContain("Lea hat einen Platz an der Tafel von „Northern Reach“ für dich freigehalten.");
    expect(message.text).toContain("Deine Rolle: Spieler");
    expect(message.text).toContain("Gültig bis: 5. Dezember 2026, 15:32 Uhr (MEZ)");
    expect(message.text).toContain(acceptUrl);
    expect(message.html).toContain(`href="${acceptUrl}"`);
    expect(message.html).toContain('lang="de"');
  });

  it("writes English for English readers", () => {
    const message = render("en");

    expect(message.subject).toBe("Lea has saved you a seat at the table");
    expect(message.text).toContain("Your role: Player");
    expect(message.text).toContain("Valid until: 5 December 2026, 15:32 CET");
    expect(message.html).toContain("View invitation");
  });

  it("names no inviter when the account is gone", () => {
    const message = render("de", { inviterName: null });

    expect(message.subject).toBe("Ein Platz in „Northern Reach“ wartet auf dich");
    expect(message.text).toContain("Die Spielleitung hat einen Platz");
    expect(message.text).not.toContain("Eingeladen von");
  });

  it("says nothing about answering the mail, which comes from a no-reply address", () => {
    expect(render("de").text).not.toMatch(/Antwort auf diese E-Mail/);
    expect(render("en").text).not.toMatch(/reply/i);
  });

  it("escapes names in the HTML part and keeps them as typed in the text part", () => {
    const message = render("de", { campaignName: '<script>alert("x")</script>' });

    expect(message.html).not.toContain("<script>");
    expect(message.html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(message.text).toContain('<script>alert("x")</script>');
  });

  it("is light only, with the logo, frame and seal from the site", () => {
    const { html } = render("de");

    expect(html).toContain('<meta name="color-scheme" content="light only">');
    for (const picture of ["logo", "siegel", "trennlinie", "ecke-oben-links", "ecke-unten-rechts"]) {
      expect(html).toContain(`src="https://app.example.test/assets/mail/${picture}.png"`);
    }
  });

  it("writes the push message in the reader's language", () => {
    const base = { campaignName: "Northern Reach", inviterName: "Lea", role: "EDITOR" as const };

    expect(campaignInvitationPush({ ...base, locale: "de" })).toEqual({
      title: "Einladung zur Kampagne „Northern Reach“",
      body: "Lea lädt dich als Editor ein.",
    });
    expect(campaignInvitationPush({ ...base, locale: "en" })).toEqual({
      title: "Invitation to the campaign “Northern Reach”",
      body: "Lea invites you as editor.",
    });
  });
});

describe("message locale", () => {
  it("takes the language of the setting and falls back to German", () => {
    expect(messageLocaleOf("en-GB")).toBe("en");
    expect(messageLocaleOf("fr")).toBe("de");
    expect(messageLocaleOf(null)).toBe("de");
  });

  it("formats in the reader's time zone and survives an unknown one", () => {
    const audience = messageAudienceOf({ locale: "en", timezone: "America/New_York" });

    expect(formatMessageDateTime(expiresAt, audience)).toBe("5 December 2026, 09:32 GMT-5");
    expect(formatMessageDateTime(expiresAt, { locale: "de", timeZone: "Mars/Olympus" })).toBe(
      "5. Dezember 2026, 15:32 Uhr (MEZ)",
    );
  });
});
