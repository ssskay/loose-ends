/* The bridge that lets the localhost app's frontend run verbatim inside the
 * extension. It monkeypatches window.fetch: any request to a /api/* path is
 * served locally from the ported backend (tabs + storage + clustering) instead
 * of hitting a Python server; everything else falls through to the real fetch.
 *
 * Because index.html only ever talks to the server through fetch("/api/..."),
 * this single shim means ZERO changes to the ~1150-line frontend — the two
 * stay in lockstep. The confirm-before-close fence is enforced here too.
 *
 * Installed as a classic script BEFORE the app script, so window.fetch is
 * already patched by the time the app calls load().
 */
(function installBackend() {
  const realFetch = window.fetch.bind(window);
  const LE = window.LE;   // the ported backend (keys/clustering/store/tabs/payload)

  function jsonResponse(status, data) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  // Not every endpoint is JSON: /api/brief answers markdown, same as serve.py.
  function textResponse(status, text, contentType) {
    return new Response(text, { status, headers: { "Content-Type": contentType } });
  }

  window.fetch = async function (input, init) {
    const raw = (typeof input === "string") ? input : (input && input.url) || "";
    let url = null, path;
    try { url = new URL(raw, location.href); path = url.pathname; } catch (e) { path = raw; }
    if (!path.startsWith("/api/")) return realFetch(input, init);

    const method = ((init && init.method) || (typeof input === "object" && input.method) || "GET").toUpperCase();
    let body = {};
    const rawBody = (init && init.body) || (typeof input === "object" && input.body);
    if (rawBody) { try { body = JSON.parse(rawBody); } catch (e) { body = {}; } }
    const query = url ? url.searchParams : new URLSearchParams();

    try {
      const r = await route(path, method, body, query);
      if (r.text != null) return textResponse(r.status || 200, r.text, r.contentType || "text/plain; charset=utf-8");
      return jsonResponse(r.status || 200, r.data);
    } catch (e) {
      console.error("[loose-ends backend]", path, e);
      return jsonResponse(500, { error: "backend_failed", detail: String((e && e.message) || e) });
    }
  };

  async function route(path, method, body, query) {
    if (path === "/api/tabs" && method === "GET") return { data: await LE.buildPayload() };
    if (path === "/api/done-log" && method === "GET") return { data: { entries: await LE.doneLog() } };

    // GET /api/brief?cluster=<id> -> a markdown brief of that cluster. Pure
    // text: no LLM, no network — the AI stays outside. MIRRORS server.py
    // _handle_brief().
    if (path === "/api/brief" && method === "GET") {
      const cid = (query.get("cluster") || "").trim();
      if (!cid) return { status: 400, data: { error: "cluster required" } };
      const payload = await LE.buildPayload();
      const cluster = (payload.clusters || []).find(c => c.id === cid);
      if (!cluster) return { status: 404, data: { error: "cluster_not_found" } };
      const tabs = cluster.tab_keys.filter(k => k in payload.tabs).map(k => payload.tabs[k]);
      return { text: LE.buildBrief(cluster.label, tabs), contentType: "text/markdown; charset=utf-8" };
    }

    if (path === "/api/note" && method === "POST") {
      const key = await LE.setNote(body.url || "", body.title || "", body.note || "");
      return { data: { ok: true, key } };
    }
    if (path === "/api/verdict" && method === "POST") {
      try {
        const key = await LE.setVerdict(body.url || "", body.title || "", body.verdict || "", body.date || "");
        return { data: { ok: true, key } };
      } catch (e) { return { status: 400, data: { error: String((e && e.message) || e) } }; }
    }
    if (path === "/api/split" && method === "POST") {
      const seed = (body.seed || "").trim(), key = (body.key || "").trim();
      if (!seed || !key) return { status: 400, data: { error: "seed and key required" } };
      await LE.addSplit(seed, key);
      return { data: { ok: true } };
    }
    if (path === "/api/unsplit" && method === "POST") {
      const seed = (body.seed || "").trim(), key = (body.key || "").trim();
      if (!seed || !key) return { status: 400, data: { error: "seed and key required" } };
      await LE.removeSplit(seed, key);
      return { data: { ok: true } };
    }
    if (path === "/api/focus" && method === "POST") {
      if (body.window_id == null || body.tab_index == null)
        return { status: 400, data: { error: "window_id and tab_index required" } };
      const res = await LE.focusTab(body.window_id, body.tab_index);
      return { data: { ok: true, result: res } };
    }
    if (path === "/api/close" && method === "POST") return handleClose(body);

    return { status: 404, data: { error: "not_found" } };
  }

  // The hard gate: nothing closes without explicit confirm===true (the UI has
  // already shown a confirm() dialog before we ever get here).
  async function handleClose(body) {
    if (body.confirm !== true) return { status: 400, data: { error: "confirm_required" } };
    let res;
    if (body.type === "window") res = await LE.closeWindow(body.window_id);
    else if (body.type === "dupes") res = await LE.closeDuplicates(body.url || "");
    else if (body.type === "tab") res = await LE.closeTab(body.url || "");
    else return { status: 400, data: { error: "unknown close type" } };
    return { data: { ok: true, result: res } };
  }
})();
