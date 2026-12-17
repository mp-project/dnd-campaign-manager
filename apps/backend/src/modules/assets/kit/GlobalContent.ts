import { NotFoundError } from "#core/error/http/index";
import { withParsedCommands } from "#core/error/parsedCommands";
import type { RequestContext } from "#core/http/requestContext";

/**
 * Writes of one kind of global (`SYSTEM`) rule content: the module's own create, update, archive
 * and restore use cases with `campaignId` null, so every rule of the kind applies. Commands are
 * the bodies the kind's campaign routes take (parsed here); ids are the kind's row ids.
 */
type GlobalContentWriter = {
  /** `parentId` names the content it belongs to where the kind has one (a variant's species). */
  create(context: RequestContext, command: unknown, parentId?: string): Promise<unknown>;
  update(context: RequestContext, id: string, command: unknown): Promise<unknown>;
  archive(context: RequestContext, id: string, command: unknown): Promise<unknown>;
  restore(context: RequestContext, id: string, command: unknown): Promise<unknown>;
};

/**
 * Global rule content from before the workbenches: the official package of a ruleset without a
 * workbench, and what a workbench takes over. Nothing in the app writes it any more (tests do, as
 * that source); it goes once every ruleset keeps its official content in a workbench.
 */
export class GlobalContent {
  private readonly writers = new Map<string, GlobalContentWriter>();

  register(assetType: string, writer: GlobalContentWriter): void {
    if (this.writers.has(assetType)) throw new Error(`Global content writer for ${assetType} registered twice`);
    this.writers.set(assetType, writer);
  }

  /** Asset types global content can be written for. */
  types(): string[] {
    return [...this.writers.keys()];
  }

  /** The writer of a kind; a command its schema refuses is a `ValidationError` like a route's. */
  writer(assetType: string): GlobalContentWriter {
    const writer = this.writers.get(assetType);
    if (!writer) throw new NotFoundError(`No global content of type ${assetType}`);

    return {
      create: (context, command, parentId) => withParsedCommands(() => writer.create(context, command, parentId)),
      update: (context, id, command) => withParsedCommands(() => writer.update(context, id, command)),
      archive: (context, id, command) => withParsedCommands(() => writer.archive(context, id, command)),
      restore: (context, id, command) => withParsedCommands(() => writer.restore(context, id, command)),
    };
  }
}
