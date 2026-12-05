import type { EntitlementsPort } from "#core/entitlements/index";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseMySubscriptionDto,
  toMySubscriptionResponse,
} from "#src/modules/subscriptions/domain/dto/ResponseSubscriptionDto";
import type { SubscriptionsService } from "#src/modules/subscriptions/service/SubscriptionsService";

/** The own plan with its values, the own usage and the comparison of every plan. */
export class GetMySubscriptionUseCase {
  constructor(
    private readonly service: SubscriptionsService,
    private readonly entitlements: EntitlementsPort,
  ) {}

  async execute(context: RequestContext): Promise<ResponseMySubscriptionDto> {
    const userId = this.service.requireUserId(context);
    const [subscription, usage] = await Promise.all([
      this.service.findActive(userId),
      this.entitlements.usageOf(userId),
    ]);

    return toMySubscriptionResponse(subscription, usage);
  }
}
