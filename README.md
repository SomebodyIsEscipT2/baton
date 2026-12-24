# Baton

**One shared memory for all your AI assistants.** Claude and ChatGPT connect to Baton over MCP. They read where you
left off and save what got done or decided, so the next assistant catches itself up and you stop re-explaining your
project every time you switch.

- **Runs in your own Cloudflare account.** One Worker and one D1 database, both on the free plan. Your memory never
  goes through anyone else's server.
- **No runtime dependencies.** The MCP server is about 200 lines of hand-written TypeScript (`src/mcp.ts`).
- **Comes with a page you can use.** Read, edit, tick off or delete anything at `/<secret>/`. You can also copy a
  plain-text catch-up to paste into assistants that can't connect yet (Grok, Gemini, others).
- **Saves summaries, not chats.** Entries are one or two sentences, so loading them into every conversation stays
  cheap.

## How it works

```
Claude ──┐                           ┌── projects (living brief per project)
ChatGPT ─┼── MCP over HTTP ── Worker ┤
You ─────┘   /<secret>/mcp     (D1)  └── entries  (progress · decision · todo · question · note)
```

Assistants get five tools:

| Tool | What it does |
| --- | --- |
| `catch_up` | A project's brief, open to-dos, decisions and recent updates. With no project, it lists every project. |
| `save_update` | Saves one short entry: `progress`, `decision`, `todo`, `question` or `note`. |
| `update_brief` | Rewrites a project's living summary (what it is, the goal, where it stands, the next step). |
| `search_memory` | Finds entries by keyword. |
| `mark_done` | Ticks off a to-do or question. |

The server also sends each assistant instructions on how to use these tools: check before asking, save summaries,
never save secrets.

## Deploy your own

You need Node 22.19+ and a free Cloudflare account.

```sh
git clone https://github.com/SomebodyIsEscipT2/baton.git
cd baton
npm install
npx wrangler login

# 1. Create your database, then paste the database_id it prints into wrangler.toml
npx wrangler d1 create baton
npm run db:remote

# 2. Set your secret: a long random string (24+ characters) that becomes part of your private URLs
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
npx wrangler secret put SECRET

# 3. Ship it
npm run deploy
```

Your URLs are then:

- **Connector (for assistants):** `https://baton.<your-subdomain>.workers.dev/<SECRET>/mcp`
- **Your page:** `https://baton.<your-subdomain>.workers.dev/<SECRET>/`

> **Treat these URLs like a password.** Anyone who has one can read and change your memory. Keep them out of
> screenshots, repos and shared chats.

## Connect your assistants

### Claude (claude.ai, Desktop and mobile)

1. Settings → **Connectors** → **Add custom connector**.
2. Name: `Baton`. URL: your connector URL.
3. In a chat, turn Baton on in the tools menu.

Claude Code: `claude mcp add --transport http baton <connector URL>`

### ChatGPT

1. Settings → **Apps & Connectors** → **Advanced settings** → turn on **Developer mode**.
2. Choose **Create** (it may say "Add custom connector").
3. Name: `Baton`. MCP server URL: your connector URL. Authentication: **No authentication** (the secret is in the
   URL).
4. In a chat: **+** → Developer mode → turn Baton on. ChatGPT asks before each write. That prompt is ChatGPT's own
   check, so just approve it.

Menu names change between app versions. If a step looks different, look for "Connectors", "Apps" or "Developer
mode".

### Make them use it without being asked

Add this to your Claude preferences and your ChatGPT custom instructions:

> I use Baton, my shared memory across AI assistants. When I talk about ongoing work, call Baton's catch_up
> first instead of asking me for background. When we finish, decide or plan something, save it with
> save_update (source: your name). Keep each project's brief current with update_brief.

## Develop locally

```sh
cp .dev.vars.example .dev.vars   # then set SECRET
npm run db:local
npm run dev                      # http://127.0.0.1:8787/<SECRET>/
npm run check                    # typecheck
```

### Run the tests

```sh
npm test
```

The tests run the real Worker in Cloudflare's local runtime against a throwaway D1 database. They need no Cloudflare
account and never touch your deployed copy or your `npm run dev` data.

| File | What's in it |
| --- | --- |
| `src/index.ts` | Routing and the secret check (constant-time compare) |
| `src/mcp.ts` | The MCP server: JSON-RPC over Streamable HTTP, JSON responses, no sessions |
| `src/store.ts` | All database access, plus the plain-text views assistants read |
| `src/page.ts` | The web page (plain HTML, CSS and JS, no build step) |
| `schema.sql` | Two tables: `projects` and `entries` |
| `test/` | The automated tests |

## Design decisions

- **The secret goes in the URL, not a login.** Custom connectors in claude.ai and ChatGPT can't send custom headers,
  so a path secret is the simplest thing that works everywhere. Wrong secrets get a plain 404. OAuth is the upgrade
  path if you want real sign-in.
- **Summaries, not transcripts.** Entries are capped at 4,000 characters and briefs at 8,000, which keeps memory
  readable for you and small for the model.
- **Decisions are their own kind.** `catch_up` lists decisions in their own section and tells the assistant to
  follow them, so a choice made in one assistant holds in the others.

## Security

Baton is single-user and built for personal use. Your secret URL is the only thing protecting your data, so if it
leaks, rotate it with `npx wrangler secret put SECRET` and update your connectors. If you find a vulnerability,
please open a private security advisory on GitHub instead of a public issue.

Because the secret is in the URL, `wrangler.toml` turns off Cloudflare's per-request logs, which record URLs. Errors
are still logged. If you add your own logging, a proxy or a tail Worker, keep request URLs out of it.

## License

[MIT](LICENSE)
