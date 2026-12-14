import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestChronicleParamsSchema,
  RequestChronicleQuerySchema,
} from "#src/modules/chronicle/domain/dto/RequestChronicleEntryDto";
import type { ListChronicleUseCase } from "#src/modules/chronicle/useCase/ListChronicleUseCase";

export class ListChronicleController extends AbstractController {
  constructor(private readonly useCase: ListChronicleUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestChronicleParamsSchema.parse(request.params);
      const query = RequestChronicleQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, query }));
    });
}
