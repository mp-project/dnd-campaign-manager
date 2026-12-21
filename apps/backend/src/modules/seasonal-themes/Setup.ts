import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { PublicService } from "#core/app/publicService";
import { SeasonalThemeRepository } from "#src/modules/seasonal-themes/domain/repository/SeasonalThemeRepository";
import { GetSeasonalThemeController } from "#src/modules/seasonal-themes/http/controller/GetSeasonalThemeController";
import { registerSeasonalThemeRoutes } from "#src/modules/seasonal-themes/http/routes/v1/SeasonalThemeRoutes";
import { SeasonalThemeService } from "#src/modules/seasonal-themes/service/SeasonalThemeService";
import { GetSeasonalThemeUseCase } from "#src/modules/seasonal-themes/useCase/GetSeasonalThemeUseCase";

export const SEASONAL_THEMES_MODULE_DEPENDENCIES = "seasonal-themes.module.dependencies";

/** For the admin website (`service.setTheme`, `service.findSetting` through the kernel). */
export type SeasonalThemesModuleDependencies = {
  service: PublicService<SeasonalThemeService>;
};

/** The seasonal decoration of the whole site, switched by the admin website. */
async function registerSeasonalThemesModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  const service = new SeasonalThemeService(container.db, new SeasonalThemeRepository(), container.ports.cacheStore);

  container.dependencies.set<SeasonalThemesModuleDependencies>(SEASONAL_THEMES_MODULE_DEPENDENCIES, { service });

  app.register(async (seasonalThemesApp) => {
    registerSeasonalThemeRoutes(seasonalThemesApp, {
      getSeasonalThemeController: new GetSeasonalThemeController(new GetSeasonalThemeUseCase(service)),
    });
  });
}

export const seasonalThemesModule: AppModule = {
  name: "seasonal-themes",
  dependencies: ["system"],
  register: registerSeasonalThemesModule,
};
