import { flushPromises } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import BottomNav from "@/components/layout/BottomNav.vue";
import NavTree from "@/components/layout/NavTree.vue";
import { type FanItem, fanPages } from "@/components/layout/quarterFan";
import QuarterFan from "@/components/layout/QuarterFan.vue";
import AppBreadcrumb from "@/components/page/AppBreadcrumb.vue";
import TabNav from "@/components/page/TabNav.vue";
import type { NavEntry, NavLink } from "@/core/navigation/navigation";
import { usePageOptions } from "@/core/ui/pageOptions";

import { mountWithApp, testRouter } from "../helpers/mount";

const link = (id: string, label: string): NavLink => ({ id, label, icon: "nav-orte", to: `/${id}` });
const account = [link("dashboard", "Dashboard")];
const campaign: NavEntry[] = [
  { kind: "link", link: link("overview", "Übersicht") },
  { kind: "group", id: "world", label: "Welt", icon: "nav-welt", links: [link("locations", "Orte"), link("persons", "Personen")] },
  { kind: "group", id: "adventure", label: "Abenteuer", icon: "nav-abenteuer", links: [link("quests", "Quests")] },
  { kind: "divider", id: "divider-1" },
  { kind: "link", link: link("notes", "Notizen") },
];

describe("navigation tree", () => {
  it("marks the active entry and opens its group only", async () => {
    const { wrapper } = await mountWithApp(NavTree, {
      props: { account, campaign, activeId: "persons", activeGroup: "world" },
    });
    const current = wrapper.find('[aria-current="page"]');
    expect(current.text()).toBe("Personen");
    expect(current.classes()).toContain("is-active");
    const groups = wrapper.findAll("button[aria-expanded]");
    expect(groups.map((group) => group.attributes("aria-expanded"))).toEqual(["true", "false"]);
    expect(wrapper.text()).toContain("Meine Inhalte");
    expect(wrapper.find('[role="separator"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it("toggles groups", async () => {
    const { wrapper } = await mountWithApp(NavTree, { props: { account, campaign } });
    const [world] = wrapper.findAll("button[aria-expanded]");
    await world!.trigger("click");
    expect(world!.attributes("aria-expanded")).toBe("true");
    wrapper.unmount();
  });

  it("keeps labels for screen readers when collapsed and shows the empty campaign slot", async () => {
    const { wrapper } = await mountWithApp(NavTree, {
      props: { account, campaign: [], compact: true },
      slots: { "campaign-empty": "<p class='hint'>Keine Kampagne</p>" },
    });
    expect(wrapper.find("nav").classes()).toContain("nav-compact");
    expect(wrapper.find(".nav-label").text()).toBe("Dashboard");
    expect(wrapper.find("a").attributes("title")).toBe("Dashboard");
    expect(wrapper.find(".hint").exists()).toBe(true);
    wrapper.unmount();
  });
});

describe("bottom bar", () => {
  it("links targets, marks the active one and keeps the last place for the three dots", async () => {
    const { wrapper } = await mountWithApp(BottomNav, {
      props: { label: "Kampagnennavigation", active: "quests", targets: [link("overview", "Übersicht"), link("quests", "Quests")] },
      slots: { more: "<button>Mehr</button>" },
    });
    expect(wrapper.find("nav").attributes("aria-label")).toBe("Kampagnennavigation");
    expect(wrapper.find('[aria-current="page"]').text()).toBe("Quests");
    expect(wrapper.findAll("a, button").map((target) => target.text())).toEqual(["Übersicht", "Quests", "Mehr"]);
    expect(wrapper.find("ul").attributes("style")).toContain("repeat(3,");
    wrapper.unmount();
  });
});

describe("quarter fan", () => {
  const entries = Array.from({ length: 6 }, (_, index): FanItem => ({ id: `e${index}`, label: `Eintrag ${index}`, tone: "page" }));
  const names = () => [...document.querySelectorAll<HTMLElement>("[data-fan-item]")].map((item) => item.textContent?.slice(1).trim());

  it("shows five entries, leafs on to the rest and closes with the choice", async () => {
    const { wrapper } = await mountWithApp(QuarterFan, {
      props: { open: true, pages: fanPages(entries), anchor: null, label: "Weitere Optionen" },
    });
    await flushPromises();
    expect(names()).toHaveLength(5);
    document.querySelector<HTMLElement>('[data-track="fan.next"]')!.click();
    await flushPromises();
    expect(names()).toEqual(["Eintrag 5"]);
    document.querySelector<HTMLElement>("[data-fan-item]")!.click();
    expect(wrapper.emitted("pick")).toEqual([[entries[5]]]);
    expect(wrapper.emitted("update:open")).toEqual([[false]]);
    wrapper.unmount();
  });

  it("opens the navigation from the button above the fan, only where it is asked for", async () => {
    const { wrapper } = await mountWithApp(QuarterFan, {
      props: { open: true, pages: fanPages(entries.slice(0, 2)), anchor: null, label: "Weitere Optionen", menuLabel: "Navigation" },
    });
    await flushPromises();
    document.querySelector<HTMLElement>('[data-track="fan.menu"]')!.click();
    expect(wrapper.emitted("menu")).toHaveLength(1);
    expect(wrapper.emitted("update:open")).toEqual([[false]]);
    wrapper.unmount();

    const without = await mountWithApp(QuarterFan, { props: { open: true, pages: fanPages(entries), anchor: null, label: "Weitere Optionen" } });
    await flushPromises();
    expect(document.querySelector('[data-track="fan.menu"]')).toBeNull();
    without.wrapper.unmount();
  });
});

describe("page options", () => {
  it("offers tabs with addresses while their page is open", async () => {
    const router = testRouter();
    await router.push("/konto/sicherheit");
    const sections = usePageOptions("section");
    const { wrapper } = await mountWithApp(TabNav, {
      router,
      props: {
        label: "Konto",
        tabs: [{ id: "profile", label: "Profil", to: "/konto/profil" }, { id: "security", label: "Sicherheit", to: "/konto/sicherheit" }],
      },
    });
    expect(sections.value.map((option) => [option.id, option.active])).toEqual([["profile", false], ["security", true]]);
    wrapper.unmount();
    expect(sections.value).toEqual([]);
  });
});

describe("breadcrumb", () => {
  it("links all but the last item, which is the current page", async () => {
    const { wrapper } = await mountWithApp(AppBreadcrumb, {
      props: { items: [{ label: "Welt", to: "/welt" }, { label: "Orte", to: "/welt/orte" }, { label: "Zum Kupferkrug" }] },
    });
    expect(wrapper.findAll("a").map((anchor) => anchor.text())).toEqual(["Welt", "Orte"]);
    expect(wrapper.find('[aria-current="page"]').text()).toBe("Zum Kupferkrug");
    expect(wrapper.find("nav").attributes("aria-label")).toBe("Brotkrumen");
    wrapper.unmount();
  });
});

describe("tabs", () => {
  it("marks the tab of the current path, the most specific one if several match", async () => {
    const router = testRouter();
    await router.push("/konto/sicherheit/geraete");
    const { wrapper } = await mountWithApp(TabNav, {
      router,
      props: {
        label: "Konto",
        tabs: [
          { id: "profile", label: "Profil", to: "/konto" },
          { id: "security", label: "Sicherheit", to: "/konto/sicherheit" },
          { id: "other", label: "Sonstiges", to: "/konto/sonstiges" },
        ],
      },
    });
    expect(wrapper.find('[aria-selected="true"]').text()).toBe("Sicherheit");
    wrapper.unmount();
  });

  it("tells tabs of the same page apart by their query", async () => {
    const router = testRouter();
    const tabs = [
      { id: "mine", label: "Meine Notizen", to: { path: "/k/x/spiel/notizen", query: {} } },
      { id: "shared", label: "Mit mir geteilt", to: { path: "/k/x/spiel/notizen", query: { bereich: "geteilt" } } },
    ];
    await router.push("/k/x/spiel/notizen");
    const { wrapper } = await mountWithApp(TabNav, { router, props: { label: "Notizen", tabs } });
    expect(wrapper.find('[aria-selected="true"]').text()).toBe("Meine Notizen");

    await router.push("/k/x/spiel/notizen?bereich=geteilt&notiz=abc");
    await flushPromises();
    expect(wrapper.find('[aria-selected="true"]').text()).toBe("Mit mir geteilt");
    expect(wrapper.find(".is-active").text()).toBe("Mit mir geteilt");
    wrapper.unmount();
  });

  it("switches v-model tabs without links", async () => {
    const { wrapper } = await mountWithApp(TabNav, {
      props: { label: "Modus", modelValue: "a", tabs: [{ id: "a", label: "A" }, { id: "b", label: "B" }] },
    });
    await wrapper.findAll("button")[1]!.trigger("click");
    expect(wrapper.emitted("update:modelValue")).toEqual([["b"]]);
    wrapper.unmount();
  });
});
