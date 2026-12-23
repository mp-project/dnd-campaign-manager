import { renderMarketplaceEmail } from "#src/modules/marketplace/email/MarketplaceMessages";

const base = { packageTitle: "Die Grauen Pfade", versionLabel: "1.1", url: "https://app.example/x", siteOrigin: "https://app.example" };

describe("marketplace decision mails", () => {
  it("state the grounds and the ways to object for every restriction, never for an approval", () => {
    for (const news of ["rejected", "revoked", "locked"] as const) {
      const mail = renderMarketplaceEmail({ ...base, news, reason: "Fremde Bilder", locale: "de" });
      expect(mail.text).toContain("Begründung: Fremde Bilder");
      expect(mail.text).toContain("https://app.example/nutzungsbedingungen");
      expect(mail.text).toContain("innerhalb von sechs Monaten an info@questaria.de widersprechen");
      expect(mail.text).toContain("ohne automatisierte Mittel");
    }
    expect(renderMarketplaceEmail({ ...base, news: "locked", reason: null, locale: "en" }).text).toContain("object within six months at info@questaria.de");
    expect(renderMarketplaceEmail({ ...base, news: "approved", reason: null, locale: "de" }).text).not.toContain("widersprechen");
  });
});
