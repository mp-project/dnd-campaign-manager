import { PgDialect } from "drizzle-orm/pg-core";

import { ascendingAfter } from "#core/db/keyset";
import { ValidationError } from "#core/error/http/index";
import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { encodePaginationCursor, decodeNumberCursor, decodeStringCursor } from "#core/http/listResponse";
import { classes } from "#src/modules/classes/domain/entities/ClassesTable";

const dialect = new PgDialect();

describe("ascendingAfter", () => {
  it("filters nothing without a cursor", () => {
    expect(ascendingAfter(undefined, decodeStringCursor, classes.code, classes.id)).toBeUndefined();
  });

  it("continues after (value, id) of the cursor", () => {
    const cursor = encodePaginationCursor({ sortValue: "fighter", id: "c0ffee00-0000-4000-8000-000000000000" });
    const where = ascendingAfter(cursor, decodeStringCursor, classes.code, classes.id);
    const query = dialect.sqlToQuery(where!);

    expect(query.sql).toBe(
      '("classes"."code" > $1 or ("classes"."code" = $2 and "classes"."id" > $3))',
    );
    expect(query.params).toEqual(["fighter", "fighter", "c0ffee00-0000-4000-8000-000000000000"]);
  });

  it("refuses a cursor of the wrong sort type as a 400", () => {
    const cursor = encodePaginationCursor({ sortValue: "fighter", id: "c0ffee00-0000-4000-8000-000000000000" });

    expect(() => ascendingAfter(cursor, decodeNumberCursor, classes.code, classes.id)).toThrow(ValidationError);
  });
});

describe("errorResponses", () => {
  it("answers every listed status with the standard error body", () => {
    expect(errorResponses(400, 404)).toEqual({ 400: errorResponseDto, 404: errorResponseDto });
  });
});
