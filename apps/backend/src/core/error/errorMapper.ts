import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from "fastify-type-provider-zod";

import { AppError } from "#core/error/AppError";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import { isDatabaseBusyError } from "#core/error/databaseBusy";
import {
  type DomainErrorCode,
} from "#core/error/http/index";
import type { StorageErrorCode } from "#core/storage/errors";

type MappedHttpError = {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
};

type ErrorWithStatusCode = {
  statusCode?: number;
  code?: string;
  message?: string;
  details?: unknown;
};

/**
 * Narrows unknown errors to a loosely typed status/code carrier.
 *
 * @param error Unknown runtime error.
 * @returns Best-effort error object with optional status fields.
 */
function asErrorWithStatusCode(error: unknown): ErrorWithStatusCode {
  if (typeof error === "object" && error !== null) {
    return error as ErrorWithStatusCode;
  }

  return {};
}

/**
 * Whether a database constraint refused the write (unique, foreign key, check). drizzle wraps the
 * driver's error, so the code is looked for along the `cause` chain.
 */
function isPgConflict(error: unknown): boolean {
  const code = findPgErrorCode(error);
  return code === "23505" || code === "23503" || code === "23514";
}

/**
 * Maps HTTP status codes to domain error codes.
 *
 * @param statusCode HTTP status code.
 * @returns Corresponding domain error code.
 */
function mapStatusCodeToDomainCode(statusCode: number): DomainErrorCode | StorageErrorCode {
  if (statusCode === 400) {
    return "VALIDATION_ERROR";
  }

  if (statusCode === 401) {
    return "UNAUTHENTICATED";
  }

  if (statusCode === 403) {
    return "FORBIDDEN";
  }

  if (statusCode === 404) {
    return "NOT_FOUND";
  }

  if (statusCode === 409) {
    return "CONFLICT";
  }

  if (statusCode === 412) {
    return "VERSION_CONFLICT";
  }

  if (statusCode === 413) {
    return "MAX_UPLOAD_SIZE_EXCEEDED";
  }

  if (statusCode === 415) {
    return "UNSUPPORTED_CONTENT_TYPE";
  }

  if (statusCode === 429) {
    return "RATE_LIMITED";
  }

  // Any other refusal of the request itself (Fastify's 405, 406 …) is no server failure.
  return statusCode < 500 ? "VALIDATION_ERROR" : "INTERNAL_ERROR";
}

/**
 * Converts framework/domain/database errors into standardized HTTP error payload fields.
 *
 * @param error Unknown runtime error.
 * @returns Mapped HTTP error descriptor.
 */
export function mapErrorToHttp(error: unknown): MappedHttpError {
  if (hasZodFastifySchemaValidationErrors(error)) {
    return {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      details: error.validation,
    };
  }

  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }

  if (isDatabaseBusyError(error)) {
    return {
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
      message: "Service temporarily unavailable",
      details: null,
    };
  }

  const candidate = asErrorWithStatusCode(error);

  if (candidate.code === "VERSION_CONFLICT") {
    return {
      statusCode: 412,
      code: "VERSION_CONFLICT",
      message: candidate.message ?? "Version conflict",
      details: candidate.details ?? null,
    };
  }

  if (candidate.statusCode === 429 || candidate.code === "FST_ERR_RATE_LIMIT") {
    return {
      statusCode: 429,
      code: "RATE_LIMITED",
      message: candidate.message ?? "Rate limit exceeded",
      details: null,
    };
  }

  if (isPgConflict(error)) {
    // Never PostgreSQL's `detail`: it names the values of the refused row.
    return {
      statusCode: 409,
      code: "CONFLICT",
      message: "Database conflict",
      details: null,
    };
  }

  if (isResponseSerializationError(error)) {
    return {
      statusCode: 500,
      code: "INTERNAL_ERROR",
      message: "Internal server error",
      details: null,
    };
  }

  if (typeof candidate.statusCode === "number") {
    const statusCode = candidate.statusCode >= 400 ? candidate.statusCode : 500;

    return {
      statusCode,
      code: mapStatusCodeToDomainCode(statusCode),
      message:
        candidate.message ??
        (statusCode >= 500 ? "Internal server error" : "Request failed"),
      details: null,
    };
  }

  return {
    statusCode: 500,
    code: "INTERNAL_ERROR",
    message: "Internal server error",
    details: null,
  };
}
