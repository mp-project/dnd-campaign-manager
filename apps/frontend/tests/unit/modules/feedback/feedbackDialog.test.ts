import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ create: vi.fn(), upload: vi.fn() }));
const pictures = vi.hoisted(() => ({ drawPage: vi.fn(), pictureOf: vi.fn() }));
vi.mock("@/modules/feedback/api", () => ({ createFeedbackReport: server.create, uploadFeedbackScreenshot: server.upload }));
vi.mock("@/modules/feedback/screenshot", () => ({ OUTSIDE_PICTURE: "data-outside-picture", ...pictures }));

import { forgetRecentLog, noteRecent } from "@/core/log/recentLog";
import FeedbackDialog from "@/modules/feedback/components/FeedbackDialog.vue";

import { mountWithApp } from "../../helpers/mount";

const $$ = <T extends HTMLElement>(selector: string) => [...document.body.querySelectorAll<T>(selector)];
const switches = () => $$("[role=switch]").map((element) => (element as HTMLInputElement).checked ?? element.getAttribute("aria-checked") === "true");
const picture = new Blob(["x"], { type: "image/webp" });

async function open() {
  await mountWithApp(FeedbackDialog, { props: { modelValue: true } });
  await vi.advanceTimersByTimeAsync(400);
  await flushPromises();
}

async function write(text: string) {
  const area = $$<HTMLTextAreaElement>("textarea")[0]!;
  area.value = text;
  area.dispatchEvent(new Event("input"));
  $$<HTMLFormElement>("#feedback-form")[0]!.dispatchEvent(new Event("submit", { cancelable: true }));
  await flushPromises();
}

async function choose(label: string) {
  const option = $$("[role=dialog] button, [role=dialog] label, [role=dialog] [role=radio]").find((element) => element.textContent?.trim() === label)!;
  option.click();
  await flushPromises();
}

beforeEach(() => {
  vi.useFakeTimers();
  forgetRecentLog();
  noteRecent("error", "Etwas ging schief");
  server.create.mockReset().mockResolvedValue({ id: "r1" });
  server.upload.mockReset().mockResolvedValue(undefined);
  pictures.drawPage.mockReset().mockResolvedValue(document.createElement("canvas"));
  pictures.pictureOf.mockReset().mockResolvedValue(picture);
  HTMLCanvasElement.prototype.toBlob = (done) => done(null);
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("feedback dialog", () => {
  it("sends a bug with log and picture", async () => {
    await open();
    expect(switches()).toEqual([true, true]);
    await write("Die Liste springt beim Scrollen.");
    expect(server.create.mock.calls[0]![0]).toMatchObject({ kind: "BUG", message: "Die Liste springt beim Scrollen.", log: [{ level: "error" }] });
    expect(server.upload).toHaveBeenCalledWith("r1", picture);
  });

  it("leaves both attachments out when asking for help", async () => {
    await open();
    await choose("Hilfe");
    expect(switches()).toEqual([false, false]);
    await write("Wie lade ich jemanden ein?");
    expect(server.create.mock.calls[0]![0]).toMatchObject({ kind: "SUPPORT", log: null });
    expect(server.upload).not.toHaveBeenCalled();
  });

  it("sends without a picture when drawing it failed", async () => {
    pictures.drawPage.mockRejectedValue(new Error("no canvas"));
    await open();
    await write("Die Liste springt beim Scrollen.");
    expect(server.create).toHaveBeenCalledOnce();
    expect(server.upload).not.toHaveBeenCalled();
  });

  it("refuses a text that is too short", async () => {
    await open();
    await write("kurz");
    expect(server.create).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("mindestens 10 Zeichen");
  });
});
