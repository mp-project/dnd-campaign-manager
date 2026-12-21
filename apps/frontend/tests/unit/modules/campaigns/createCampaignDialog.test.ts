import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created, so the fake server comes first.
const server = vi.hoisted(() => {
  const state = {
    answers: {} as Record<string, { status: number; body?: unknown }>,
    sent: [] as Array<{ key: string; body: unknown }>,
  };
  globalThis.fetch = (async (request: Request) => {
    const key = `${request.method} ${new URL(request.url).pathname}`;
    if (request.method !== "GET") state.sent.push({ key, body: await request.json() });
    const answer = state.answers[key] ?? { status: 404, body: { error: { code: "NOT_FOUND", message: "-" } } };
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return state;
});

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";

import CreateCampaignDialog from "@/modules/campaigns/components/CreateCampaignDialog.vue";

import { mountWithApp } from "../../helpers/mount";

const RULESET = "11111111-1111-4111-8111-111111111111";
const CAMPAIGN = "22222222-2222-4222-8222-222222222222";

async function open() {
  server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [{ id: RULESET, name: "D&D 5e (2024)", editionYear: 2024 }] } };
  server.answers["POST /api/v1/campaigns"] = { status: 201, body: { id: CAMPAIGN, slug: "elaria", name: "Elaria", role: "EDITOR" } };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await mountWithApp(CreateCampaignDialog, {
    props: { modelValue: true },
    global: { plugins: [[VueQueryPlugin, { queryClient }]] },
    attachTo: document.body,
  });
  await vi.waitFor(async () => {
    await flushPromises();
    expect(document.body.textContent).toContain("D&D 5e (2024)");
  });
  const name = document.body.querySelector<HTMLInputElement>("#create-campaign input[type='text'], #create-campaign input:not([type])");
  name!.value = "Elaria";
  name!.dispatchEvent(new Event("input"));
}

async function submit(): Promise<unknown> {
  document.body.querySelector<HTMLFormElement>("#create-campaign")!.dispatchEvent(new Event("submit"));
  await vi.waitFor(async () => {
    await flushPromises();
    expect(server.sent.some((entry) => entry.key === "POST /api/v1/campaigns")).toBe(true);
  });
  return server.sent.find((entry) => entry.key === "POST /api/v1/campaigns")!.body;
}

const officialSwitch = () => document.body.querySelector<HTMLButtonElement>("button[role='switch']")!;

afterEach(() => {
  server.answers = {};
  server.sent = [];
  document.body.innerHTML = "";
});

describe("CreateCampaignDialog", () => {
  it("takes over the official content by default", async () => {
    await open();

    expect(document.body.textContent).toContain("Offizielle D&D-Inhalte übernehmen");
    expect(officialSwitch().getAttribute("aria-checked")).toBe("true");
    expect(await submit()).toEqual({ name: "Elaria", rulesetId: RULESET, officialContent: true });
  });

  it("starts without rule content when the switch is off", async () => {
    await open();
    officialSwitch().click();
    await flushPromises();

    expect(await submit()).toEqual({ name: "Elaria", rulesetId: RULESET, officialContent: false });
  });
});
