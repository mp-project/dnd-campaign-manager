import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ReportMarketplacePackageSchema } from "#src/modules/marketplace/domain/dto/ReportMarketplacePackageDto";
import { RequestMarketplacePackageParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { ReportMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/ReportMarketplacePackageUseCase";

export class ReportMarketplacePackageController extends AbstractController {
  constructor(private readonly useCase: ReportMarketplacePackageUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMarketplacePackageParamsSchema.parse(request.params);
      const command = ReportMarketplacePackageSchema.parse(request.body);

      await this.useCase.execute(request.requestContext, { ...params, command });
      return this.noContent();
    });
}
