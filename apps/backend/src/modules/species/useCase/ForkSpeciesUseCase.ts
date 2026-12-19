import type { PublicService } from "#core/app/publicService";
import type { ContentViewer } from "#core/content/viewer";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { type AssetsService, ContentMutation, type ContentWriter } from "#src/modules/assets/index";
import type { MediaModuleDependencies } from "#src/modules/media/index";
import type { CreateSpeciesVariantDto, ForkSpeciesDto } from "#src/modules/species/domain/dto/CreateSpeciesDto";
import { type ResponseSpeciesFullDto, toSpeciesFullResponse } from "#src/modules/species/domain/dto/ResponseSpeciesDto";
import { SPECIES_ACTIONS } from "#src/modules/species/history/TrackedSpecies";
import type { SpeciesContent, SpeciesService } from "#src/modules/species/service/SpeciesService";
import type { SpeciesVariantsService } from "#src/modules/species/service/SpeciesVariantsService";

type ForkInput = { campaignId: string; speciesId: string; command: ForkSpeciesDto };

/**
 * Copies a species of the catalog (global or the campaign's own) into a new custom species of the
 * campaign, together with every variant of it the campaign may use that is not archived. The
 * source must be readable in the catalog; species and variants keep their pictures (the same
 * files, see `MediaService.copyAssignments`). The copy is not released; copied variants keep
 * their status, code and whether they go to the players with it, and take the rulesets of the copy.
 */
export class ForkSpeciesUseCase extends ContentMutation<SpeciesContent, ForkInput, ResponseSpeciesFullDto> {
  protected readonly action = SPECIES_ACTIONS.fork;
  /** Viewers resolved before the transaction, so it needs no second connection. */
  private readonly viewers = new WeakMap<ForkInput, ContentViewer>();

  constructor(
    history: HistoryPort,
    writer: ContentWriter<SpeciesContent>,
    private readonly speciesService: SpeciesService,
    private readonly variantsService: SpeciesVariantsService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly mediaService: MediaModuleDependencies["service"],
  ) {
    super(history, writer);
  }

  protected override async prepare(context: RequestContext, input: ForkInput): Promise<void> {
    this.viewers.set(input, await this.assetsService.resolveCampaignViewer(context, input.campaignId));
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: ForkInput) {
    const actorId = this.writer.actorIdOf(context);
    const access = await this.assetsService.accessFor(this.viewers.get(input) as ContentViewer, scope.tx);
    const source = await this.speciesService.requireReadableSpecies(access, input.speciesId, "CATALOG", scope.tx);
    const variants = (await this.variantsService.listReadable(access, source.species.id, "CATALOG", scope.tx)).filter(
      ({ asset }) => asset.status !== "ARCHIVED",
    );

    const copy = await this.speciesService.forkSpecies(
      scope,
      { actorId, campaignId: input.campaignId, source },
      input.command,
    );
    await this.assetsService.copyLicenseAndTranslations(scope, {
      campaignId: input.campaignId,
      fromAssetId: source.asset.id,
      toAssetId: copy.asset.id,
    });
    await this.mediaService.copyAssignments(scope, {
      campaignId: input.campaignId,
      fromAssetId: source.asset.id,
      toAssetId: copy.asset.id,
    });

    for (const { variant, asset } of variants) {
      const created = await this.variantsService.createVariant(scope, { actorId, species: copy }, {
        name: asset.title,
        code: variant.code,
        variantGroupCode: variant.variantGroupCode,
        summary: asset.summary,
        description: variant.description,
        displayOrder: variant.displayOrder,
        status: asset.status === "DRAFT" ? "DRAFT" : "ACTIVE",
        // The copy itself is unreleased; its variants keep whether they go with it.
        ...(asset.scope === "CAMPAIGN" ? { releasedToPlayers: asset.releasedToPlayers } : {}),
        ...(asset.sourceReference
          ? { sourceReference: asset.sourceReference as CreateSpeciesVariantDto["sourceReference"] }
          : {}),
        featureGrants: variant.featureGrants as CreateSpeciesVariantDto["featureGrants"],
      });
      await this.assetsService.copyLicenseAndTranslations(scope, {
        campaignId: input.campaignId,
        fromAssetId: asset.id,
        toAssetId: created.asset.id,
      });
      await this.mediaService.copyAssignments(scope, {
        campaignId: input.campaignId,
        fromAssetId: asset.id,
        toAssetId: created.asset.id,
      });
    }

    return toSpeciesFullResponse(copy);
  }
}
