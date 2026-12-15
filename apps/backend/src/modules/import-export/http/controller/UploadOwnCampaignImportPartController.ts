import type { Readable } from "node:stream";

import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOwnCampaignImportPartParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { UploadOwnCampaignImportPartUseCase } from "#src/modules/import-export/useCase/UploadOwnCampaignImportPartUseCase";

export class UploadOwnCampaignImportPartController extends AbstractController {
  constructor(private readonly useCase: UploadOwnCampaignImportPartUseCase) {
    super();
  }

  handle = async (request: {
    params: unknown;
    /** The content type parser of the module passes the body on unread. */
    body: unknown;
    headers: Record<string, string | string[] | undefined>;
    requestContext: RequestContext;
  }) =>
    this.execute(async () => {
      const params = RequestOwnCampaignImportPartParamsSchema.parse(request.params);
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
