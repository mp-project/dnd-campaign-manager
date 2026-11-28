import type { HistoryPort } from "#core/history/types";
import { UpdateContentUseCase } from "#src/modules/assets/index";
import type { ResponseNoteFullDto } from "#src/modules/notes/domain/dto/ResponseNoteDto";
import { NOTE_ACTIONS } from "#src/modules/notes/history/TrackedNote";
import type { NoteContent, NotesService } from "#src/modules/notes/service/NotesService";

/** Changes the note, its asset fields and tags; `merged` names the fields that kept a newer value. Players get their own note back without GM notes. */
export class UpdateNoteUseCase extends UpdateContentUseCase<NoteContent, ResponseNoteFullDto> {
  protected readonly action = NOTE_ACTIONS.update;
  protected readonly toResponse: NotesService["toWriteResponse"];

  constructor(history: HistoryPort, service: NotesService) {
    super(history, service.writer);
    this.toResponse = (record, context, db) => service.toWriteResponse(record, context, db);
  }
}
