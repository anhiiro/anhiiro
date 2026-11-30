// Generate assets/header-{dark,light}.svg: a small terminal that types out who I am.
// Static content, no API calls. Env: OUT_DIR (default assets)
// The text is visible by default; the typing animation only plays where CSS animation is supported.
const fs = require("fs");
const { MONO, SANS, writeBoth } = require("./theme");

const OUT_DIR = process.env.OUT_DIR || "assets";

// [command, output, how wide the clip grows while "typing" the command]
const SESSION = [
  ["whoami", `Hoang Anh <tspan class="f">(aka</tspan> Ralph<tspan class="f">)</tspan> <tspan class="f">·</tspan> developer`, 140],
  ["cat now.txt", `learning new things by building small, open-source ones`, 185],
  ["cat rules.txt", `<tspan class="m">AI can write some of it.</tspan> I still understand all of it.`, 205],
];

function svg(t) {
  const W = 840, top = 50, step = 58, H = top + SESSION.length * step + 52;
  const PROMPT = 64; // width of "❯ ~ " that is visible before typing starts
  let delay = 0.3, css = "", clips = "", lines = "";

  SESSION.forEach(([cmd, out, typed], i) => {
    const y = top + 30 + i * step;
    const dur = Math.max(0.5, cmd.length * 0.08);
    css += `
    .c${i} { animation: c${i} ${dur}s steps(${cmd.length}) ${delay.toFixed(2)}s both; }
    .o${i} { animation: reveal .2s linear ${(delay + dur + 0.25).toFixed(2)}s both; }
    @keyframes c${i} { 0% { width: ${PROMPT}px; } 99% { width: ${typed}px; } 100% { width: ${W}px; } }`;
    clips += `
    <clipPath id="k${i}"><rect class="c${i}" x="0" y="${y - 20}" width="${W}" height="27"/></clipPath>
    <clipPath id="q${i}"><rect class="o${i}" x="0" y="${y + 6}" width="${W}" height="27"/></clipPath>`;
    lines += `
  <g clip-path="url(#k${i})"><text x="24" y="${y}" class="t"><tspan class="p">❯</tspan> <tspan class="d">~</tspan> ${cmd}</text></g>
  <g clip-path="url(#q${i})"><text x="24" y="${y + 26}" class="t o">${out}</text></g>`;
    delay += dur + 0.75;
  });

  const lastY = top + 30 + SESSION.length * step;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="anhiiro: Hoang Anh, aka Ralph, developer. Learning new things by building small open-source ones. AI can write some of it; I still understand all of it.">
  <style>
    .t { font-family: ${MONO}; font-size: 15px; fill: ${t.text}; }
    .s { font-family: ${SANS}; }
    .p { fill: ${t.green}; } .d { fill: ${t.blue}; } .f { fill: ${t.faint}; } .m { fill: ${t.muted}; }
    @keyframes reveal { from { width: 0; } to { width: ${W}px; } }
    .last { animation: show .01s ${delay.toFixed(2)}s both; }
    @keyframes show { from { opacity: 0; } to { opacity: 1; } }
    .cursor { animation: blink 1.1s steps(1) infinite; }
    @keyframes blink { 50% { opacity: 0; } }${css}
  </style>
  <defs>${clips}
  </defs>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="6" fill="${t.bg}" stroke="${t.border}"/>
  <text x="20" y="29" class="t" style="font-size:12px;fill:${t.muted}">anhiiro <tspan class="f">/</tspan> learning-diary</text>
  <text x="${W - 20}" y="29" class="t" text-anchor="end" style="font-size:12px;fill:${t.faint}">since 2020</text>
  <line x1="0.5" y1="44.5" x2="${W - 0.5}" y2="44.5" stroke="${t.border}"/>
  ${lines}
  <g class="last">
    <text x="24" y="${lastY}" class="t"><tspan class="p">❯</tspan> <tspan class="d">~</tspan></text>
    <rect class="cursor" x="57" y="${lastY - 14}" width="8" height="17" fill="${t.muted}"/>
  </g>
</svg>
`;
}

module.exports = { svg };

if (require.main === module) writeBoth(fs, OUT_DIR, "header", (t) => svg(t));
