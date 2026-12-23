import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created, so the fake server comes first.
const server = vi.hoisted(() => {
  const state = {
    answers: {} as Record<string, { status: number; body?: unknown }>,
    calls: [] as Array<{ method: string; path: string; query: string; body: unknown }>,
    /** Answers that wait until the test lets them through (by method and path). */
    gates: {} as Record<string, Promise<void>>,
  };
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    const text = await request.text();
    await state.gates[`${request.method} ${url.pathname}`];
    state.calls.push({ method: request.method, path: url.pathname, query: url.search, body: text ? JSON.parse(text) : null });
    const answer = state.answers[`${request.method} ${url.pathname}${url.search}`] ??
      state.answers[`${request.method} ${url.pathname}`] ?? { status: 404, body: { error: { code: "NOT_FOUND", message: "-" } } };
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
      status: answer.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return state;
});

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { createPinia } from "pinia";
import { type Component, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import { frontendModules } from "@/app/modules";
import { buildRoutes } from "@/app/router";
import { meKey } from "@/core/api/queryClient";
import type { Letter } from "@/modules/notifications/api";
import LetterStack from "@/modules/notifications/components/LetterStack.vue";
import { useLetterText } from "@/modules/notifications/letters";
import InboxView from "@/modules/notifications/views/InboxView.vue";
import NotificationsTab from "@/modules/users/views/NotificationsTab.vue";

import { mountWithApp } from "../../helpers/mount";

const CAMPAIGN_ID = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const INVITATION_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const LETTER = {
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  kind: "CAMPAIGN_INVITATION",
  campaignId: CAMPAIGN_ID,
  messageKey: "notifications.letters.campaignInvitation",
  params: { campaignName: "Die Schatten von Elaria", invitedByName: "Mira Falkenstein", role: "PLAYER" },
  subjectId: INVITATION_ID,
  createdAt: "2026-11-28T09:00:00.000Z",
  readAt: null,
  archivedAt: null,
};
const INVITATION = {
  invitationId: INVITATION_ID,
  campaignId: CAMPAIGN_ID,
  campaignName: "Die Schatten von Elaria",
  invitedByName: "Mira Falkenstein",
  campaignDescriptionHtml: "<p>Worum es geht: alte Schatten</p>",
  ruleset: { name: "D&D 5e 2024", editionYear: 2024 },
  picture: null,
  characterName: null,
  role: "PLAYER",
  expiresAt: "2026-12-05T14:32:00.000Z",
  createdAt: "2026-11-28T09:00:00.000Z",
};
const page = (data: object[]) => ({ status: 200, body: { data, pageInfo: { limit: 25, nextCursor: null } } });
const ME = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  displayName: "Jonas Weber",
  email: "jonas@example.test",
  userTag: "jonas#000002",
  systemRole: "USER",
  effectiveGlobalPermissions: [],
  settings: {
    locale: "de",
    timezone: "Europe/Berlin",
    reducedMotion: false,
    fontScale: 100,
    sidebarCollapsed: false,
    notificationChannels: {
      campaignInvitation: { email: true, push: true },
      campaignDeleted: { email: true, push: true },
      reputationTierChanged: { push: true },
    },
  },
};

async function open(component: Component, url = "/dashboard", cached: Record<string, unknown> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(meKey("profile"), ME);
  for (const [key, data] of Object.entries(cached)) queryClient.setQueryData(meKey(key), data);
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes(frontendModules) });
  await router.push(url);
  const { wrapper } = await mountWithApp(component, {
    router,
    global: { plugins: [[VueQueryPlugin, { queryClient }], createPinia()] },
  });
  await flushPromises();
  return { wrapper, router };
}

