import { expect, type Page, test } from "@playwright/test";

/** What the browser reports against the Content-Security-Policy (report only: logged, not blocked). */
function cspViolations(page: Page): string[] {
  const found: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) found.push(message.text());
  });
  return found;
}

test("start page responds in German and English", async ({ page }) => {
  const violations = cspViolations(page);
  const response = await page.goto("/");
  expect(response?.headers()["content-security-policy-report-only"]).toContain("default-src 'self'");
  await expect(page).toHaveTitle("Questaria – Kampagnenverwaltung für D&D 5E");
  await page.goto("/en");
  await expect(page).toHaveTitle("Questaria – campaign manager for D&D 5E");
  await page.waitForLoadState("networkidle");
  expect(violations).toEqual([]);
});

test("an unknown address answers 404 with the not-found page", async ({ page }) => {
  const response = await page.goto("/gibt-es-nicht");
  expect(response?.status()).toBe(404);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});
