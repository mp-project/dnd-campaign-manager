import { isDatabaseBusyError } from "#core/error/databaseBusy";

describe("isDatabaseBusyError", () => {
  it("treats lock timeouts, deadlocks and pool timeouts as a busy database, also as a cause", () => {
    expect(isDatabaseBusyError({ code: "55P03" })).toBe(true);
    expect(isDatabaseBusyError(new Error("Failed query", { cause: { code: "40P01" } }))).toBe(true);
    expect(isDatabaseBusyError(new Error("timeout exceeded when trying to connect"))).toBe(true);
  });

  it("leaves other database errors alone", () => {
    expect(isDatabaseBusyError({ code: "23505" })).toBe(false);
    expect(isDatabaseBusyError(new Error("Failed query", { cause: { code: "22P02" } }))).toBe(false);
  });
});
