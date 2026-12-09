import type { RequestContext } from "#core/http/requestContext";

import type { ResponseReputationAccountDetailDto } from "#src/modules/reputation/domain/dto/ResponseReputationDto";
import type { ReputationService } from "#src/modules/reputation/service/ReputationService";

/** One account with every change, newest first. */
export class GetReputationAccountUseCase {
  constructor(private readonly service: ReputationService) {}

  async execute(
    _context: RequestContext,
    input: { campaignId: string; accountId: string },
  ): Promise<ResponseReputationAccountDetailDto> {
    await this.service.assertEnabled(input.campaignId);
    const account = await this.service.requireAccount(this.service.db, input.campaignId, input.accountId);

    return this.service.toAccountDetail(account);
  }
}
