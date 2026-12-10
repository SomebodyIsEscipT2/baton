# Baton

A shared memory for your AI assistants. Claude and ChatGPT connect to it, read where you left off,
and save what got done or decided. The next assistant catches itself up, so you stop re-explaining.

- **Server:** a Cloudflare Worker (free plan) with a D1 database. Your data stays in your own Cloudflare account.
- **Protocol:** MCP over Streamable HTTP at `/<secret>/mcp`.
- **Your page:** `/<secret>/` to read, edit, tick off and delete anything, and to copy a catch-up for assistants
  that can't connect (Grok, Gemini, anything else).
- **Your private URLs** are in `connector-url.txt` (not committed). Anyone with them can read and change your
  memory, so don't share them.

## What the assistants can do

| Tool | What it does |
| --- | --- |
| `catch_up` | Brief, open to-dos, decisions and recent updates for a project. Lists every project when none is given. |
| `save_update` | Save one short entry: `progress`, `decision`, `todo`, `question` or `note`. |
| `update_brief` | Rewrite a project's living summary (what it is, goal, where it stands, next step). |
| `search_memory` | Find entries by words. |
| `mark_done` | Tick off a to-do or question. |

The server also tells each assistant how to use it (check first, save summaries, never save secrets).

## Connect Claude (claude.ai, Desktop and the phone app)

1. Settings → **Connectors** → **Add custom connector**.
2. Name: `Baton`. URL: the connector URL from `connector-url.txt`. Add.
3. In a chat, make sure Baton is on in the tools menu.

Claude Code: `claude mcp add --transport http baton <connector URL>`

## Connect ChatGPT

1. Settings → **Apps & Connectors** → **Advanced settings** → turn on **Developer mode**.
2. Back in Apps & Connectors, choose **Create** (it may say "Add custom connector").
3. Name: `Baton`. MCP server URL: the connector URL. Authentication: **No authentication** (the secret is in the URL).
   Confirm and create.
4. In a chat, open the **+** menu → Developer mode → turn on Baton. ChatGPT will ask you before each save. That's
   ChatGPT's own safety check, so just approve it.

Menu names move around between app versions. If a step looks different, look for "Connectors", "Apps" or "Developer mode".

## Make them use it without being asked

Paste this into Claude (Settings → Profile → personal preferences) and ChatGPT (Personalization → Custom instructions):

> I use Baton, my shared memory across AI assistants. When I talk about ongoing work, call Baton's catch_up
> first instead of asking me for background. When we finish, decide or plan something, save it with
> save_update (source: your name). Keep each project's brief current with update_brief.

## Working on Baton

```
npm install
npm run db:local        # local database
npm run dev             # http://127.0.0.1:8787/<SECRET from .dev.vars>/
npm run check           # typecheck
npm run deploy
npx wrangler secret put SECRET   # change the secret (then update both connectors)
```

No dependencies at run time: the MCP server is written by hand in `src/mcp.ts`, the database code is in `src/store.ts`,
and the page is in `src/page.ts`.

## Why it's built this way

- **The secret is in the URL**, not a login, because claude.ai and ChatGPT custom connectors can't send custom
  headers. OAuth would be the upgrade if you ever want a real sign-in.
- **It saves short summaries, not chats**, so it stays small, readable and cheap to load into every conversation.
