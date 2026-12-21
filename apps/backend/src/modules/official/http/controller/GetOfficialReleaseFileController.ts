import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOfficialReleaseParamsSchema } from "#src/modules/official/domain/dto/OfficialDto";
import type { GetOfficialReleaseFileUseCase } from "#src/modules/official/useCase/GetOfficialReleaseFileUseCase";

export class GetOfficialReleaseFileController extends AbstractController {
  constructor(private readonly useCase: GetOfficialReleaseFileUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { releaseId } = RequestOfficialReleaseParamsSchema.parse(request.params);
      const file = await this.useCase.execute(request.requestContext, releaseId);

      return this.ok(file.stream, file.headers);
    });
}
