/**
 * The layouts of the other templates for `template-pdfs.ts`, in the look of the character sheet: one
 * function per template, each answering the content of its pages.
 */
import type { TemplateId } from "../src/modules/guides/templates/catalog.ts";
import { characterPages } from "./template-character-sheet.ts";
import { sheetParts, type SheetTexts } from "./template-parts.ts";

type Layout = (texts: SheetTexts) => string[];

/** What several layouts share: the head of the first page with the name on its banner, and that of the others. */
function common(texts: SheetTexts) {
  const parts = sheetParts(texts);
  const { text, field, head, labelled, mark, written } = parts;
  const { title, logo, escape } = texts;
  const heading = head(`<img src="${logo}" alt="Questaria" style="height:9.5mm">`, `<h1>${escape(title)}</h1>`);
  const banner = (id: string) => `<div class="banner" data-frame="banner">${field(id, { size: 14, style: "flex:1" })}<span class="tiny">${text(id.replace(".", ".fields."))}</span></div>`;
  const facts = (fields: readonly [id: string, span: number][], className = "fill") => `<div class="facts ${className}" data-frame="notch">${fields.map(([id, span]) => labelled(id, span)).join("")}</div>`;
  const beside = (name: string, right: string) => `<div class="row" style="align-items:stretch"><div class="stack" style="width:88mm;gap:1.5mm">${heading}${banner(name)}</div>${right}</div>`;
  const opening = (name: string, fields: readonly [id: string, span: number][]) => beside(name, facts(fields));
  /** A line and a longer text beside the name. */
  const openingWith = (name: string, line: string, long: string) =>
    beside(name, `<div class="panel fill" data-frame="notch" style="padding-top:1.6mm">${field(line, { className: "lined", style: "height:5.6mm;flex:none" })}<span class="tiny">${text(line.replace(".", ".fields."))}</span>${written(long, "flex:1;padding-top:0.6mm")}</div>`);
  const next = head(`<p class="caption" style="font-size:12pt;color:var(--color-brand)">${escape(title)}</p>`, mark);
  const row = (...content: string[]) => `<div class="row fill">${content.join("")}</div>`;
  /** A band of panels under one heading. */
  const band = (id: string, body: string, className = "", style = "") =>
    `<div class="band stack ${className}" style="padding:2.2mm;gap:1.8mm;${style}"><p class="caption" style="font-size:7.6pt;color:var(--color-brand)">${text(`${id}.title`)}</p>${body}</div>`;
  const tile = (id: string, frame: string, size = 13) => `<div class="tile tall" data-frame="${frame}">${field(id, { size, align: "center" })}<span class="caption">${text(id.replace(".", ".fields."))}</span></div>`;
  const step = (number: number, body: string) => `<div class="step"><span class="number" data-frame="hexagon"><b>${number}</b></span>${body}</div>`;
  return { ...parts, heading, banner, facts, opening, openingWith, next, row, band, tile, step };
}

const sessionZero: Layout = (texts) => {
  const { opening, next, row, band, tile, panel, grid, single, field, text } = common(texts);
  return [
    `${opening("campaign.name", [["campaign.gameMaster", 12], ["campaign.rules", 7], ["campaign.startLevel", 5]])}
    ${panel("campaign", grid("campaign", ["players", "premise"]), "", "flex:3 1 0")}
    ${band(
      "tone",
      `<div class="row" style="gap:2mm">${tile("tone.combat", "hexagon", 18)}${tile("tone.exploration", "hexagon", 18)}${tile("tone.roleplay", "hexagon", 18)}</div>
      <div class="panel" data-frame="notch">${grid("tone", ["mood", "deadliness"])}</div>`,
    )}
    ${band("limits", `${row(single("limits.never"), single("limits.fade"))}${row(single("limits.ask"), single("limits.pause"))}`, "", "flex:5 1 0")}`,
    `${next}
    ${panel("organisation", grid("organisation"))}
    <div class="panel" data-frame="notch"><p class="caption">${text("rules.title")}</p>${grid("rules", ["abilityScores", "advancement"])}</div>
    <div class="panel" data-frame="notch" style="flex:3 1 0"><p class="caption">${text("rules.fields.houseRules")}</p>${field("rules.houseRules", { size: 9, className: "fill" }, "area")}</div>
    <div class="row" style="flex:2 1 0">${single("rules.sources")}${single("rules.connections")}</div>
    ${single("rules.open", "", "flex:2 1 0")}`,
  ];
};

