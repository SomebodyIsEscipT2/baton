// Everything that touches the database. Used by both the MCP tools and the web page.

export const KINDS = ["progress", "decision", "todo", "note", "question"] as const;
export type Kind = (typeof KINDS)[number];

export interface Project {
  slug: string;
  brief: string;
  brief_by: string | null;
  created_at: number;
  updated_at: number;
}

export interface Entry {
  id: number;
  project: string;
  kind: Kind;
  text: string;
  source: string | null;
  done: number;
  created_at: number;
}

export class UserError extends Error {}

/** Callers send whatever they like. Take text (or a number), and refuse anything that would be saved as "[object Object]". */
function asText(value: unknown, what: string): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" && typeof value !== "number") throw new UserError(`The ${what} must be text.`);
  return String(value);
}

function asId(value: unknown): number {
  const id = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (!Number.isSafeInteger(id)) throw new UserError("Give the entry's id as a whole number, for example 12.");
  return id as number;
}

/** "My Courier App!" -> "my-courier-app" */
export function slugify(name: unknown): string {
  const slug = asText(name, "project name")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);
  if (!slug) throw new UserError("Give a project name, for example \"courier\".");
  return slug;
}

function cleanText(text: unknown, max = 4000): string {
  const t = asText(text, "text").trim();
  if (!t) throw new UserError("The text is empty.");
  if (t.length > max) throw new UserError(`Keep it under ${max} characters; this was ${t.length}. Summarize it.`);
  return t;
}

/** Cut to a length without leaving half an emoji behind, which some JSON parsers reject. */
const clip = (s: string, max: number) => s.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");

function cleanSource(source: unknown): string | null {
  const s = clip(asText(source, "source").trim(), 40);
  return s || null;
}

/** SQLite only changes the case of a-z, so other alphabets are matched as typed, lower, UPPER and Capitalized. */
function caseVariants(word: string): string[] {
  const lower = word.toLowerCase();
  const [first = "", ...rest] = lower;
  const variants = [word, lower, word.toUpperCase(), first.toUpperCase() + rest.join("")];
  return [...new Set(variants.map((v) => v.replace(/[A-Z]/g, (c) => c.toLowerCase())))];
}

const OPEN = "kind IN ('todo','question') AND done = 0";

export class Store {
  constructor(private db: D1Database) {}

  private async touch(slug: string, now: number) {
    await this.db
      .prepare(
        `INSERT INTO projects (slug, brief, created_at, updated_at) VALUES (?1, '', ?2, ?2)
         ON CONFLICT(slug) DO UPDATE SET updated_at = ?2`,
      )
      .bind(slug, now)
      .run();
  }

  async listProjects(): Promise<(Project & { entries: number; open_todos: number })[]> {
    const { results } = await this.db
      .prepare(
        `SELECT p.*,
           (SELECT COUNT(*) FROM entries e WHERE e.project = p.slug) AS entries,
           (SELECT COUNT(*) FROM entries e WHERE e.project = p.slug AND ${OPEN}) AS open_todos
         FROM projects p ORDER BY p.updated_at DESC`,
      )
      .all<Project & { entries: number; open_todos: number }>();
    return results;
  }

  async getProject(slug: string): Promise<Project | null> {
    return this.db.prepare(`SELECT * FROM projects WHERE slug = ?1`).bind(slug).first<Project>();
  }

  /** The newest entries, plus any older to-dos and questions that are still open. */
  async entries(slug: string, limit = 200): Promise<Entry[]> {
    const { results } = await this.db
      .prepare(
        `SELECT * FROM entries WHERE project = ?1 AND ((${OPEN}) OR id IN
           (SELECT id FROM entries WHERE project = ?1 ORDER BY created_at DESC, id DESC LIMIT ?2))
         ORDER BY created_at DESC, id DESC`,
      )
      .bind(slug, limit)
      .all<Entry>();
    return results;
  }

  /** What catch_up shows. Each part has its own query, so many new notes can't push out an old to-do or decision. */
  async digest(slug: string): Promise<{ total: number; open: Entry[]; decisions: Entry[]; recent: Entry[] }> {
    const pick = (where: string, limit: number) =>
      this.db
        .prepare(`SELECT * FROM entries WHERE project = ?1 AND ${where} ORDER BY created_at DESC, id DESC LIMIT ${limit}`)
        .bind(slug);
    const [count, open, decisions, recent] = await this.db.batch<any>([
      this.db.prepare(`SELECT COUNT(*) AS n FROM entries WHERE project = ?1`).bind(slug),
      pick(OPEN, 300),
      pick(`kind = 'decision'`, 15),
      pick(`kind != 'decision' AND NOT (${OPEN})`, 15),
    ]);
    return { total: count.results[0].n, open: open.results, decisions: decisions.results, recent: recent.results };
  }

  async addEntry(project: unknown, kind: unknown, text: unknown, source: unknown): Promise<Entry> {
    const slug = slugify(project);
    if (!KINDS.includes(kind as Kind)) throw new UserError(`kind must be one of: ${KINDS.join(", ")}.`);
    const body = cleanText(text);
    const by = cleanSource(source);
    const now = Date.now();
    await this.touch(slug, now);
    const row = await this.db
      .prepare(`INSERT INTO entries (project, kind, text, source, created_at) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING *`)
      .bind(slug, kind, body, by, now)
      .first<Entry>();
    return row!;
  }

  /** Starts a project, or returns the one that already has this name, unchanged. */
  async createProject(project: unknown): Promise<Project> {
    const slug = slugify(project);
    await this.db
      .prepare(`INSERT INTO projects (slug, brief, created_at, updated_at) VALUES (?1, '', ?2, ?2) ON CONFLICT(slug) DO NOTHING`)
      .bind(slug, Date.now())
      .run();
    return (await this.getProject(slug))!;
  }

