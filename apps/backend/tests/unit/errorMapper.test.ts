import { DrizzleQueryError } from "drizzle-orm";

import { mapErrorToHttp } from "#core/error/errorMapper";

describe("error mapper", () => {
  it("turns constraint violations wrapped by drizzle into a 409 without the database's detail", () => {
    const driver = Object.assign(new Error("duplicate key"), { code: "23505", detail: "Key (email)=(a@example.com) already exists." });
    const mapped = mapErrorToHttp(new DrizzleQueryError("insert into …", [], driver));

    expect(mapped).toEqual({ statusCode: 409, code: "CONFLICT", message: "Database conflict", details: null });
  });

  it("names Fastify's own refusals by what they are, not as internal errors", () => {
    const tooLarge = Object.assign(new Error("Request body is too large"), { statusCode: 413, code: "FST_ERR_CTP_BODY_TOO_LARGE" });
    const mediaType = Object.assign(new Error("Unsupported Media Type"), { statusCode: 415, code: "FST_ERR_CTP_INVALID_MEDIA_TYPE" });
    const method = Object.assign(new Error("Method not allowed"), { statusCode: 405 });

    expect(mapErrorToHttp(tooLarge)).toMatchObject({ statusCode: 413, code: "MAX_UPLOAD_SIZE_EXCEEDED" });
    expect(mapErrorToHttp(mediaType)).toMatchObject({ statusCode: 415, code: "UNSUPPORTED_CONTENT_TYPE" });
    expect(mapErrorToHttp(method)).toMatchObject({ statusCode: 405, code: "VALIDATION_ERROR" });
  });
});
