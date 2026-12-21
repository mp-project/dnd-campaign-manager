import {
  type ResponseSeasonalThemeDto,
} from "#src/modules/seasonal-themes/domain/dto/ResponseSeasonalThemeDto";
import type { SeasonalThemeService } from "#src/modules/seasonal-themes/service/SeasonalThemeService";

/** The decoration shown right now, for everybody, signed in or not. */
export class GetSeasonalThemeUseCase {
  constructor(private readonly service: SeasonalThemeService) {}

  async execute(): Promise<ResponseSeasonalThemeDto> {
    return { theme: await this.service.findShown(new Date()) };
  }
}
