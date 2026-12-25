import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateOfficialPackagesSchema } from "#src/modules/official/domain/dto/OfficialDto";
import type { CreateOfficialPackagesUseCase } from "#src/modules/official/useCase/CreateOfficialPackagesUseCase";

export class CreateOfficialPackagesController extends AbstractController {
  constructor(private readonly useCase: CreateOfficialPackagesUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext; body: unknown }) =>
    this.execute(async () => this.created(await this.useCase.execute(request.requestContext, CreateOfficialPackagesSchema.parse(request.body))));
}
