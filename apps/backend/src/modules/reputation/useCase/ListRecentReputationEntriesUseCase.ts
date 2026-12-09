import type { RequestContext } from "#core/http/requestContext";
import type { z } from "zod";

import type { ResponseReputationEntryListSchema } from "#src/modules/reputation/domain/dto/ResponseReputationDto";
import type { ReputationService } from "#src/modules/reputation/service/ReputationService";

/** The newest changes of the campaign's accounts, each with its subject. */
export class ListRecentReputationEntriesUseCase {
  constructor(private readonly service: ReputationService) {}

  async execute(
    _context: RequestContext,
    input: { campaignId: string; limit: number },
  ): Promise<z.infer<typeof ResponseReputationEntryListSchema>> {
    await this.service.assertEnabled(input.campaignId);
    const entries = await this.service.repository.listRecentEntries(this.service.db, input.campaignId, input.limit);
    const [responses, subjects] = await Promise.all([
      this.service.toEntryResponses(entries),
      this.service.subjectsOf(entries.map((entry) => entry.subjectAssetId)),
    ]);

    return {
      data: responses.flatMap((response, index) => {
        const subject = subjects.get(entries[index]?.subjectAssetId ?? "");
        return subject ? [{ ...response, subject }] : [];
      }),
    };
  }
}
