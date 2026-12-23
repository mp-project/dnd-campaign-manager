import { buildTestApp } from "#test/helpers/buildTestApp";

const ORIGIN = "http://app.localhost:5300";

describe("CORS", () => {
  const { app } = buildTestApp({ modules: [] });

  afterAll(async () => {
    await app.close();
  });

  it.each(["PUT", "PATCH", "DELETE"])("allows %s across origins in the preflight", async (method) => {
    const response = await app.inject({
      method: "OPTIONS",
      url: "/api/v1/me/settings",
      headers: { origin: ORIGIN, "access-control-request-method": method, "access-control-request-headers": "authorization,content-type,if-match" },
    });

    expect(response.statusCode).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe(ORIGIN);
    expect(String(response.headers["access-control-allow-methods"]).split(/,\s*/)).toContain(method);
    expect(String(response.headers["access-control-allow-headers"]).toLowerCase()).toContain("if-match");
  });

  it("lets the browser read Retry-After", async () => {
    const response = await app.inject({ method: "GET", url: "/health", headers: { origin: ORIGIN } });

    expect(String(response.headers["access-control-expose-headers"])).toContain("Retry-After");
  });

  it("refuses other origins", async () => {
    const response = await app.inject({
      method: "OPTIONS",
      url: "/api/v1/me/settings",
      headers: { origin: "https://evil.example", "access-control-request-method": "PATCH" },
    });

    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
