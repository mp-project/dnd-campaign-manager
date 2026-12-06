import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestCampaignSubclassesParamsSchema,
  RequestCatalogSubclassesQuerySchema,
} from "#src/modules/subclasses/domain/dto/RequestSubclassDto";
import type { ListCatalogSubclassesUseCase } from "#src/modules/subclasses/useCase/ListCatalogSubclassesUseCase";

export class ListCatalogSubclassesController extends AbstractController {
  constructor(private readonly useCase: ListCatalogSubclassesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignSubclassesParamsSchema.parse(request.params);
      const query = RequestCatalogSubclassesQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, query }));
    });
}
