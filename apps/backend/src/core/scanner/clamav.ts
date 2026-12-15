import { connect, type Socket } from "node:net";
import type { Readable } from "node:stream";

import { type MalwareScanner, type ScanResult, ScannerUnavailableError } from "#core/scanner/port";

const CONNECT_TIMEOUT_MS = 5_000;
/** clamd needs a while for large files; longer than this means it hangs. */
const SCAN_TIMEOUT_MS = 120_000;

type ClamAvOptions = { host: string; port: number };

/**
 * Talks to clamd over TCP with `INSTREAM`: the file goes in chunks (4-byte length, then the
 * bytes), a zero length ends it, and clamd answers one line (`stream: OK`, `stream: <name> FOUND`
 * or an error). Nothing is stored on the scanner's side.
 */
export class ClamAvScanner implements MalwareScanner {
  constructor(private readonly options: ClamAvOptions) {}

  async scan(content: Readable): Promise<ScanResult> {
    const socket = await this.open();
    let answered = false;

    // clamd may answer and close early (size limit); later write errors only end the loop.
    socket.on("error", () => undefined);

    try {
      const reply = this.readReply(socket).finally(() => (answered = true));
      // The reply may fail (connection reset) while the file is still being read from storage:
      // handled here at once, so it is no unhandled rejection; `await reply` below still throws it.
      reply.catch(() => undefined);

      socket.write("zINSTREAM\0");

      for await (const chunk of content) {
        if (answered || socket.destroyed) break;
        const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
        const length = Buffer.alloc(4);

        length.writeUInt32BE(data.length);

        if (!socket.write(Buffer.concat([length, data]))) {
          await new Promise<void>((resolve) => {
            const done = () => {
              socket.off("drain", done);
              socket.off("close", done);
              resolve();
            };

            socket.on("drain", done);
            socket.on("close", done);
          });
        }
      }

      if (!answered && !socket.destroyed) socket.write(Buffer.alloc(4));

      return parseReply(await reply);
    } finally {
      socket.destroy();
    }
  }

  private open(): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const socket = connect({ host: this.options.host, port: this.options.port });
      const fail = (error: Error) => {
        socket.destroy();
        reject(new ScannerUnavailableError("The virus scanner can't be reached", { cause: error }));
      };

      socket.setTimeout(CONNECT_TIMEOUT_MS, () => fail(new Error("connect timeout")));
      socket.once("error", fail);
      socket.once("connect", () => {
        socket.removeListener("error", fail);
        socket.setTimeout(SCAN_TIMEOUT_MS);
        resolve(socket);
      });
    });
  }

  private readReply(socket: Socket): Promise<string> {
    return new Promise((resolve, reject) => {
      let text = "";

      socket.on("data", (data: Buffer) => {
        text += data.toString("utf8");
        if (text.includes("\0")) resolve(text.slice(0, text.indexOf("\0")));
      });
      socket.once("end", () => resolve(text));
      socket.once("timeout", () => reject(new ScannerUnavailableError("The virus scanner did not answer in time")));
      socket.once("error", (error) =>
        reject(new ScannerUnavailableError("The connection to the virus scanner broke", { cause: error })),
      );
    });
  }
}

/** One clamd answer line as a result; an answer we don't understand counts as an outage. */
export function parseReply(reply: string): ScanResult {
  const line = reply.trim();

  if (line.endsWith(": OK")) return { verdict: "CLEAN" };

  const found = /^[^:]*:\s*(.+)\s+FOUND$/.exec(line);

  if (found) return { verdict: "INFECTED", signature: found[1]!.trim() };
  if (/size limit exceeded/i.test(line)) return { verdict: "TOO_LARGE" };

  throw new ScannerUnavailableError(`The virus scanner answered with an error (${line.slice(0, 80)})`);
}
