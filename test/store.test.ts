import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { Store, ago, catchUpText, overviewText, slugify } from "../src/store";

const store = () => new Store(env.DB);
const found = async (query: string, project?: string) => (await store().search(query, project)).map((e) => e.text);

it("makes slugs", () => {
  expect(slugify("My Courier App!")).toBe("my-courier-app");
  expect(slugify("  snake_case -- name ")).toBe("snake-case-name");
  expect(slugify("Café")).toBe("cafe");
  expect(slugify("x".repeat(100))).toHaveLength(60);
  expect(() => slugify("🚀")).toThrow("Give a project name");
});

it("describes ages", () => {
  const now = Date.UTC(2026, 0, 31);
  const min = 60_000;
  expect([0, 5 * min, 300 * min, 5 * 1440 * min, 60 * 1440 * min].map((d) => ago(now - d, now))).toEqual([
    "just now", "5 min ago", "5 h ago", "5 days ago", "2025-12-02",
  ]);
});

it.each([
  `O'Brien said "hi"; DROP TABLE entries; --`,
  "100% of a_b \\ c",
  "👩‍👩‍👧 emoji and 日本語",
  "<script>alert(1)</script>",
  "line one\nline two",
])("keeps %j exactly as written", async (text) => {
  const e = await store().addEntry("odd", "note", text, "me");
  expect(e.text).toBe(text);
  expect((await store().entries("odd"))[0].text).toBe(text);
});

describe("search", () => {
  it("treats quotes, %, _ and \\ as ordinary characters", async () => {
    for (const t of ["100% done", "1000 done", "snake_case", "snakeXcase", "back\\slash", "it's 'quoted'"]) await store().addEntry("p", "note", t, "me");
    expect(await found("100%")).toEqual(["100% done"]);
    expect(await found("e_c")).toEqual(["snake_case"]);
    expect(await found("k\\s")).toEqual(["back\\slash"]);
    expect(await found("'quoted'")).toEqual(["it's 'quoted'"]);
    expect(await found("' OR 1=1 --")).toEqual([]);
  });

  it("needs every word, ignores case, and can stay inside one project", async () => {
    await store().addEntry("a", "note", "Blue Whale", "me");
    await store().addEntry("b", "note", "blue car 🚀", "me");
    expect(await found("WHALE blue")).toEqual(["Blue Whale"]);
    expect(await found("blue", "B")).toEqual(["blue car 🚀"]);
    expect(await found("🚀")).toEqual(["blue car 🚀"]);
  });

  it("finds words longer than D1's 50-byte LIKE limit", async () => {
    const url = "https://github.com/example/project/issues/123?tab=comments#latest";
    for (const t of [url, "日本語".repeat(10)]) {
      await store().addEntry("p", "note", `see ${t}`, "me");
      expect(await found(t)).toEqual([`see ${t}`]);
    }
    expect(await found("x".repeat(3000))).toEqual([]);
    await expect(found("x".repeat(3_000_000))).rejects.toThrow("under 4000 characters");
  });

  it("finds accented and non-Latin words whatever their case", async () => {
    for (const t of ["École", "école", "ÉCOLE", "МОСКВА"]) await store().addEntry("p", "note", t, "me");
    for (const q of ["école", "École", "ÉCOLE"]) expect((await found(q)).sort(), q).toEqual(["École", "ÉCOLE", "école"].sort());
    expect(await found("москва")).toEqual(["МОСКВА"]);
  });

  it("returns at most 30", async () => {
    for (let i = 0; i < 31; i++) await store().addEntry("p", "note", `n ${i}`, "me");
    expect(await found("n")).toHaveLength(30);
  });
});

it("accepts text and briefs at their limits", async () => {
  expect((await store().addEntry("p", "note", "x".repeat(4000), "me")).text).toHaveLength(4000);
  expect((await store().setBrief("p", "x".repeat(8000), "me")).brief).toHaveLength(8000);
  await expect(store().addEntry("p", "note", "x".repeat(4001), "me")).rejects.toThrow("4000");
  await expect(store().setBrief("p", "x".repeat(8001), "me")).rejects.toThrow("8000");
});

it("deletes one entry, or a whole project and nothing else", async () => {
  const a = await store().addEntry("a", "note", "1", "me");
  await store().addEntry("a", "note", "2", "me");
  await store().addEntry("b", "note", "3", "me");
  await store().deleteEntry(a.id);
  await expect(store().deleteEntry(a.id)).rejects.toThrow(`No entry #${a.id}`);
  expect(await store().entries("a")).toHaveLength(1);
  await store().deleteProject("a");
  expect((await store().listProjects()).map((p) => [p.slug, p.entries])).toEqual([["b", 1]]);
});

it("catches up on open to-dos and decisions however much was saved since", async () => {
  await store().addEntry("p", "todo", "renew passport", "me");
  await store().addEntry("p", "decision", "use postgres", "me");
  const add = env.DB.prepare("INSERT INTO entries (project, kind, text, created_at) VALUES ('p', 'note', 'n', ?1)");
  await env.DB.batch(Array.from({ length: 510 }, (_, i) => add.bind(Date.now() + i)));
  const text = await catchUpText(store(), "p");
  expect(text).toContain("512 saved entries");
  expect(text).toContain("renew passport");
  expect(text).toContain("use postgres");
  expect(text.match(/note: n/g)).toHaveLength(15);
  // The page shows the newest 500 and must not drop open to-dos either.
  expect((await store().entries("p", 500)).map((e) => e.text)).toContain("renew passport");
});

it("never cuts an emoji in half", async () => {
  const p = await store().addEntry("p", "note", "x", "s".repeat(39) + "🚀");
  expect(p.source).toBe("s".repeat(39));
  await store().setBrief("p", "b".repeat(159) + "🚀", "me");
  expect(await overviewText(store())).toMatch(/: b{159}$/);
});
