import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";
import { PAGE } from "../src/page";

const script = PAGE.match(/<script>([\s\S]*)<\/script>/)![1];
const EVIL = `"><img src=x onerror=alert(1)>'`;
const project = (slug: string, brief = "") => ({ slug, brief, brief_by: EVIL, updated_at: 0, open_todos: 0 });

/** Runs the page's script with just enough browser to see what it draws and what it asks the server. */
function open(answer: (path: string, body: any) => any, hash = "") {
  const elements: Record<string, any> = {};
  const listeners: Record<string, (ev: any) => void> = {};
  const calls: { path: string; body: any }[] = [];
  const element = (id: string) => (elements[id] ??= { id, innerHTML: "", value: "", dataset: {}, classList: { add() {}, remove() {} }, focus() {}, addEventListener(type: string, fn: any) { listeners[`${id}.${type}`] = fn; } });
  const page = {
    calls,
    html: (id: string) => element(id).innerHTML as string,
    prompt: "",
    settle: () => new Promise((r) => setTimeout(r, 5)),
    async click(target: any) {
      const t = { dataset: {}, ...target };
      listeners.click({ target: { closest: () => t } });
      await page.settle();
    },
    async type(id: string, value: string) {
      element(id).value = value;
      listeners.input({ target: element(id) });
    },
  };
  runInNewContext(script, {
    document: { getElementById: element, addEventListener: (type: string, fn: any) => (listeners[type] = fn), activeElement: null },
    window: { addEventListener() {} },
    location: { hash },
    history: { replaceState() {} },
    prompt: () => page.prompt,
    confirm: () => true,
    setTimeout,
    clearTimeout,
    fetch: async (url: string, init: any) => {
      const path = url.replace(/^api\//, "");
      const body = init.body && JSON.parse(init.body);
      calls.push({ path, body });
      const json = await answer(path, body);
      return { ok: true, json: async () => json };
    },
  });
  return page;
}

it("shows stored text as text, never as HTML", async () => {
  const entry = { id: 1, kind: "note", text: EVIL, source: EVIL, done: 0, created_at: 0 };
  const page = open((path) => (path === "projects" ? [project(EVIL)] : { project: project(EVIL, EVIL), entries: [entry] }));
  await page.settle();
  await page.click({ id: "briefEdit" });
  for (const id of ["plist", "psel", "main"]) {
    expect(page.html(id)).toContain("&lt;img src=x");
    expect(page.html(id)).not.toContain("<img");
  }
});

it("'New project' never sends a brief, which would erase an existing project's", async () => {
  const page = open((path, body) => (path === "projects" ? [project("trip")] : body ? project("trip") : { project: project("trip"), entries: [] }));
  await page.settle();
  page.prompt = "Trip";
  await page.click({ id: "newp" });
  expect(page.calls.filter((c) => c.body)).toEqual([{ path: "project", body: { project: "Trip" } }]);
});

it("keeps a half-written brief when something else redraws the page", async () => {
  const page = open((path) => (path === "projects" ? [project("trip")] : { project: project("trip", "old"), entries: [] }));
  await page.settle();
  await page.click({ id: "briefEdit" });
  await page.type("briefText", "half-written");
  await page.click({ dataset: { kind: "todo" } });
  expect(page.html("main")).toContain(">half-written</textarea>");
});

it("ignores a slow answer for a project you already left", async () => {
  let answerSlow = (_: any) => {};
  const page = open((path) => {
    if (path === "projects") return [project("fast"), project("slow")];
    const slug = path.split("=")[1];
    const data = { project: project(slug, `brief of ${slug}`), entries: [] };
    return slug === "slow" ? new Promise((r) => (answerSlow = () => r(data))) : data;
  });
  await page.settle();
  await page.click({ dataset: { slug: "slow" } });
  await page.click({ dataset: { slug: "fast" } });
  answerSlow(null);
  await page.settle();
  expect(page.html("main")).toContain("brief of fast");
});

it("opens even when the address ends in a broken #%", async () => {
  const page = open((path) => (path === "projects" ? [project("trip")] : { project: project("trip"), entries: [] }), "#%");
  await page.settle();
  expect(page.html("main")).toContain("<h1>trip</h1>");
});
