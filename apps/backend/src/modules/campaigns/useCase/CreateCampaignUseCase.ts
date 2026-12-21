import { UnauthenticatedError } from "#core/error/http/index";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { CreateCampaignDto } from "#src/modules/campaigns/domain/dto/CreateCampaignDto";
import type { CampaignKind } from "#src/modules/campaigns/domain/entities/CampaignsTable";
import {
  type ResponseCampaignDto,
  toCampaignResponse,
} from "#src/modules/campaigns/domain/dto/ResponseCampaignDto";
import { CAMPAIGN_ACTIONS } from "#src/modules/campaigns/history/TrackedCampaign";
import type { CampaignPlanLimits } from "#src/modules/campaigns/service/CampaignPlanLimits";
import { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";

/**
 * Work another module does in the action that creates a campaign (import-export: the official
 * package), with the campaign row and its owner's membership written.
 */
type CampaignCreateStep = (
  tx: ActionScope["tx"],
  created: CreatedCampaign,
) => Promise<void>;

/** What create steps learn of a new campaign. */
type CreatedCampaign = {
  campaignId: string;
  campaignName: string;
  rulesetId: string;
  actorId: string;
  officialContent: boolean;
  /** Official content packages chosen to come along (marketplace package ids). */
  packageIds: readonly string[];
  occurredAt: Date;
};

/** A route's command, or (other modules) a workbench: `kind` is never read from a request. */
type CreateCampaignInput = CreateCampaignDto & { kind?: CampaignKind };

/** Creates a campaign for the actor (administrators for another owner) within the owner's plan. */
export class CreateCampaignUseCase extends MutationUseCase<CreateCampaignInput, ResponseCampaignDto, number> {
  protected readonly action = CAMPAIGN_ACTIONS.create;
  private readonly steps: CampaignCreateStep[] = [];

  constructor(
    history: HistoryPort,
    private readonly campaignsService: CampaignsService,
    private readonly planLimits: CampaignPlanLimits,
  ) {
    super(history);
  }

  registerStep(step: CampaignCreateStep): void {
    this.steps.push(step);
  }

  protected override async prepare(
    context: RequestContext,
    input: CreateCampaignInput,
  ): Promise<number> {
    const { usersDependencies, rulesetDependencies } = this.campaignsService;
    const actorId = await this.campaignsService.requireActorId(context);
    const ownerUserId = input.ownerUserId ?? actorId;

    if (ownerUserId !== actorId && !isSysAdminRole(context.systemRole)) {
      throw new UnauthenticatedError("Valid actor identity required");
    }

    const owner = await usersDependencies.useCases.getOneUserBy.execute({ userId: ownerUserId });

    if (!owner) {
      throw new UnauthenticatedError("Authenticated user not found");
    }

    await rulesetDependencies.service.getById(context, input.rulesetId);

    // The owner's plan, read before the transaction; the place is checked inside it.
    return this.planLimits.activeLimitOf(ownerUserId);
  }

  /** Everything is checked in `prepare`, because it needs the users and ruleset modules. */
  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(
    scope: ActionScope,
    context: RequestContext,
    input: CreateCampaignInput,
    activeLimit: number,
  ): Promise<ResponseCampaignDto> {
    const { trackedCampaign, trackedMembership } = this.campaignsService;
    const { ownerUserId: requestedOwnerUserId, officialContent, officialPackages, kind, ...campaignInput } = input;
    const actorId = context.actorId as string;
    const ownerUserId = requestedOwnerUserId ?? actorId;
    const slug = this.campaignsService.slugify(campaignInput.slug ?? campaignInput.name);

    await this.campaignsService.rulesetDependencies.service.requireUsableForCampaign(scope.tx, campaignInput.rulesetId);
    // A library is no campaign of the plan.
    if (kind !== "LIBRARY") await this.planLimits.assertPlaceFree(scope.tx, ownerUserId, activeLimit);

    const campaign = await scope.create(trackedCampaign, {
        ownerUserId,
        rulesetId: campaignInput.rulesetId,
        kind: kind ?? "CAMPAIGN",
        name: campaignInput.name,
        slug,
        description: campaignInput.description,
        status: "PREPARING",
        archivedAt: null,
        currentGameDay: 0,
        longRestCount: 0,
      });

    await scope.create(trackedMembership, {
      campaignId: campaign.id,
      userId: ownerUserId,
      role: "EDITOR",
    });

    const created: CreatedCampaign = {
      campaignId: campaign.id,
      campaignName: campaign.name,
      rulesetId: campaign.rulesetId,
      actorId,
      officialContent: officialContent ?? true,
      packageIds: [...new Set(officialPackages ?? [])],
      occurredAt: new Date(),
    };

    for (const step of this.steps) await step(scope.tx, created);

    return toCampaignResponse(
      await this.campaignsService.toAggregate(scope.tx, context, campaign),
    );
  }
}
