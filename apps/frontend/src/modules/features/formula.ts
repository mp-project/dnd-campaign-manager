import { ABILITIES } from "@/core/rules/vocabulary";

/**
 * Formulas of a feature (resource maximums, costs, durations, amounts of effects) as typed text and
 * as the API's value expressions: numbers, variables (`proficiencyBonus`, `level.class`,
 * `param.<key>` …), `+ - * /`, parentheses and `min`, `max`, `floor`, `ceil`. `parseFormula` turns
 * the text into an expression, `printFormula` the stored expression back into text; what parses
 * prints back as the same expression.
 */

const OPERATORS = ["ADD", "SUBTRACT", "MULTIPLY", "DIVIDE", "MIN", "MAX", "FLOOR", "CEIL"] as const;
type Operator = (typeof OPERATORS)[number];

export type Formula = { type: "CONST"; value: number } | { type: "VAR"; key: string } | { type: Operator; args: Formula[] };

const FUNCTIONS: Record<string, Operator> = { min: "MIN", max: "MAX", floor: "FLOOR", ceil: "CEIL" };
const INFIX: Record<string, Operator> = { "+": "ADD", "-": "SUBTRACT", "*": "MULTIPLY", "/": "DIVIDE" };
const SYMBOL: Partial<Record<Operator, string>> = { ADD: "+", SUBTRACT: "-", MULTIPLY: "*", DIVIDE: "/" };
const PRECEDENCE: Partial<Record<Operator, number>> = { ADD: 1, SUBTRACT: 1, MULTIPLY: 2, DIVIDE: 2 };

/** Values every feature may use; its parameters, tables and resources add their own. */
export const CONTEXT_VARIABLES: readonly string[] = [
  "level.character",
  "level.class",
  "level.source",
  "proficiencyBonus",
  ...ABILITIES.flatMap((ability) => [`ability.${ability}`, `ability.${ability}.modifier`]),
];

export type FormulaIssue = { key: "formula" } | { key: "unknownVariable"; params: { name: string } };

type Token = { kind: "number"; value: number } | { kind: "name"; value: string } | { kind: "symbol"; value: string };

/**
 * The tokens of a formula. A decimal comma (`1,5`) counts only outside a function's parentheses:
 * there the comma separates the arguments, so `max(1,2)` is two numbers, not 1.2.
 */
function tokens(text: string): Token[] | null {
  const result: Token[] = [];
  const pattern = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_.]*)|([-+*/(),]))/y;
  // Open parentheses, innermost last: whether each belongs to a function call.
  const calls: boolean[] = [];
  let at = 0;
  while (at < text.length) {
    if (/^\s*$/.test(text.slice(at))) break;
    pattern.lastIndex = at;
    const match = pattern.exec(text);
    if (!match) return null;
    at = pattern.lastIndex;
    if (match[1] !== undefined) {
      let number = match[1];
      const decimal = !calls.at(-1) && !number.includes(".") ? /^,(\d+)/.exec(text.slice(at)) : null;
      if (decimal) {
        number = `${number}.${decimal[1]}`;
        at += decimal[0].length;
      }
      result.push({ kind: "number", value: Number(number) });
    } else if (match[2] !== undefined) result.push({ kind: "name", value: match[2] });
    else {
      const symbol = match[3]!;
      if (symbol === "(") calls.push(result.at(-1)?.kind === "name");
      if (symbol === ")") calls.pop();
      result.push({ kind: "symbol", value: symbol });
    }
  }
  return result;
}

