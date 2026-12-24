// The page you open yourself to read and edit Baton. Plain HTML, CSS and JS; no build step.
// Note: the client script avoids backticks so it can live inside this template string.

export const PAGE = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Baton</title>
<style>
  :root {
    --ink: #121212; --ink-2: #4a4a4a; --ink-3: #8a8a8a; --line: #e6e3dc; --paper: #faf8f4; --card: #ffffff;
    --accent: #ff5a1f; --accent-ink: #ffffff;
    --claude: #d97757; --chatgpt: #10a37f; --grok: #3b3b3b; --gemini: #4f7df3; --me: #7a5cff; --other: #9a9a9a;
    --radius: 14px;
  }
  @media (prefers-color-scheme: dark) {
    :root { --ink: #f1efe9; --ink-2: #bdb9b0; --ink-3: #85827b; --line: #2c2b28; --paper: #141413; --card: #1c1c1a; --grok: #cfcfcf; }
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: var(--paper); color: var(--ink); }
  body { font: 15px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  button, input, textarea, select { font: inherit; color: inherit; }
  .app { display: grid; grid-template-columns: 280px 1fr; min-height: 100vh; }
  aside { border-right: 1px solid var(--line); padding: 22px 16px; position: sticky; top: 0; height: 100vh; overflow: auto; }
  .logo { display: flex; align-items: center; gap: 10px; font-weight: 750; font-size: 20px; letter-spacing: -0.02em; margin: 0 6px 4px; }
  .logo i { width: 26px; height: 8px; border-radius: 4px; background: var(--accent); transform: rotate(-35deg); display: inline-block; }
  .tag { color: var(--ink-3); font-size: 13px; margin: 0 6px 20px; }
  .proj { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 10px 12px; border-radius: 10px; cursor: pointer; }
  .proj:hover { background: var(--card); }
  .proj.on { background: var(--ink); color: var(--paper); }
  .proj b { display: block; font-weight: 650; }
  .proj small { color: var(--ink-3); font-size: 12px; }
  .proj.on small { color: inherit; opacity: .7; }
  .newp { margin-top: 12px; width: 100%; padding: 10px 12px; border: 1px dashed var(--line); border-radius: 10px; background: none; cursor: pointer; color: var(--ink-2); }
  .newp:hover { border-color: var(--ink-3); }
  main { padding: 34px clamp(18px, 4vw, 56px) 80px; max-width: 920px; width: 100%; }
  .head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 22px; }
  h1 { font-size: clamp(28px, 4vw, 40px); line-height: 1.05; letter-spacing: -0.03em; margin: 0; }
  .sub { color: var(--ink-3); font-size: 13px; margin-top: 6px; }
  .btn { border: 1px solid var(--line); background: var(--card); padding: 8px 14px; border-radius: 999px; cursor: pointer; font-weight: 600; font-size: 14px; }
  .btn:hover { border-color: var(--ink-3); }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
  .btn.ghost { background: none; border-color: transparent; color: var(--ink-3); }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); padding: 18px 20px; margin-bottom: 18px; }
  .label { font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: var(--ink-3); font-weight: 700; display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .brief { white-space: pre-wrap; font-size: 16px; }
  .brief.empty { color: var(--ink-3); font-style: italic; }
  textarea { width: 100%; border: 1px solid var(--line); border-radius: 10px; background: var(--paper); padding: 10px 12px; resize: vertical; min-height: 44px; }
  textarea:focus, input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
  .compose { display: grid; gap: 10px; }
  .kinds { display: flex; gap: 6px; flex-wrap: wrap; }
  .kind { border: 1px solid var(--line); background: none; padding: 4px 11px; border-radius: 999px; cursor: pointer; font-size: 13px; color: var(--ink-2); }
  .kind.on { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .row { display: flex; gap: 8px; justify-content: flex-end; }
  .filters { display: flex; gap: 6px; margin: 26px 0 10px; }
  .timeline { list-style: none; padding: 0; margin: 0; }
  .e { display: grid; grid-template-columns: 22px 1fr auto; gap: 12px; padding: 14px 4px; border-bottom: 1px solid var(--line); align-items: start; }
  .dot { width: 10px; height: 10px; border-radius: 50%; margin: 7px 0 0 6px; background: var(--other); }
  .e input[type=checkbox] { width: 18px; height: 18px; margin: 3px 0 0 2px; accent-color: var(--accent); cursor: pointer; }
  .e .txt { white-space: pre-wrap; word-break: break-word; }
  .e.done .txt { text-decoration: line-through; color: var(--ink-3); }
  .meta { font-size: 12px; color: var(--ink-3); margin-top: 4px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .pill { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; padding: 1px 8px; border-radius: 999px; border: 1px solid currentColor; }
  .pill.decision { color: var(--accent); }
  .src { font-weight: 650; }
  .x { opacity: 0; border: 0; background: none; cursor: pointer; color: var(--ink-3); font-size: 18px; line-height: 1; padding: 2px 6px; }
  .e:hover .x, .x:focus { opacity: 1; }
  .empty-state { text-align: center; padding: 70px 20px; color: var(--ink-2); }
  .empty-state h2 { font-size: 26px; letter-spacing: -0.02em; margin: 0 0 8px; color: var(--ink); }
  .toast { position: fixed; bottom: 22px; left: 50%; transform: translateX(-50%); background: var(--ink); color: var(--paper); padding: 10px 18px; border-radius: 999px; font-size: 14px; opacity: 0; transition: opacity .2s; pointer-events: none; }
  .toast.show { opacity: 1; }
  .mobile-pick { display: none; }
  @media (max-width: 760px) {
    .app { grid-template-columns: 1fr; }
    aside { position: static; height: auto; border-right: 0; border-bottom: 1px solid var(--line); padding: 16px; }
    .plist { display: none; }
    .mobile-pick { display: flex; gap: 8px; }
    .plist-only { display: none; }
    .mobile-pick select { flex: 1; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); }
    .tag { margin-bottom: 12px; }
    .x { opacity: 1; }
  }
</style>
</head>
<body>
<div class="app">
  <aside>
    <div class="logo"><i></i>Baton</div>
    <div class="tag">What your assistants know about your work.</div>
    <div class="plist" id="plist"></div>
    <div class="mobile-pick"><select id="psel" aria-label="Project"></select><button class="btn" id="newp2">New</button></div>
    <button class="newp plist-only" id="newp">+ New project</button>
  </aside>
  <main id="main"></main>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script>
(function () {
  var KINDS = ["progress", "decision", "todo", "question", "note"];
  var state = { projects: [], current: null, data: null, filter: "all", kind: "progress", editing: false, draft: "", briefDraft: "" };
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ago(ms) {
    var s = Math.max(0, (Date.now() - ms) / 1000);
    if (s < 90) return "just now";
    var m = Math.round(s / 60); if (m < 90) return m + " min ago";
    var h = Math.round(m / 60); if (h < 36) return h + " h ago";
    var d = Math.round(h / 24); if (d < 45) return d + " days ago";
    return new Date(ms).toLocaleDateString();
  }
  function srcColor(src) {
    var s = (src || "").toLowerCase();
    if (s.indexOf("claude") >= 0) return "var(--claude)";
    if (s.indexOf("gpt") >= 0 || s.indexOf("openai") >= 0) return "var(--chatgpt)";
    if (s.indexOf("grok") >= 0) return "var(--grok)";
    if (s.indexOf("gemini") >= 0) return "var(--gemini)";
    if (s === "me") return "var(--me)";
    return "var(--other)";
  }
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove("show"); }, 1800); }

  function api(path, body) {
    return fetch("api/" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {})
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "Request failed"); return j; }); })
      .catch(function (e) { toast(e.message); throw e; });
  }

  function loadProjects() {
    return api("projects").then(function (list) {
      state.projects = list;
      if (!state.current || !list.some(function (p) { return p.slug === state.current; })) {
        var fromHash = location.hash.slice(1);
        state.current = list.some(function (p) { return p.slug === fromHash; }) ? fromHash : (list[0] && list[0].slug) || null;
      }
      renderSidebar();
    });
  }
  function loadProject() {
    if (!state.current) { state.data = null; renderMain(); return Promise.resolve(); }
    history.replaceState(null, "", "#" + encodeURIComponent(state.current));
    var slug = state.current;
    return api("project?slug=" + encodeURIComponent(slug)).then(function (d) {
      if (slug !== state.current) return; // you moved on while this was loading
      state.data = d; renderMain();
    });
  }
  function refresh() { return loadProjects().then(loadProject); }

  function renderSidebar() {
    $("plist").innerHTML = state.projects.map(function (p) {
      var extra = p.open_todos ? " · " + p.open_todos + " open" : "";
      return '<button class="proj' + (p.slug === state.current ? " on" : "") + '" data-slug="' + esc(p.slug) + '"><b>' + esc(p.slug) + "</b><small>" + ago(p.updated_at) + extra + "</small></button>";
    }).join("");
    $("psel").innerHTML = state.projects.map(function (p) { return '<option value="' + esc(p.slug) + '"' + (p.slug === state.current ? " selected" : "") + ">" + esc(p.slug) + "</option>"; }).join("");
  }

  function entryHtml(e) {
    var checkable = e.kind === "todo" || e.kind === "question";
    var lead = checkable
      ? '<input type="checkbox" data-done="' + e.id + '"' + (e.done ? " checked" : "") + ' aria-label="Done">'
      : '<span class="dot" style="background:' + srcColor(e.source) + '"></span>';
    return '<li class="e' + (checkable && e.done ? " done" : "") + '">' + lead +
      '<div><div class="txt">' + esc(e.text) + '</div><div class="meta"><span class="pill ' + e.kind + '">' + e.kind + "</span>" +
      '<span class="src" style="color:' + srcColor(e.source) + '">' + esc(e.source || "unknown") + "</span><span>" + ago(e.created_at) + "</span><span>#" + e.id + "</span></div></div>" +
      '<button class="x" data-del="' + e.id + '" title="Delete" aria-label="Delete entry">×</button></li>';
  }

  function renderMain() {
    var m = $("main");
    var had = $("newText"), hadFocus = had && document.activeElement === had;
    paint(m);
    var box = $("newText");
    if (box) { box.value = state.draft; if (hadFocus) { box.focus(); box.selectionStart = box.selectionEnd = box.value.length; } }
  }

  function paint(m) {
    if (!state.data) {
      m.innerHTML = '<div class="empty-state"><h2>Nothing here yet.</h2><p>Connect Claude and ChatGPT, then tell one of them what you are working on.<br>Or start a project yourself.</p><button class="btn primary" id="newp3">+ New project</button></div>';
      return;
    }
    var p = state.data.project, all = state.data.entries;
    var shown = all.filter(function (e) {
      if (state.filter === "open") return (e.kind === "todo" || e.kind === "question") && !e.done;
      if (state.filter === "decision") return e.kind === "decision";
      return true;
    });
    var open = all.filter(function (e) { return (e.kind === "todo" || e.kind === "question") && !e.done; }).length;
    var briefBlock = state.editing
      ? '<textarea id="briefText" rows="8">' + esc(state.briefDraft) + '</textarea><div class="row" style="margin-top:10px"><button class="btn ghost" id="briefCancel">Cancel</button><button class="btn primary" id="briefSave">Save brief</button></div>'
      : '<div class="brief' + (p.brief ? "" : " empty") + '">' + (p.brief ? esc(p.brief) : "No brief yet. Ask an assistant to write one, or write it yourself.") + "</div>";

    m.innerHTML =
      '<div class="head"><div><h1>' + esc(p.slug) + '</h1><div class="sub">Active ' + ago(p.updated_at) + " · " + all.length + " entries · " + open + ' open</div></div>' +
      '<div style="display:flex;gap:8px"><button class="btn primary" id="copy" title="For assistants that cannot connect, like Grok">Copy catch-up</button><button class="btn ghost" id="delp">Delete</button></div></div>' +
      '<section class="card"><div class="label"><span>Brief' + (p.brief_by ? " · by " + esc(p.brief_by) : "") + "</span>" + (state.editing ? "" : '<button class="btn ghost" id="briefEdit">Edit</button>') + "</div>" + briefBlock + "</section>" +
      '<section class="card compose"><div class="kinds">' + KINDS.map(function (k) { return '<button class="kind' + (k === state.kind ? " on" : "") + '" data-kind="' + k + '">' + k + "</button>"; }).join("") + "</div>" +
      '<textarea id="newText" rows="2" placeholder="Add something every assistant should know…"></textarea><div class="row"><button class="btn primary" id="add">Add</button></div></section>' +
      '<div class="filters">' + [["all", "Everything"], ["open", "Open to-dos"], ["decision", "Decisions"]].map(function (f) { return '<button class="kind' + (state.filter === f[0] ? " on" : "") + '" data-filter="' + f[0] + '">' + f[1] + "</button>"; }).join("") + "</div>" +
      '<ul class="timeline">' + (shown.length ? shown.map(entryHtml).join("") : '<li class="e"><span></span><div class="txt" style="color:var(--ink-3)">Nothing here.</div></li>') + "</ul>";
  }

  function newProject() {
    var name = prompt("Project name (for example: courier, school, music)");
    if (!name) return;
    api("project", { project: name }).then(function (p) { state.current = p.slug; state.editing = false; refresh(); });
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("button, input[type=checkbox]");
    if (!t) return;
    if (t.dataset.slug) { state.current = t.dataset.slug; state.editing = false; renderSidebar(); loadProject(); }
    else if (t.dataset.kind) { state.kind = t.dataset.kind; renderMain(); $("newText").focus(); }
    else if (t.dataset.filter) { state.filter = t.dataset.filter; renderMain(); }
    else if (t.dataset.done) { api("done", { id: +t.dataset.done, done: t.checked }).then(refresh); }
    else if (t.dataset.del) { if (confirm("Delete this entry? This cannot be undone.")) api("delete", { id: +t.dataset.del }).then(refresh); }
    else if (t.id === "newp" || t.id === "newp2" || t.id === "newp3") newProject();
    else if (t.id === "briefEdit") { state.editing = true; state.briefDraft = state.data.project.brief; renderMain(); $("briefText").focus(); }
    else if (t.id === "briefCancel") { state.editing = false; renderMain(); }
    else if (t.id === "briefSave") { api("brief", { project: state.current, brief: $("briefText").value }).then(function () { state.editing = false; toast("Brief saved"); refresh(); }); }
    else if (t.id === "add") {
      var v = $("newText").value.trim(); if (!v) return;
      api("entry", { project: state.current, kind: state.kind, text: v }).then(function () { state.draft = ""; toast("Saved"); refresh(); });
    }
    else if (t.id === "copy") {
      api("catchup?slug=" + encodeURIComponent(state.current)).then(function (r) {
        var text = "Here is my saved context from Baton, my shared memory across AI assistants. Read it and pick up from here.\n\n" + r.text;
        return navigator.clipboard.writeText(text).then(function () { toast("Copied. Paste it into any chat."); });
      });
    }
    else if (t.id === "delp") {
      if (confirm('Delete the whole project "' + state.current + '" and all its entries? This cannot be undone.'))
        api("delete-project", { project: state.current }).then(function () { state.current = null; refresh(); });
    }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.target.id === "newText" && ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) $("add").click();
  });
  document.addEventListener("input", function (ev) { 
    if (ev.target.id === "newText") state.draft = ev.target.value;
    if (ev.target.id === "briefText") state.briefDraft = ev.target.value;
  });
  $("psel").addEventListener("change", function (ev) { state.current = ev.target.value; state.editing = false; loadProject(); });
  window.addEventListener("focus", function () { if (!state.editing) refresh(); });

  refresh();
})();
</script>
</body>
</html>`;
