import { describe, expect, it } from "vitest";

import type { MessageKey } from "@/core/i18n/keys";
import type { NavItem } from "@/core/modules";
import {
  accountLinks,
  campaignBottomTargets,
  campaignEntries,
  groupOf,
  neighbourLinks,
  playerBottomTargets,
  playerEntries,
} from "@/core/navigation/navigation";

const t = (key: MessageKey) => `t:${key}`;
const all = () => true;
const label = "common.nav.more" as MessageKey;

function campaign(id: string, section: Extract<NavItem, { area: "campaign" }>["section"], order: number, extra: object = {}): NavItem {
  return { id, area: "campaign", section, order, label, icon: "nav-orte", route: id, ...extra } as NavItem;
}

const items: NavItem[] = [
  { id: "dashboard", area: "account", order: 10, label, icon: "nav-dashboard", route: "dashboard" },
  campaign("settings", "manage", 20, { permission: "campaigns.update" }),
  campaign("persons", "world", 20),
  campaign("locations", "world", 10),
  campaign("overview", "start", 10),
  campaign("sessions", "play", 20, { mobile: true }),
  campaign("notes", "play", 30, { mobile: true }),
  campaign("characters", "play", 10, { mobile: true }),
  campaign("spells", "compendium", 10),
];

const ids = (entries: ReturnType<typeof campaignEntries>) =>
  entries.map((entry) =>
    entry.kind === "group" ? `${entry.id}[${entry.links.map((link) => link.id).join(",")}]` : entry.kind === "link" ? entry.link.id : "|",
  );

describe("navigation from module entries", () => {
  it("orders the campaign's sections, groups content and separates blocks", () => {
    expect(ids(campaignEntries(items, all, t, "seg"))).toEqual([
      "overview",
      "world[locations,persons]",
      "compendium[spells]",
      "|",
      "characters",
      "sessions",
      "notes",
      "|",
      "settings",
    ]);
  });

  it("leaves out what the viewer may not use, with its divider and empty groups", () => {
    const visible = (item: NavItem) => item.permission !== "campaigns.update" && item.id !== "spells";
    expect(ids(campaignEntries(items, visible, t, "seg"))).toEqual([
      "overview",
      "world[locations,persons]",
      "|",
      "characters",
      "sessions",
      "notes",
    ]);
  });

  it("links campaign entries with the campaign and translates labels", () => {
    const [overview] = campaignEntries(items, all, t, "4fJ8-elaria");
    expect(overview).toEqual({
      kind: "link",
      link: { id: "overview", label: "t:common.nav.more", icon: "nav-orte", to: { name: "overview", params: { campaign: "4fJ8-elaria" } } },
    });
    expect(accountLinks(items, all, t).map((link) => link.to)).toEqual([{ name: "dashboard" }]);
  });

  it("finds the group of the active entry", () => {
    expect(groupOf(items, "persons")).toBe("world");
    expect(groupOf(items, "sessions")).toBeNull();
    expect(groupOf(items, undefined)).toBeNull();
  });

  it("fills the campaign's bottom bar: overview and the marked entries, with content where some are missing", () => {
    const bar = (entries: NavItem[], isOn?: (feature: string) => boolean) =>
      campaignBottomTargets(entries, all, t, "seg", isOn).map((target) => target.id);
    expect(bar(items)).toEqual(["overview", "characters", "sessions", "notes"]);
    expect(bar(items.filter((item) => item.id !== "notes"))).toEqual(["overview", "locations", "characters", "sessions"]);
    expect(bar(items.filter((item) => item.area !== "campaign" || ["start", "compendium"].includes(item.section)))).toEqual(["overview", "spells"]);
  });

  it("lets an entry stand in for another in the bottom bar while its feature is on", () => {
    const table = campaign("table", "play", 22, { mobile: { instead: "sessions", during: "running" } });
    const bar = (on: boolean) => campaignBottomTargets([...items, table], all, t, "seg", () => on).map((target) => target.id);
    expect(bar(false)).toEqual(["overview", "characters", "sessions", "notes"]);
    expect(bar(true)).toEqual(["overview", "characters", "table", "notes"]);
  });

  it("names the pages beside the open one without those the bar has", () => {
    const bar = campaignBottomTargets(items, all, t, "seg");
    const beside = (id: string | undefined) => neighbourLinks(items, all, t, "seg", id, bar).map((target) => target.id);
    expect(beside("persons")).toEqual(["locations"]);
    expect(beside("sessions")).toEqual([]);
    expect(beside("overview")).toEqual(["settings"]);
    expect(beside(undefined)).toEqual([]);
    const player: NavItem[] = [
      { id: "home", area: "player", section: "start", order: 1, label, mobileLabel: label, icon: "nav-orte", route: "home" },
      { id: "group", area: "player", section: "start", order: 2, label, icon: "nav-orte", route: "group" },
      { id: "chronicle", area: "player", section: "play", order: 1, label, icon: "nav-orte", route: "chronicle" },
    ];
    const playerBar = playerBottomTargets(player, all, t, "seg");
    expect(neighbourLinks(player, all, t, "seg", "home", playerBar).map((target) => target.id)).toEqual(["group", "chronicle"]);
  });

  it("groups the player entries by section and fills the bottom bar section by section", () => {
    const player: NavItem[] = [
      { id: "sessions", area: "player", section: "play", order: 5, label, mobileLabel: "common.nav.game", icon: "nav-sessions", route: "sessions" },
      { id: "notes", area: "player", section: "start", order: 30, label, mobileLabel: "common.nav.account", icon: "nav-notizen", route: "notes" },
      { id: "places", area: "player", section: "start", order: 15, label, mobileLabel: "common.nav.discoveries", icon: "nav-entdeckungen", route: "places" },
      { id: "spells", area: "player", section: "compendium", order: 1, label, icon: "nav-zauber", route: "spells" },
      { id: "overview", area: "player", section: "start", order: 10, label, mobileLabel: "common.nav.world", icon: "nav-uebersicht", route: "overview" },
    ];
    expect(
      playerEntries(player, all, t, "seg").map((entry) =>
        entry.kind === "group" ? [entry.id, entry.links.map((link) => link.id)] : entry.kind === "link" ? entry.link.id : entry.id,
      ),
    ).toEqual(["overview", "places", "notes", ["game", ["sessions"]], ["compendium", ["spells"]]]);
    // Sessions come after notes although their own order is lower: start entries go first.
    expect(playerBottomTargets(player, all, t, "seg").map((link) => [link.id, link.label])).toEqual([
      ["overview", "t:common.nav.world"],
      ["places", "t:common.nav.discoveries"],
      ["notes", "t:common.nav.account"],
      ["sessions", "t:common.nav.game"],
    ]);
    expect(groupOf(player, "sessions")).toBe("game");
    expect(groupOf(player, "overview")).toBeNull();
  });
});