const sessionNotes: Layout = (texts) => {
  const { heading, facts, row, panel, table, single, written, field, text } = common(texts);
  return [
    `<div class="row" style="align-items:stretch">
      <div class="stack" style="width:88mm;gap:1.5mm">${heading}
        <div class="pill" data-frame="pill" style="height:13mm;padding-left:0"><div class="round" data-frame="medal" style="width:17mm;height:13mm;padding:2.4mm">${field("session.number", { size: 15, align: "center" })}</div><span class="caption" style="font-size:8pt">${text("session.title")}</span></div></div>
      ${facts([["session.date", 6], ["session.worldDate", 6], ["session.present", 12]])}
    </div>
    ${single("story.summary", "", "height:27mm")}
    ${single("story.events", "", "flex:5 1 0")}
    <div class="row" style="flex:3 1 0">${single("story.decisions")}${single("story.threads")}</div>
    <div class="row" style="height:46mm">${panel("people", table("people"), "", "width:112mm")}${panel("rewards", `${written("rewards.experience", "height:11mm")}${written("rewards.loot", "flex:1;padding-top:1mm")}`, "fill")}</div>
    <div class="band row" style="padding:2.2mm;height:40mm">${row(single("next.lastMoment"), single("next.prepare"))}</div>`,
  ];
};

const npc: Layout = (texts) => {
  const { heading, banner, facts, row, band, panel, grid, table, single, picture, field, text } = common(texts);
  return [
    `<div class="row" style="height:78mm">
      ${picture("person.portrait", "width:62mm")}
      <div class="stack fill">${heading}${banner("person.name")}
        ${facts([["person.epithet", 6], ["person.role", 6], ["person.species", 6], ["person.place", 6], ["person.attitude", 12]])}</div>
    </div>
    ${band("core", row(single("core.wants"), single("core.hides")), "", "flex:3 1 0")}
    <div class="panel" data-frame="notch" style="flex:3 1 0"><p class="caption">${text("portrayal.title")}</p>${grid("portrayal", ["appearance", "voice"])}
      <div style="padding-top:1.4mm">${field("portrayal.line", { size: 11, align: "center", className: "lined", style: "height:7mm" })}<p class="tiny" style="text-align:center;padding-top:0.3mm">${text("portrayal.fields.line")}</p></div></div>
    ${panel("connections", table("connections"))}
    ${panel("play", grid("play"), "", "flex:4 1 0")}`,
  ];
};

const campaign: Layout = (texts) => {
  const { opening, next, row, band, step, panel, grid, table, single, written, rowsOf, slot, text } = common(texts);
  const { sheet } = texts;
  const cell = (section: string, number: string, column: string) =>
    `<div class="stack fill" style="gap:0.6mm"><span class="tiny">${text(`${section}.fields.${column}`)}</span>${slot(`${section}.${number}.${column}`, `${number}: ${sheet(`${section}.fields.${column}`)}`, { size: 9, className: "tint fill" }, "area")}</div>`;
  const faction = (number: string) =>
    `<div class="card fill" data-frame="notch" style="padding:2.6mm 3mm">${slot(`factions.${number}.name`, `${number}: ${sheet("factions.fields.name")}`, { size: 11, className: "lined", style: "height:7mm;flex:none" })}<span class="tiny">${text("factions.fields.name")}</span>${["wants", "has", "fears"].map((column) => cell("factions", number, column)).join("")}</div>`;
  return [
    `${opening("premise.name", [["premise.tone", 12]])}
    ${single("premise.text", "", "flex:3 1 0")}
    <div class="panel" data-frame="villain" style="flex:3 1 0"><p class="caption">${text("villain.title")}</p>${grid("villain")}</div>
    ${band("plan", `<div class="steps">${[1, 2, 3, 4].map((number) => step(number, written(`plan.step${number}`, "flex:1"))).join("")}</div>`, "", "flex:5 1 0")}
    ${panel("opening", grid("opening"), "", "flex:4 1 0")}`,
    `${next}
    ${band("factions", row(...rowsOf("factions").map(faction)), "", "flex:4 1 0")}
    <div class="row" style="flex:5 1 0">${panel("places", table("places"), "fill")}${panel("people", table("people"), "fill")}</div>
    ${panel("acts", `<div class="steps">${rowsOf("acts").map((number) => step(Number(number), `${cell("acts", number, "question")}${cell("acts", number, "turn")}`)).join("")}</div>`, "", "flex:4 1 0")}
    <div class="row" style="flex:3 1 0">${single("hooks.quests")}${single("hooks.characters")}</div>`,
  ];
};

