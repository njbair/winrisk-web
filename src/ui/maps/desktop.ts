// Icons for the empty seas of the Luna 2001 theme, which is a desktop of its time. Drawn for this project. Only for show.

const gradient = (id: string, from: string, to: string): string =>
  `<linearGradient id="${id}" x2="0.3" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;

const DEFS = `<defs>${[
  gradient("case", "#fbfaf4", "#b4b09c"), gradient("screen", "#8ccbff", "#1a4fc0"), gradient("globe", "#e4f5ff", "#58a6ee"),
  gradient("folder", "#fff6bd", "#f0b93c"), gradient("flap", "#f7d469", "#d1962a"), gradient("flag", "#ff8a70", "#c42312"),
  gradient("blue", "#a9d0ff", "#1f5fd0"), gradient("green", "#b8eba0", "#2f8f2f"), gradient("skin", "#ffe6c4", "#e3a66c"),
  gradient("page", "#ffffff", "#d9e4f5"), gradient("glass", "#f2faff", "#7fb2e6"),
].join("")}
  <filter id="drop" x="-30%" y="-30%" width="170%" height="170%"><feDropShadow dx="1.2" dy="1.6" stdDeviation="1.1" flood-color="#021040" flood-opacity="0.6"/></filter>
  <filter id="label" x="-20%" y="-50%" width="140%" height="220%"><feDropShadow dx="0.7" dy="0.8" stdDeviation="0.45" flood-color="#000" flood-opacity="0.95"/></filter>
