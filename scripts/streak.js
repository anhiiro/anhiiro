// Generate assets/streak-{dark,light}.svg via GitHub GraphQL API (Node >= 18, no deps).
// Env: GH_PAT|GITHUB_TOKEN, GH_USERNAME (default anhiiro), OUT_DIR (default assets)
// Shows rhythm only (current streak, longest streak, active days). Totals live in contributions.svg.
const fs = require("fs");
const { text, card, n, writeBoth } = require("./theme");

const USER = process.env.GH_USERNAME || "anhiiro";
const TOKEN = process.env.GH_PAT || process.env.GITHUB_TOKEN;
const OUT_DIR = process.env.OUT_DIR || "assets";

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
const fmt = (s, opts) => new Date(t(s)).toLocaleDateString("en-US", { timeZone: "UTC", ...opts });
const md = (s) => fmt(s, { month: "short", day: "numeric" });
const mdy = (s) => fmt(s, { month: "short", day: "numeric", year: "numeric" });

function stats(days, today = new Date().toISOString().slice(0, 10)) {
  days = days.filter((d) => d.date <= today);
  const active = days.filter((d) => d.count > 0);
  const first = active[0]?.date || today;

  let longest = { len: 0, start: null, end: null }, cur = null;
  for (const d of days) {
    if (d.count > 0) {
      cur = cur && t(d.date) - t(cur.end) === DAY ? { ...cur, end: d.date, len: cur.len + 1 } : { start: d.date, end: d.date, len: 1 };
      if (cur.len > longest.len) longest = { ...cur };
    } else if (d.date !== today) cur = null; // an empty today does not break the streak yet
  }
  const alive = cur && t(today) - t(cur.end) <= DAY;
  return { activeDays: active.length, first, today, current: alive ? cur : { len: 0 }, longest };
}

function svg(t, s) {
  const W = 420, H = 200;
  const cols = [70, 210, 350];
  const sameYear = (a, b) => a.slice(0, 4) === b.slice(0, 4);
  const range = (a, b) => (a === b ? mdy(a) : sameYear(a, b) ? `${md(a)} – ${mdy(b)}` : `${mdy(a)} – ${mdy(b)}`);

  const block = (x, value, label, sub, color) => `
  ${text(x, 104, value, { size: 30, weight: 600, fill: color, anchor: "middle" })}
  ${text(x, 130, label, { size: 13, fill: t.text, anchor: "middle" })}
  ${text(x, 150, sub, { size: 12, fill: t.muted, anchor: "middle" })}`;

  const body = `
  <line x1="140.5" y1="70" x2="140.5" y2="160" stroke="${t.border}"/>
  <line x1="280.5" y1="70" x2="280.5" y2="160" stroke="${t.border}"/>
  ${block(cols[0], s.current.len, "Current streak", s.current.len ? (s.current.start === s.current.end ? "started today" : `since ${md(s.current.start)}`) : "taking a breather", t.green)}
  ${block(cols[1], s.longest.len, "Longest streak", s.longest.len ? range(s.longest.start, s.longest.end) : "–", t.text)}
  ${block(cols[2], n(s.activeDays), "Active days", `since ${fmt(s.first, { month: "short", year: "numeric" })}`, t.text)}
  ${text(W / 2, 182, "public + private, counted by day", { size: 11, fill: t.faint, anchor: "middle" })}`;

  return card(t, { width: W, height: H, title: "Streak", note: `updated ${md(s.today)}`, label: `Coding streak of ${USER}`, body });
}

module.exports = { stats, svg };

if (require.main === module) {
  if (!TOKEN) { console.error("Missing GITHUB_TOKEN / GH_PAT"); process.exit(1); }
  fetchDays().then((d) => {
    const s = stats(d);
    writeBoth(fs, OUT_DIR, "streak", (t) => svg(t, s));
    console.log({ current: s.current.len, longest: s.longest.len, activeDays: s.activeDays });
  }).catch((e) => { console.error(e); process.exit(1); });
}
