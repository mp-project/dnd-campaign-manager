import type { RequestContext } from "#core/http/requestContext";
import type { z } from "zod";

import type { RequestReputationAccountsQuerySchema } from "#src/modules/reputation/domain/dto/RequestReputationDto";
import type { ResponseReputationAccountDto } from "#src/modules/reputation/domain/dto/ResponseReputationDto";
import type { ReputationService } from "#src/modules/reputation/service/ReputationService";

type ListInput = { campaignId: string; query: z.infer<typeof RequestReputationAccountsQuerySchema> };

/** The campaign's accounts by their subject's name (the route lets only GMs and editors in). */
export class ListReputationAccountsUseCase {
  constructor(private readonly service: ReputationService) {}

  async execute(_context: RequestContext, input: ListInput): Promise<{ data: ResponseReputationAccountDto[] }> {
    await this.service.assertEnabled(input.campaignId);
    const accounts = await this.service.repository.listAccounts(this.service.db, {
      campaignId: input.campaignId,
      subjectAssetId: input.query.subjectAssetId,
    });
    const types = input.query.subjectType;
    const data = (await this.service.toAccountResponses(accounts))
      .filter((account) => !types || types.includes(account.subject.type))
      .sort((a, b) => a.subject.name.localeCompare(b.subject.name));

    return { data };
  }
}
