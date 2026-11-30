import type { HistoryPort } from "#core/history/types";
import { ArchiveContentUseCase } from "#src/modules/assets/index";
import type { ResponseNoteFullDto } from "#src/modules/notes/domain/dto/ResponseNoteDto";
import { NOTE_ACTIONS } from "#src/modules/notes/history/TrackedNote";
import type { NoteContent, NotesService } from "#src/modules/notes/service/NotesService";

/** Archives the note; it can be restored. Players get their own note back without GM notes. */
export class DeleteNoteUseCase extends ArchiveContentUseCase<NoteContent, ResponseNoteFullDto> {
  protected readonly action = NOTE_ACTIONS.delete;
  protected readonly toResponse: NotesService["toWriteResponse"];

  constructor(history: HistoryPort, service: NotesService) {
    super(history, service.writer);
    this.toResponse = (record, context, db) => service.toWriteResponse(record, context, db);
  }
}
