import type { Locale } from "@dnd/i18n";

import { pick, type Random } from "@/modules/characters/random/picks";

const words = (text: string) => text.split(" ");

/** German tavern names agree with the noun's gender: "Zum Goldenen Krug", "Zur Durstigen Gans". */
const TAVERNS_DE = {
  adjectives: words(
    "Goldenen Silbernen Rostigen Lachenden Schlafenden Tanzenden Durstigen Grünen Roten Schwarzen Alten Krummen Singenden Wilden Müden Fröhlichen Blinden Grauen Eisernen Gefleckten",
  ),
  masculine: words("Krug Hirsch Drachen Eber Kessel Bären Becher Ritter Mond Anker Wolf Hammer Hahn Fuchs Greif"),
  neuter: words("Fass Einhorn Horn Hufeisen Rad Schwert Lamm Pony Fässchen Licht"),
  feminine: words("Gans Laterne Harfe Krone Eiche Ziege Glocke Katze Kanne Schänke Rose Möwe"),
};

const TAVERNS_EN = {
  adjectives: words(
    "Gilded Rusty Laughing Sleeping Dancing Thirsty Green Red Black Old Crooked Singing Wild Weary Merry Blind Grey Iron Prancing Drunken",
  ),
  nouns: words(
    "Tankard Stag Dragon Boar Kettle Bear Goblet Knight Moon Anchor Wolf Hammer Rooster Fox Griffin Barrel Unicorn Horn Horseshoe Lantern Harp Crown Oak Goat Bell Cat Rose Gull Pony",
  ),
};

const PLACES = {
  de: {
    first: words("Dorn Eschen Falken Gold Grau Hasel Kalt Krähen Linden Moor Nebel Raben Salz Schatten Silber Stein Tannen Weiden Wolfs Eber Birken Sturm"),
    last: words("bach berg brück dorf feld furt grund hain heim hof hausen kamp mark moor ried rode see stein tal wald wacht"),
  },
  en: {
    first: words("Thorn Ash Hawk Gold Grey Hazel Cold Crow Lin Moor Mist Raven Salt Shadow Silver Stone Pine Willow Wolf Boar Birch Storm Oak Elder"),
    last: words("wick brook ford hollow field moor stead ton bury dale gate haven mere ridge vale wood watch hill crest fall"),
  },
} as const;

/** A tavern name in the language: "Zum Lachenden Hirsch", "The Thirsty Goose". */
export function tavernName(locale: Locale, random: Random): string {
  if (locale === "en") return `The ${pick(TAVERNS_EN.adjectives, random)} ${pick(TAVERNS_EN.nouns, random)}`;
  const gender = pick(["masculine", "neuter", "feminine"] as const, random, (entry) => TAVERNS_DE[entry].length) ?? "masculine";
  const adjective = pick(TAVERNS_DE.adjectives, random) ?? "";
  const noun = pick(TAVERNS_DE[gender], random) ?? "";
  return `${gender === "feminine" ? "Zur" : "Zum"} ${adjective} ${noun}`;
}

/** A place name in the language: "Krähenfurt", "Ravenwick". */
export function placeName(locale: Locale, random: Random): string {
  const parts = PLACES[locale === "en" ? "en" : "de"];
  const first = pick(parts.first, random) ?? "";
  const last = pick(parts.last, random) ?? "";
  return `${first}${last}`;
}

/** `count` different names from `make`, or fewer when the lists run out. */
export function distinctNames(count: number, make: () => string): string[] {
  const found = new Set<string>();
  for (let attempt = 0; found.size < count && attempt < count * 20; attempt += 1) found.add(make());
  return [...found];
}
