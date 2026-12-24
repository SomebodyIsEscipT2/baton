import { expect, it } from "vitest";
import { get, post, rpc, save, tool } from "./helpers";

it.each(["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"])("initialize agrees to %s", async (protocolVersion) => {
  const { result } = await rpc("initialize", { protocolVersion, capabilities: {}, clientInfo: { name: "t", version: "1" } });
  expect(result.protocolVersion).toBe(protocolVersion);
  expect(result.capabilities).toEqual({ tools: { listChanged: false } });
  expect(result.serverInfo.name).toBe("baton");
  expect(result.instructions).toContain("catch_up");
});

it.each(["2099-01-01", undefined])("initialize offers the newest version it knows for %s", async (protocolVersion) => {
  expect((await rpc("initialize", { protocolVersion })).result.protocolVersion).toBe("2025-11-25");
});

it("ping answers with an empty result", async () => {
  expect(await rpc("ping")).toEqual({ jsonrpc: "2.0", id: 1, result: {} });
});

it("tools/list describes the five tools", async () => {
  const { tools } = (await rpc("tools/list")).result;
  expect(tools.map((t: any) => t.name)).toEqual(["catch_up", "save_update", "update_brief", "search_memory", "mark_done"]);
  for (const t of tools) expect(t.inputSchema.type).toBe("object");
});

it("save_update, catch_up, search_memory and mark_done work together", async () => {
  expect((await tool("catch_up")).text).toContain("Baton is empty");
  expect((await save("My Courier App!", "Ship the beta", "todo")).text).toBe("Saved to my-courier-app: #1 [ ] todo: Ship the beta (just now, Claude)");
  await save("my-courier-app", "Use Postgres", "decision", "ChatGPT");
  await save("my-courier-app", "Built login", "progress");

  const { text } = await tool("catch_up", { project: "My Courier App" });
  expect(text).toMatch(/## Open to-dos and questions\n#1 \[ \] todo: Ship the beta/);
  expect(text).toMatch(/## Decisions .*\n#2 decision: Use Postgres \(just now, ChatGPT\)/);
  expect(text).toMatch(/## Recent updates .*\n#3 progress: Built login/);

  expect((await tool("mark_done", { id: 1 })).text).toContain("#1 [x] todo");
  expect((await tool("catch_up", { project: "my-courier-app" })).text).not.toContain("Open to-dos");
  expect((await tool("mark_done", { id: 1, done: false })).text).toContain("#1 [ ] todo");
  expect((await tool("search_memory", { query: "postgres" })).text).toBe("[my-courier-app] #2 decision: Use Postgres (just now, ChatGPT)");
  expect((await tool("search_memory", { query: "nothing-like-this" })).text).toBe("Nothing found.");
  expect((await tool("catch_up", {})).text).toContain("- my-courier-app (active just now, 1 open to-dos): no brief yet");
});

it("update_brief replaces the brief and names its writer", async () => {
  await tool("update_brief", { project: "courier", brief: "Old", source: "Claude" });
  await tool("update_brief", { project: "courier", brief: "New goal", source: "ChatGPT" });
  const { text } = await tool("catch_up", { project: "courier" });
  expect(text).toContain("## Brief (last written by ChatGPT)\nNew goal");
  expect(text).not.toContain("Old");
});

it("catch_up on an unknown project names the ones that exist", async () => {
  await save("courier", "x");
  expect((await tool("catch_up", { project: "nope" })).text).toContain('no project called "nope" in Baton yet. Existing projects: courier.');
});

it.each([
  ["save_update", { project: "a", kind: "gossip", text: "x" }, "kind must be one of"],
  ["save_update", { project: "a", kind: "note", text: "  " }, "text is empty"],
  ["save_update", { project: "!!!", kind: "note", text: "x" }, "Give a project name"],
  ["save_update", { project: "a", kind: "note", text: "x".repeat(4001) }, "under 4000 characters"],
  ["update_brief", { project: "a", brief: "x".repeat(8001) }, "under 8000 characters"],
  ["search_memory", { query: " " }, "Give something to search for"],
  ["mark_done", { id: 99 }, "No entry #99"],
])("%s %j comes back as an error the assistant can read", async (name, args, message) => {
  const res = await tool(name, args);
  expect(res.isError).toBe(true);
  expect(res.text).toContain(message);
  expect((await tool("catch_up")).text).toContain("Baton is empty");
});

it("reports bad JSON as a parse error", async () => {
  const res = await post("mcp", "{nope");
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
});

it("reports unknown methods, unknown tools and wrong JSON-RPC versions", async () => {
  expect((await rpc("resources/list")).error).toEqual({ code: -32601, message: "Method not found: resources/list" });
  expect((await rpc("tools/call", { name: "drop_tables" })).error).toEqual({ code: -32602, message: "Unknown tool: drop_tables" });
  expect((await rpc("tools/call")).error.code).toBe(-32602);
  expect(await (await post("mcp", { jsonrpc: "1.0", id: "a", method: "ping" })).json()).toMatchObject({ id: "a", error: { code: -32600 } });
});

it("accepts notifications with 202 and no body", async () => {
  for (const method of ["notifications/initialized", "notifications/cancelled", "notifications/unheard-of"]) {
    const res = await post("mcp", { jsonrpc: "2.0", method });
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("");
  }
});

it("answers a batch, leaving notifications out", async () => {
  const res = await post("mcp", [
    { jsonrpc: "2.0", id: 0, method: "ping" },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: "b", method: "nope" },
  ]);
  expect(await res.json()).toMatchObject([{ id: 0, result: {} }, { id: "b", error: { code: -32601 } }]);
});

it("offers no event stream and takes only POST", async () => {
  expect((await get("mcp")).status).toBe(405);
  expect((await get("mcp", { method: "PUT", body: "{}" })).status).toBe(405);
  expect((await get("mcp", { method: "DELETE" })).status).toBe(204);
});

it.each(["null", "5", '"ping"', "{}", '{"method":"ping"}', "[]"])("rejects %s, which is not a JSON-RPC message", async (body) => {
  const res = await post("mcp", body);
  expect(res.status).toBe(400);
  expect(await res.json()).toMatchObject({ jsonrpc: "2.0", id: null, error: { code: -32600 } });
});

it("accepts a client's response without answering it", async () => {
  const res = await post("mcp", { jsonrpc: "2.0", id: 1, result: {} });
  expect(res.status).toBe(202);
  expect(await res.text()).toBe("");
});

it("rejects tool arguments that are not an object", async () => {
  for (const args of [["courier"], "courier"]) {
    expect((await rpc("tools/call", { name: "catch_up", arguments: args })).error?.code).toBe(-32602);
  }
});

it("answers 400 to a protocol version it does not speak, so newer clients fall back to initialize", async () => {
  const send = (version: string, method: string) =>
    get("mcp", { method: "POST", headers: { "mcp-protocol-version": version }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method }) });
  const res = await send("2026-07-28", "tools/list");
  expect(res.status).toBe(400);
  // -32022 is the newer protocol's own code and would tell the client not to fall back.
  expect((await res.json<any>()).error.code).toBe(-32000);
  expect((await send("2025-06-18", "tools/list")).status).toBe(200);
  expect((await send("2026-07-28", "initialize")).status).toBe(200);
});

