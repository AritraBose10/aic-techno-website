#!/usr/bin/env node
/**
 * Refresh the static fallback copy of the CMS-driven sections.
 *
 * Why: firebase-cms-sync.js fills mentors, boards, careers, partners, gallery,
 * news, workspace plans and apply tracks from Firestore in the browser. Crawlers
 * that don't run JavaScript (ChatGPT, Perplexity, Claude and most link previews)
 * would see empty sections. This script renders those sections with the site's
 * own render code against the live Firestore data and bakes the HTML into
 * index.html and news.html. Visitors still get live data: the sync script
 * replaces each section's contents as soon as Firestore answers.
 *
 * Run after meaningful CMS edits (needs Node 18+, no dependencies):
 *   node scripts/refresh-static-fallback.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SYNC_JS = readFileSync(path.join(ROOT, "firebase-cms-sync.js"), "utf8");

const cfg = {
  apiKey: SYNC_JS.match(/apiKey:\s*"([^"]+)"/)[1],
  projectId: SYNC_JS.match(/projectId:\s*"([^"]+)"/)[1],
};
const API = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents`;

// Only the sections that are empty in the static HTML are rendered; everything
// else the sync script touches already has static copy and is left alone.
const COLLECTIONS = new Set(["boardMembers", "mentors", "careers", "partners", "gallery", "newsArticles"]);
const SITE_CONTENT_DOCS = new Set(["workspace", "apply"]);

// ── Firestore REST → plain JS values ──────────────────────────────────────────
function fromValue(v) {
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("referenceValue" in v) return v.referenceValue;
  if ("geoPointValue" in v) return v.geoPointValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromValue);
  if ("mapValue" in v) return fromFields(v.mapValue.fields || {});
  return undefined;
}
const fromFields = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fromValue(v)]));
const toDoc = (d) => ({ id: d.name.split("/").pop(), data: () => fromFields(d.fields || {}) });

async function getJSON(url) {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url.replace(/key=[^&]+/, "key=…")}`);
  return res.json();
}

async function listCollection(name) {
  const docs = [];
  let token = "";
  do {
    const j = await getJSON(`${API}/${name}?pageSize=300&key=${cfg.apiKey}${token ? `&pageToken=${token}` : ""}`);
    (j?.documents || []).forEach((d) => docs.push(toDoc(d)));
    token = j?.nextPageToken || "";
  } while (token);
  return docs;
}

// ── Minimal Firebase + DOM stand-ins, just enough for firebase-cms-sync.js ────
const pending = [];
const snapshotOf = (docs) => ({ docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach(fn) });

function query(name) {
  return {
    where: () => query(null), // only used for CMS pages / nav links: not rendered here
    limit: () => query(null),
    onSnapshot(cb) {
      if (!name || !COLLECTIONS.has(name)) return () => {};
      pending.push(listCollection(name).then((docs) => cb(snapshotOf(docs))));
      return () => {};
    },
    doc(id) {
      return {
        onSnapshot(cb) {
          if (name !== "siteContent" || !SITE_CONTENT_DOCS.has(id)) return () => {};
          pending.push(getJSON(`${API}/siteContent/${id}?key=${cfg.apiKey}`).then((d) =>
            cb(d ? { id, exists: true, data: () => fromFields(d.fields || {}) } : { id, exists: false, data: () => undefined })));
          return () => {};
        },
      };
    },
  };
}

function el(extra = {}) {
  return {
    innerHTML: "", textContent: "", href: "", style: {},
    classList: { add() {}, remove() {}, contains: () => false },
    setAttribute() {}, appendChild() {}, remove() {},
    querySelector: () => null, querySelectorAll: () => [],
    ...extra,
  };
}

const targets = {
  apply: el(), board0: el(), board1: el(), social: el(), workspace: el(), careers: el(),
  partners0: el(), partners1: el(), partners2: el(), gallery: el(), news: el(), newsAll: el(),
};
const bySelector = {
  "#apply .apply-grid": targets.apply,
  "#social-mentors .mentor-grid": targets.social,
  "#workspace .aic-grid": targets.workspace,
  "#careers .careers-grid": targets.careers,
  "#gallery .gallery-grid": targets.gallery,
  "#news .news-grid": targets.news,
};
const byId = {
  mentors: el({ querySelectorAll: (s) => (s === ".board-grid" ? [targets.board0, targets.board1] : []) }),
  newsAllGrid: targets.newsAll,
  mentorsMoreCount: el(),
};

const document = {
  readyState: "complete",
  addEventListener() {},
  head: el(),
  createElement: () => el(),
  querySelector: (s) => bySelector[s] || el(), // unknown elements: harmless sink
  querySelectorAll: (s) => (s === "#partners .partners-row" ? [targets.partners0, targets.partners1, targets.partners2] : []),
  getElementById: (id) => byId[id] || null,
};

const sandbox = {
  document,
  window: { location: { search: "" } },
  firebase: { apps: [{}], initializeApp() {}, firestore: () => ({ collection: query }) },
  console,
  URLSearchParams,
};
vm.runInNewContext(SYNC_JS, sandbox, { filename: "firebase-cms-sync.js" });
await Promise.all(pending);

// ── Write into the HTML between markers (first run: fill the empty containers) ─
function inject(file, entries) {
  const p = path.join(ROOT, file);
  let html = readFileSync(p, "utf8");
  for (const [name, emptyTag, content] of entries) {
    const body = content.trim();
    const open = `<!-- cms-fallback:${name} -->`;
    const close = `<!-- /cms-fallback:${name} -->`;
    // Markers stay even when a section has no data, so each container keeps its slot on reruns.
    const block = body ? `${open}\n${body}\n${close}` : `${open}${close}`;
    const re = new RegExp(`${open}[\\s\\S]*?${close}`);
    if (re.test(html)) {
      html = html.replace(re, () => block);
    } else {
      const at = html.indexOf(emptyTag);
      if (at === -1) throw new Error(`${file}: could not find ${emptyTag} for ${name}`);
      const insertAt = at + emptyTag.length - "</div>".length;
      html = html.slice(0, insertAt) + block + html.slice(insertAt);
    }
    console.log(`${file}  ${name.padEnd(10)} ${body ? `${body.length} chars` : "(no data — left empty)"}`);
  }
  writeFileSync(p, html);
}

const t = targets;
inject("index.html", [
  ["apply", '<div class="apply-grid"></div>', t.apply.innerHTML],
  ["board0", '<div class="mentor-grid rev board-grid"></div>', t.board0.innerHTML],
  ["board1", '<div class="mentor-grid rev board-grid"></div>', t.board1.innerHTML],
  ["social", '<div class="mentor-grid rev"></div>', t.social.innerHTML],
  ["workspace", '<div class="aic-grid"></div>', t.workspace.innerHTML],
  ["careers", '<div class="careers-grid"></div>', t.careers.innerHTML],
  ["partners0", '<div class="partners-row"></div>', t.partners0.innerHTML],
  ["partners1", '<div class="partners-row"></div>', t.partners1.innerHTML],
  ["partners2", '<div class="partners-row"></div>', t.partners2.innerHTML],
  ["gallery", '<div class="gallery-grid"></div>', t.gallery.innerHTML],
  ["news", '<div class="news-grid"></div>', t.news.innerHTML],
]);
inject("news.html", [["newsAll", '<div class="news-grid" id="newsAllGrid"></div>', t.newsAll.innerHTML]]);
