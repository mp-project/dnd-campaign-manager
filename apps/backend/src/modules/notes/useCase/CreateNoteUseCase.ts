import type { HistoryPort } from "#core/history/types";
import { CreateContentUseCase } from "#src/modules/assets/index";
import type { ResponseNoteFullDto } from "#src/modules/notes/domain/dto/ResponseNoteDto";
import { NOTE_ACTIONS } from "#src/modules/notes/history/TrackedNote";
import type { NoteContent, NotesService } from "#src/modules/notes/service/NotesService";

/** Creates the note with its asset, tags and related links in one action. Players get their own note back without GM notes. */
export class CreateNoteUseCase extends CreateContentUseCase<NoteContent, ResponseNoteFullDto> {
  protected readonly action = NOTE_ACTIONS.create;
  protected readonly toResponse: NotesService["toWriteResponse"];

  constructor(history: HistoryPort, service: NotesService) {
    super(history, service.writer);
    this.toResponse = (record, context, db) => service.toWriteResponse(record, context, db);
  }
}
