import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import { errorMessageKey } from "@/core/api/errors";
import { ApiError } from "@/core/api/errors";
import { createAppI18n, editionKey, setLocale, useAppI18n, useEditionI18n, useGlossary } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import type { MessageKey } from "@/core/i18n/keys";
import { setTimeZone } from "@/core/i18n/settings";

/** Runs `use` inside a component with the app's i18n and returns what it produced. */
async function withI18n<T>(locale: string, use: () => T): Promise<T> {
  const i18n = createAppI18n();
  await setLocale(i18n, locale);
  let result: T | undefined;
  mount(defineComponent({ setup: () => { result = use(); return () => h("div"); } }), {
    global: { plugins: [i18n] },
  });
  return result as T;
}

describe("i18n runtime", () => {
  it("loads the requested language and remembers it", async () => {
    const { t } = await withI18n("en", () => useAppI18n());

    expect(t("common.actions.save")).toBe("Save");
    expect(t("common.results.count", 3, { count: 3 })).toBe("3 entries");
    expect(document.documentElement.lang).toBe("en");
    expect(localStorage.getItem("questaria.locale")).toBe("en");
  });

  it("doesn't remember a language set with remember: false (development URL override)", async () => {
    localStorage.setItem("questaria.locale", "de");
    const i18n = createAppI18n();

    expect(await setLocale(i18n, "en", { remember: false })).toBe("en");
    expect(localStorage.getItem("questaria.locale")).toBe("de");
  });

  it("falls back to German for unsupported languages", async () => {
    const { t } = await withI18n("fr-FR", () => useAppI18n());

    expect(t("common.actions.save")).toBe("Speichern");
    expect(t("common.results.count", 1, { count: 1 })).toBe("Ein Eintrag");
  });

  it("translates API errors by code, never by the server's text", async () => {
    const { t } = await withI18n("de", () => useAppI18n());
    const error = new ApiError({ status: 412, code: "VERSION_CONFLICT", message: "The content was changed" });

    expect(t(errorMessageKey(error))).toBe("Jemand anderes hat das inzwischen geändert.");
    expect(t(errorMessageKey(new Error("boom")))).toBe("Unbekannter Fehler.");
  });

  it("names D&D terms in the wording of the ruleset edition", async () => {
    const de = await withI18n("de", () => useGlossary());
    expect(de.term("species", "2024")).toBe("Spezies");
    expect(de.term("species", "2014")).toBe("Volk");
    expect(de.term("savingThrow", "2014")).toBe("Rettungswurf");

    const en = await withI18n("en", () => useGlossary());
    expect(en.term("species", "2014")).toBe("Race");
    expect(en.term("proficiencyBonus")).toBe("Proficiency Bonus");
  });

  it("words module texts for the ruleset edition where a variant exists", async () => {
    expect(editionKey("species.editor.save", "2014")).toBe("species.editions.2014.editor.save");

    let edition: "2014" | "2024" | null = "2014";
    const de = await withI18n("de", () => useEditionI18n(() => edition));
    expect(de.t("species.create")).toBe("Volk erstellen");
    expect(de.t("species.count", 3, { count: 3 })).toBe("3 Völker");
    expect(de.term("species")).toBe("Volk");
    // Without a variant, and for other editions, the usual text.
    expect(de.t("species.columns.speed")).toBe("Geschwindigkeit");
    edition = "2024";
    expect(de.t("species.create")).toBe("Spezies erstellen");
    edition = null;
    expect(de.term("species")).toBe("Spezies");

    edition = "2014";
    const en = await withI18n("en", () => useEditionI18n(() => edition));
    expect(en.t("species.create")).toBe("Create race");
  });

  it("formats dates in the user's time zone and language", async () => {
    setTimeZone("Europe/Berlin");
    const de = await withI18n("de", () => useFormat());
    expect(de.date("2026-11-15T23:30:00Z", "dateTime")).toBe("16.11.2026, 00:30");
    expect(de.number(1234.5)).toBe("1.234,5");
    expect(de.list(["A", "B", "C"])).toBe("A, B und C");
    expect(de.list(["A", "", "B"], "disjunction")).toBe("A oder B");
    // Sizes count in steps of 1024, named like the plans.
    const spaced = (text: string) => text.replace(/\s/gu, " ");
    expect(spaced(de.bytes(5 * 1024 ** 3))).toBe("5 GB");
    expect(spaced(de.bytes(1.5 * 1024 ** 2))).toBe("1,5 MB");
    expect(spaced(de.bytes(300))).toMatch(/^300 /);

    setTimeZone("America/New_York");
    const en = await withI18n("en", () => useFormat());
    expect(en.date("2026-11-15T23:30:00Z", "date")).toBe("Nov 15, 2026");
  });

  it("types message keys against the German files", () => {
    const key: MessageKey = "common.actions.save";
    // @ts-expect-error a typo in a key is a compile error
    const typo: MessageKey = "common.actions.sav";
    expect([key, typo]).toHaveLength(2);
  });
});