it("update_brief without a brief is an error and keeps the old one", async () => {
  await tool("update_brief", { project: "courier", brief: "Precious", source: "Claude" });
  for (const brief of [undefined, null, { text: "x" }, ["x"]]) {
    expect((await tool("update_brief", { project: "courier", brief, source: "Claude" })).isError).toBe(true);
  }
  expect((await tool("catch_up", { project: "courier" })).text).toContain("Precious");
});

it.each([
  ["save_update", { project: "p", kind: "note", text: { a: 1 }, source: "Claude" }],
  ["save_update", { project: ["p"], kind: "note", text: "x", source: "Claude" }],
  ["save_update", { project: "p", kind: "note", text: "x", source: {} }],
  ["search_memory", { query: ["ship"] }],
  ["catch_up", { project: { name: "p" } }],
  ["mark_done", { id: true }],
  ["mark_done", { id: [1] }],
  ["mark_done", { id: "abc" }],
  ["mark_done", { id: 1.5 }],
  ["mark_done", {}],
  ["mark_done", { id: 1, done: "false" }],
])("%s refuses values of the wrong type: %j", async (name, args) => {
  await save("p", "ship", "todo");
  expect((await tool(name, args)).isError).toBe(true);
  expect((await tool("catch_up", { project: "p" })).text).toContain("1 saved entries");
  expect((await tool("catch_up", { project: "p" })).text).toContain("#1 [ ] todo: ship");
});

it("still accepts numbers sent as strings, and names sent as numbers", async () => {
  await save(2026 as any, "ship", "todo");
  expect((await tool("mark_done", { id: "1" })).text).toContain("#1 [x] todo: ship");
  expect((await tool("catch_up", { project: 2026 })).text).toContain("# 2026");
});
