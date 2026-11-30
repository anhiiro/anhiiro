// Generate assets/languages.svg (top languages by bytes across owned, non-fork repos).
// Node >= 18, no deps. Env: GH_PAT|GITHUB_TOKEN, GH_USERNAME (default anhiiro), OUTPUT (default assets/languages.svg)
// With a PAT (repo scope) private repos are counted too; with GITHUB_TOKEN only public ones.
const fs = require("fs");
const { C, SERIES, esc, text, card } = require("./theme");

const USER = process.env.GH_USERNAME || "anhiiro";
const TOKEN = process.env.GH_PAT || process.env.GITHUB_TOKEN;
const OUTPUT = process.env.OUTPUT || "assets/languages.svg";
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
        nodes{name languages(first:20,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}}}`,
      { l: USER, a: after }
    );
    const repos = user.repositories;
    for (const r of repos.nodes) {
      if (SKIP_REPOS.has(r.name.toLowerCase())) continue;
      for (const { size, node } of r.languages.edges) {
        if (SKIP_LANGS.has(node.name)) continue;
        totals.set(node.name, (totals.get(node.name) || 0) + size);
      }
    }
    after = repos.pageInfo.hasNextPage ? repos.pageInfo.endCursor : null;
  } while (after);
  return [...totals].map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size);
}

function svg(langs) {
  const W = 420, H = 200;
  const sum = langs.reduce((s, l) => s + l.size, 0) || 1;
  const rows = langs.slice(0, ROWS).map((l, i) => ({ ...l, color: SERIES[i] }));
  const rest = langs.slice(ROWS).reduce((s, l) => s + l.size, 0);
  if (rest > 0) rows.push({ name: "everything else", size: rest, color: C.faint });

  const barX = 150, barW = 190;
  const body = rows.length
    ? rows.map((l, i) => {
        const y = 76 + i * 21;
        const pct = (l.size / sum) * 100;
        const w = Math.max(3, (pct / 100) * barW);
        return `${text(24, y + 4, esc(l.name), { size: 12.5, fill: l.color === C.faint ? C.muted : C.text })}
  <rect x="${barX}" y="${y - 3}" width="${barW}" height="7" rx="3.5" fill="${C.track}"/>
  <rect x="${barX}" y="${y - 3}" width="${w.toFixed(1)}" height="7" rx="3.5" fill="${l.color}"/>
  ${text(W - 24, y + 4, pct < 0.1 ? "&lt;0.1%" : pct.toFixed(1) + "%", { size: 11.5, fill: C.muted, anchor: "end", mono: true })}`;
      }).join("\n  ")
    : text(24, 90, "nothing measured yet", { size: 12.5, fill: C.faint });
  const footer = text(W / 2, 188, "HTML, CSS &amp; shell not counted. they know what they did.", { size: 10.5, fill: C.faint, anchor: "middle", mono: true });

  return card({ width: W, height: H, name: "languages", note: "by bytes · own repos", label: `Most used languages of ${USER}`, body: `${body}\n  ${footer}` });
}

module.exports = { svg };

if (require.main === module) {
  if (!TOKEN) { console.error("Missing GITHUB_TOKEN / GH_PAT"); process.exit(1); }
  fetchLanguages().then((langs) => {
    fs.writeFileSync(OUTPUT, svg(langs));
    console.log(`OK -> ${OUTPUT}`, langs.slice(0, ROWS).map((l) => l.name));
  }).catch((e) => { console.error(e); process.exit(1); });
}
