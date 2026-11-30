// Generate assets/contributions.svg: contributions per year, split into public and private.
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

function svg(years) {
  const W = 840;
  // drop empty leading years; `private: null` means the split is not known yet (preview / first run)
  const rows = years.filter((y, i) => y.total > 0 || years.slice(0, i).some((p) => p.total > 0));
  const known = rows.every((y) => y.private !== null && y.private !== undefined);
  const max = Math.max(1, ...rows.map((y) => y.total));
  const sum = rows.reduce((s, y) => ({ total: s.total + y.total, public: s.public + (y.public || 0), private: s.private + (y.private || 0) }), { total: 0, public: 0, private: 0 });

  const top = 80, rowH = 30, barX = 84, barW = 460;
  const H = rows.length ? top + rows.length * rowH + 42 : 130;
  const sep = `<tspan fill="${C.faint}">&#160; · &#160;</tspan>`;

  const body = rows.map((y, i) => {
    const ry = top + i * rowH;
    const last = i === rows.length - 1;
    const pw = known ? (y.public / max) * barW : 0;
    const vw = known ? (y.private / max) * barW : (y.total / max) * barW;
    const nums = known
      ? `<tspan font-weight="700">${n(y.total)}</tspan>${sep}<tspan fill="${C.teal}">${n(y.public)} public</tspan>${sep}<tspan fill="${C.amber}">${n(y.private)} private</tspan>`
      : `<tspan font-weight="700">${n(y.total)}</tspan>`;
    return `${text(24, ry + 12, y.year, { size: 13, weight: 600, fill: last ? C.text : C.muted, mono: true })}
  <rect x="${barX}" y="${ry}" width="${barW}" height="14" rx="4" fill="${C.track}"/>
  <g clip-path="url(#r${i})">
    <clipPath id="r${i}"><rect x="${barX}" y="${ry}" width="${barW}" height="14" rx="4"/></clipPath>
    ${pw > 0 ? `<rect x="${barX}" y="${ry}" width="${pw.toFixed(1)}" height="14" fill="${C.teal}"/>` : ""}
    ${vw > 0 ? `<rect x="${(barX + pw).toFixed(1)}" y="${ry}" width="${vw.toFixed(1)}" height="14" fill="${known ? C.amber : C.muted}"/>` : ""}
  </g>
  ${text(barX + barW + 20, ry + 12, nums, { size: 12.5 })}`;
  }).join("\n  ");

  const footer = !rows.length
    ? text(24, 90, "waiting for the first nightly run…", { size: 12.5, fill: C.faint })
    : text(24, H - 20, known
        ? `all-time: <tspan fill="${C.text}" font-weight="700">${n(sum.total)}</tspan> contributions${sep}${n(sum.public)} public${sep}${n(sum.private)} private${sep}private work is counted, never named`
        : `all-time: <tspan fill="${C.text}" font-weight="700">${n(sum.total)}</tspan> contributions${sep}public / private split shows up after the next nightly run`,
        { size: 11.5, fill: C.faint });

  const legend = `<circle cx="${W - 188}" cy="29" r="4" fill="${C.teal}"/>${text(W - 178, 33, "public", { size: 11.5, mono: true, fill: C.muted })}
  <circle cx="${W - 118}" cy="29" r="4" fill="${C.amber}"/>${text(W - 108, 33, "private", { size: 11.5, mono: true, fill: C.muted })}`;

  return card({ width: W, height: H, name: "contributions", label: `Contributions of ${USER} per year, public and private`, body: `${legend}\n  ${body}\n  ${footer}` });
}

module.exports = { svg };

if (require.main === module) {
  if (!TOKEN) { console.error("Missing GITHUB_TOKEN / GH_PAT"); process.exit(1); }
  fetchYears().then((years) => {
    fs.writeFileSync(OUTPUT, svg(years));
    console.log(`OK -> ${OUTPUT}`, years);
  }).catch((e) => { console.error(e); process.exit(1); });
}
