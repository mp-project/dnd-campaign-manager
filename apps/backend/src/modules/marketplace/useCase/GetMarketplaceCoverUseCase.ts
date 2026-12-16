import type { Readable } from "node:stream";

import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/**
 * Delivers a cover link of `MarketplaceService.coverLinks` for storages a browser can't fetch from
 * itself. No session: the signature stands for the package being visible when the link was handed
 * out. The link names exactly this cover within its time window, so the route keeps it (`signedLink`).
 */
export class GetMarketplaceCoverUseCase {
  constructor(private readonly service: MarketplaceService) {}

  async execute(input: { token: string }): Promise<{ stream: Readable; headers: Record<string, string> }> {
    return { stream: await this.service.openCover(input.token), headers: { "content-type": "image/webp" } };
  }
}
