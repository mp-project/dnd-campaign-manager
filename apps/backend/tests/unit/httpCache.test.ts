import Fastify from "fastify";

import { registerHttpCache } from "#core/http/httpCache";

function buildApp() {
  const app = Fastify();
  let name = "Grauhafen";

  registerHttpCache(app, { prefix: "/api/v1", signedLinkMaxAgeSeconds: 120 });
  app.get("/api/v1/places", async () => ({ name }));
  app.get("/api/v1/rulesets", { config: { cache: "static" } }, async () => ({ name: "5E" }));
  app.get("/api/v1/me", { config: { cache: "private" } }, async () => ({ id: "me" }));
  app.get("/api/v1/own", async (_request, reply) => reply.header("cache-control", "no-store").send({ ok: true }));
  app.get("/api/v1/missing", async (_request, reply) => reply.code(404).send({ error: "gone" }));
  app.get("/api/v1/moved", async (_request, reply) => reply.redirect("/api/v1/places", 302));
  app.get("/api/v1/media/content", { config: { cache: "signedLink" } }, async (_request, reply) =>
    reply.redirect("https://storage.example.test/signed", 302),
  );
  app.get("/api/v1/media/link", { config: { cache: "signedLink" } }, async () => "bytes");
  app.post("/api/v1/places", async () => ({ ok: true }));
  app.get("/health", async () => ({ ok: true }));

  return { app, rename: (next: string) => (name = next) };
}

describe("HTTP caching of API answers", () => {
  it("lets the browser revalidate and answers an unchanged answer with 304", async () => {
    const { app, rename } = buildApp();
    const first = await app.inject({ method: "GET", url: "/api/v1/places" });
    const etag = first.headers.etag as string;

    expect(first.headers["cache-control"]).toBe("private, no-cache");
    expect(etag).toMatch(/^W\/".+"$/);

    const again = await app.inject({ method: "GET", url: "/api/v1/places", headers: { "if-none-match": etag } });

    expect(again.statusCode).toBe(304);
    expect(again.body).toBe("");
    expect(again.headers.etag).toBe(etag);

    rename("Eichenfurt");
    const changed = await app.inject({ method: "GET", url: "/api/v1/places", headers: { "if-none-match": etag } });

    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toEqual({ name: "Eichenfurt" });
    expect(changed.headers.etag).not.toBe(etag);
    await app.close();
  });

  it("keeps reference data a few minutes and never stores private answers", async () => {
    const { app } = buildApp();
    const rulesets = await app.inject({ method: "GET", url: "/api/v1/rulesets" });
    const me = await app.inject({ method: "GET", url: "/api/v1/me" });

    expect(rulesets.headers["cache-control"]).toBe("private, max-age=300");
    expect(me.headers["cache-control"]).toBe("private, no-store");
    expect(me.headers.etag).toBeUndefined();
    await app.close();
  });

  it("keeps signed media links, redirect or content, as long as a link works, without a tag", async () => {
    const { app } = buildApp();
    const responses = await Promise.all([
      app.inject({ method: "GET", url: "/api/v1/media/content" }),
      app.inject({ method: "GET", url: "/api/v1/media/link" }),
    ]);

    expect(responses.map((response) => response.statusCode)).toEqual([302, 200]);

    for (const response of responses) {
      expect(response.headers["cache-control"]).toBe("private, max-age=120");
      expect(response.headers.etag).toBeUndefined();
    }

    await app.close();
  });

  it("leaves errors, other redirects, writes, own headers and routes outside the API alone", async () => {
    const { app } = buildApp();
    const responses = await Promise.all([
      app.inject({ method: "GET", url: "/api/v1/missing" }),
      app.inject({ method: "GET", url: "/api/v1/moved" }),
      app.inject({ method: "POST", url: "/api/v1/places" }),
      app.inject({ method: "GET", url: "/health" }),
    ]);

    for (const response of responses) {
      expect(response.headers["cache-control"]).toBeUndefined();
      expect(response.headers.etag).toBeUndefined();
    }

    const own = await app.inject({ method: "GET", url: "/api/v1/own" });

    expect(own.headers["cache-control"]).toBe("no-store");
    expect(own.headers.etag).toBeUndefined();
    await app.close();
  });
});
