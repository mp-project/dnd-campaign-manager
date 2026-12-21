/**
 * The character sheet's own layout for `template-pdfs.ts`: page 1 holds what is needed at the table,
 * page 2 the character and what they wear, page 3 their inventory, page 4 the spells.
 */
import { SKILL_ABILITIES } from "../src/core/rules/vocabulary.ts";
import { type Look, sheetParts, type SheetTexts } from "./template-parts.ts";

/** The four pages, each the content of a `.page`. */
export function characterPages(texts: SheetTexts): string[] {
  const { sheet, page, rule, title, logo, escape, section } = texts;
  const { text, slot, check, checks, field, panel, labelled, written, rowsOf, head, mark } = sheetParts(texts);
  const extra = (id: string) => `<div class="extra"><span class="tiny">${text("skills.fields.extra")}</span>${field(id, { size: 7.5, align: "center", className: "tint" })}</div>`;

  const abilities = rowsOf("abilities")
    .map(
      (ability) => `<div class="crest" data-frame="crest">
        <p class="caption">${escape(rule(`abilities.${ability}`))}</p>
        ${slot(`abilities.${ability}.modifier`, `${rule(`abilities.${ability}`)}: ${sheet("abilities.fields.modifier")}`, { size: 15, align: "center", className: "modifier" })}
        <div class="medal" data-frame="medal">${slot(`abilities.${ability}.score`, `${rule(`abilities.${ability}`)}: ${sheet("abilities.fields.score")}`, { size: 9, align: "center" })}</div>
      </div>`,
    )
    .join("");

  const checkedRows = (id: "saves" | "skills") => {
    const expertise = id === "skills";
    const columns = `grid-template-columns:3.4mm ${expertise ? "3.4mm " : ""}minmax(0,1fr) 7mm 9mm`;
    const rows = rowsOf(id)
      .map((row) => {
        const name = rule(`${expertise ? "skills" : "abilities"}.${row}`);
        const by = expertise ? ` <small>${escape(rule(`abilities.${SKILL_ABILITIES[row as keyof typeof SKILL_ABILITIES]}`).slice(0, 3))}</small>` : "";
        const label = (column: string) => `${name}: ${sheet(`${id}.fields.${column}`)}`;
        return `<div style="${columns}">${check(`${id}.${row}.proficient`, label("proficient"))}${expertise ? check(`${id}.${row}.expertise`, label("expertise"), "diamond") : ""}
          <span class="name">${escape(name)}${by}</span>
          ${slot(`${id}.${row}.extra`, label("extra"), { size: 7.5, align: "center", className: "tint" })}${slot(`${id}.${row}.bonus`, label("bonus"), { size: 9.5, align: "center", className: "tint" })}</div>`;
      })
      .join("");
    const legend = expertise ? `<div class="legend tiny"><span><i class="pip"></i>${text("skills.fields.proficient")}</span><span><i class="diamond"></i>${text("skills.fields.expertise")}</span></div>` : "";
    const heads = `<div style="display:grid;column-gap:1.2mm;${columns}" class="tiny">${expertise ? "<span></span>" : ""}<span></span><span></span><span style="text-align:center">${text(`${id}.fields.extra`)}</span><span style="text-align:center">${text(`${id}.fields.bonus`)}</span></div>`;
    return `${heads}<div class="checked">${rows}</div>${legend}`;
  };

  const pill = (body: string, label: string, after = "") => `<div class="pill" data-frame="pill"><div class="round" data-frame="medal">${body}</div><span class="caption">${label}</span>${after}</div>`;

  const attacks = `<div class="table6">
    <div class="tiny" style="grid-template-columns:5fr 2fr 5fr;padding-bottom:0.4mm"><span>${text("attacks.fields.name")}</span><span style="text-align:center">${text("attacks.fields.bonus")}</span><span>${text("attacks.fields.damage")}</span></div>
    ${rowsOf("attacks")
      .map(
        (row) => `<div style="grid-template-columns:5fr 2fr 5fr;min-height:6.6mm">${["name", "bonus", "damage"]
          .map((column) => slot(`attacks.${row}.${column}`, `${row}: ${sheet(`attacks.fields.${column}`)}`, { size: 9, className: "tint", ...(column === "bonus" && { align: "center" as const }) }))
          .join("")}</div>`,
      )
      .join("")}</div>`;

  const table = `
    <div class="row" style="align-items:stretch">
      <div class="stack" style="width:82mm;gap:1.5mm;justify-content:space-between">
        ${head(`<img src="${logo}" alt="Questaria" style="height:9.5mm">`, `<h1 style="font-size:12pt">${escape(title)}</h1>`)}
        <div class="banner" data-frame="banner">${field("basics.name", { size: 14, style: "flex:1" })}<span class="tiny">${text("basics.fields.name")}</span></div>
      </div>
      <div class="facts fill" data-frame="notch">
        ${labelled("basics.class", 5)}${labelled("basics.subclass", 5)}${labelled("basics.level", 2)}
        ${labelled("basics.species", 4)}${labelled("basics.background", 4)}${labelled("basics.alignment", 4)}
        ${labelled("basics.player", 8)}${labelled("basics.experience", 4)}
      </div>
    </div>
    <div class="row">
      <div class="stack" style="width:90mm">
        <div class="row">
          <div class="band stack" style="width:23mm;gap:1.8mm">${abilities}</div>
          <div class="stack fill">
            ${pill(field("combat.proficiencyBonus", { size: 12, align: "center" }), text("combat.fields.proficiencyBonus"), `<span class="caption" style="flex:none">${text("combat.fields.inspiration")}</span>${check("combat.inspiration.1", sheet("combat.fields.inspiration"), "diamond")}`)}
            ${panel("saves", checkedRows("saves"))}
            ${panel("skills", checkedRows("skills"))}
            ${pill(field("combat.passivePerception", { size: 12, align: "center" }), text("combat.fields.passivePerception"), extra("combat.passivePerceptionExtra"))}
          </div>
        </div>
      </div>
      <div class="stack fill">
        <div class="band stack" style="padding:2.4mm;gap:2.2mm">
          <div class="row" style="gap:2mm">
            <div class="shield" data-frame="shield">${field("combat.armorClass", { size: 24, align: "center" })}<span class="caption">${text("combat.fields.armorClass")}</span></div>
            <div class="tile" data-frame="notch">${field("combat.initiative", { size: 18, align: "center" })}<span class="caption">${text("combat.fields.initiative")}</span>${extra("combat.initiativeExtra")}</div>
            <div class="tile" data-frame="arrow" style="flex:1.12;padding:5mm 4.5mm 4.5mm 4.5mm">${field("combat.speed", { size: 13, align: "center" })}<span class="caption" style="font-size:4.9pt;letter-spacing:0">${text("combat.fields.speed")}</span></div>
          </div>
          <div class="panel" data-frame="notch" style="padding-bottom:2.6mm"><p class="caption">${escape(page("hitPoints"))}</p>
            <div class="points">${["hitPointsCurrent", "hitPointsMax", "hitPointsTemporary"].map((id, index) => `<div>${field(`combat.${id}`, { size: index ? 15 : 22, align: "center", className: "fill" })}<span class="caption">${text(`combat.fields.${id}`)}</span></div>`).join("")}</div>
          </div>
          <div class="row" style="gap:2mm">
            <div class="panel" data-frame="notch" style="width:38mm;gap:1mm"><p class="caption" style="padding:0">${text("combat.fields.hitDice")}</p>
              <div class="row" style="gap:2mm">${field("combat.hitDice", { size: 11, align: "center", className: "lined", style: "flex:1;height:6mm" })}<div style="width:13mm">${field("combat.hitDiceSpent", { size: 9, align: "center", className: "lined", style: "height:6mm" })}</div></div>
              <p class="tiny" style="text-align:right">${text("combat.fields.hitDiceSpent")}</p></div>
            <div class="panel fill" data-frame="notch" style="gap:1mm;align-items:center"><p class="caption" style="padding:0;font-size:6pt">${escape(page("deathSaves"))}</p>
              <div class="deaths"><span class="tiny">${escape(page("successes"))}</span>${checks("combat.deathSaveSuccesses", sheet("combat.fields.deathSaveSuccesses"), 3)}</div>
              <div class="deaths"><span class="tiny">${escape(page("failures"))}</span>${checks("combat.deathSaveFailures", sheet("combat.fields.deathSaveFailures"), 3)}</div></div>
          </div>
        </div>
        ${panel("attacks", attacks, "fill")}
        ${panel("languages", field("languages.text", { size: 9, className: "tint", style: "height:9.5mm" }, "area"))}
      </div>
    </div>
    <div class="row fill">
      <div class="stack" style="width:90mm">${panel("proficiencies", `<div class="row fill">${written("proficiencies.armorWeapons", "flex:1", 8.5)}${written("proficiencies.tools", "flex:1", 8.5)}</div>`, "fill")}</div>
      ${panel("features", field("features.text", { size: 8.5, className: "fill" }, "area"), "fill")}
    </div>`;

  const weight = (id: string) => `<div class="row" style="align-items:center;gap:2mm"><span class="caption">${text(`load.fields.${id}`)}</span>${field(`load.${id}`, { size: 11, align: "center", className: "tint", style: "width:20mm;height:6.4mm" })}${field("load.unit", { size: 10, className: "tint", style: "width:15mm;height:6.4mm" }, "choice")}</div>`;
  const items = rowsOf("equipment");
  const half = Math.ceil(items.length / 2);
  const itemColumns = "grid-template-columns:3.4mm minmax(0,1fr) 9mm 13mm;gap:1.4mm";
  const itemTable = (rows: readonly string[]) => `<div class="table6 fill"><div class="tiny" style="${itemColumns};padding:0"><span></span><span>${text("equipment.fields.name")}</span><span style="text-align:center">${text("equipment.fields.count")}</span><span style="text-align:center">${text("equipment.fields.weight")}</span></div>
    ${rows
      .map((row) => {
        const label = (column: string) => `${row}: ${sheet(`equipment.fields.${column}`)}`;
        return `<div style="${itemColumns};align-items:center;padding:0"><div>${check(`equipment.${row}.attuned`, label("attuned"), "diamond")}</div>${slot(`equipment.${row}.name`, label("name"), { size: 9, className: "lined", style: "height:5.6mm" })}${["count", "weight"].map((column) => slot(`equipment.${row}.${column}`, label(column), { size: 9, align: "center", className: "lined", style: "height:5.6mm" })).join("")}</div>`;
      })
      .join("")}</div>`;

  const person = `
    ${head(`<p class="caption" style="font-size:12pt;color:var(--color-brand)">${escape(title)}</p>`, mark)}
    <div class="row" style="height:150mm">
      <div class="stack" style="width:62mm">
        <div class="portrait fill" data-frame="portrait"><span class="caption" style="color:var(--color-gold)">${escape(page("portrait"))}</span>
          <div class="picture" data-field="appearance.portrait" data-kind="picture" data-label="${escape(page("choosePicture"))}"></div></div>
        ${panel("appearance", `<div class="row" style="gap:2mm">${["age", "height", "weight"].map((id) => `<div class="fill">${field(`appearance.${id}`, { align: "center", className: "lined", style: "height:6mm" })}<p class="tiny" style="text-align:center">${text(`appearance.fields.${id}`)}</p></div>`).join("")}</div>${written("appearance.looks", "flex:1;padding-top:1mm")}`, "", "height:52mm")}
      </div>
      <div class="stack fill">
        ${panel("personality", `<div class="fill" style="display:grid;grid-template-columns:1fr 1fr;gap:1.6mm 2.4mm">${["traits", "ideals", "bonds", "flaws"].map((id) => written(`personality.${id}`)).join("")}</div>`, "", "height:66mm")}
        ${panel("backstory", field("backstory.text", { size: 9, className: "fill" }, "area"), "fill")}
      </div>
    </div>
    <div class="row fill">
      ${panel("equipment", `<div class="row fill" style="gap:4mm">${itemTable(items.slice(0, half))}${itemTable(items.slice(half))}</div><div class="row" style="align-items:center;justify-content:space-between;padding-top:1.4mm"><div class="legend tiny" style="padding:0"><span><i class="diamond"></i>${text("equipment.fields.attuned")}</span></div>${weight("equipment")}</div>`, "fill")}
      <div class="coins">${["platinum", "gold", "electrum", "silver", "copper"].map((coin) => `<div><div class="coin" data-frame="coin" data-colour="coin-${coin}">${field(`coins.${coin}`, { size: 11, align: "center" })}</div><p class="tiny">${text(`coins.fields.${coin}`)}</p></div>`).join("")}</div>
    </div>`;

  const goods = rowsOf("inventory");
  const goodsColumns = "grid-template-columns:minmax(0,1fr) 10mm 14mm;gap:1.6mm";
  const goodsTable = (rows: readonly string[]) => `<div class="table6 fill"><div class="tiny" style="${goodsColumns};padding:0"><span>${text("inventory.fields.name")}</span><span style="text-align:center">${text("inventory.fields.count")}</span><span style="text-align:center">${text("inventory.fields.weight")}</span></div>
    ${rows
      .map(
        (row) => `<div style="${goodsColumns};align-items:end;padding:0">${["name", "count", "weight"]
          .map((column) => slot(`inventory.${row}.${column}`, `${row}: ${sheet(`inventory.fields.${column}`)}`, { size: 9, className: "lined", style: "height:5.4mm", ...(column !== "name" && { align: "center" as const }) }))
          .join("")}</div>`,
      )
      .join("")}</div>`;
  const quick = (row: string) => {
    const part = (column: string, look: Look, kind?: string) => `${slot(`quickAccess.${row}.${column}`, `${row}: ${sheet(`quickAccess.fields.${column}`)}`, look, kind)}<span class="tiny">${text(`quickAccess.fields.${column}`)}</span>`;
    return `<div class="card" data-frame="notch"><div>${part("name", { size: 11, className: "lined", style: "height:6.4mm" })}</div>
      <div class="row" style="gap:2mm"><div class="fill">${part("place", { size: 9, className: "lined", style: "height:5.4mm" })}</div><div style="width:9mm">${part("count", { size: 9, align: "center", className: "lined", style: "height:5.4mm" })}</div><div style="width:13mm">${part("weight", { size: 9, align: "center", className: "lined", style: "height:5.4mm" })}</div></div>
      <div>${part("note", { size: 8.5, className: "tint", style: "height:9mm" }, "area")}</div></div>`;
  };
  const halfGoods = Math.ceil(goods.length / 2);
  const bags = `
    ${head(`<p class="caption" style="font-size:12pt;color:var(--color-brand)">${escape(title)}</p>`, mark)}
    <div class="band stack" style="padding:2.4mm;gap:1.6mm"><p class="caption" style="font-size:7.6pt;color:var(--color-brand)">${text("quickAccess.title")}</p>
      <div class="cards">${rowsOf("quickAccess").map(quick).join("")}</div></div>
    ${panel(
      "inventory",
      `<div class="row fill" style="gap:5mm">${goodsTable(goods.slice(0, halfGoods))}${goodsTable(goods.slice(halfGoods))}</div>
      <div class="row" style="align-items:center;justify-content:space-between;padding-top:1.6mm"><span class="tiny">${escape(page("loadHint"))}</span>${weight("total")}</div>`,
      "fill",
    )}`;

  const spells = section("spells");
  if (spells.kind !== "spells") throw new Error("spells is no list of spells");
  const level = ({ level: grade, slots, spells: count }: (typeof spells.levels)[number]) => {
    const name = grade ? page("spellLevel").replace("{level}", String(grade)) : page("cantrips");
    const uses = slots
      ? `${slot(`spells.${grade}.total`, `${name}: ${sheet("spells.fields.total")}`, { size: 10, align: "center", className: "tint" })}<div class="deaths" style="gap:1mm">${checks(`spells.${grade}.used`, `${name}: ${sheet("spells.fields.used")}`, slots)}</div>`
      : "";
    const lines = Array.from({ length: count }, (_, index) => {
      const at = `spells.${grade}.${index + 1}`;
      const prepared = grade ? check(`${at}.prepared`, `${name}, ${index + 1}: ${sheet("spells.fields.prepared")}`) : "";
      return `<div>${prepared}${slot(`${at}.name`, `${name}, ${index + 1}: ${sheet("spells.fields.name")}`, { size: 8.5, className: "lined" })}</div>`;
    }).join("");
    return `<div class="level" style="flex:${count + 2} 1 0"><div class="level-head" data-frame="pill"><span class="number" data-frame="hexagon"><b>${grade}</b></span><span class="caption">${escape(name)}</span>${uses}</div><div class="lines">${lines}</div></div>`;
  };
  const columns = [spells.levels.slice(0, 3), spells.levels.slice(3, 6), spells.levels.slice(6)];
  const magic = (id: string, frame: string, more = "") => `<div class="tile" data-frame="${frame}" style="height:25mm;padding-top:4mm">${id === "ability" ? field("spellcasting.ability", { size: 11, className: "lined", style: "width:34mm;flex:none;height:8mm;margin:2mm 0 1.4mm" }, "choice") : field(`spellcasting.${id}`, { size: 18, align: "center" })}<span class="caption">${text(`spellcasting.fields.${id}`)}</span>${more}</div>`;
  const magicPage = `
    ${head(`<p class="caption" style="font-size:12pt;color:var(--color-brand)">${escape(title)}</p>`, mark)}
    <div class="band row" style="padding:2mm 4mm;gap:6mm">${magic("ability", "notch")}${magic("saveDc", "hexagon", extra("spellcasting.saveDcExtra"))}${magic("attackBonus", "hexagon", extra("spellcasting.attackBonusExtra"))}</div>
    <div class="legend tiny" style="padding:0"><span><i class="tint" style="width:5mm;height:3mm"></i>${text("spells.fields.total")}</span><span><i class="pip"></i>${text("spells.fields.used")} / ${text("spells.fields.prepared")}</span></div>
    <div class="row fill" style="gap:4mm">${columns.map((levels) => `<div class="stack fill" style="gap:2.2mm">${levels.map(level).join("")}</div>`).join("")}</div>`;

  return [table, person, bags, magicPage];
}
