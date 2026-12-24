import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { SeeBetaNoticeUseCase } from "#src/modules/users/useCase/SeeBetaNoticeUseCase";

export class SeeBetaNoticeController extends AbstractController {
  constructor(private readonly seeBetaNoticeUseCase: SeeBetaNoticeUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.seeBetaNoticeUseCase.execute(request.requestContext)));
}
