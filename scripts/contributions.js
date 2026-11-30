// Generate assets/contributions.svg: all-time contributions, split into public and private.
// (Fetched year by year because the API caps each query at one year; only the sum is shown.)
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
const { C, text, card, n } = require("./theme");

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

// All-time totals only (no per-year view, so quiet years don't show up as empty rows).
// `private: null` on any year means the split is not known yet (preview / first run).
function svg(years) {
  const W = 840, H = 168;
  const active = years.filter((y) => y.total > 0);
  const known = active.length > 0 && active.every((y) => y.private !== null && y.private !== undefined);
  const sum = active.reduce((s, y) => ({ total: s.total + y.total, public: s.public + (y.public || 0), private: s.private + (y.private || 0) }), { total: 0, public: 0, private: 0 });
  const since = active[0]?.year;
  const pct = (v) => (sum.total ? Math.round((v / sum.total) * 100) : 0);

  const barX = 270, barW = W - 24 - barX, barY = 74;
  const pw = known && sum.total ? (sum.public / sum.total) * barW : 0;
  const vw = known ? barW - pw : barW;

  const left = `
  ${text(24, 106, n(sum.total), { size: 40, weight: 700, fill: C.text })}
  ${text(24, 132, since ? `CONTRIBUTIONS SINCE ${since}` : "CONTRIBUTIONS", { size: 11, weight: 600, fill: C.muted, extra: `letter-spacing="1.2"` })}
  <line x1="${barX - 24}" y1="68" x2="${barX - 24}" y2="140" stroke="${C.border}"/>`;

  const bar = `
  <clipPath id="split"><rect x="${barX}" y="${barY}" width="${barW}" height="14" rx="5"/></clipPath>
  <rect x="${barX}" y="${barY}" width="${barW}" height="14" rx="5" fill="${C.track}"/>
  <g clip-path="url(#split)">
    ${pw > 0 ? `<rect x="${barX}" y="${barY}" width="${pw.toFixed(1)}" height="14" fill="${C.teal}"/>` : ""}
    <rect x="${(barX + pw).toFixed(1)}" y="${barY}" width="${vw.toFixed(1)}" height="14" fill="${known ? C.amber : C.faint}"/>
  </g>`;

  const labels = known
    ? `
  ${text(barX, 114, `<tspan font-weight="700">${n(sum.public)}</tspan> public <tspan fill="${C.faint}">· ${pct(sum.public)}%</tspan>`, { size: 14, fill: C.teal })}
  ${text(barX, 134, "open-source &amp; learning", { size: 11.5, fill: C.faint })}
  ${text(W - 24, 114, `<tspan font-weight="700">${n(sum.private)}</tspan> private <tspan fill="${C.faint}">· ${pct(sum.private)}%</tspan>`, { size: 14, fill: C.amber, anchor: "end" })}
  ${text(W - 24, 134, "work &amp; personal. counted, never named", { size: 11.5, fill: C.faint, anchor: "end" })}`
    : `
  ${text(barX, 114, "public / private split shows up after the next nightly run", { size: 12.5, fill: C.muted })}`;

  const legend = `<circle cx="${W - 166}" cy="29" r="4" fill="${C.teal}"/>${text(W - 156, 33, "public", { size: 11.5, mono: true, fill: C.muted })}
  <circle cx="${W - 96}" cy="29" r="4" fill="${C.amber}"/>${text(W - 86, 33, "private", { size: 11.5, mono: true, fill: C.muted })}`;

  return card({ width: W, height: H, name: "contributions", label: `${n(sum.total)} contributions by ${USER}, public and private`, body: `${legend}${left}${bar}${labels}` });
}

module.exports = { svg };

if (require.main === module) {
  if (!TOKEN) { console.error("Missing GITHUB_TOKEN / GH_PAT"); process.exit(1); }
  fetchYears().then((years) => {
    fs.writeFileSync(OUTPUT, svg(years));
    console.log(`OK -> ${OUTPUT}`, years);
  }).catch((e) => { console.error(e); process.exit(1); });
}
