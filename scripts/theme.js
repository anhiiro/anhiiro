// Shared look for every generated card: "Midnight Notebook".
// Ink-dark background, warm paper text, amber desk-lamp accent, teal as the second voice.
// Change colors here and every card follows.

const C = {
  bgTop: "#181b25",
  bgBottom: "#11131a",
  border: "#282d3b",
  text: "#e9e4d8", // warm paper
  muted: "#9198a8",
  faint: "#5d6475",
  track: "#222633",
  amber: "#f2b562", // the desk lamp
  teal: "#7fd1c7",
  coral: "#ef8b7a",
  lilac: "#b9a7f2",
  sage: "#a3cf8f",
};

// Fallback order for anything that needs a series of colors (languages, etc.)
const SERIES = [C.amber, C.teal, C.coral, C.lilac, C.sage, C.muted];

const SANS = `'Segoe UI',-apple-system,BlinkMacSystemFont,Ubuntu,'Helvetica Neue',sans-serif`;
const MONO = `'JetBrains Mono','SF Mono','Cascadia Code',Consolas,Menlo,monospace`;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function text(x, y, str, { size = 13, weight = 400, fill = C.text, anchor = "start", mono = false, extra = "" } = {}) {
  return `<text x="${x}" y="${y}" font-family="${mono ? MONO : SANS}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${extra ? " " + extra : ""}>${str}</text>`;
}

// A card with a terminal-ish path as its title: "~/stats/<name>", and an optional note on the right.
function card({ width, height, name, note = "", label, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${C.bgTop}"/>
      <stop offset="1" stop-color="${C.bgBottom}"/>
    </linearGradient>
  </defs>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="url(#bg)" stroke="${C.border}"/>
  ${text(24, 33, `<tspan fill="${C.faint}">~/stats/</tspan>${esc(name)}`, { size: 12.5, mono: true, fill: C.text })}
  ${note ? text(width - 24, 33, note, { size: 11.5, mono: true, fill: C.faint, anchor: "end" }) : ""}
  <line x1="24" y1="48" x2="${width - 24}" y2="48" stroke="${C.border}"/>
  ${body}
</svg>
`;
}

const n = (v) => Number(v).toLocaleString("en-US");

module.exports = { C, SERIES, SANS, MONO, esc, text, card, n };
