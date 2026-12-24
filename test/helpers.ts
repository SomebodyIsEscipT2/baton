import { env, exports } from "cloudflare:workers";

export const ORIGIN = "https://baton.example";

/** Fetch a path below the secret, for example "mcp" or "api/projects". */
export function get(path: string, init?: RequestInit): Promise<Response> {
  return exports.default.fetch(`${ORIGIN}/${env.SECRET}/${path}`, { redirect: "manual", ...init });
}

export function post(path: string, body: unknown): Promise<Response> {
  return get(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

export async function rpc(method: string, params?: unknown): Promise<any> {
  return (await post("mcp", { jsonrpc: "2.0", id: 1, method, params })).json();
}

/** Call a tool and return what the assistant would read. */
export async function tool(name: string, args?: unknown): Promise<{ text: string; isError: boolean }> {
  const reply = await rpc("tools/call", { name, arguments: args });
  if (reply.error) throw new Error(`${reply.error.code} ${reply.error.message}`);
  return { text: reply.result.content[0].text, isError: reply.result.isError ?? false };
}

export const save = (project: string, text: string, kind = "note", source = "Claude") =>
  tool("save_update", { project, kind, text, source });
