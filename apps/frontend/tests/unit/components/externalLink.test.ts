import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";

import ExternalLinkDialog from "@/components/content/ExternalLinkDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import { closeExternalLink, externalLink, inAppPath } from "@/core/ui/externalLink";

import { mountWithApp } from "../helpers/mount";

const HTML =
  '<p><a href="/k/demo/notizen">Notizen</a> ' +
  `<a href="${window.location.origin}/dashboard" rel="noopener noreferrer nofollow ugc" target="_blank" data-external="">Start</a> ` +
  '<a href="https://www.dndbeyond.com/sources?x=1" rel="noopener noreferrer nofollow ugc" target="_blank" data-external="">Beyond</a></p>';

const Page = defineComponent({
  setup: () => () => [h(SafeHtml, { html: HTML }), h(ExternalLinkDialog)],
});

const link = (text: string) =>
  [...document.body.querySelectorAll<HTMLAnchorElement>(".safe-html a")].find((entry) => entry.textContent?.startsWith(text))!;

afterEach(() => {
  closeExternalLink();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("links in server text", () => {
  it("marks links to other sites for screen readers and eyes", async () => {
    await mountWithApp(Page);
    await flushPromises();

    expect(link("Beyond").querySelector(".external-mark")?.textContent).toBe(" (externer Link)");
    expect(link("Notizen").querySelector(".external-mark")).toBeNull();
  });

  it("opens own paths and addresses in the app", async () => {
    const { router } = await mountWithApp(Page);
    await flushPromises();

    link("Notizen").click();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/k/demo/notizen");

    link("Start").click();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/dashboard");
    expect(externalLink.href).toBeNull();
  });

  it("asks before leaving on a middle click too, and lets own paths open in a new tab", async () => {
    await mountWithApp(Page);
    await flushPromises();

    const middleClick = (text: string) => {
      const event = new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 });
      link(text).dispatchEvent(event);
      return event;
    };

    expect(middleClick("Beyond").defaultPrevented).toBe(true);
    expect(externalLink.href).toBe("https://www.dndbeyond.com/sources?x=1");
    closeExternalLink();

    expect(middleClick("Notizen").defaultPrevented).toBe(false);
    expect(externalLink.href).toBeNull();
  });

  it("drops pictures and links the server never makes, and follows none that slip through", async () => {
    const html =
      '<p><img src="https://tracker.example/pixel.gif" alt="x">' +
      '<a href="//evil.example/path">Protocol-relative</a> <a href="ftp://files.example/a">Ftp</a> ' +
      '<a href="mailto:a@example.test">Mail</a></p>';
    await mountWithApp(SafeHtml, { props: { html } });
    await flushPromises();

    const root = document.body.querySelector(".safe-html")!;
    expect(root.querySelector("img")).toBeNull();
    for (const text of ["Protocol-relative", "Ftp", "Mail"]) {
      const anchor = link(text);
      expect(anchor.hasAttribute("href")).toBe(false);
    }
  });

  it("asks before leaving, shows the domain and opens the page without access to the app", async () => {
    const opened = vi.spyOn(window, "open").mockReturnValue(null);
    await mountWithApp(Page);
    await flushPromises();

    link("Beyond").click();
    await flushPromises();

    const dialog = document.body.querySelector("[role=dialog]")!;
    expect(dialog.textContent).toContain("Du verlässt Questaria");
    expect(dialog.querySelector("[data-testid=external-address] strong")?.textContent).toBe("www.dndbeyond.com");
    expect(opened).not.toHaveBeenCalled();

    [...dialog.querySelectorAll("button")].find((entry) => entry.textContent?.trim() === "Seite öffnen")!.click();
    await flushPromises();

    expect(opened).toHaveBeenCalledWith("https://www.dndbeyond.com/sources?x=1", "_blank", "noopener,noreferrer");
    expect(externalLink.href).toBeNull();
  });

  it("shows look-alike domains in punycode", async () => {
    await mountWithApp(ExternalLinkDialog);
    externalLink.href = "https://pаypal.com/login";
    await flushPromises();

    expect(document.body.querySelector("[data-testid=external-address] strong")?.textContent).toBe("xn--pypal-4ve.com");
  });

  it("tells app addresses from other origins", () => {
    expect(inAppPath("/k/x", "https://app.example")).toBe("/k/x");
    expect(inAppPath("https://app.example/a?b#c", "https://app.example")).toBe("/a?b#c");
    expect(inAppPath("https://other.example/a", "https://app.example")).toBeNull();
  });
});
