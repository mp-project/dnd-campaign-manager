import { contentTextsBelow, contentTextsOf, line, markdown, withContentTexts } from "#core/content/contentTexts";

const FIELDS = {
  description: markdown(50_000),
  "sections.*.title": line(160),
  "sections.*.content": markdown(20_000),
  "tracks.*.values.*.value": line(100),
  "prerequisites.**.description": line(500),
};

const ROW = {
  code: "wachsam",
  description: "Du bist immer auf der Hut.",
  sections: [
    { key: "rules", title: "Regeltext", content: "Bonus auf Initiative." },
    { key: "a/b~c", title: "Beispiel", content: "" },
  ],
  tracks: [{ key: "dice", values: [{ level: 1, value: "1W6" }, { level: 5, value: "Unbegrenzt" }, { level: 9, value: "FIRE" }] }],
  prerequisites: { type: "ALL", children: [{ type: "TEXT", description: "Stufe vier" }, { type: "ANY", children: [{ description: "Magiekundig" }] }] },
};

describe("content texts", () => {
  it("finds the texts of a row where its type says they lie, in that order, without numbers, dice and codes", () => {
    const texts = contentTextsOf(ROW, FIELDS);

    expect(texts.map(({ path, value }) => [path, value])).toEqual([
      ["description", "Du bist immer auf der Hut."],
      ["sections/key:rules/title", "Regeltext"],
      ["sections/key:a~1b~0c/title", "Beispiel"],
      ["sections/key:rules/content", "Bonus auf Initiative."],
      ["tracks/key:dice/values/level:5/value", "Unbegrenzt"],
      ["prerequisites/children/#0/description", "Stufe vier"],
      ["prerequisites/children/#1/children/#0/description", "Magiekundig"],
    ]);
    expect(texts[3]).toMatchObject({ pattern: "sections.*.content", within: ["Regeltext"], kind: "markdown", maxLength: 20_000 });
  });

  it("puts each text back, also once the list was reordered, and leaves the rest and the original alone", () => {
    const texts = {
      "sections/key:a~1b~0c/title": "Example",
      "sections/key:gone/title": "Gone",
      "tracks/key:dice/values/level:5/value": "Unlimited",
      "prerequisites/children/#1/children/#0/description": "Spellcaster",
      "code/x": "nothing",
    };
    const shown = withContentTexts({ ...ROW, sections: [...ROW.sections].reverse() }, texts);

    expect(shown.sections.map((section) => section.title)).toEqual(["Example", "Regeltext"]);
    expect(shown.tracks[0]?.values[1]?.value).toBe("Unlimited");
    expect(JSON.stringify(shown.prerequisites)).toContain("Spellcaster");
    expect(shown.code).toBe("wachsam");
    expect(ROW.sections[1]?.title).toBe("Beispiel");
    expect(withContentTexts(ROW, {})).toBe(ROW);
  });

  it("keeps elements with the same key apart and cuts a part's texts out", () => {
    const row = { sections: [{ key: "same", title: "Eins" }, { key: "same", title: "Zwei" }] };
    const [, second] = contentTextsOf(row, FIELDS);

    expect(withContentTexts(row, { [second?.path as string]: "Two" }).sections.map((section) => section.title)).toEqual(["Eins", "Two"]);
    expect(contentTextsBelow({ "statBlock/traits/key:bite/name": "Bite", description: "x" }, "statBlock")).toEqual({ "traits/key:bite/name": "Bite" });
  });
});
