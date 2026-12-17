/**
 * API errors as the frontend sees them. The backend answers every error with
 * `{ error: { code, message, details, requestId } }`; the `code` is what the UI translates
 * (`errors.<code>`), `message` is only for logs.
 */

export const API_ERROR_CODES = [
  "VALIDATION_ERROR",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "VERSION_CONFLICT",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
  // Files and storage (backend `StorageErrorCode`)
  "INVALID_KEY",
  "UNSUPPORTED_CONTENT_TYPE",
  "CONTENT_TYPE_MISMATCH",
  "INVALID_MAGIC_BYTES",
  "MAX_UPLOAD_SIZE_EXCEEDED",
  "STORAGE_QUOTA_EXCEEDED",
  "TOO_MANY_OPEN_UPLOADS",
  "UPLOAD_STREAM_FAILED",
  "S3_CONFIGURATION_ERROR",
] as const;

/** General code for a status, when the answer carries a code this list doesn't know (yet). */
function codeOfStatus(status: number): ApiErrorCode {
  if (status >= 500) return status === 503 ? "SERVICE_UNAVAILABLE" : "INTERNAL_ERROR";
  const byStatus: Record<number, ApiErrorCode> = {
    400: "VALIDATION_ERROR",
    401: "UNAUTHENTICATED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    409: "CONFLICT",
    412: "VERSION_CONFLICT",
    413: "MAX_UPLOAD_SIZE_EXCEEDED",
    415: "UNSUPPORTED_CONTENT_TYPE",
    429: "RATE_LIMITED",
  };
  return byStatus[status] ?? "UNKNOWN_ERROR";
}

/** `NETWORK_ERROR`: no answer at all (offline, server down); `UNKNOWN_ERROR`: an answer without the error envelope. */
export type ApiErrorCode = (typeof API_ERROR_CODES)[number] | "NETWORK_ERROR" | "UNKNOWN_ERROR";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details: unknown;
  readonly requestId: string | null;
  readonly retryAfterSeconds: number | null;

  constructor(params: {
    status: number;
    code: ApiErrorCode;
    message: string;
    details?: unknown;
    requestId?: string | null;
    retryAfterSeconds?: number | null;
  }) {
    super(params.message);
    this.name = "ApiError";
    this.status = params.status;
    this.code = params.code;
    this.details = params.details ?? null;
    this.requestId = params.requestId ?? null;
    this.retryAfterSeconds = params.retryAfterSeconds ?? null;
  }
}

type ErrorEnvelope = {
  error: { code: string; message: string; details?: unknown; requestId?: string };
};

function isErrorEnvelope(body: unknown): body is ErrorEnvelope {
  if (typeof body !== "object" || body === null || !("error" in body)) return false;
  const error = (body as { error: unknown }).error;
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { code?: unknown }).code === "string" &&
    typeof (error as { message?: unknown }).message === "string"
  );
}

function isKnownCode(code: string): code is (typeof API_ERROR_CODES)[number] {
  return (API_ERROR_CODES as readonly string[]).includes(code);
}

function retryAfterOf(response: Response): number | null {
  const header = response.headers.get("retry-after");
  if (!header) return null;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

/** Builds the `ApiError` for a failed response and its (already parsed) body. */
export function toApiError(response: Response, body: unknown): ApiError {
  if (isErrorEnvelope(body)) {
    return new ApiError({
      status: response.status,
      code: isKnownCode(body.error.code) ? body.error.code : "UNKNOWN_ERROR",
      message: body.error.message,
      details: body.error.details,
      requestId: body.error.requestId ?? null,
      retryAfterSeconds: retryAfterOf(response),
    });
  }

  return new ApiError({
    status: response.status,
    code: "UNKNOWN_ERROR",
    message: `Request failed with status ${response.status}`,
    retryAfterSeconds: retryAfterOf(response),
  });
}

export function networkError(cause: unknown): ApiError {
  return new ApiError({
    status: 0,
    code: "NETWORK_ERROR",
    message: cause instanceof Error ? cause.message : "Network request failed",
  });
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** 412: somebody else changed the content since it was loaded (optimistic locking). */
export function isVersionConflict(
  error: unknown,
): error is ApiError & { code: "VERSION_CONFLICT" } {
  return isApiError(error) && error.code === "VERSION_CONFLICT";
}

/**
 * Reasons (`details.reason` of a 409) any write may meet, whatever module it belongs to: the
 * campaign is read-only (archived, over its owner's plan, or still being built from an export), or the plan has no place for another
 * active campaign.
 */
type GeneralReasonKey =
  | "errors.reasons.campaignArchived"
  | "errors.reasons.campaignOverPlan"
  | "errors.reasons.campaignImporting"
  | "errors.reasons.campaignSupport"
  | "errors.reasons.campaignLimit";

function generalReasonKey(error: ApiError): GeneralReasonKey | null {
  if (error.status !== 409) return null;
  const details = error.details as { reason?: unknown; readOnly?: unknown } | null;

  if (details?.reason === "campaignLimit") return "errors.reasons.campaignLimit";
  if (details?.reason === "campaignReadOnly") {
    if (details.readOnly === "ARCHIVED") return "errors.reasons.campaignArchived";
    if (details.readOnly === "SUPPORT") return "errors.reasons.campaignSupport";
    return details.readOnly === "IMPORTING" ? "errors.reasons.campaignImporting" : "errors.reasons.campaignOverPlan";
  }

  return null;
}

/**
 * The names of what still uses content that may not be archived (409 with
 * `details.blockingUsages`, from the content kernel: lists holding a spell, notes linking a place …);
 * empty for every other error.
 */
export function blockingUsagesOf(error: unknown): string[] {
  if (!isApiError(error) || error.status !== 409) return [];
  const usages = (error.details as { blockingUsages?: unknown } | null)?.blockingUsages;
  if (!Array.isArray(usages)) return [];
  return [
    ...new Set(
      usages.flatMap((usage: unknown) => {
        const label = (usage as { label?: unknown } | null)?.label;
        return typeof label === "string" && label ? [label] : [];
      }),
    ),
  ];
}

/**
 * Whether the error refuses because something still uses the content (409 with
 * `details.blockingUsages`, possibly all unnamed), not for another reason such as a read-only campaign.
 */
export function isInUseConflict(error: unknown): boolean {
  return isApiError(error) && error.status === 409 && Array.isArray((error.details as { blockingUsages?: unknown } | null)?.blockingUsages);
}

/** How many usages of a 409 `blockingUsagesOf` leaves unnamed because the reader may not see them. */
export function hiddenUsagesOf(error: unknown): number {
  if (!isApiError(error) || error.status !== 409) return 0;
  const hidden = (error.details as { hiddenUsages?: unknown } | null)?.hiddenUsages;
  return typeof hidden === "number" && hidden > 0 ? hidden : 0;
}

/**
 * The message for an error, to pass to `t()`. The backend's own text (`message`) is for logs only.
 * i18n-dynamic: errors.*
 */
export function errorMessageKey(error: unknown): `errors.${ApiErrorCode}` | GeneralReasonKey {
  if (!isApiError(error)) return "errors.UNKNOWN_ERROR";
  const reason = generalReasonKey(error);
  if (reason) return reason;
  // A code the frontend doesn't know still gets the general text of its status.
  return `errors.${error.code === "UNKNOWN_ERROR" ? codeOfStatus(error.status) : error.code}`;
}
