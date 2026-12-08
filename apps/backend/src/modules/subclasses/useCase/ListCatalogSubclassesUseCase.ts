import type { RequestContext } from "#core/http/requestContext";
import type { RequestCatalogSubclassesQueryDto } from "#src/modules/subclasses/domain/dto/RequestSubclassDto";
import type { SubclassListing } from "#src/modules/subclasses/useCase/SubclassListing";

/** The subclasses a campaign may choose, of every class; `assetId` finds one by its asset. */
export class ListCatalogSubclassesUseCase {
  constructor(private readonly listing: SubclassListing) {}

  execute(context: RequestContext, input: { campaignId: string; query: RequestCatalogSubclassesQueryDto }) {
    return this.listing.listCatalog(context, input);
  }
}
