// MoF watch robot: reads the Ministry of Finance lists (and two news feeds),
// finds items it has not seen before, and records them in data/updates.json.
// Runs on GitHub Actions every day (see .github/workflows/mof-watch.yml).
// No packages needed: Node 20 or newer.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const ROOT = new URL("../", import.meta.url);
const P = (f) => new URL(f, ROOT);
const today = new Date().toISOString().slice(0, 10);

const readJSON = async (f, fallback) => {
  try { return JSON.parse(await readFile(P(f), "utf8")); } catch { return fallback; }
};
const writeJSON = (f, o) => writeFile(P(f), JSON.stringify(o, null, 1) + "\n", "utf8");

const cfg = await readJSON("data/watch.json", null);
if (!cfg) { console.error("data/watch.json is missing"); process.exit(1); }
const state = await readJSON("data/robot-state.json", { seen: {}, sources: {} });
const updates = await readJSON("data/updates.json", { items: [] });

const ent = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const clean = (s) => String(s || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/<[^>]+>/g, " ")
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ent[e.toLowerCase()] ?? m;
  })
  .replace(/\s+/g, " ").trim();
const abs = (href, base) => { try { return new URL(href, base).href; } catch { return null; } };
// One key per document: MoF "Pdf-Preview?dt=OL1234" pages are the same item in Arabic and English.
const keyOf = (url) => {
  const m = /dt=(OL\d+)/i.exec(url);
  const k = m ? m[1].toUpperCase() : url.replace(/^https?:\/\/(www\.)?/, "").toLowerCase();
  return createHash("sha1").update(k).digest("hex").slice(0, 14);
};

const inc = new RegExp(cfg.keywords.join("|"), "i");
const exc = new RegExp(cfg.exclude.join("|"), "i");
const relevant = (t) => inc.test(t) && !exc.test(t);

async function get(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 45000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (MoF-watch robot; +https://github.com)", "accept-language": "ar,en;q=0.8" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.text();
  } finally { clearTimeout(timer); }
}

function parseMofList(html, base) {
  const out = [];
  const re = /<li>\s*<div class="datesinside">\s*<div class="number">(\d+)<\/div>\s*<div class="month">([^<]+)<\/div>\s*<\/div>\s*<div class="text"[^>]*>([\s\S]*?)<\/div>\s*<div class="readMore">([\s\S]*?)<\/div>\s*<\/li>/g;
  let m;
  while ((m = re.exec(html))) {
    const href = /href="([^"]+)"/.exec(m[4]);
    const url = href && abs(clean(href[1]), base);
    const title = clean(m[3]);
    if (url && title) out.push({ title, url, shown: m[1] + " " + clean(m[2]) });
  }
  return out;
}
function parseMofDocs(html, base) {
  const out = [];
  const re = /<a\b[^>]*href="([^"]+\.(?:pdf|docx?))"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const url = abs(clean(m[1]), base);
    const title = clean(m[2]);
    if (url && title.length > 3) out.push({ title, url, shown: "" });
  }
  return out;
}
function parseRss(xml) {
  const out = [];
  for (const it of xml.split(/<item[\s>]/i).slice(1)) {
    const t = /<title>([\s\S]*?)<\/title>/i.exec(it);
    const l = /<link>([\s\S]*?)<\/link>/i.exec(it);
    const d = /<pubDate>([\s\S]*?)<\/pubDate>/i.exec(it);
    if (t && l) {
      const when = d ? new Date(clean(d[1])) : null;
      out.push({ title: clean(t[1]), url: clean(l[1]), shown: when && !isNaN(when) ? when.toISOString().slice(0, 10) : "" });
    }
  }
  return out;
}

const fresh = [];
const status = [];
for (const src of cfg.sources) {
  const st = state.sources[src.id] || (state.sources[src.id] = {});
  try {
    const body = await get(src.url);
    let items = src.kind === "mof-list" ? parseMofList(body, src.url)
      : src.kind === "mof-docs" ? parseMofDocs(body, src.url)
      : parseRss(body);
    if (src.kind !== "mof-docs") items = items.filter((x) => relevant(x.title));
    if (!items.length) throw new Error("page read but no items found (layout may have changed)");
    let added = 0;
    for (const x of items) {
      const k = keyOf(x.url);
      if (state.seen[k]) continue;
      state.seen[k] = today;
      if (!st.baselined) continue; // first run of a source: remember, don't alert
      added++;
      fresh.push({ id: k, found: today, source: src.id, sourceName: src.name, kind: src.official ? "official" : "press", title: x.title.slice(0, 400), url: x.url, shown: x.shown, status: "new" });
    }
    const wasNew = !st.baselined;
    st.baselined = true; st.lastOk = today; st.lastCount = items.length; delete st.lastError;
    status.push({ id: src.id, name: src.name, ok: true, items: items.length, added, note: wasNew ? "first run: items remembered, no alert" : "" });
  } catch (e) {
    st.lastError = String(e.message || e);
    status.push({ id: src.id, name: src.name, ok: false, items: 0, added: 0, note: st.lastError });
  }
}

updates.items = [...fresh, ...(updates.items || [])].slice(0, 400);
updates.lastRun = new Date().toISOString();
await writeJSON("data/updates.json", updates);
await writeJSON("data/robot-state.json", state);
await writeJSON("data/robot-status.json", { lastRun: updates.lastRun, newThisRun: fresh.length, sources: status });

if (fresh.length) {
  const lines = fresh.map((x) => `- [${x.kind === "official" ? "MoF" : "News"}] ${x.shown ? x.shown + " · " : ""}${x.title}\n  ${x.url}`);
  const md = `The robot found ${fresh.length} new item(s) on ${today}.\n\nCheck each one and, if it is a new law, decree, decision or circular, add it to \`data/laws.json\` (see README, "Add a new law").\n\n${lines.join("\n")}\n`;
  await writeFile(P("new-items.md"), md, "utf8");
}
const okCount = status.filter((s) => s.ok).length;
console.log(`Sources OK: ${okCount}/${status.length}. New items: ${fresh.length}.`);
for (const s of status) console.log(`${s.ok ? "ok " : "ERR"} ${s.id}: ${s.items} items, ${s.added} new ${s.note ? "(" + s.note + ")" : ""}`);
if (okCount === 0) process.exitCode = 1; // every source failed: let GitHub email the owner
