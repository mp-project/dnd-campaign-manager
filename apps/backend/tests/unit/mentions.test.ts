import { mentionsIn, replaceMentions, replaceMentionsDeep } from "#core/text/mentions";

describe("mentions in text", () => {
  const text = "Mit @[Mara](npc:abc-1) und @[Jorin](user:u_2), nicht @[kaputt](npc abc).";

  it("finds every mention", () => {
    expect(mentionsIn(text)).toEqual([
      { name: "Mara", type: "npc", id: "abc-1" },
      { name: "Jorin", type: "user", id: "u_2" },
    ]);
  });

  it("names another id, keeps it or leaves only the name", () => {
    expect(replaceMentions(text, (mention) => (mention.type === "user" ? null : "neu"))).toBe(
      "Mit @[Mara](npc:neu) und Jorin, nicht @[kaputt](npc abc).",
    );
    expect(replaceMentions(text, (mention) => mention.id)).toBe(text);
  });

  it("reaches every string of a record and leaves other values alone", () => {
    const at = new Date(0);

    expect(replaceMentionsDeep({ a: [text, 3], b: { c: "@[X](spell:y)" }, at, none: null }, () => null)).toEqual({
      a: ["Mit Mara und Jorin, nicht @[kaputt](npc abc).", 3],
      b: { c: "X" },
      at,
      none: null,
    });
  });
});
