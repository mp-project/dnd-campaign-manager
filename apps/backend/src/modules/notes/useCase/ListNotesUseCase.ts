import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestNotesQueryDto } from "#src/modules/notes/domain/dto/RequestNoteDto";
import {
  type ResponseNoteListDto,
  toNoteListItemFor,
  toNoteListResponse,
} from "#src/modules/notes/domain/dto/ResponseNoteDto";
import type { NoteListFilter } from "#src/modules/notes/domain/repository/NotesRepository";
import { NotesService } from "#src/modules/notes/service/NotesService";
import type { TagsService } from "#src/modules/tags/index";


/**
 * Pinned notes first. GMs and editors see drafts and active notes that aren't private to somebody
 * else, archived ones on request; players their own notes the same way and the active notes opened
 * to them. Entries carry no text; it comes with the detail view.
 */
export class ListNotesUseCase {
  constructor(
    private readonly notesService: NotesService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly tagsService: PublicService<TagsService>,
  ) {}

  /** Only the notes of a tag and/or of one asset; undefined when neither is asked for. */
  private async assetFilter(query: RequestNotesQueryDto): Promise<string[] | undefined> {
    const tagged =
      query.tagId === undefined
        ? undefined
        : await this.tagsService.listAssetIdsOfTag(this.notesService.db, query.tagId);

    if (query.assetId === undefined) return tagged;

    return !tagged || tagged.includes(query.assetId) ? [query.assetId] : [];
  }

  async execute(
    context: RequestContext,
    input: { campaignId: string; query: RequestNotesQueryDto },
  ): Promise<ResponseNoteListDto> {
    const access = await this.assetsService.access(context, input.campaignId);
    const { db, repository } = this.notesService;
    const { query } = input;
    const filter: NoteListFilter = {
      where: access.listWhere("MANAGE", { status: query.status }),
      limit: query.limit,
      cursor: query.cursor,
      category: query.category,
      visibility: query.visibility,
      pinned: query.pinned,
      // Players learn who else reads a note only for their own notes.
      authorId: query.mine || (query.visibility && !access.isFullView) ? access.viewer.actorId : undefined,
      search: query.search,
      assetIds: await this.assetFilter(query),
    };
    const page = await repository.listPage(db, filter);
    const records = await this.notesService.loadRecords(db, page.items);

    return toNoteListResponse({
      page,
      data: records.map((record) => toNoteListItemFor(access, record)),
      limit: query.limit,
    });
  }
}
