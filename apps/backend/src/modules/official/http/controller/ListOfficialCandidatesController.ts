import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOfficialCandidatesQuerySchema } from "#src/modules/official/domain/dto/OfficialDto";
import type { ListOfficialCandidatesUseCase } from "#src/modules/official/useCase/ListOfficialCandidatesUseCase";

export class ListOfficialCandidatesController extends AbstractController {
  constructor(private readonly useCase: ListOfficialCandidatesUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext; query: unknown }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext, RequestOfficialCandidatesQuerySchema.parse(request.query))));
}
