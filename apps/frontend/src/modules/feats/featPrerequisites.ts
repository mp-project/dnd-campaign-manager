import type { Ability } from "@/core/rules/vocabulary";
import { numberOf } from "@/core/ui/formRows";

import type { FullFeat } from "./api";

/**
 * The prerequisites of a feat as the editor holds them: a group ("all of" or "one of") of rows,
 * each a condition (ability score, proficiency, class, species, feat, spellcasting, level, a
 * fact of the campaign) or a nested group, each of them negatable. `groupOf` reads the tree the API
 * stores, `prerequisitesOf` turns the group back into it (null without rows), `checkPrerequisites`
 * applies the API's rules at the rows' fields.
 */

type Node = NonNullable<FullFeat["prerequisites"]>;

export const CONDITION_TYPES = ["ABILITY_MIN", "PROFICIENCY", "CLASS", "SPECIES", "FEAT", "SPELLCASTING", "LEVEL", "CUSTOM"] as const;
type ConditionType = (typeof CONDITION_TYPES)[number];
/** Proficiencies the editor names (`feats.proficiencies.*`); stored others stay as they are. */
export const KNOWN_PROFICIENCIES = ["armor.light", "armor.medium", "armor.heavy", "armor.shield", "weapon.simple", "weapon.martial"] as const;
/** Groups nest at most this deep in the editor; negations count as levels too (`DEPTH_MAX`). */
export const GROUP_MAX_DEPTH = 3;
const NODES_MAX = 50;
/** The API's deepest tree (root 1, a negation one level of its own). */
const DEPTH_MAX = 6;
const KEY_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;

export type GroupForm = { mode: "ALL" | "ANY"; rows: PrerequisiteRow[] };
export type PrerequisiteRow = {
  /** Stable within the form (keys of the list), never sent. */
  id: string;
  type: ConditionType | "GROUP";
  negated: boolean;
  ability: Ability;
  minimum: string;
  proficiency: string;
  assetId: string | null;
  minimumLevel: string;
  level: string;
  customKey: string;
  description: string;
  group: GroupForm;
};

/** A row id not used in `rows` yet. */
function freeId(prefix: string, rows: readonly PrerequisiteRow[]): string {
  const used = new Set(rows.map((row) => row.id));
  let index = rows.length;
  while (used.has(`${prefix}.${index}`)) index += 1;
  return `${prefix}.${index}`;
}

export function blankRow(prefix: string, rows: readonly PrerequisiteRow[], type: PrerequisiteRow["type"] = "ABILITY_MIN"): PrerequisiteRow {
  return {
    id: freeId(prefix, rows),
    type,
    negated: false,
    ability: "str",
    minimum: "13",
    proficiency: "armor.light",
    assetId: null,
    minimumLevel: "",
    level: "4",
    customKey: "",
    description: "",
    group: { mode: "ANY", rows: [] },
  };
}

const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

function rowOf(node: Node, id: string): PrerequisiteRow {
  const row = blankRow(id, []);
  row.id = id;
  switch (node.type) {
    case "NOT": {
      const inner = rowOf(node.child, id);
      return { ...inner, negated: !inner.negated };
    }
    case "ALL":
    case "ANY":
      return { ...row, type: "GROUP", group: { mode: node.type, rows: node.children.map((child, index) => rowOf(child, `${id}.${index}`)) } };
    case "ABILITY_MIN":
      return { ...row, type: node.type, ability: node.ability, minimum: String(node.minimum) };
    case "PROFICIENCY":
      return { ...row, type: node.type, proficiency: node.proficiency };
    case "CLASS":
      return { ...row, type: node.type, assetId: node.assetId, minimumLevel: text(node.minimumLevel) };
    case "SPECIES":
    case "FEAT":
      return { ...row, type: node.type, assetId: node.assetId };
    case "SPELLCASTING":
      return { ...row, type: node.type };
    case "LEVEL":
      return { ...row, type: node.type, level: String(node.minimumCharacterLevel) };
    case "CUSTOM":
      return { ...row, type: node.type, customKey: node.key, description: node.description };
  }
}

/** The stored tree as the editor's top group: a group stays one, a single condition becomes its only row. */
export function groupOf(node: Node | null): GroupForm {
  if (!node) return { mode: "ALL", rows: [] };
  const row = rowOf(node, "p");
  return row.type === "GROUP" && !row.negated ? row.group : { mode: "ALL", rows: [{ ...row, id: "p.0" }] };
}

