import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  ConfirmOwnCampaignImportSchema,
  RequestOwnCampaignImportParamsSchema,
} from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { ConfirmOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/ConfirmOwnCampaignImportUseCase";

export class ConfirmOwnCampaignImportController extends AbstractController {
  constructor(private readonly useCase: ConfirmOwnCampaignImportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestOwnCampaignImportParamsSchema.parse(request.params);
      const body = ConfirmOwnCampaignImportSchema.parse(request.body);

      return this.accepted(await this.useCase.execute(request.requestContext, { ...params, ...body }));
    });
}
