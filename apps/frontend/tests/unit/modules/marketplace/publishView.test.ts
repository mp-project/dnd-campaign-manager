import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created: what isn't in the cache is missing.
vi.hoisted(() => {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "-" } }), { status: 404, headers: { "content-type": "application/json" } })) as typeof fetch;
});
vi.mock("@/core/auth/clerk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/core/auth/clerk")>()),
  loadClerk: async () => ({ session: { id: "sess_1" } }),
}));

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { createMemoryHistory, createRouter } from "vue-router";

import { frontendModules } from "@/app/modules";
import { buildRoutes } from "@/app/router";
import { campaignKey, meKey } from "@/core/api/queryClient";
import PublishPackageView from "@/modules/marketplace/views/PublishPackageView.vue";

import { mountWithApp } from "../../helpers/mount";

const CAMPAIGN_ID = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const CAMPAIGN = { id: CAMPAIGN_ID, slug: "salzmark", name: "Salzmark", kind: "CAMPAIGN", role: "OWNER", isOwner: true, descriptionHtml: "<p>Nebel über dem Hafen.</p>", effectivePermissions: [] };

function ownPackage(status: string) {
  return {
    id: "p1",
    kind: "CAMPAIGN",
    visibility: "PUBLIC",
    title: "Salzmark, die Nebelstadt",
    summary: "Ein Abenteuer",
    language: "de",
    sourceCampaignId: CAMPAIGN_ID,
    versions: [{ id: "v1", label: "1.0", title: "Salzmark, die Nebelstadt", summary: "Ein Abenteuer", description: "", language: "de", tags: [], assetIds: [], sourceCampaignId: CAMPAIGN_ID, status, cover: null, license: null }],
  };
}

async function open(packages: object[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queryClient.setQueryData(campaignKey(CAMPAIGN_ID, "detail"), CAMPAIGN);
  queryClient.setQueryData(meKey("campaigns"), { data: [CAMPAIGN] });
  queryClient.setQueryData(meKey("marketplace", "packages"), { data: packages });
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes(frontendModules) });
  await router.push(`/bibliothek/veroeffentlichen?kampagne=${CAMPAIGN_ID}&art=CAMPAIGN`);
  const host = document.createElement("div");
  host.id = "overlay-host";
  document.body.append(host);
  const { wrapper } = await mountWithApp(PublishPackageView, { router, global: { plugins: [[VueQueryPlugin, { queryClient }]] } });
  await flushPromises();
  const press = async (text: string) => {
    [...document.body.querySelectorAll("button")].find((button) => button.textContent?.trim() === text)!.click();
    await flushPromises();
  };
  return { wrapper, press, title: () => document.body.querySelector<HTMLInputElement>("form input:not([type=radio])")?.value };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("publishing a campaign", () => {
  it("starts with the campaign's name, without a note while nothing of it is published", async () => {
    const { wrapper, press, title } = await open([]);

    expect(document.body.textContent).not.toContain("Schon veröffentlicht");
    await press("Weiter");
    expect(title()).toBe("Salzmark");
    wrapper.unmount();
  });

  it("suggests a new version of the package that holds it and goes on as one", async () => {
    const { wrapper, press, title } = await open([ownPackage("APPROVED")]);

    expect(document.body.textContent).toContain("„Salzmark, die Nebelstadt“ enthält diese Kampagne.");
    await press("Neue Version");
    expect(document.body.textContent).not.toContain("Schon veröffentlicht");
    expect(document.body.textContent).toContain("Neue Version: Salzmark, die Nebelstadt");
    await press("Weiter");
    expect(title()).toBe("Salzmark, die Nebelstadt");
    wrapper.unmount();
  });

  it("says that the next version waits while one is in review", async () => {
    const { wrapper } = await open([ownPackage("IN_REVIEW")]);

    expect(document.body.textContent).toContain("Eine Version wird noch geprüft");
    expect([...document.body.querySelectorAll("button")].some((button) => button.textContent?.trim() === "Neue Version")).toBe(false);
    wrapper.unmount();
  });
});