function nodeOf(row: PrerequisiteRow): Node {
  const node = ((): Node => {
    switch (row.type) {
      case "GROUP":
        return { type: row.group.mode, children: row.group.rows.map(nodeOf) };
      case "ABILITY_MIN":
        return { type: row.type, ability: row.ability, minimum: numberOf(row.minimum) ?? 0 };
      case "PROFICIENCY":
        return { type: row.type, proficiency: row.proficiency.trim() };
      case "CLASS": {
        const level = numberOf(row.minimumLevel);
        return { type: row.type, assetId: row.assetId ?? "", ...(level === null ? {} : { minimumLevel: level }) };
      }
      case "SPECIES":
      case "FEAT":
        return { type: row.type, assetId: row.assetId ?? "" };
      case "SPELLCASTING":
        return { type: row.type };
      case "LEVEL":
        return { type: row.type, minimumCharacterLevel: numberOf(row.level) ?? 0 };
      case "CUSTOM":
        return { type: row.type, key: row.customKey.trim(), description: row.description.trim() };
    }
  })();
  return row.negated ? { type: "NOT", child: node } : node;
}

/** The tree as the API takes it: null without conditions, a single condition without a group around it. */
export function prerequisitesOf(group: GroupForm): Node | null {
  if (group.rows.length === 0) return null;
  if (group.rows.length === 1) return nodeOf(group.rows[0]!);
  return { type: group.mode, children: group.rows.map(nodeOf) };
}

/** How many nodes the API will count in the tree it gets (negations and the group around several rows included). */
function nodesOf(node: Node): number {
  if ("children" in node) return 1 + node.children.reduce((sum, child) => sum + nodesOf(child), 0);
  if ("child" in node) return 1 + nodesOf(node.child);
  return 1;
}

/** How deep the API will find the tree (root 1). */
function depthOf(node: Node): number {
  if ("children" in node) return 1 + Math.max(0, ...node.children.map(depthOf));
  if ("child" in node) return 1 + depthOf(node.child);
  return 1;
}

type Issue = { key: string; params?: Record<string, number> };

/**
 * The API's rules for the prerequisites, at `prerequisites.<index>.<index>….<field>` (a row's
 * place in its groups): the values each condition needs and groups that aren't empty.
 */
export function checkPrerequisites(group: GroupForm, featAssetId: string | null): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const set = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const required: Issue = { key: "required" };
  const whole = (value: string, min: number, max: number, need: boolean): Issue | null => {
    const number = numberOf(value);
    if (number === null) return need ? required : null;
    return !Number.isInteger(number) || number < min || number > max ? { key: "range", params: { min, max } } : null;
  };
  const tooLong = (value: string, max: number): Issue | null => (value.trim().length > max ? { key: "tooLong", params: { max } } : null);

  const visit = (rows: readonly PrerequisiteRow[], prefix: string) =>
    rows.forEach((row, index) => {
      const path = `${prefix}.${index}`;
      switch (row.type) {
        case "GROUP":
          if (row.group.rows.length === 0) set(`${path}.group`, { key: "groupEmpty" });
          visit(row.group.rows, path);
          break;
        case "ABILITY_MIN":
          set(`${path}.minimum`, whole(row.minimum, 1, 30, true));
          break;
        case "PROFICIENCY":
          set(`${path}.proficiency`, row.proficiency.trim() ? tooLong(row.proficiency, 100) : required);
          break;
        case "CLASS":
          set(`${path}.assetId`, row.assetId ? null : required);
          set(`${path}.minimumLevel`, whole(row.minimumLevel, 1, 20, false));
          break;
        case "SPECIES":
          set(`${path}.assetId`, row.assetId ? null : required);
          break;
        case "FEAT":
          set(`${path}.assetId`, !row.assetId ? required : row.assetId === featAssetId ? { key: "selfPrerequisite" } : null);
          break;
        case "LEVEL":
          set(`${path}.level`, whole(row.level, 1, 20, true));
          break;
        case "CUSTOM":
          set(`${path}.customKey`, KEY_PATTERN.test(row.customKey.trim()) ? null : { key: "key" });
          set(`${path}.description`, row.description.trim() ? tooLong(row.description, 500) : required);
          break;
        default:
          break;
      }
    });

  visit(group.rows, "prerequisites");
  const tree = prerequisitesOf(group);
  if (tree && nodesOf(tree) > NODES_MAX) set("prerequisites", { key: "rowsMax", params: { max: NODES_MAX } });
  if (tree && depthOf(tree) > DEPTH_MAX) set("prerequisites", { key: "tooDeep" });
  return issues;
}
