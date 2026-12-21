import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSessionItemParamsSchema } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import type { GetSessionCalendarUseCase } from "#src/modules/sessions/useCase/GetSessionCalendarUseCase";

export class GetSessionCalendarController extends AbstractController {
  constructor(private readonly useCase: GetSessionCalendarUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSessionItemParamsSchema.parse(request.params);
      const { body, fileName } = await this.useCase.execute(request.requestContext, params);

      return this.ok(body, {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": `attachment; filename="${fileName}"`,
      });
    });
}
