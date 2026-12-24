import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { ORIGIN, get, post } from "./helpers";

it("serves the page uncached, unindexed and without leaking its URL", async () => {
  const res = await get("");
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  expect(res.headers.get("x-robots-tag")).toBe("noindex");
  const html = await res.text();
  expect(html).toContain("<title>Baton</title>");
  expect(html).not.toContain(env.SECRET);
});

it("adds the trailing slash the page's relative links need", async () => {
  const res = await exports.default.fetch(`${ORIGIN}/${env.SECRET}`, { redirect: "manual" });
  expect(res.status).toBe(301);
  expect(res.headers.get("location")).toBe(`${ORIGIN}/${env.SECRET}/`);
});

it("reads and edits everything through the page's API", async () => {
  const entry: any = await (await post("api/entry", { project: "Trip", kind: "todo", text: "Book hotel" })).json();
  expect(entry).toMatchObject({ id: 1, project: "trip", source: "me", done: 0 });
  expect(await (await post("api/done", { id: 1, done: true })).json()).toMatchObject({ done: 1 });
  expect(await (await post("api/done", { id: 1, done: false })).json()).toMatchObject({ done: 0 });
  await post("api/brief", { project: "trip", brief: "Lisbon" });

  expect(await (await get("api/projects")).json()).toMatchObject([{ slug: "trip", brief: "Lisbon", entries: 1, open_todos: 1 }]);
  expect(await (await get("api/project?slug=trip")).json()).toMatchObject({ project: { brief_by: "me" }, entries: [{ text: "Book hotel" }] });
  expect((await (await get("api/catchup?slug=trip")).json<any>()).text).toContain("Lisbon");

  await post("api/delete", { id: 1 });
  expect((await (await get("api/project?slug=trip")).json<any>()).entries).toEqual([]);
  await post("api/delete-project", { project: "trip" });
  expect((await get("api/project?slug=trip")).status).toBe(404);
});

it("answers mistakes with a 400 and a message, unknown paths with 404", async () => {
  const res = await post("api/entry", { project: "a", kind: "note", text: "" });
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: "The text is empty." });
  expect((await get("api/nope")).status).toBe(404);
  expect((await get("api/entry")).status).toBe(404);
  expect((await get("other")).status).toBe(404);
});

it.each(["null", "[]", "5", "{bad"])("answers a body of %s with a 400, not a crash", async (body) => {
  for (const path of ["entry", "brief", "done", "delete", "delete-project"]) expect((await post(`api/${path}`, body)).status, path).toBe(400);
});

it("creates a project without touching one that already exists", async () => {
  expect(await (await post("api/project", { project: "New One" })).json()).toMatchObject({ slug: "new-one", brief: "", brief_by: null });
  await post("api/brief", { project: "new-one", brief: "Precious" });
  expect(await (await post("api/project", { project: "New one" })).json()).toMatchObject({ slug: "new-one", brief: "Precious", brief_by: "me" });
  expect((await post("api/project", {})).status).toBe(400);
});