const encounter: Layout = (texts) => {
  const { openingWith, next, row, band, tile, panel, table, single, slot, text } = common(texts);
  const medal = (at: string, column: string) => `<div class="value" data-frame="medal">${slot(`initiative.${at}.${column}`, `${at}: ${text(`initiative.fields.${column}`)}`, { size: 10, align: "center" })}</div>`;
  return [
    `${openingWith("encounter.name", "encounter.place", "encounter.trigger")}
    <div class="row" style="flex:2 1 0">${single("encounter.partyWants")}${single("encounter.foesWant")}</div>
    ${panel("foes", table("foes"))}
    ${band("rating", `<div class="row" style="gap:2mm">${tile("rating.party", "notch")}${tile("rating.experience", "hexagon")}${tile("rating.difficulty", "crest")}</div>`)}
    ${band("terrain", row(single("terrain.cover"), single("terrain.danger"), single("terrain.usable")), "", "flex:3 1 0")}
    ${single("course.tactics", "", "flex:2 1 0")}
    <div class="row" style="flex:2 1 0">${single("course.retreat")}${single("course.twist")}</div>`,
    `${next}
    ${panel("initiative", table("initiative", medal), "", "flex:3 1 0")}
    ${band("aftermath", `${single("aftermath.reward", "", "height:22mm")}${row(single("aftermath.victory"), single("aftermath.defeat"), single("aftermath.escape"))}`, "", "flex:1 1 0")}`,
  ];
};

const backstory: Layout = (texts) => {
  const { heading, banner, facts, next, panel, grid, picture } = common(texts);
  return [
    `<div class="row" style="height:72mm">
      ${picture("character.portrait", "width:52mm")}
      <div class="stack fill">${heading}${banner("character.name")}
        ${facts([["character.player", 12], ["character.species", 6], ["character.class", 6], ["character.background", 12]])}</div>
    </div>
    ${panel("origin", grid("origin"), "", "flex:4 1 0")}
    ${panel("departure", grid("departure"), "", "flex:3 1 0")}`,
    `${next}
    ${panel("personality", grid("personality"), "", "flex:4 1 0")}
    ${panel("connections", grid("connections"), "", "flex:4.5 1 0")}`,
  ];
};

const dmScreen: Layout = (texts) => {
  const { next, panel, written } = common(texts);
  const rules = (id: string, style = "") => panel(id, `<div class="rules">${texts.rules(id)}</div>`, "fill", style);
  return [
    `${next}<div class="row fill">${rules("checks")}${rules("fight")}${rules("danger")}</div>`,
    `${next}<div class="row fill">${rules("conditions1")}${rules("conditions2")}${rules("conditions3")}</div>`,
    `${next}<div class="row fill">${rules("rests", "flex:5 1 0")}<div class="stack" style="flex:7 1 0">${panel("houseRules", written("houseRules.text", "flex:1"), "fill")}</div></div>`,
  ];
};

export const LAYOUTS: Record<TemplateId, Layout> = { characterSheet: characterPages, sessionZero, sessionNotes, npc, campaign, encounter, backstory, dmScreen };
