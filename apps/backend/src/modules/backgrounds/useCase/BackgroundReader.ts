import type { PublicService } from "#core/app/publicService";
import type { ContentView } from "#core/content/viewer";
import type { RequestContext } from "#core/http/requestContext";
import {
  type AssetsService,
  type ContentAccess,
  type ContentReadMode,
  readContent,
} from "#src/modules/assets/index";
import type { BackgroundDefinition } from "#src/modules/backgrounds/domain/dto/BackgroundDefinitionDto";
import type { BackgroundWithAsset } from "#src/modules/backgrounds/domain/repository/BackgroundsRepository";
import { readBackgroundDefinition } from "#src/modules/backgrounds/history/TrackedBackground";
import type { BackgroundsService } from "#src/modules/backgrounds/service/BackgroundsService";

export type BackgroundReadMode = ContentReadMode;

type ReadableBackground = {
  found: BackgroundWithAsset;
  view: ContentView;
  /** Null outside a campaign. */
  access: ContentAccess | null;
  /** As the viewer may see it: the player view leaves out GM-only and hidden content. */
  definition: BackgroundDefinition;
};

/**
 * Finds a background for a read route and decides the view. Owners, editors and administrators get
 * the full view, players the player view of active backgrounds they may see; archived backgrounds
 * stay in the catalog while the campaign still uses them. A stored definition that no longer parses
 * is a 409.
 */
export class BackgroundReader {
  constructor(
    private readonly backgroundsService: BackgroundsService,
    private readonly assetsService: PublicService<AssetsService>,
  ) {}

  async read(
    context: RequestContext,
    mode: BackgroundReadMode,
    input: { campaignId: string; backgroundId: string },
  ): Promise<ReadableBackground> {
    const { db } = this.backgroundsService;
    const readable = await readContent(this.assetsService, context, mode, input.campaignId, {
      readable: (access, purpose) =>
        this.backgroundsService.requireReadableBackground(access, input.backgroundId, purpose),
    });
    const definition = readBackgroundDefinition(readable.found.background);

    if (readable.view === "FULL") {
      return { ...readable, definition };
    }

    return {
      ...readable,
      definition: (await this.backgroundsService.playerDefinition(db, definition, readable.access)).definition,
    };
  }
}
