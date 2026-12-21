import { createServer, type Server, type Socket } from "node:net";
import { Readable } from "node:stream";

import { ClamAvScanner, parseReply, ScannerUnavailableError } from "#core/scanner/index";

/** A stand-in for clamd: reads the INSTREAM chunks and answers with what `answer` says. */
function fakeClamd(answer: (data: Buffer) => string | null): Promise<{ server: Server; port: number; received: Buffer[] }> {
  const received: Buffer[] = [];

  return new Promise((resolve) => {
    const server = createServer((socket: Socket) => {
      let buffer = Buffer.alloc(0);
      let commandRead = false;
      const chunks: Buffer[] = [];

      socket.on("data", (data: Buffer) => {
        buffer = Buffer.concat([buffer, data]);

        if (!commandRead) {
          const end = buffer.indexOf(0);
          if (end < 0) return;
          expect(buffer.subarray(0, end).toString()).toBe("zINSTREAM");
          buffer = buffer.subarray(end + 1);
          commandRead = true;
        }

        while (buffer.length >= 4) {
          const length = buffer.readUInt32BE(0);

          if (length === 0) {
            const content = Buffer.concat(chunks);
            received.push(content);
            const reply = answer(content);
            if (reply !== null) socket.end(`${reply}\0`);
            return;
          }
          if (buffer.length < 4 + length) return;
          chunks.push(buffer.subarray(4, 4 + length));
          buffer = buffer.subarray(4 + length);
        }
      });
    });

    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, port: typeof address === "object" && address ? address.port : 0, received });
    });
  });
}

const close = (server: Server) => new Promise<void>((resolve) => server.close(() => resolve()));

describe("ClamAV scanner", () => {
  it("streams the file in chunks and reads a clean answer", async () => {
    const clamd = await fakeClamd(() => "stream: OK");
    const scanner = new ClamAvScanner({ host: "127.0.0.1", port: clamd.port });

    await expect(scanner.scan(Readable.from([Buffer.from("map "), Buffer.from("of Grauhafen")]))).resolves.toEqual({
      verdict: "CLEAN",
    });
    expect(clamd.received[0]!.toString()).toBe("map of Grauhafen");
    await close(clamd.server);
  });

  it("names the signature it found", async () => {
    const clamd = await fakeClamd(() => "stream: Win.Test.EICAR_HDB-1 FOUND");
    const scanner = new ClamAvScanner({ host: "127.0.0.1", port: clamd.port });

    await expect(scanner.scan(Readable.from([Buffer.from("X5O!P%@AP")]))).resolves.toEqual({
      verdict: "INFECTED",
      signature: "Win.Test.EICAR_HDB-1",
    });
    await close(clamd.server);
  });

  it("counts an unreachable scanner as an outage", async () => {
    const clamd = await fakeClamd(() => null);
    const port = clamd.port;
    await close(clamd.server);

    await expect(new ClamAvScanner({ host: "127.0.0.1", port }).scan(Readable.from([Buffer.from("x")]))).rejects.toBeInstanceOf(
      ScannerUnavailableError,
    );
  });

  it("reads clamd's answers", () => {
    expect(parseReply("stream: OK")).toEqual({ verdict: "CLEAN" });
    expect(parseReply("INSTREAM size limit exceeded. ERROR")).toEqual({ verdict: "TOO_LARGE" });
    expect(() => parseReply("stream: lstat() failed. ERROR")).toThrow(ScannerUnavailableError);
    expect(() => parseReply("")).toThrow(ScannerUnavailableError);
  });

  // Jest catches unhandled rejections itself; that the reply's failure is handled at once is
  // `reply.catch` in the scanner (checked by hand against a resetting server).
  it("reports a connection reset during a slow file as an outage", async () => {
    const server = createServer((socket: Socket) => {
      socket.once("data", () => socket.resetAndDestroy());
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;

    async function* slow() {
      yield Buffer.from("first");
      await new Promise((resolve) => setTimeout(resolve, 200));
      yield Buffer.from("second");
    }

    try {
      await expect(new ClamAvScanner({ host: "127.0.0.1", port }).scan(Readable.from(slow()))).rejects.toBeInstanceOf(
        ScannerUnavailableError,
      );
    } finally {
      await close(server);
    }
  });
});
