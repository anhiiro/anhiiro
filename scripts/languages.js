// Generate languages.svg (top languages by bytes across owned, non-fork repos).
// Node >= 18, no deps. Env: GH_PAT|GITHUB_TOKEN, GH_USERNAME (default anhiiro), OUTPUT (default assets/languages.svg)
// With a PAT (repo scope) private repos are counted too; with GITHUB_TOKEN only public ones.
const fs = require("fs");

const USER = process.env.GH_USERNAME || "anhiiro";
const TOKEN = process.env.GH_PAT || process.env.GITHUB_TOKEN;
const OUTPUT = process.env.OUTPUT || "assets/languages.svg";
const TOP = 6;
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
        const cur = totals.get(node.name) || { name: node.name, color: node.color || "#6272a4", size: 0 };
        cur.size += size;
        totals.set(node.name, cur);
      }
    }
    after = repos.pageInfo.hasNextPage ? repos.pageInfo.endCursor : null;
  } while (after);
  return [...totals.values()].sort((a, b) => b.size - a.size);
}

function svg(langs) {
  const c = { bg: "#282a36", border: "#e4e2e2", title: "#ff6e96", text: "#f8f8f2", dim: "#6272a4" };
  const top = langs.slice(0, TOP);
  const rest = langs.slice(TOP).reduce((s, l) => s + l.size, 0);
  if (rest > 0) top.push({ name: "Other", color: c.dim, size: rest });
  const sum = top.reduce((s, l) => s + l.size, 0) || 1;
  const font = `font-family="'Segoe UI',Ubuntu,sans-serif"`;

  const barX = 25, barW = 445;
  let x = barX;
  const bar = top.map((l) => {
    const w = (l.size / sum) * barW;
    const r = `<rect x="${x.toFixed(2)}" y="58" width="${w.toFixed(2)}" height="10" fill="${l.color}"/>`;
    x += w;
    return r;
  }).join("\n  ");

  const legend = top.map((l, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const lx = 25 + col * 230, ly = 100 + row * 28;
    const pct = ((l.size / sum) * 100).toFixed(1);
    return `<circle cx="${lx + 5}" cy="${ly - 4}" r="5" fill="${l.color}"/>
  <text x="${lx + 18}" y="${ly}" ${font} font-size="13" fill="${c.text}">${l.name} <tspan fill="${c.dim}">${pct}%</tspan></text>`;
  }).join("\n  ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="195" viewBox="0 0 495 195" role="img" aria-label="Most used languages of ${USER}">
  <rect x="0.5" y="0.5" width="494" height="194" rx="4.5" fill="${c.bg}" stroke="${c.border}"/>
  <text x="25" y="38" ${font} font-size="18" font-weight="600" fill="${c.title}">Most Used Languages</text>
  <clipPath id="bar"><rect x="${barX}" y="58" width="${barW}" height="10" rx="5"/></clipPath>
  <g clip-path="url(#bar)">
  ${bar}
  </g>
  ${legend || `<text x="25" y="105" ${font} font-size="13" fill="${c.dim}">No data yet</text>`}
</svg>
`;
}

module.exports = { svg };

if (require.main === module) {
  if (!TOKEN) { console.error("Missing GITHUB_TOKEN / GH_PAT"); process.exit(1); }
  fetchLanguages().then((langs) => {
    fs.writeFileSync(OUTPUT, svg(langs));
    console.log(`OK -> ${OUTPUT}`, langs.slice(0, TOP).map((l) => l.name));
  }).catch((e) => { console.error(e); process.exit(1); });
}
