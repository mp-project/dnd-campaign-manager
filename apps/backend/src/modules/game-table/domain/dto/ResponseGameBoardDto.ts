import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import { ResponseMediaLinkSchema } from "#src/modules/media/index";

const GameBoardSessionSchema = z.strictObject({
  /** Null for a player who isn't invited to the session. */
  name: z.string().nullable(),
  number: z.number().int().min(1),
  startedAt: isoDateTimeDto,
  pausedAt: isoDateTimeDto.nullable(),
  pausedMs: z.number().int().min(0),
});

/** A scene without its name, which is the game master's. */
const ShownSceneSchema = z.strictObject({
  kind: z.literal("SCENE"),
  readAloudHtml: z.string().nullable(),
  picture: z.strictObject({ link: ResponseMediaLinkSchema, altText: z.string().nullable() }).nullable(),
  shownAt: isoDateTimeDto,
});

const ShownContentSchema = z.strictObject({
  kind: z.literal("CONTENT"),
  asset: z.strictObject({ id: uuidDto, assetType: z.string(), title: z.string() }),
  shownAt: isoDateTimeDto,
});

/** A picture shown by itself; `picture` is null while its variant is being made. */
const ShownPictureSchema = z.strictObject({
  kind: z.literal("PICTURE"),
  picture: z.strictObject({ link: ResponseMediaLinkSchema, altText: z.string().nullable() }).nullable(),
  shownAt: isoDateTimeDto,
});

/** The players' board: `session` is null while none runs, `shown` while nothing is shown to the viewer. */
export const ResponseGameBoardSchema = z.strictObject({
  session: GameBoardSessionSchema.nullable(),
  shown: z.discriminatedUnion("kind", [ShownSceneSchema, ShownContentSchema, ShownPictureSchema]).nullable(),
});

export type ResponseGameBoardDto = z.infer<typeof ResponseGameBoardSchema>;