  async setBrief(project: unknown, brief: unknown, source: unknown): Promise<Project> {
    const slug = slugify(project);
    // An empty brief clears it on purpose. A missing one is a mistake and must not erase what is there.
    if (brief === undefined || brief === null) throw new UserError("Give the full new brief.");
    const body = asText(brief, "brief").trim();
    if (body.length > 8000) throw new UserError("Keep the brief under 8000 characters.");
    const by = cleanSource(source);
    const now = Date.now();
    await this.touch(slug, now);
    await this.db
      .prepare(`UPDATE projects SET brief = ?2, brief_by = ?3, updated_at = ?4 WHERE slug = ?1`)
      .bind(slug, body, by, now)
      .run();
    return (await this.getProject(slug))!;
  }

  async setDone(id: unknown, done: unknown): Promise<Entry> {
    if (typeof done !== "boolean") throw new UserError("done must be true or false.");
    const row = await this.db
      .prepare(`UPDATE entries SET done = ?2 WHERE id = ?1 RETURNING *`)
      .bind(asId(id), done ? 1 : 0)
      .first<Entry>();
    if (!row) throw new UserError(`No entry #${id}.`);
    await this.touch(row.project, Date.now());
    return row;
  }

  async deleteEntry(id: unknown): Promise<Entry> {
    const row = await this.db.prepare(`DELETE FROM entries WHERE id = ?1 RETURNING *`).bind(asId(id)).first<Entry>();
    if (!row) throw new UserError(`No entry #${id}.`);
    return row;
  }

  async deleteProject(project: unknown): Promise<void> {
    const slug = slugify(project);
    await this.db.batch([
      this.db.prepare(`DELETE FROM entries WHERE project = ?1`).bind(slug),
      this.db.prepare(`DELETE FROM projects WHERE slug = ?1`).bind(slug),
    ]);
  }

  async search(query: unknown, project?: unknown, limit = 30): Promise<Entry[]> {
    const words = asText(query, "query").split(/\s+/).filter(Boolean).slice(0, 8);
    if (!words.length) throw new UserError("Give something to search for.");
    if (words.some((w) => w.length > 4000)) throw new UserError("Keep each search word under 4000 characters.");
    const binds: unknown[] = [];
    // instr() rather than LIKE: D1 refuses LIKE patterns over 50 bytes, and % and _ need no escaping.
    const where = words.map((w) => `(${caseVariants(w).map((v) => `instr(LOWER(text), ?${binds.push(v)}) > 0`).join(" OR ")})`);
    if (project) where.push(`project = ?${binds.push(slugify(project))}`);
    binds.push(limit);
    const { results } = await this.db
      .prepare(`SELECT * FROM entries WHERE ${where.join(" AND ")} ORDER BY created_at DESC, id DESC LIMIT ?${binds.length}`)
      .bind(...binds)
      .all<Entry>();
    return results;
  }
}

// ---------- Plain-text views, written for an assistant to read ----------

export function ago(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 90) return "just now";
  const m = Math.round(s / 60);
  if (m < 90) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 45) return `${d} days ago`;
  return new Date(ms).toISOString().slice(0, 10);
}

export function formatEntry(e: Entry): string {
  const box = e.kind === "todo" || e.kind === "question" ? (e.done ? "[x] " : "[ ] ") : "";
  const who = e.source ? `, ${e.source}` : "";
  return `#${e.id} ${box}${e.kind}: ${e.text} (${ago(e.created_at)}${who})`;
}

/** The text an assistant gets when it catches up on one project. */
export async function catchUpText(store: Store, slug: string): Promise<string> {
  const p = await store.getProject(slug);
  if (!p) {
    const all = await store.listProjects();
    const names = all.map((x) => x.slug).join(", ") || "none yet";
    return `There's no project called "${slug}" in Baton yet. Existing projects: ${names}.\n` +
      `If this is new work, start it with update_brief once you know what it is.`;
  }
  const { total, open, decisions, recent } = await store.digest(slug);

  const out: string[] = [];
  out.push(`# ${p.slug}`);
  out.push(`Last activity ${ago(p.updated_at)}. ${total} saved entries.`);
  out.push("");
  out.push(`## Brief${p.brief_by ? ` (last written by ${p.brief_by})` : ""}`);
  out.push(p.brief || "(No brief yet. Write one with update_brief.)");
  if (open.length) {
    out.push("", "## Open to-dos and questions");
    out.push(...open.map(formatEntry));
  }
  if (decisions.length) {
    out.push("", "## Decisions (newest first; follow these unless the user changes them)");
    out.push(...decisions.map(formatEntry));
  }
  if (recent.length) {
    out.push("", "## Recent updates (newest first)");
    out.push(...recent.map(formatEntry));
  }
  return out.join("\n");
}

export async function overviewText(store: Store): Promise<string> {
  const all = await store.listProjects();
  if (!all.length) {
    return "Baton is empty: nothing has been saved yet. When you and the user get something done or decided, " +
      "save it with save_update, and write a short brief with update_brief.";
  }
  const lines = all.map((p) => {
    const firstLine = clip(p.brief.split("\n").find((l) => l.trim()) ?? "no brief yet", 160);
    const todos = p.open_todos ? `, ${p.open_todos} open to-dos` : "";
    return `- ${p.slug} (active ${ago(p.updated_at)}${todos}): ${firstLine}`;
  });
  return `Projects in Baton, most recent first:\n${lines.join("\n")}`;
}
