import { AbstractController } from "#core/http/controller/AbstractController";
import type { GetSeasonalThemeUseCase } from "#src/modules/seasonal-themes/useCase/GetSeasonalThemeUseCase";

export class GetSeasonalThemeController extends AbstractController {
  constructor(private readonly useCase: GetSeasonalThemeUseCase) {
    super();
  }

  handle = async () => this.execute(async () => this.ok(await this.useCase.execute()));
}
