import type { PublicService } from "#core/app/publicService";
import type { ContentViewer } from "#core/content/viewer";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { type AssetsService, ContentMutation, type ContentWriter } from "#src/modules/assets/index";
import type { ForkClassDto } from "#src/modules/classes/domain/dto/CreateClassDto";
import { type ResponseClassFullDto, toClassFullResponse } from "#src/modules/classes/domain/dto/ResponseClassDto";
import { CLASS_ACTIONS } from "#src/modules/classes/history/TrackedClass";
import type { ClassContent, ClassesService } from "#src/modules/classes/service/ClassesService";
import type { MediaModuleDependencies } from "#src/modules/media/index";

type ForkInput = { campaignId: string; classId: string; command: ForkClassDto };

/**
 * Copies a class of the catalog (global or the campaign's own) into a new custom class of the
 * campaign; the registered fork steps copy what belongs to it (the subclasses module every
 * subclass the campaign may use that is not archived). The source must be readable in the
 * catalog; the copy keeps its pictures (the same files, see `MediaService.copyAssignments`) and is
 * not released. Granted features stay references to the same features.
 */
export class ForkClassUseCase extends ContentMutation<ClassContent, ForkInput, ResponseClassFullDto> {
  protected readonly action = CLASS_ACTIONS.fork;
  /** Viewers resolved before the transaction, so it needs no second connection. */
  private readonly viewers = new WeakMap<ForkInput, ContentViewer>();

  constructor(
    history: HistoryPort,
    writer: ContentWriter<ClassContent>,
    private readonly classesService: ClassesService,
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
    const source = await this.classesService.requireReadableClass(access, input.classId, "CATALOG", scope.tx);
    const copy = await this.classesService.forkClass(
      scope,
      { access, actorId, campaignId: input.campaignId, source },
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

    return toClassFullResponse(copy);
  }
}
