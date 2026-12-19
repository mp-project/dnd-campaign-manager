import type { GuideCampaignFile, GuideKind, ImportGuide } from "./guide";

/** The ready ZIP file of a whole campaign. */
export const CAMPAIGN_EXAMPLE = "example-campaign.zip";

/** How a storyline, its scenes and its canvas belong together, in the order shown. */
export const STORYLINE_RULES = ["storyline", "acts", "scenes", "outcomes", "ways", "conditions", "effects", "variants", "canvas"] as const;

/** The data files that make up a storyline, as the example shows them. */
const STORYLINE_FILES = ["flags", "storylines", "storyline-sections", "storyline-section-positions"] as const;

/** Every data file of a whole campaign in the order it is written: the kinds and the files only a campaign brings. */
export function campaignFiles(guide: ImportGuide): (GuideKind | GuideCampaignFile)[] {
  const { order, files } = guide.campaign;

  return [...guide.kinds, ...files].sort((first, second) => order.indexOf(first.contentType) - order.indexOf(second.contentType));
}

/** The places of the files in the ZIP file of a campaign, drawn as a tree. */
export function campaignLayout(guide: ImportGuide): string {
  const names = [guide.media.dataFile, ...campaignFiles(guide).map((file) => file.contentType)];

  return [
    "import.zip",
    "├── manifest.json",
    "├── data/",
    ...names.map((name, index) => `│   ${index === names.length - 1 ? "└──" : "├──"} ${name}.json`),
    "└── media/",
    "    └── …",
  ].join("\n");
}

/** A short piece of each file of a storyline, from the example campaign: one flag, one way, one scene, two places. */
export function storylineExample(guide: ImportGuide): { file: string; records: Record<string, unknown>[] }[] {
  const records = guide.campaign.example.files;
  const [storyline] = records.storylines ?? [];
  const first = (file: string, count: number) => (records[file] ?? []).slice(0, count);

  return STORYLINE_FILES.map((file) => {
    if (file === "storylines" && storyline) {
      const list = (name: string) => (Array.isArray(storyline[name]) ? storyline[name] : []);

      return { file, records: [{ ...storyline, acts: list("acts").slice(0, 1), routes: list("routes").slice(0, 1), connections: list("connections").slice(0, 1) }] };
    }
    return { file, records: first(file, file === "storyline-sections" || file === "flags" ? 1 : 2) };
  });
}
