import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import { type ResponseNoteDto, toNoteResponseFor } from "#src/modules/notes/domain/dto/ResponseNoteDto";
import { NotesService } from "#src/modules/notes/service/NotesService";

/**
 * GMs and editors get every note of the campaign that isn't private to somebody else, players
 * their own notes (full, without GM notes) and the active notes opened to them (player view).
 */
export class GetNoteUseCase {
  constructor(
    private readonly notesService: NotesService,
    private readonly assetsService: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; noteId: string },
  ): Promise<ResponseNoteDto> {
    const access = await this.assetsService.access(context, input.campaignId);
    const found = await this.notesService.requireReadableNote(access, input);

    return toNoteResponseFor(access, await this.notesService.loadRecord(this.notesService.db, found));
  }
}
