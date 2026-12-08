import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  createMediaUpload: vi.fn(),
  uploadMediaPart: vi.fn(),
  completeMediaUpload: vi.fn(),
  abortMediaUpload: vi.fn(),
}));
vi.mock("@/modules/media/api", () => api);

const { uploadMediaFile } = await import("@/modules/media/upload");

describe("uploading a file", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.createMediaUpload.mockResolvedValue({ id: "upload-1", partSizeBytes: 4, partCount: 3 });
    api.uploadMediaPart.mockResolvedValue({});
    api.completeMediaUpload.mockResolvedValue({ id: "file-1", status: "READY" });
    api.abortMediaUpload.mockResolvedValue({});
  });

  it("announces the file, sends its parts in the announced size and completes", async () => {
    const file = new File(["0123456789"], "schwert.png", { type: "image/png" });
    const progress: number[] = [];

    const stored = await uploadMediaFile("campaign-1", file, (sent) => progress.push(sent));

    expect(stored).toEqual({ id: "file-1", status: "READY" });
    expect(api.createMediaUpload).toHaveBeenCalledWith("campaign-1", { originalName: "schwert.png", mimeType: "image/png", sizeBytes: 10 });
    const sizes = api.uploadMediaPart.mock.calls.map(([, , part, blob]) => [part, (blob as Blob).size]);
    expect(sizes).toEqual([
      [1, 4],
      [2, 4],
      [3, 2],
    ]);
    expect(progress).toEqual([4, 8, 10]);
    expect(api.abortMediaUpload).not.toHaveBeenCalled();
  });

  it("gives the upload up when a part fails and throws the failure", async () => {
    const failure = new Error("part refused");
    api.uploadMediaPart.mockRejectedValueOnce(failure);

    await expect(uploadMediaFile("campaign-1", new File(["0123"], "a.png", { type: "image/png" }))).rejects.toBe(failure);
    expect(api.abortMediaUpload).toHaveBeenCalledWith("campaign-1", "upload-1");
    expect(api.completeMediaUpload).not.toHaveBeenCalled();
  });
});
