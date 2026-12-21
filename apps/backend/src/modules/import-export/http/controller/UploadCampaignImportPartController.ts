import type { Readable } from "node:stream";

import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignImportPartParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { UploadCampaignImportPartUseCase } from "#src/modules/import-export/useCase/UploadCampaignImportPartUseCase";

export class UploadCampaignImportPartController extends AbstractController {
  constructor(private readonly useCase: UploadCampaignImportPartUseCase) {
    super();
  }

  handle = async (request: { params: unknown;
    /** The content type parser of the module passes the body on unread. */
    body: unknown;
    headers: Record<string, string | string[] | undefined>;
    requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignImportPartParamsSchema.parse(request.params);
      const length = Number(request.headers["content-length"]);

      return this.ok(
        await this.useCase.execute(request.requestContext, {
          ...params,
          contentLength: Number.isInteger(length) ? length : null,
          stream: request.body as Readable,
        }),
      );
    });
}
