// Shared look for every generated asset: GitHub's own Primer colors, flat surfaces, 6px corners.
// Every asset is rendered twice (dark + light) so it blends into whichever theme the reader uses.
// Change colors here and every card follows.

const THEMES = {
  dark: {
    bg: "#0d1117",
    border: "#30363d",
    text: "#e6edf3",
    muted: "#8b949e",
    faint: "#6e7681",
    track: "#21262d",
    green: "#3fb950",
    blue: "#58a6ff",
    purple: "#a371f7",
  },
  light: {
    bg: "#ffffff",
    border: "#d0d7de",
    text: "#1f2328",
    muted: "#656d76",
    faint: "#8c959f",
    track: "#eaeef2",
    green: "#1a7f37",
    blue: "#0969da",
    purple: "#8250df",
  },
};

// GitHub linguist colors, so languages look exactly like they do on repo pages.
const LANG_COLORS = {
  Python: "#3572A5", JavaScript: "#f1e05a", TypeScript: "#3178c6", Java: "#b07219", Lua: "#000080",
  Go: "#00ADD8", Rust: "#dea584", PHP: "#4F5D95", Ruby: "#701516", "C#": "#178600", "C++": "#f34b7d",
  C: "#555555", Kotlin: "#A97BFF", Swift: "#F05138", Dart: "#00B4AB", Vue: "#41b883", Jinja: "#a52a22",
  "Jupyter Notebook": "#DA5B0B", SQL: "#e38c00",
};

const SANS = `-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif`;
const MONO = `ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace`;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const n = (v) => Number(v).toLocaleString("en-US");

function text(x, y, str, { size = 13, weight = 400, fill, anchor = "start", mono = false, extra = "" } = {}) {
  return `<text x="${x}" y="${y}" font-family="${mono ? MONO : SANS}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${extra ? " " + extra : ""}>${str}</text>`;
}

// A plain GitHub-style box: title on the left, optional note on the right, hairline under the title.
function card(t, { width, height, title, note = "", label, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="6" fill="${t.bg}" stroke="${t.border}"/>
  ${text(20, 31, esc(title), { size: 14, weight: 600, fill: t.text })}
  ${note ? text(width - 20, 31, note, { size: 12, fill: t.muted, anchor: "end" }) : ""}
  <line x1="0.5" y1="47.5" x2="${width - 0.5}" y2="47.5" stroke="${t.border}"/>
  ${body}
</svg>
`;
}

// Render one asset in both themes: writes <dir>/<name>-dark.svg and <dir>/<name>-light.svg
function writeBoth(fs, dir, name, render) {
  fs.mkdirSync(dir, { recursive: true });
  for (const mode of Object.keys(THEMES)) {
    const file = `${dir}/${name}-${mode}.svg`;
    fs.writeFileSync(file, render(THEMES[mode], mode));
    console.log(`OK -> ${file}`);
  }
}

module.exports = { THEMES, LANG_COLORS, SANS, MONO, esc, n, text, card, writeBoth };
