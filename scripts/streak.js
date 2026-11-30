// Generate streak.svg via GitHub GraphQL API (Node >= 18, no deps).
// Env: GH_PAT|GITHUB_TOKEN, GH_USERNAME (default anhiiro), OUTPUT (default assets/streak.svg)
const fs = require("fs");

const USER = process.env.GH_USERNAME || "anhiiro";
const TOKEN = process.env.GH_PAT || process.env.GITHUB_TOKEN;
const OUTPUT = process.env.OUTPUT || "assets/streak.svg";
if (!TOKEN) { console.error("Missing GITHUB_TOKEN / GH_PAT"); process.exit(1); }

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "streak-script" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  return json.data;
}

async function fetchDays() {
  const { user } = await gql(`query($l:String!){user(login:$l){createdAt}}`, { l: USER });
  const startYear = new Date(user.createdAt).getUTCFullYear();
  const endYear = new Date().getUTCFullYear();
  const days = new Map();
  for (let y = startYear; y <= endYear; y++) {
    const d = await gql(
      `query($l:String!,$f:DateTime!,$t:DateTime!){user(login:$l){contributionsCollection(from:$f,to:$t){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`,
      { l: USER, f: `${y}-01-01T00:00:00Z`, t: `${y}-12-31T23:59:59Z` }
    );
    for (const w of d.user.contributionsCollection.contributionCalendar.weeks)
      for (const day of w.contributionDays) days.set(day.date, day.contributionCount);
  }
  return [...days.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, count]) => ({ date, count }));
}

const DAY = 86400000;
const t = (s) => Date.parse(s + "T00:00:00Z");
const fmt = (s) => new Date(t(s)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const fmtY = (s) => new Date(t(s)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function stats(days) {
  const today = new Date().toISOString().slice(0, 10);
  days = days.filter((d) => d.date <= today);
  const total = days.reduce((s, d) => s + d.count, 0);
  const first = days.find((d) => d.count > 0)?.date || today;

  let longest = { len: 0, start: null, end: null }, cur = null;
  for (const d of days) {
    if (d.count > 0) {
      cur = cur && t(d.date) - t(cur.end) === DAY ? { ...cur, end: d.date, len: cur.len + 1 } : { start: d.date, end: d.date, len: 1 };
      if (cur.len > longest.len) longest = { ...cur };
    } else if (d.date !== today) cur = null; // an empty today does not break the streak yet
  }
  const alive = cur && t(today) - t(cur.end) <= DAY;
  return { total, first, today, current: alive ? cur : { len: 0, start: today, end: today }, longest };
}

function svg(s) {
  const c = { bg: "#282a36", border: "#e4e2e2", num: "#ff6e96", label: "#ff6e96", cur: "#79dafa", sub: "#f8f8f2" };
  const range = (a, b) => (a === b ? fmt(a) : `${fmt(a)} - ${fmt(b)}`);
  const curRange = s.current.len ? `${fmt(s.current.start)} - ${s.current.end === s.today ? fmt(s.today) : fmt(s.current.end)}` : "No streak";
  const text = (x, y, size, weight, fill, str) =>
    `<text x="${x}" y="${y}" text-anchor="middle" font-family="'Segoe UI',Ubuntu,sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${str}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="195" viewBox="0 0 495 195" role="img" aria-label="GitHub streak stats of ${USER}">
  <rect x="0.5" y="0.5" width="494" height="194" rx="4.5" fill="${c.bg}" stroke="${c.border}"/>
  <line x1="165" y1="28" x2="165" y2="170" stroke="${c.border}" stroke-opacity="0.4"/>
  <line x1="330" y1="28" x2="330" y2="170" stroke="${c.border}" stroke-opacity="0.4"/>
  ${text(82, 95, 28, 700, c.num, s.total.toLocaleString("en-US"))}
  ${text(82, 130, 14, 400, c.label, "Total Contributions")}
  ${text(82, 160, 12, 400, c.sub, `${fmtY(s.first)} - Present`)}
  <circle cx="247.5" cy="71" r="40" fill="none" stroke="${c.num}" stroke-width="5"/>
  <path d="M247.5 22c3 4 6 7 6 11a6 6 0 0 1-12 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 2-10z" fill="${c.bg}" stroke="${c.num}" stroke-width="2.5" stroke-linejoin="round"/>
  ${text(247.5, 80, 28, 700, c.cur, s.current.len)}
  ${text(247.5, 134, 14, 700, c.cur, "Current Streak")}
  ${text(247.5, 160, 12, 400, c.sub, curRange)}
  ${text(412, 95, 28, 700, c.num, s.longest.len)}
  ${text(412, 130, 14, 400, c.label, "Longest Streak")}
  ${text(412, 160, 12, 400, c.sub, s.longest.len ? range(s.longest.start, s.longest.end) : "-")}
</svg>
`;
}

fetchDays().then((d) => {
  const s = stats(d);
  fs.writeFileSync(OUTPUT, svg(s));
  console.log(`OK -> ${OUTPUT}`, { total: s.total, current: s.current.len, longest: s.longest.len });
}).catch((e) => { console.error(e); process.exit(1); });
