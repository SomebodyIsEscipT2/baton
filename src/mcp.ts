// A small MCP server over Streamable HTTP (JSON responses, no sessions).
// Claude (claude.ai, Desktop, Code) and ChatGPT (developer mode connectors) both speak this.

import { KINDS, Store, UserError, catchUpText, formatEntry, overviewText, slugify } from "./store";

const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS = `Baton is the user's shared memory across AI assistants (Claude, ChatGPT, Grok and others).
Each assistant reads it to catch itself up and writes to it so the next one doesn't have to ask the user to re-explain.

- At the start of a conversation about ongoing work, call catch_up (with the project name if you can tell it) before asking the user for background.
- When something is finished, decided, or left to do, call save_update with one or two short sentences. Save decisions as kind "decision" and next steps as "todo".
- When the overall picture changes (new goal, new phase), rewrite the project's brief with update_brief: what it is, the goal, where it stands, the next step. Keep it under ~15 lines.
- Always pass source as your own name (for example "Claude" or "ChatGPT").
- Save summaries, never whole conversations, and never passwords, keys or other secrets.`;

const SOURCE = { type: "string", description: 'Who is writing: your assistant name, e.g. "Claude" or "ChatGPT".' };
const PROJECT = { type: "string", description: 'Short project name, e.g. "courier". Lowercase; spaces become dashes.' };

const TOOLS = [
  {
    name: "catch_up",
    title: "Catch up",
    description:
      "Read what the user is working on: a project's brief, open to-dos, decisions and recent updates saved by any assistant. " +
      "Without a project, lists every project with its last activity. Call this before asking the user to re-explain their work.",
    inputSchema: { type: "object", properties: { project: PROJECT }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "save_update",
    title: "Save an update",
    description:
      "Save one short entry to a project so other assistants know about it. kind: progress (something got done), decision (a choice to keep following), " +
      "todo (a next step), question (something open to ask or figure out), note (useful fact or context). Creates the project if it is new.",
    inputSchema: {
      type: "object",
      properties: {
        project: PROJECT,
        kind: { type: "string", enum: [...KINDS] },
        text: { type: "string", description: "One or two sentences. A summary, not a transcript." },
        source: SOURCE,
      },
      required: ["project", "kind", "text", "source"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "update_brief",
    title: "Rewrite a project's brief",
    description:
      "Replace a project's brief: the short living summary every assistant reads first (what it is, goal, current state, next step, key constraints). " +
      "Read the current brief with catch_up first and keep what is still true.",
    inputSchema: {
      type: "object",
      properties: { project: PROJECT, brief: { type: "string", description: "The full new brief, under ~15 lines." }, source: SOURCE },
      required: ["project", "brief", "source"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "search_memory",
    title: "Search memory",
    description: "Find saved entries containing all the given words, newest first. Optionally only in one project.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" }, project: PROJECT },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "mark_done",
    title: "Mark a to-do done",
    description: "Tick off a todo or question by its #id (shown by catch_up). Set done to false to reopen it.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "integer" }, done: { type: "boolean", default: true } },
      required: ["id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

type Json = Record<string, any>;
const text = (t: string, isError = false) => ({ content: [{ type: "text", text: t }], ...(isError ? { isError: true } : {}) });

async function callTool(store: Store, name: string, a: Json) {
  switch (name) {
    case "catch_up":
      return text(a.project ? await catchUpText(store, slugify(a.project)) : await overviewText(store));
    case "save_update": {
      const e = await store.addEntry(a.project, a.kind, a.text, a.source);
      return text(`Saved to ${e.project}: ${formatEntry(e)}`);
    }
    case "update_brief": {
      const p = await store.setBrief(a.project, a.brief, a.source);
      return text(`Brief for ${p.slug} updated.`);
    }
    case "search_memory": {
      const hits = await store.search(a.query, a.project);
      return text(hits.length ? hits.map((e) => `[${e.project}] ${formatEntry(e)}`).join("\n") : "Nothing found.");
    }
    case "mark_done": {
      const e = await store.setDone(a.id, a.done !== false);
      return text(`Updated: ${formatEntry(e)}`);
    }
    default:
      throw new RpcError(-32602, `Unknown tool: ${name}`);
  }
}

class RpcError extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
}

const invalidRequest = (id: unknown = null) => ({ jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid request" } });

async function handleOne(store: Store, msg: Json): Promise<Json | null> {
  const isRequest = msg && typeof msg === "object" && "id" in msg && msg.id !== null;
  // A client may send us a response. We never ask it anything, so there is nothing to do with one.
  if (msg?.jsonrpc === "2.0" && !("method" in msg) && ("result" in msg || "error" in msg)) return null;
  if (msg?.jsonrpc !== "2.0" || typeof msg.method !== "string") return invalidRequest(isRequest ? msg.id : null);
  try {
    let result: Json;
    switch (msg.method) {
      case "initialize": {
        const asked = msg.params?.protocolVersion;
        result = {
          protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "baton", title: "Baton: shared memory", version: "0.1.0" },
          instructions: INSTRUCTIONS,
        };
        break;
      }
      case "ping":
        result = {};
        break;
      case "tools/list":
        result = { tools: TOOLS };
        break;
      case "tools/call": {
        const name = msg.params?.name;
        const args = msg.params?.arguments ?? {};
        if (typeof args !== "object" || Array.isArray(args)) throw new RpcError(-32602, "arguments must be an object");
        try {
          result = await callTool(store, name, args);
        } catch (err) {
          // Mistakes the assistant can fix come back as a tool error it can read, not a protocol error.
          if (err instanceof UserError) result = text(err.message, true);
          else throw err;
        }
        break;
      }
      default:
        if (!isRequest) return null; // notifications (initialized, cancelled, …) need no answer
        throw new RpcError(-32601, `Method not found: ${msg.method}`);
    }
    return isRequest ? { jsonrpc: "2.0", id: msg.id, result } : null;
  } catch (err) {
    if (!isRequest) return null;
    const code = err instanceof RpcError ? err.code : -32603;
    const message = err instanceof RpcError ? err.message : "Internal error";
    if (!(err instanceof RpcError)) console.error(err);
    return { jsonrpc: "2.0", id: msg.id, error: { code, message } };
  }
}

export async function handleMcp(request: Request, store: Store): Promise<Response> {
  if (request.method === "GET") {
    // We never push messages, so there is no event stream to open.
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST, DELETE" } });
  }
  if (request.method === "DELETE") return new Response(null, { status: 204 });
  if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  }

  // The spec asks for a 400 here. Clients on the 2026-07-28 protocol also rely on it to fall back to initialize,
  // so the error must not use that protocol's own codes. initialize itself negotiates the version in its params.
  const version = request.headers.get("mcp-protocol-version");
  if (version && !SUPPORTED_VERSIONS.includes(version) && (body as Json | null)?.method !== "initialize") {
    const message = `Unsupported protocol version. Supported: ${SUPPORTED_VERSIONS.join(", ")}`;
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32000, message } }, { status: 400 });
  }

  const batch = Array.isArray(body);
  if (batch && !(body as unknown[]).length) return Response.json(invalidRequest(), { status: 400 });
  const messages = (batch ? body : [body]) as Json[];
  const replies = (await Promise.all(messages.map((m) => handleOne(store, m)))).filter(Boolean);
  if (!replies.length) return new Response(null, { status: 202 });
  // Nothing usable in the message, not even an id to answer to: that is a bad request, not a reply.
  const status = !batch && replies[0]!.id === null ? 400 : 200;
  return Response.json(batch ? replies : replies[0], { status });
}
