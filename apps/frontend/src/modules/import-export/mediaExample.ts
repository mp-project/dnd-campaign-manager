import type { GuideKind, ImportGuide } from "./guide";
import type { ZipEntry } from "./zip";

/** A tiny drawing (128 × 96), so the example file holds a real picture. */
const PICTURE =
  "iVBORw0KGgoAAAANSUhEUgAAAIAAAABgAgMAAACoFJLaAAAACVBMVEXz6dJrECDJoUqRUXV1AAAACXBIWXMAAAsTAAALEwEAmpwYAAAA9klEQVRIx+3SwXWFMAxE0a+FS3A/KkELT5OpMgHs/GBFM8kebbkHPTh6vZ55Rs/H1zzgAXTMBWghQB8KQAAIYACvbEAoMESjiIAAdgBXIHgjrzwaaQT+Bpw3ssp2gSEaSYQE8/mqTPdpC0Rxn22BUdznN5gR6XP6DlA0zsp0n/YGMTeWYMyNUTRey9NP7xmgaDyXGwUxN/rvjefyvp/Gz8bj3ek0+v+AWzqN23NE2w/Y7mD0Hdwbsd1ODUbRiO00UmMGVgFXIHjju7IrAIjKGjhvXKDVIHjjqiQAovECxoDzxquSgiEaTwDwSuPANWgcBG88KiHmE0rHhfJJ6/ZEAAAAAElFTkSuQmCC";

/** The places of the files in a ZIP file with pictures, drawn as a tree. */
export function mediaLayout(guide: ImportGuide, contentType: string): string {
  return [
    "import.zip",
    "├── manifest.json",
    "├── data/",
    `│   ├── ${guide.media.dataFile}.json`,
    `│   └── ${contentType}.json`,
    "└── media/",
    `    └── ${String(guide.media.example.file.file).replace("media/", "")}`,
  ].join("\n");
}

/** A second of a soft tone as a WAV file (8 kHz, 8 bit, mono), so the example campaign holds real sound. */
function toneBytes(): Uint8Array {
  const rate = 8000;
  const bytes = new Uint8Array(44 + rate);
  const view = new DataView(bytes.buffer);
  const write = (at: number, text: string) => bytes.set(new TextEncoder().encode(text), at);

  write(0, "RIFF");
  view.setUint32(4, 36 + rate, true);
  write(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  write(36, "data");
  view.setUint32(40, rate, true);
  for (let index = 0; index < rate; index++) {
    bytes[44 + index] = 128 + Math.round(40 * Math.sin((2 * Math.PI * 220 * index) / rate) * (1 - index / rate));
  }
  return bytes;
}

/** The files of the example campaign: every data file an import reads, with the picture and the sound they name. */
export function campaignExampleEntries(guide: ImportGuide): ZipEntry[] {
  const { manifest, files } = guide.campaign.example;
  const described = (files[guide.media.dataFile] ?? []) as { file: string; mimeType: string }[];

  return [
    { path: "manifest.json", text: text(manifest) },
    ...Object.entries(files).map(([name, records]) => ({ path: `data/${name}.json`, text: text(records) })),
    ...described.map(({ file, mimeType }) => ({ path: file, bytes: mimeType.startsWith("audio/") ? toneBytes() : pictureBytes() })),
  ];
}

function pictureBytes(): Uint8Array {
  return Uint8Array.from(atob(PICTURE), (char) => char.charCodeAt(0));
}

function text(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** An entry of this kind naming the example picture. */
function recordWithPicture(guide: ImportGuide, kind: GuideKind): Record<string, unknown> {
  return { ...kind.example[0], media: [guide.media.example.assignment] };
}

/** The files of a small ZIP file that can be imported as it is: one entry with its picture. */
export function pictureExampleEntries(guide: ImportGuide, kind: GuideKind): ZipEntry[] {
  return [
    { path: "manifest.json", text: text({ format: guide.format, formatVersion: guide.formatVersion }) },
    { path: `data/${guide.media.dataFile}.json`, text: text([guide.media.example.file]) },
    { path: `data/${kind.contentType}.json`, text: text([recordWithPicture(guide, kind)]) },
    { path: String(guide.media.example.file.file), bytes: pictureBytes() },
  ];
}
