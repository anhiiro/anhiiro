// Generate contributions.svg: contributions per year, split into public and private.
// Node >= 18, no deps. Env: GH_PAT|GITHUB_TOKEN, GH_USERNAME (default anhiiro), OUTPUT (default assets/contributions.svg)
//
// How the split works:
// - total   = contribution calendar total (includes private work when the profile setting
//             "Include private contributions" is on).
// - private = contributions in private repos the token can see (grouped by repository.isPrivate)
//             + restrictedContributionsCount (private work the token can NOT see; only a number,
//             no repo names). So it works with either a PAT or the Actions GITHUB_TOKEN.
// - public  = total - private
const fs = require("fs");

const USER = process.env.GH_USERNAME || "anhiiro";
const TOKEN = process.env.GH_PAT || process.env.GITHUB_TOKEN;
const OUTPUT = process.env.OUTPUT || "assets/contributions.svg";

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "contributions-script" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  return json.data;
}

const BY_REPO = `repository{isPrivate} contributions{totalCount}`;
const YEAR_QUERY = `query($l:String!,$f:DateTime!,$t:DateTime!){user(login:$l){contributionsCollection(from:$f,to:$t){
  contributionCalendar{totalContributions}
  restrictedContributionsCount
  commitContributionsByRepository(maxRepositories:100){${BY_REPO}}
  issueContributionsByRepository(maxRepositories:100){${BY_REPO}}
  pullRequestContributionsByRepository(maxRepositories:100){${BY_REPO}}
  pullRequestReviewContributionsByRepository(maxRepositories:100){${BY_REPO}}
  repositoryContributions(first:100){nodes{repository{isPrivate}}}
}}}`;

async function fetchYears() {
  const { user } = await gql(`query($l:String!){user(login:$l){createdAt}}`, { l: USER });
  const startYear = new Date(user.createdAt).getUTCFullYear();
  const now = new Date();
  const years = [];
  for (let y = startYear; y <= now.getUTCFullYear(); y++) {
    const to = y === now.getUTCFullYear() ? now.toISOString() : `${y}-12-31T23:59:59Z`;
    const { user: u } = await gql(YEAR_QUERY, { l: USER, f: `${y}-01-01T00:00:00Z`, t: to });
    const c = u.contributionsCollection;
    const total = c.contributionCalendar.totalContributions;
    let priv = c.restrictedContributionsCount;
    for (const key of ["commit", "issue", "pullRequest", "pullRequestReview"])
      for (const r of c[`${key}ContributionsByRepository`]) if (r.repository.isPrivate) priv += r.contributions.totalCount;
    priv += c.repositoryContributions.nodes.filter((n) => n.repository.isPrivate).length;
    priv = Math.min(priv, total);
    years.push({ year: y, total, private: priv, public: total - priv });
  }
  return years;
}

function svg(years) {
  const c = { bg: "#282a36", border: "#e4e2e2", title: "#ff6e96", text: "#f8f8f2", dim: "#6272a4", pub: "#8be9fd", priv: "#bd93f9", track: "#343746" };
  const font = `font-family="'Segoe UI',Ubuntu,sans-serif"`;
  const n = (v) => v.toLocaleString("en-US");
  const rows = years.filter((y, i) => y.total > 0 || years.slice(0, i).some((p) => p.total > 0)); // drop empty leading years
  const max = Math.max(1, ...rows.map((y) => y.total));
  const sum = rows.reduce((s, y) => ({ public: s.public + y.public, private: s.private + y.private }), { public: 0, private: 0 });

  const top = 78, rowH = 30, barX = 80, barW = 470;
  const H = top + rows.length * rowH + 40;
  const body = rows.map((y, i) => {
    const ry = top + i * rowH;
    const pw = (y.public / max) * barW, vw = (y.private / max) * barW;
    return `<text x="25" y="${ry + 13}" ${font} font-size="14" font-weight="600" fill="${c.text}">${y.year}</text>
  <rect x="${barX}" y="${ry}" width="${barW}" height="16" rx="3" fill="${c.track}"/>
  ${pw > 0 ? `<rect x="${barX}" y="${ry}" width="${pw.toFixed(1)}" height="16" fill="${c.pub}"/>` : ""}
  ${vw > 0 ? `<rect x="${(barX + pw).toFixed(1)}" y="${ry}" width="${vw.toFixed(1)}" height="16" fill="${c.priv}"/>` : ""}
  <text x="${barX + barW + 18}" y="${ry + 13}" ${font} font-size="13" fill="${c.text}"><tspan font-weight="700">${n(y.total)}</tspan><tspan fill="${c.dim}">&#160; · &#160;</tspan><tspan fill="${c.pub}">${n(y.public)} public</tspan><tspan fill="${c.dim}">&#160; · &#160;</tspan><tspan fill="${c.priv}">${n(y.private)} private</tspan></text>`;
  }).join("\n  ");

  const empty = `<text x="25" y="${top + 13}" ${font} font-size="13" fill="${c.dim}">Waiting for the first run of the stats workflow…</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="${rows.length ? H : top + 50}" viewBox="0 0 840 ${rows.length ? H : top + 50}" role="img" aria-label="Contributions of ${USER} per year, public and private">
  <rect x="0.5" y="0.5" width="839" height="${(rows.length ? H : top + 50) - 1}" rx="4.5" fill="${c.bg}" stroke="${c.border}"/>
  <text x="25" y="40" ${font} font-size="18" font-weight="600" fill="${c.title}">Contributions by year</text>
  <circle cx="548" cy="35" r="5" fill="${c.pub}"/><text x="560" y="40" ${font} font-size="13" fill="${c.text}">public</text>
  <circle cx="630" cy="35" r="5" fill="${c.priv}"/><text x="642" y="40" ${font} font-size="13" fill="${c.text}">private (work &amp; personal)</text>
  ${rows.length ? body : empty}
  ${rows.length ? `<text x="25" y="${H - 16}" ${font} font-size="12" fill="${c.dim}">All time: ${n(sum.public + sum.private)} contributions, ${n(sum.public)} public and ${n(sum.private)} private. Private ones are counted, never named.</text>` : ""}
</svg>
`;
}

module.exports = { svg };

if (require.main === module) {
  if (!TOKEN) { console.error("Missing GITHUB_TOKEN / GH_PAT"); process.exit(1); }
  fetchYears().then((years) => {
    fs.writeFileSync(OUTPUT, svg(years));
    console.log(`OK -> ${OUTPUT}`, years);
  }).catch((e) => { console.error(e); process.exit(1); });
}