const dialog = () => document.body.querySelector("[role=dialog]");
const button = (label: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((entry) => entry.textContent?.trim() === label);
const called = (method: string, path: string) => server.calls.some((call) => call.method === method && call.path === path);

afterEach(() => {
  sessionStorage.clear();
  server.calls.length = 0;
  server.answers = {};
  server.gates = {};
  document.body.replaceChildren();
});

describe("letters", () => {
  it("opens an unread letter from the stack, marks it read and offers to answer the invitation", async () => {
    server.answers["GET /api/v1/me/notifications"] = page([LETTER]);
    server.answers["POST /api/v1/me/notifications/" + LETTER.id + "/read"] = { status: 200, body: { ...LETTER, readAt: "2026-11-28T09:05:00.000Z" } };
    server.answers["GET /api/v1/me/invitations"] = {
      status: 200,
      body: { data: [INVITATION] },
    };
    server.answers["GET /api/v1/campaigns"] = page([]);

    const { wrapper } = await open(LetterStack);
    // The letter shows once what it is about has loaded.
    await vi.waitFor(() => expect(wrapper.find("button[aria-label^='Ungelesener Brief']").exists()).toBe(true));
    const letter = wrapper.find("button[aria-label^='Ungelesener Brief']");
    expect(letter.attributes("aria-label")).toBe("Ungelesener Brief: Einladung zu „Die Schatten von Elaria“");

    await letter.trigger("click");
    await flushPromises();

    expect(dialog()?.textContent).toContain("Mira Falkenstein hat dir einen Platz am Spieltisch von „Die Schatten von Elaria“ freigehalten – als Spieler.");
    expect(called("POST", `/api/v1/me/notifications/${LETTER.id}/read`)).toBe(true);
    // The invitation part is its own chunk, loaded when the dialog first needs it.
    await vi.waitFor(() => expect(button("Annehmen")).toBeDefined());
    expect(button("Ablehnen")).toBeDefined();
    wrapper.unmount();
  });

  it("points out a new letter beside the stack once, until clicked away", async () => {
    server.answers["GET /api/v1/me/notifications"] = page([LETTER]);
    server.answers["GET /api/v1/me/invitations"] = { status: 200, body: { data: [] } };
    server.answers["GET /api/v1/campaigns"] = page([]);
    const note = () => document.body.querySelector("[role=status]");

    const first = await open(LetterStack);
    await vi.waitFor(() => expect(note()?.textContent?.trim()).toBe("Neuer Brief von Mira Falkenstein"));
    (note() as HTMLButtonElement).click();
    await flushPromises();
    await vi.waitFor(() => expect(note()).toBeNull());
    first.wrapper.unmount();

    // Seen in this sign-in: another page (or a reload) doesn't point it out again.
    const again = await open(LetterStack);
    await vi.waitFor(() => expect(again.wrapper.find("button[aria-label^='Ungelesener Brief']").exists()).toBe(true));
    expect(note()).toBeNull();
    again.wrapper.unmount();
  });

  it("counts several waiting letters in one note and leaves read ones out", async () => {
    const second = { ...LETTER, id: "ffffffff-ffff-4fff-8fff-ffffffffffff" };
    const read = { ...LETTER, id: "abababab-abab-4aba-8aba-abababababab", readAt: "2026-11-28T09:05:00.000Z" };
    server.answers["GET /api/v1/me/notifications"] = page([LETTER, second, read]);
    server.answers["GET /api/v1/me/invitations"] = { status: 200, body: { data: [] } };
    server.answers["GET /api/v1/campaigns"] = page([]);

    const { wrapper } = await open(LetterStack);

    await vi.waitFor(() => expect(document.body.querySelector("[role=status]")?.textContent?.trim()).toBe("2 neue Briefe"));
    wrapper.unmount();
  });

  it("shows a new letter only once what it is about has loaded", async () => {
    server.answers["GET /api/v1/me/notifications"] = page([LETTER]);
    server.answers["GET /api/v1/me/invitations"] = { status: 200, body: { data: [] } };
    server.answers["GET /api/v1/campaigns"] = page([]);
    let release!: () => void;
    server.gates["GET /api/v1/me/invitations"] = new Promise((resolve) => (release = resolve));

    const { wrapper } = await open(LetterStack);
    expect(wrapper.find("button[aria-label^='Ungelesener Brief']").exists()).toBe(false);

    release();
    await flushPromises();
    expect(wrapper.find("button[aria-label^='Ungelesener Brief']").exists()).toBe(true);
    wrapper.unmount();
  });

  it("loads the invitations again for a new letter, even with an older list in the cache", async () => {
    server.answers["GET /api/v1/me/notifications"] = page([{ ...LETTER, readAt: "2026-11-28T09:05:00.000Z" }]);
    server.answers["GET /api/v1/me/invitations"] = {
      status: 200,
      body: { data: [INVITATION] },
    };
    server.answers["GET /api/v1/campaigns"] = page([]);

    // The dashboard loaded the own invitations before this one was sent.
    const { wrapper } = await open(LetterStack, "/dashboard", { invitations: { data: [] } });
    await vi.waitFor(() => expect(wrapper.find("button[aria-label^='Gelesener Brief']").exists()).toBe(true));
    await wrapper.find("button[aria-label^='Gelesener Brief']").trigger("click");
    await flushPromises();

    await vi.waitFor(() => expect(button("Annehmen")).toBeDefined());
    expect(dialog()?.textContent).not.toContain("nicht mehr offen");
    wrapper.unmount();
  });

  it("says when the invitation of a letter can't be answered any more, and archives the letter", async () => {
    const read = { ...LETTER, readAt: "2026-11-28T09:05:00.000Z" };
    server.answers["GET /api/v1/me/notifications"] = page([read]);
    server.answers["GET /api/v1/me/invitations"] = { status: 200, body: { data: [] } };
    server.answers["GET /api/v1/campaigns"] = page([]);
    server.answers[`POST /api/v1/me/notifications/${LETTER.id}/archive`] = { status: 200, body: { ...read, archivedAt: "2026-11-28T10:00:00.000Z" } };

    const { wrapper } = await open(LetterStack);
    await vi.waitFor(() => expect(wrapper.find("button[aria-label^='Gelesener Brief']").exists()).toBe(true));
    await wrapper.find("button[aria-label^='Gelesener Brief']").trigger("click");
    await flushPromises();

    await vi.waitFor(() => expect(dialog()?.textContent).toContain("Diese Einladung ist nicht mehr offen"));
    expect(called("POST", `/api/v1/me/notifications/${LETTER.id}/read`)).toBe(false);

    button("Archivieren")!.click();
    await flushPromises();
    expect(called("POST", `/api/v1/me/notifications/${LETTER.id}/archive`)).toBe(true);
    await vi.waitFor(() => expect(dialog()).toBeNull());
    wrapper.unmount();
  });

  it("lists the archive in the inbox and brings a letter back", async () => {
    const archived = { ...LETTER, readAt: "2026-11-28T09:05:00.000Z", archivedAt: "2026-11-28T10:00:00.000Z" };
    server.answers["GET /api/v1/me/notifications?tab=archive&limit=25"] = page([archived]);
    server.answers[`POST /api/v1/me/notifications/${LETTER.id}/restore`] = { status: 200, body: { ...archived, archivedAt: null } };

    const { wrapper } = await open(InboxView, "/konto/postfach/archiv");
    expect(wrapper.text()).toContain("Einladung zu „Die Schatten von Elaria“");
    expect(wrapper.text()).toContain("Mira Falkenstein");

    await wrapper.find("button[aria-label='„Einladung zu „Die Schatten von Elaria““ wiederherstellen']").trigger("click");
    await flushPromises();
    expect(called("POST", `/api/v1/me/notifications/${LETTER.id}/restore`)).toBe(true);
    wrapper.unmount();
  });

  it("opens a letter beside the list, answers in the row and marks everything read", async () => {
    server.answers["GET /api/v1/me/notifications"] = page([LETTER]);
    server.answers["GET /api/v1/me/notifications/unread-count"] = { status: 200, body: { unread: 1 } };
    server.answers[`POST /api/v1/me/notifications/${LETTER.id}/read`] = { status: 200, body: { ...LETTER, readAt: "2026-11-28T09:05:00.000Z" } };
    server.answers["POST /api/v1/me/notifications/read"] = { status: 200, body: { unread: 0 } };
    server.answers["GET /api/v1/me/invitations"] = { status: 200, body: { data: [INVITATION] } };
    server.answers[`POST /api/v1/me/invitations/${INVITATION_ID}/decline`] = { status: 204 };
    server.answers["GET /api/v1/campaigns"] = page([]);

    const { wrapper, router } = await open(InboxView, "/konto/postfach");
    await vi.waitFor(() => expect(button("Alle als gelesen markieren")).toBeDefined());
    button("Alle als gelesen markieren")!.click();
    await flushPromises();
    expect(called("POST", "/api/v1/me/notifications/read")).toBe(true);

    await wrapper.find("li button").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.brief).toBe(LETTER.id);
    await vi.waitFor(() => expect(wrapper.find("article").text()).toContain("Worum es geht: alte Schatten"));
    expect(wrapper.find("article").text()).toContain("D&D 5e 2024");
    expect(dialog()).toBeNull();

    const decline = () => wrapper.findAll("li button").find((entry) => entry.text() === "Ablehnen");
    await vi.waitFor(() => expect(decline()).toBeDefined());
    await decline()!.trigger("click");
    await flushPromises();
    expect(called("POST", `/api/v1/me/invitations/${INVITATION_ID}/decline`)).toBe(true);
    wrapper.unmount();
  });

  it("leafs through the unread letters and goes on to the next once one is archived", async () => {
    const team = (id: string, subject: string, createdAt: string) => ({
      ...LETTER,
      id,
      kind: "ADMIN_MESSAGE",
      campaignId: null,
      subjectId: null,
      messageKey: "notifications.letters.adminMessage",
      params: { subject, body: "Hallo." },
      createdAt,
    });
    const first = team(LETTER.id, "Erster Brief", "2026-11-28T10:00:00.000Z");
    const second = team("ffffffff-ffff-4fff-8fff-ffffffffffff", "Zweiter Brief", "2026-11-28T09:00:00.000Z");
    server.answers["GET /api/v1/me/notifications"] = page([first, second]);
    for (const letter of [first, second]) server.answers[`POST /api/v1/me/notifications/${letter.id}/read`] = { status: 200, body: letter };
    server.answers[`POST /api/v1/me/notifications/${first.id}/archive`] = { status: 200, body: first };

    const { wrapper } = await open(LetterStack);
    await vi.waitFor(() => expect(wrapper.find("button[aria-label='Ungelesener Brief: Erster Brief']").exists()).toBe(true));
    await wrapper.find("button[aria-label='Ungelesener Brief: Erster Brief']").trigger("click");
    await flushPromises();
    expect(dialog()?.getAttribute("aria-label")).toBe("Brief 1 von 2");

    dialog()!.querySelector<HTMLButtonElement>("button[aria-label='Nächster Brief']")!.click();
    await flushPromises();
    expect(dialog()?.querySelector("h3")?.textContent).toContain("Zweiter Brief");
    dialog()!.querySelector<HTMLButtonElement>("button[aria-label='Vorheriger Brief']")!.click();
    await flushPromises();

    button("Archivieren")!.click();
    await vi.waitFor(() => expect(dialog()?.querySelector("h3")?.textContent).toContain("Zweiter Brief"));
    wrapper.unmount();
  });

  it("tells former members who deleted their campaign", async () => {
    let text: ReturnType<ReturnType<typeof useLetterText>> | undefined;
    const Probe = defineComponent({
      setup() {
        const textOf = useLetterText();
        text = textOf({
          ...LETTER,
          kind: "CAMPAIGN_DELETED",
          campaignId: null,
          subjectId: null,
          messageKey: "notifications.letters.campaignDeleted",
          params: { campaignName: "Die Schatten von Elaria", deletedByName: "Mira Falkenstein" },
        } as Letter);
        return () => h("div");
      },
    });
    const { wrapper } = await mountWithApp(Probe);

    expect(text).toEqual({
      title: "„Die Schatten von Elaria“ wurde gelöscht",
      body: "Mira Falkenstein hat die Kampagne „Die Schatten von Elaria“ gelöscht. Sie ist nicht mehr spielbar.",
      from: "Questaria",
    });
    wrapper.unmount();
  });

  it("tells authors what the review decided about their package; the reason stands apart in the letter", async () => {
    const texts: ReturnType<ReturnType<typeof useLetterText>>[] = [];
    const marketplaceLetter = (kind: Letter["kind"], messageKey: string, reason: string | null) =>
      ({
        ...LETTER,
        kind,
        campaignId: null,
        messageKey,
        params: { packageTitle: "Die Grauen Pfade", versionLabel: "1.1", reason },
      }) as Letter;
    const Probe = defineComponent({
      setup() {
        const textOf = useLetterText();
        texts.push(
          textOf(marketplaceLetter("MARKETPLACE_APPROVED", "notifications.letters.marketplaceApproved", null)),
          textOf(marketplaceLetter("MARKETPLACE_REJECTED", "notifications.letters.marketplaceRevoked", "Fremde Texte")),
        );
        return () => h("div");
      },
    });
    const { wrapper } = await mountWithApp(Probe);

    expect(texts[0]).toEqual({
      title: "Paket freigegeben: Die Grauen Pfade",
      body: "„Die Grauen Pfade“ 1.1 ist geprüft und steht jetzt im Marktplatz.",
      from: "Questaria",
    });
    expect(texts[1]?.title).toBe("Freigabe zurückgenommen: Die Grauen Pfade");
    expect(texts[1]?.body).toMatch(/^Die Freigabe von „Die Grauen Pfade“ 1\.1 wurde zurückgenommen\.\n\nGrundlage der Entscheidung .*innerhalb von sechs Monaten an info@questaria\.de widersprechen.*Der Rechtsweg bleibt dir offen\.$/s);
    wrapper.unmount();
  });

  it("shows a message of the Questaria team as written, with the reminder that the team never asks for passwords", async () => {
    const message = {
      ...LETTER,
      kind: "ADMIN_MESSAGE",
      campaignId: null,
      subjectId: null,
      messageKey: "notifications.letters.adminMessage",
      params: { subject: "Deine Meldung", body: "Danke für den Hinweis.\n\nWir haben das Paket gesperrt." },
    };
    server.answers["GET /api/v1/me/notifications"] = page([message]);
    server.answers[`POST /api/v1/me/notifications/${message.id}/read`] = { status: 200, body: { ...message, readAt: "2026-11-28T09:05:00.000Z" } };

    const { wrapper } = await open(LetterStack);
    await vi.waitFor(() => expect(wrapper.find("button[aria-label='Ungelesener Brief: Deine Meldung']").exists()).toBe(true));
    await wrapper.find("button[aria-label='Ungelesener Brief: Deine Meldung']").trigger("click");
    await flushPromises();

    expect(dialog()?.textContent).toContain("Von Questaria-Team");
    expect(dialog()?.textContent).toContain("Wir haben das Paket gesperrt.");
    expect(dialog()?.textContent).toContain("Das Questaria-Team fragt dich nie nach deinem Passwort oder nach persönlichen Daten.");
    wrapper.unmount();
  });

  it("saves a switch at once, sending its kind's channels, and keeps the letter always on", async () => {
    server.answers["PATCH /api/v1/me/settings"] = { status: 200, body: ME };

    const { wrapper } = await open(NotificationsTab, "/konto/benachrichtigungen");
    expect(wrapper.text()).toContain("Brief im Postfach: immer");
    // jsdom has no service workers: push can't work in this browser.
    expect(wrapper.text()).toContain("Dieser Browser kann keine Push-Nachrichten empfangen.");

    // Nothing to save yet: no button.
    expect(wrapper.find('button[type="submit"]').exists()).toBe(false);
    await wrapper.find("[aria-label='Einladungen zu Kampagnen – E-Mail']").trigger("click");
    await flushPromises();

    expect(server.calls.find((call) => call.method === "PATCH")?.body).toEqual({
      notificationChannels: { campaignInvitation: { email: false, push: true } },
    });
    expect(wrapper.text()).toContain("Gespeichert");
    wrapper.unmount();
  });
});
