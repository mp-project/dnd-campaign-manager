import { AbstractController } from "#core/http/controller/AbstractController";
import type { ListCampaignImportTypesUseCase } from "#src/modules/import-export/useCase/ListCampaignImportTypesUseCase";

export class ListCampaignImportTypesController extends AbstractController {
  constructor(private readonly useCase: ListCampaignImportTypesUseCase) {
    super();
  }

  handle = async () =>
    this.execute(async () => {
      return this.ok(await this.useCase.execute());
    });
}
