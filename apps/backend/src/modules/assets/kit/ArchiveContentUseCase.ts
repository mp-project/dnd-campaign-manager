import type { AppDatabase } from "#core/db/pool";
import type { ActionScope } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ContentMutation } from "#src/modules/assets/kit/ContentMutation";
import type { ContentTypes } from "#src/modules/assets/kit/ContentWriter";

export type ArchiveContentInput<T extends ContentTypes> = T["path"] & {
  command: { expectedAssetVersion: number };
};

/** Archives content; it can be restored. The kernel refuses it while other content needs it. */
export abstract class ArchiveContentUseCase<T extends ContentTypes, Response> extends ContentMutation<
  T,
  ArchiveContentInput<T>,
  Response
> {
  /** The answer for this actor; gets the action's transaction to look up what the view needs. */
  protected abstract readonly toResponse: (
    record: T["record"],
    context: RequestContext,
    db: AppDatabase,
  ) => Response | Promise<Response>;

  protected async perform(
    scope: ActionScope,
    context: RequestContext,
    input: ArchiveContentInput<T>,
  ): Promise<Response> {
    const found = await this.writer.requireForWrite(scope.tx, input);
    await this.writer.assertMayChange?.(context, found, "CHANGE_LIFECYCLE", scope.tx);

    return this.toResponse(
      await this.writer.archive(scope, {
        found,
        expectedAssetVersion: input.command.expectedAssetVersion,
      }),
      context,
      scope.tx,
    );
  }
}
