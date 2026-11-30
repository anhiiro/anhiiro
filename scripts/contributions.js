// Generate assets/contributions-{dark,light}.svg: all-time contributions, split into public and private.
// (Fetched year by year because the API caps each query at one year; only the sum is shown.)
// Node >= 18, no deps. Env: GH_PAT|GITHUB_TOKEN, GH_USERNAME (default anhiiro), OUT_DIR (default assets)
//
// How the split works:
// - total   = contribution calendar total (includes private work when the profile setting
//             "Include private contributions" is on).
// - private = contributions in private repos the token can see (grouped by repository.isPrivate)
//             + restrictedContributionsCount (private work the token can NOT see; only a number,
//             no repo names). So it works with either a PAT or the Actions GITHUB_TOKEN.
// - public  = total - private
const fs = require("fs");
const { text, card, n, writeBoth } = require("./theme");

const USER = process.env.GH_USERNAME || "anhiiro";
const TOKEN = process.env.GH_PAT || process.env.GITHUB_TOKEN;
const OUT_DIR = process.env.OUT_DIR || "assets";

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

// All-time totals only (no per-year view, so quiet years don't show up as empty rows).
// `private: null` on any year means the split is not known yet (preview / first run).
function svg(t, years) {
  const W = 840, H = 160;
  const active = years.filter((y) => y.total > 0);
  const known = active.length > 0 && active.every((y) => y.private !== null && y.private !== undefined);
  const sum = active.reduce((s, y) => ({ total: s.total + y.total, public: s.public + (y.public || 0), private: s.private + (y.private || 0) }), { total: 0, public: 0, private: 0 });
  const since = active[0]?.year;
  const pct = (v) => (sum.total ? Math.round((v / sum.total) * 100) : 0);
  const priv = t.muted; // private work is shown greyed out: counted, never named

  const barX = 250, barW = W - 20 - barX, barY = 74;
  const pw = known && sum.total ? (sum.public / sum.total) * barW : 0;

  const left = `
  ${text(20, 102, n(sum.total), { size: 34, weight: 600, fill: t.text })}
  ${text(20, 126, since ? `contributions since ${since}` : "contributions", { size: 13, fill: t.muted })}
  <line x1="${barX - 20.5}" y1="68" x2="${barX - 20.5}" y2="134" stroke="${t.border}"/>`;

  const bar = `
  <clipPath id="split"><rect x="${barX}" y="${barY}" width="${barW}" height="10" rx="5"/></clipPath>
  <g clip-path="url(#split)">
    <rect x="${barX}" y="${barY}" width="${barW}" height="10" fill="${known ? priv : t.track}"/>
    ${pw > 0 ? `<rect x="${barX}" y="${barY}" width="${pw.toFixed(1)}" height="10" fill="${t.green}"/>` : ""}
  </g>`;

  const dot = (cx, cy, fill) => `<circle cx="${cx}" cy="${cy}" r="5" fill="${fill}"/>`;
  const labels = known
    ? `
  ${dot(barX + 5, 109, t.green)}
  ${text(barX + 17, 113, `<tspan font-weight="600">${n(sum.public)}</tspan> public <tspan fill="${t.muted}">${pct(sum.public)}%</tspan>`, { size: 13, fill: t.text })}
  ${text(barX + 17, 132, "open source &amp; learning", { size: 12, fill: t.muted })}
  ${text(W - 37, 113, `<tspan font-weight="600">${n(sum.private)}</tspan> private <tspan fill="${t.muted}">${pct(sum.private)}%</tspan>`, { size: 13, fill: t.text, anchor: "end" })}
  ${dot(W - 25, 109, priv)}
  ${text(W - 37, 132, "work &amp; personal. counted, never named", { size: 12, fill: t.muted, anchor: "end" })}`
    : `
  ${text(barX, 113, "public / private split shows up after the next nightly run", { size: 13, fill: t.muted })}`;

  return card(t, { width: W, height: H, title: "Contributions", note: "public + private", label: `${n(sum.total)} contributions by ${USER}, public and private`, body: `${left}${bar}${labels}` });
}

module.exports = { svg };

if (require.main === module) {
  if (!TOKEN) { console.error("Missing GITHUB_TOKEN / GH_PAT"); process.exit(1); }
  fetchYears().then((years) => {
    writeBoth(fs, OUT_DIR, "contributions", (t) => svg(t, years));
    console.log(years);
  }).catch((e) => { console.error(e); process.exit(1); });
}
