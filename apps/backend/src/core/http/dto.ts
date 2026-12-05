import { z } from "zod";

export const uuidDto = z.string().uuid();

/**
 * Any JSON value. Use this one instance instead of `z.json()`: `z.json()` builds a new recursive
 * schema on every call, which the OpenAPI document can only describe as a named component.
 */
export const jsonValueDto = z.json();
z.globalRegistry.add(jsonValueDto, { id: "JsonValue" });

/**
 * Boolean query parameter: accepts only "true" and "false", because `z.coerce.boolean()` turns
 * every non-empty string into `true`, including "false".
 * Real booleans stay valid because controllers parse the query again after route validation.
 */
export const booleanQueryDto = z.union([
  z.boolean(),
  z.enum(["true", "false"]).transform((value) => value === "true"),
]);

/**
 * Query parameter naming one or more values, repeated (`level=1&level=2`) or as a comma list, each
 * checked by `item` (which may coerce, e.g. numbers). Parsing twice (route, then controller) gives
 * the same list, so an already split list is taken as it is.
 */
export function valueListQueryDto<T extends z.ZodType>(item: T, max: number) {
  return z.preprocess(
    (value) =>
      typeof value === "string" ? [...new Set(value.split(",").map((entry) => entry.trim()).filter(Boolean))] : value,
    z.array(item).min(1).max(max),
  );
}

/** `valueListQueryDto` over the values of an enum, at most each once. */
export function enumListQueryDto<T extends z.ZodEnum>(values: T) {
  return valueListQueryDto(values, values.options.length);
}

export const slugDto = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const isoDateTimeDto = z.string().datetime({ offset: true });

/** Lists that answer one page only (`nextCursor` always null): few rows per viewer, no paging. */
export const limitDto = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Lists with keyset paging: `cursor` is the previous page's `nextCursor`. */
export const paginationDto = limitDto.extend({
  cursor: z.string().min(1).optional(),
});

export const sortDto = z.strictObject({
  sortBy: z.string().min(1).default("createdAt"),
  sortDirection: z.enum(["asc", "desc"]).default("asc"),
});

export const baseEntityResponseDto = z.strictObject({
  id: uuidDto,
  version: z.number().int().positive(),
  createdAt: isoDateTimeDto,
  updatedAt: isoDateTimeDto,
  deletedAt: isoDateTimeDto.nullable(),
  createdBy: uuidDto,
  updatedBy: uuidDto.nullable(),
});

export const expectedVersionDto = z.strictObject({
  expectedVersion: z.coerce.number().int().positive(),
});

/**
 * Creates a strict partial patch schema that rejects empty payloads.
 *
 * @param shape Zod object shape for writable fields.
 * @returns Partial schema with non-empty refinement.
 */
export function nonEmptyPatch<T extends z.ZodRawShape>(shape: T) {
  return z
    .strictObject(shape)
    .partial()
    .refine((value) => Object.keys(value).length > 0, {
      message: "At least one field must be provided for patch updates",
    });
}

const pageInfoDto = z.strictObject({
  limit: z.number().int().positive(),
  nextCursor: z.string().nullable(),
  total: z.number().int().nonnegative().optional(),
});

/**
 * Wraps an item DTO in the standard list envelope schema.
 *
 * @param itemDto DTO schema for list entries.
 * @returns List response DTO with data and pageInfo fields.
 */
export function standardListResponseDto<T extends z.ZodTypeAny>(itemDto: T) {
  return z.strictObject({
    data: z.array(itemDto),
    pageInfo: pageInfoDto,
  });
}

export const errorResponseDto = z.strictObject({
  error: z.strictObject({
    code: z.string().min(1),
    message: z.string().min(1),
    details: z.unknown().nullable(),
    requestId: z.string().min(1),
  }),
});

export const healthResponseDto = z.strictObject({
  status: z.literal("ok"),
});

export const readyResponseDto = z.strictObject({
  status: z.literal("ready"),
});

export const apiBaseResponseDto = z.strictObject({
  status: z.literal("ok"),
  basePath: z.literal("/api/v1"),
});

export const pingResponseDto = z.strictObject({
  status: z.literal("pong"),
});