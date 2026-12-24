// Baton: one Worker, three doors, all behind a secret path segment.
//   /<SECRET>/mcp   the MCP server that Claude and ChatGPT connect to
//   /<SECRET>/      the page where you read and edit the memory yourself
//   /<SECRET>/api/  what that page calls

import { handleMcp } from "./mcp";
import { PAGE } from "./page";
import { Store, UserError, catchUpText, slugify } from "./store";

export interface Env {
  DB: D1Database;
  SECRET: string;
}

function sameSecret(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.byteLength !== y.byteLength) return false;
  return crypto.subtle.timingSafeEqual(x, y);
}

const notFound = () => new Response("Not found", { status: 404 });

async function handleApi(path: string, request: Request, store: Store): Promise<Response> {
  const url = new URL(request.url);
  const body: any = request.method === "POST" ? ((await request.json().catch(() => null)) ?? {}) : {};
  switch (`${request.method} ${path}`) {
    case "GET projects":
      return Response.json(await store.listProjects());
    case "GET project": {
      const slug = slugify(url.searchParams.get("slug") ?? "");
      const project = await store.getProject(slug);
      if (!project) return Response.json({ error: "No such project" }, { status: 404 });
      return Response.json({ project, entries: await store.entries(slug, 500) });
    }
    case "GET catchup":
      return Response.json({ text: await catchUpText(store, slugify(url.searchParams.get("slug") ?? "")) });
    case "POST project":
      return Response.json(await store.createProject(body.project));
    case "POST brief":
      return Response.json(await store.setBrief(body.project, body.brief, "me"));
    case "POST entry":
      return Response.json(await store.addEntry(body.project, body.kind, body.text, "me"));
    case "POST done":
      return Response.json(await store.setDone(body.id, body.done ?? false));
    case "POST delete":
      return Response.json(await store.deleteEntry(body.id));
    case "POST delete-project":
      await store.deleteProject(body.project);
      return Response.json({ ok: true });
    default:
      return notFound();
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!env.SECRET || env.SECRET.length < 24) {
      return new Response("Baton is not set up: the SECRET is missing or too short.", { status: 500 });
    }
    const url = new URL(request.url);
    const [secret = "", door = "", ...rest] = url.pathname.split("/").filter(Boolean);
    if (!sameSecret(secret, env.SECRET)) return notFound();

    const store = new Store(env.DB);
    try {
      if (door === "mcp" && rest.length === 0) return await handleMcp(request, store);
      if (door === "api" && rest.length === 1) return await handleApi(rest[0], request, store);
      if (door === "" && request.method === "GET") {
        if (!url.pathname.endsWith("/")) return Response.redirect(`${url.origin}${url.pathname}/`, 301);
        return new Response(PAGE, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store",
            "referrer-policy": "no-referrer",
            "x-robots-tag": "noindex",
          },
        });
      }
      return notFound();
    } catch (err) {
      if (err instanceof UserError) return Response.json({ error: err.message }, { status: 400 });
      console.error(err);
      return Response.json({ error: "Something went wrong." }, { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;