</defs>`;

const person = (x: number, y: number, clothes: string, edge: string): string =>
  `<g transform="translate(${x} ${y})"><path d="M0 20c0-7 3.5-9.5 8-9.5s8 2.5 8 9.5c-3 1.7-13 1.7-16 0z" fill="url(#${clothes})" stroke="${edge}"/>` +
  `<circle cx="8" cy="5.5" r="4.8" fill="url(#skin)" stroke="#8a5a2c"/><path d="M3.3 4.8C3.3 1.5 5.5 0 8 0s4.7 1.5 4.7 4.8C10.5 4 9 3.5 8 2.8C6.5 4 5 4.5 3.3 4.8z" fill="#6b4320"/></g>`;

/** Three arrows that chase each other. */
const arrows = [0, 120, 240].map((turn) =>
  `<g transform="rotate(${turn} 16 20)"><path d="M12.6 17.3A4.3 4.3 0 0 1 18.6 16.6" fill="none" stroke="#2c9a2c" stroke-width="1.9"/><path d="M17.5 14l4 4.3l-5.2 .8z" fill="#2c9a2c"/></g>`).join("");

const EMPIRE = `<path d="M12 21h8l1.5 4.5h-11z" fill="#9c9886" stroke="#5f5c4d"/><rect x="6.5" y="25" width="19" height="4" rx="1.3" fill="url(#case)" stroke="#5f5c4d"/>
  <rect x="3.5" y="2.5" width="25" height="19.5" rx="2" fill="url(#case)" stroke="#5f5c4d"/><rect x="6" y="5" width="20" height="14" fill="url(#screen)" stroke="#123a86"/>
  <circle cx="16" cy="12" r="5.6" fill="url(#globe)" stroke="#e9f6ff" stroke-width=".5"/>
  <path d="M11.5 9.5c1.5-2 3.5-2.6 4.7-2.3c.6 1.3-1 1.6-.8 2.9c-1.2 .5-1.6 1.7-2.6 1.9c-.6-.6-1-1.5-1.3-2.5zM16.5 11.3c1.5-.6 3.3-.5 4.2 .5c0 1.8-1 3.4-2.2 4.2c-.8-.7-.4-1.8-1-2.5c-.7-.3-1.3-1.2-1-2.2z" fill="#3aa03a"/>
  <path d="M6.5 5.5h19l-19 8z" fill="#fff" opacity=".25"/>`;
const CONQUESTS = `<path d="M2.5 9c0-1 .6-1.7 1.6-1.7h7l2.5 2.7h13c1 0 1.6.6 1.6 1.6V27h-25.7z" fill="url(#flap)" stroke="#9a6d1a"/>
  <path d="M16.5 20V1.5" stroke="#6b4a16" stroke-width="1.3"/><path d="M17 2c3-1.7 5 1.3 8.5-.3v7c-3.5 1.6-5.5-1.4-8.5 .3z" fill="url(#flag)" stroke="#8c1a0c"/>
  <path d="M2.5 28L6 13.5h24.5L27 28z" fill="url(#folder)" stroke="#a87820"/><path d="M6.8 14.5h22.5" stroke="#fffbe0" opacity=".9"/>`;
const ALLIES = person(14.5, 2, "green", "#1c5c1c") + person(2, 7, "blue", "#173f8c");
const PLANS = `<g transform="rotate(-5 16 16)"><rect x="6" y="4" width="20" height="25" rx="1" fill="url(#page)" stroke="#5a74a4"/><path d="M6 4h20v4H6z" fill="url(#blue)" stroke="#5a74a4"/>
  <path d="M9 2.5v4M13 2.5v4M17 2.5v4M21 2.5v4M24 2.5v4" stroke="#dfe6f2" stroke-width="1.5"/><path d="M9 2.5v4M13 2.5v4M17 2.5v4M21 2.5v4M24 2.5v4" stroke="#4a5a78" stroke-width=".5"/>
  <path d="M9 24.5c1-5 4-3 5.5-6s2.5-2.5 4-2.5" fill="none" stroke="#1f4fa8" stroke-width="1.3" stroke-dasharray="2 1.3"/><path d="M19.5 12.5l4 4.5m0-4.5l-4 4.5" stroke="#d6301c" stroke-width="1.7"/>
  <circle cx="9.3" cy="25" r="1.4" fill="#1f4fa8"/></g>`;
/** The back of the rim, then the paper, then the front, so that the paper is inside. */
const BIN = `<ellipse cx="16" cy="9" rx="10" ry="3.2" fill="#5d8fc8" stroke="#3f6ea8"/><path d="M6.9 8.6a9.2 2.5 0 0 1 18.2 0" fill="none" stroke="#eaf6ff" stroke-width="1.1"/>
  <path d="M9 14L8.8 6.5L12.4 3.8L15 6L18.2 2.4L20.6 5.8L23.4 6.2L23 14z" fill="url(#page)" stroke="#7c8db0" stroke-width=".7"/>
  <path d="M12.4 3.8L12 8.5L15 6L16.5 10.5M18.2 2.4L18 7L20.6 5.8L20.5 10" fill="none" stroke="#a9b7d2" stroke-width=".7"/>
  <path d="M6 9A10 3.2 0 0 0 26 9L23 28.5c-3 1.7-11 1.7-14 0z" fill="url(#glass)" fill-opacity=".88" stroke="#3f6ea8"/>
  <path d="M6.6 9.9A10 3.2 0 0 0 25.4 9.9" fill="none" stroke="#eaf6ff" stroke-width="1.3"/><path d="M6.8 11.2A10 3.2 0 0 0 25.2 11.2" fill="none" stroke="#3f6ea8" stroke-width=".6"/>
  <g transform="translate(0 .9)">${arrows}</g><path d="M9.3 14.5l1.5 12" stroke="#fff" stroke-width="1.3" opacity=".7"/>`;

const SIZE = 27;
/** An icon with its middle at x and its top at y, and its name below. */
const icon = (x: number, y: number, name: string, drawing: string): string =>
  `<g transform="translate(${x - SIZE / 2} ${y}) scale(${SIZE / 32})" stroke-width=".9" stroke-linejoin="round" filter="url(#drop)">${drawing}</g>` +
  `<text x="${x}" y="${y + SIZE + 9}" text-anchor="middle" fill="#fff" font-family="Tahoma, 'Segoe UI', Geneva, Verdana, sans-serif" font-size="7.8" filter="url(#label)">${name}</text>`;

/** For the picture of the sea. Its first four stand in a column at the left, as such icons did. */
export const ICONS = DEFS +
  icon(40, 192, "My Empire", EMPIRE) +
  icon(40, 247, "My Conquests", CONQUESTS) +
  icon(40, 302, "My Allies", ALLIES) +
  icon(40, 357, "War Plans", PLANS) +
  icon(608, 262, "Recycle Bin", BIN);
