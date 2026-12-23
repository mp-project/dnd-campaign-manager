import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { AcceptTermsSchema } from "#src/modules/users/domain/dto/AcceptTermsDto";
import { AcceptTermsUseCase } from "#src/modules/users/useCase/AcceptTermsUseCase";

export class AcceptTermsController extends AbstractController {
  constructor(private readonly acceptTermsUseCase: AcceptTermsUseCase) {
    super();
  }

  handle = async (request: { body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const body = AcceptTermsSchema.parse(request.body);

      return this.ok(await this.acceptTermsUseCase.execute(request.requestContext, body));
    });
}
