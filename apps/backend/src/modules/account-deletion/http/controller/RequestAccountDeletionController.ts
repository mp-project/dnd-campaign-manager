import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestAccountDeletionSchema } from "#src/modules/account-deletion/domain/dto/RequestAccountDeletionDto";
import type { RequestAccountDeletionUseCase } from "#src/modules/account-deletion/useCase/RequestAccountDeletionUseCase";

export class RequestAccountDeletionController extends AbstractController {
  constructor(private readonly requestAccountDeletionUseCase: RequestAccountDeletionUseCase) {
    super();
  }

  handle = async (request: { body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const body = RequestAccountDeletionSchema.parse(request.body);

      await this.requestAccountDeletionUseCase.execute(request.requestContext, body);
      return this.noContent();
    });
}
