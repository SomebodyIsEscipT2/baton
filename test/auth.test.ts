import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import worker from "../src/index";
import { ORIGIN, get, save } from "./helpers";

const ROUTES: [string, string][] = [
  ["GET", ""],
  ["POST", "mcp"],
  ["GET", "mcp"],
  ["DELETE", "mcp"],
  ["GET", "api/projects"],
  ["GET", "api/project?slug=private"],
  ["GET", "api/catchup?slug=private"],
  ["POST", "api/brief"],
  ["POST", "api/project"],
  ["POST", "api/entry"],
  ["POST", "api/done"],
  ["POST", "api/delete"],
  ["POST", "api/delete-project"],
];

it.each(ROUTES)("%s /%s is a plain 404 without the right secret", async (method, path) => {
  await save("private", "keep me");
  const body = method === "POST" ? JSON.stringify({ project: "private", id: 1, kind: "note", text: "x", brief: "x" }) : undefined;
  const s = env.SECRET;
  const wrong = ["", "wrong", s.slice(0, -1), s + "x", s.slice(0, -1) + "X", s.toUpperCase(), "é".repeat(s.length), "%zz"];
  for (const secret of wrong) {
    const res = await exports.default.fetch(`${ORIGIN}/${secret ? secret + "/" : ""}${path}`, { method, body });
    expect(res.status, secret).toBe(404);
    expect(await res.text(), secret).toBe("Not found");
  }
  const { results } = await env.DB.prepare("SELECT text, done FROM entries").all();
  expect(results).toEqual([{ text: "keep me", done: 0 }]);
});

it.each(ROUTES)("%s /%s is reachable with the right secret", async (method, path) => {
  await save("private", "x");
  const res = await get(path, { method, body: method === "POST" ? "{}" : undefined });
  expect(res.status).not.toBe(404);
});

it("does not take the secret from a query string or header", async () => {
  const res = await exports.default.fetch(`${ORIGIN}/api/projects?secret=${env.SECRET}`, {
    headers: { authorization: `Bearer ${env.SECRET}` },
  });
  expect(res.status).toBe(404);
});

it.each([undefined, "", "too-short"])("refuses to run with SECRET = %j", async (SECRET) => {
  const res = await worker.fetch(new Request(`${ORIGIN}/${SECRET}/api/projects`), { DB: env.DB, SECRET: SECRET as string });
  expect(res.status).toBe(500);
  expect(await res.text()).toContain("not set up");
});

it("lets no other website read the memory", async () => {
  const res = await get("api/projects", { headers: { origin: "https://evil.example" } });
  expect(res.headers.get("access-control-allow-origin")).toBeNull();
});
