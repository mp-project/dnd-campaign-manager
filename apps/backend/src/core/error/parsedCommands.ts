import { ZodError } from "zod";

import { ValidationError } from "#core/error/http/index";

/**
 * Runs a write whose commands are parsed inside it, as the kernel's writes for the admin website
 * do: a command the schema refuses becomes a `ValidationError` (400), like a route's body.
 */
export async function withParsedCommands<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof ZodError) throw new ValidationError(ValidationError.DEFAULT_MESSAGE, error.issues, { cause: error });
    throw error;
  }
}