/** The expression of a typed formula; null when it isn't one (empty, broken, a stray sign). */
export function parseFormula(text: string): Formula | null {
  const list = tokens(text);
  if (!list?.length) return null;
  let at = 0;
  const peek = () => list[at];
  const isSymbol = (value: string) => peek()?.kind === "symbol" && peek()!.value === value;

  function sum(): Formula | null {
    let left = product();
    while (left && (isSymbol("+") || isSymbol("-"))) {
      const operator = INFIX[(list![at++] as { value: string }).value]!;
      const right = product();
      if (!right) return null;
      // `a - b - c` stays one subtraction, as it prints.
      left = left.type === operator && "args" in left && !grouped.has(left) ? { type: operator, args: [...left.args, right] } : { type: operator, args: [left, right] };
    }
    return left;
  }

  function product(): Formula | null {
    let left = unary();
    while (left && (isSymbol("*") || isSymbol("/"))) {
      const operator = INFIX[(list![at++] as { value: string }).value]!;
      const right = unary();
      if (!right) return null;
      left = left.type === operator && "args" in left && !grouped.has(left) ? { type: operator, args: [...left.args, right] } : { type: operator, args: [left, right] };
    }
    return left;
  }

  function unary(): Formula | null {
    if (isSymbol("-")) {
      at += 1;
      const inner = unary();
      if (!inner) return null;
      if (inner.type === "CONST") return { type: "CONST", value: -inner.value };
      // Its own node, as it prints (`-x - y` is (0 - x) - y, not 0 - x - y).
      const negated: Formula = { type: "SUBTRACT", args: [{ type: "CONST", value: 0 }, inner] };
      grouped.add(negated);
      return negated;
    }
    return atom();
  }

  /** Parenthesized groups keep their own node, so `(a + b) + c` doesn't flatten. */
  const grouped = new WeakSet<Formula>();

  function atom(): Formula | null {
    const token = list![at];
    if (!token) return null;
    if (token.kind === "number") {
      at += 1;
      return Number.isFinite(token.value) ? { type: "CONST", value: token.value } : null;
    }
    if (token.kind === "symbol" && token.value === "(") {
      at += 1;
      const inner = sum();
      if (!inner || !isSymbol(")")) return null;
      at += 1;
      grouped.add(inner);
      return inner;
    }
    if (token.kind === "name") {
      at += 1;
      const operator = FUNCTIONS[token.value.toLowerCase()];
      if (!isSymbol("(")) return operator ? null : { type: "VAR", key: token.value };
      if (!operator) return null;
      at += 1;
      const args: Formula[] = [];
      for (;;) {
        const arg = sum();
        if (!arg) return null;
        args.push(arg);
        if (isSymbol(",")) {
          at += 1;
          continue;
        }
        if (isSymbol(")")) {
          at += 1;
          break;
        }
        return null;
      }
      if ((operator === "FLOOR" || operator === "CEIL") && args.length !== 1) return null;
      return { type: operator, args };
    }
    return null;
  }

  const result = sum();
  return result && at === list.length ? result : null;
}

/** The text of a stored expression (what `parseFormula` reads back as the same expression). */
export function printFormula(expression: unknown): string {
  return print(expression, null, false);
}

function print(expression: unknown, parent: Operator | null, right: boolean): string {
  const node = expression as { type?: unknown; args?: unknown; value?: unknown; key?: unknown } | null;
  if (node?.type === "CONST" && typeof node.value === "number") {
    return node.value < 0 && parent ? `(${node.value})` : String(node.value);
  }
  if (node?.type === "VAR" && typeof node.key === "string") return node.key;
  const operator = node?.type as Operator;
  const args = Array.isArray(node?.args) ? (node.args as unknown[]) : [];
  if (!OPERATORS.includes(operator)) return "?";
  const symbol = SYMBOL[operator];
  if (!symbol) return `${operator.toLowerCase()}(${args.map((arg) => print(arg, null, false)).join(", ")})`;
  const first = args[0] as { type?: unknown; value?: unknown } | undefined;
  if (operator === "SUBTRACT" && args.length === 2 && first?.type === "CONST" && first.value === 0 && (args[1] as { type?: unknown } | undefined)?.type !== "CONST") {
    return `-${print(args[1], "MULTIPLY", true)}`;
  }
  const text = args.map((arg, index) => print(arg, operator, index > 0)).join(` ${symbol} `);
  if (!parent) return text;
  const own = PRECEDENCE[operator]!;
  const outer = PRECEDENCE[parent] ?? 0;
  // Parentheses where the text would otherwise read as another tree.
  return own < outer || (own === outer && (right || parent === operator)) ? `(${text})` : text;
}

/** Variables an expression uses. */
function variablesOf(expression: Formula): string[] {
  if (expression.type === "VAR") return [expression.key];
  if (expression.type === "CONST") return [];
  return expression.args.flatMap(variablesOf);
}

/** The issue of a typed formula, or null when it parses and uses only the variables allowed. */
export function checkFormula(text: string, allowed: ReadonlySet<string>): FormulaIssue | null {
  const expression = parseFormula(text);
  if (!expression) return { key: "formula" };
  const unknown = variablesOf(expression).find((name) => !allowed.has(name));
  return unknown ? { key: "unknownVariable", params: { name: unknown } } : null;
}
