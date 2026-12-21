import { foldText } from "@/core/search/settledTerm";

import type { CharacterListItem } from "./api";

type Named = Pick<CharacterListItem, "classes" | "species" | "background" | "level">;

/** The classes with their levels as one line ("Kämpfer 3 · Magier 1"); unreadable ones left out. */
export function classLineOf(named: Named): string {
  return named.classes
    .filter((entry) => entry.class)
    .map((entry) => `${entry.class!.name}${entry.subclass ? ` (${entry.subclass.name})` : ""} ${entry.level}`)
    .join(" · ");
}

export function characterMatches(
  row: CharacterListItem,
  criteria: { needle: string; players: readonly string[]; playerName: (id: string | null) => string },
): boolean {
  if (criteria.players.length && !criteria.players.includes(row.playerId ?? "none")) return false;
  if (!criteria.needle) return true;
  const text = [row.name, row.summary ?? "", row.species?.name ?? "", classLineOf(row), criteria.playerName(row.playerId)].join(" ");
  return foldText(text).includes(criteria.needle);
}

export const compareCharacters = (sort: string) => (left: CharacterListItem, right: CharacterListItem) => {
  if (sort === "level" && left.level !== right.level) return right.level - left.level;
  if (sort === "updated") return right.updatedAt.localeCompare(left.updatedAt);
  return left.name.localeCompare(right.name);
};
