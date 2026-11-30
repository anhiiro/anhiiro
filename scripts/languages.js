// Generate assets/languages-{dark,light}.svg (top languages by bytes across owned, non-fork repos).
// Node >= 18, no deps. Env: GH_PAT|GITHUB_TOKEN, GH_USERNAME (default anhiiro), OUT_DIR (default assets)
// With a PAT (repo scope) private repos are counted too; with GITHUB_TOKEN only public ones.
const fs = require("fs");
const { LANG_COLORS, esc, text, card, writeBoth } = require("./theme");

const USER = process.env.GH_USERNAME || "anhiiro";
const TOKEN = process.env.GH_PAT || process.env.GITHUB_TOKEN;
const OUT_DIR = process.env.OUT_DIR || "assets";
const ROWS = 5;
const SKIP_REPOS = new Set([USER.toLowerCase()]); // the profile repo itself
const SKIP_LANGS = new Set(["HTML", "CSS", "Shell", "Dockerfile", "Makefile", "Batchfile", "PowerShell"]);

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "languages-script" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  return json.data;
}

async function fetchLanguages() {
  const totals = new Map();
  let after = null;
  do {
    const { user } = await gql(
      `query($l:String!,$a:String){user(login:$l){repositories(first:100,after:$a,ownerAffiliations:OWNER,isFork:false){
        pageInfo{hasNextPage endCursor}
        nodes{name languages(first:20,orderBy:{field:SIZE,direction:DESC}){edges{size node{name color}}}}}}}`,
      { l: USER, a: after }
    );
    const repos = user.repositories;
    for (const r of repos.nodes) {
      if (SKIP_REPOS.has(r.name.toLowerCase())) continue;
      for (const { size, node } of r.languages.edges) {
        if (SKIP_LANGS.has(node.name)) continue;
        const cur = totals.get(node.name) || { name: node.name, color: node.color, size: 0 };
        cur.size += size;
        totals.set(node.name, cur);
      }
    }
    after = repos.pageInfo.hasNextPage ? repos.pageInfo.endCursor : null;
  } while (after);
  return [...totals.values()].sort((a, b) => b.size - a.size);
}

function svg(t, langs) {
  const W = 420, H = 200;
  const sum = langs.reduce((s, l) => s + l.size, 0) || 1;
  const rows = langs.slice(0, ROWS).map((l) => ({ ...l, color: l.color || LANG_COLORS[l.name] || t.faint }));
  const rest = langs.slice(ROWS).reduce((s, l) => s + l.size, 0);
  if (rest > 0) rows.push({ name: "Other", size: rest, color: t.faint });

  // GitHub-style stacked bar on top, then a legend list
  const barX = 20, barW = W - 40;
  let x = barX;
  const segs = rows.map((l) => {
    const w = (l.size / sum) * barW;
    const r = `<rect x="${x.toFixed(2)}" y="66" width="${w.toFixed(2)}" height="8" fill="${l.color}"/>`;
    x += w;
    return r;
  }).join("");

  const legend = rows.map((l, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const lx = 20 + col * 195, ly = 106 + row * 24;
    const pct = (l.size / sum) * 100;
    return `<circle cx="${lx + 5}" cy="${ly - 4}" r="5" fill="${l.color}"/>
  ${text(lx + 17, ly, `${esc(l.name)} <tspan fill="${t.muted}">${pct < 0.1 ? "&lt;0.1" : pct.toFixed(1)}%</tspan>`, { size: 13, weight: 400, fill: t.text })}`;
  }).join("\n  ");

  const body = rows.length
    ? `<clipPath id="bar"><rect x="${barX}" y="66" width="${barW}" height="8" rx="4"/></clipPath>
  <g clip-path="url(#bar)">${segs}</g>
  ${legend}
  ${text(W / 2, 182, "HTML, CSS &amp; shell not counted. they know what they did.", { size: 11, fill: t.faint, anchor: "middle" })}`
    : text(20, 90, "nothing measured yet", { size: 13, fill: t.muted });

  return card(t, { width: W, height: H, title: "Languages", note: "by bytes, own repos", label: `Most used languages of ${USER}`, body });
}

module.exports = { svg };

if (require.main === module) {
  if (!TOKEN) { console.error("Missing GITHUB_TOKEN / GH_PAT"); process.exit(1); }
  fetchLanguages().then((langs) => {
    writeBoth(fs, OUT_DIR, "languages", (t) => svg(t, langs));
    console.log(langs.slice(0, ROWS).map((l) => l.name));
  }).catch((e) => { console.error(e); process.exit(1); });
}
