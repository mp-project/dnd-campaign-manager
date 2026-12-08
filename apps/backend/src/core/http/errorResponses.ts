import { errorResponseDto } from "#core/http/dto";

/**
 * The error part of a route's `response` schema: every listed status answers with the standard
 * error body. Routes spread it next to their success schema.
 */
export function errorResponses<const Status extends number>(
  ...statuses: Status[]
): { [S in Status]: typeof errorResponseDto } {
  return Object.fromEntries(statuses.map((status) => [status, errorResponseDto])) as {
    [S in Status]: typeof errorResponseDto;
  };
}
