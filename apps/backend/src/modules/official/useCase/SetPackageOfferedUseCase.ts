import type { RequestContext } from "#core/http/requestContext";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/** Offers an official content package to new campaigns, or stops offering it (409 `notOfferable`). */
export class SetPackageOfferedUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext, input: { packageId: string; offered: boolean }): Promise<void> {
    this.official.assertAdministrator(context);

    await this.official.marketplace.offers.set(input.packageId, input.offered);
  }
}
