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
