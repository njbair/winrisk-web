// Shows the log on the page. log.ts keeps its entries.
import type { GameState } from "../engine/index.ts";
import { drawDie } from "./icons.ts";
import type { Entry } from "./log.ts";
import { $ } from "./page.ts";
import { describeDice, describeEntry, pairDice } from "./status.ts";

const logList = $<HTMLOListElement>("#log");
/** The entries on the page. Only changes are drawn, so that screen readers read each entry once. */
let drawnLog: readonly Entry[] = [];

export function renderLog(game: GameState, log: readonly Entry[]): void {
  if (log === drawnLog) return;
  // Older entries drop out at the start. Another game replaces them all.
  const start = log.length ? drawnLog.indexOf(log[0]) : -1;
  const kept = start < 0 ? [] : drawnLog.slice(start);
  while (logList.childElementCount > kept.length) logList.firstElementChild!.remove();
  log.forEach((entry, i) => {
    if (entry === kept[i]) return;
    const line = drawEntry(game, entry);
    if (i < logList.childElementCount) logList.children[i].replaceWith(line);
    else logList.append(line);
  });
  while (logList.childElementCount > log.length) logList.lastElementChild!.remove();
  drawnLog = log;
  followLog();
}

/** One line. A roll ends with its dice, in the pairs that were compared, the attacker's first. */
function drawEntry(s: GameState, entry: Entry): HTMLElement {
  const line = document.createElement("li");
  line.className = entry.kind;
  line.append(describeEntry(s, entry));
  if (entry.kind === "turn") line.dataset.owner = String(entry.player);
  if (entry.kind !== "roll" || !entry.dice) return line;
  const span = (className: string, ...content: (Node | string)[]) => {
    const e = document.createElement("span");
    e.className = className;
    e.append(...content);
    return e;
  };
  const rows = pairDice(entry.dice);
  const pairs = Array.from({ length: Math.max(...rows.map((row) => row.length)) }, (_, i) =>
    span("pair", ...rows.flatMap((row, side) => {
      if (!row[i]) return [];
      const die = drawDie(row[i]);
      die.setAttribute("data-owner", String(side ? entry.defender : entry.attacker));
      return [die];
    })));
  const dice = span("dice", ...pairs);
  dice.ariaHidden = "true";
  dice.title = "The dice that were compared, the attacker's first. Ties go to the defender. Losing dice are faded and unused dice are outlined.";
  line.append(" ", dice, span("spoken", describeDice(s, entry)));
  return line;
}

/** The log stays at its newest entry, unless the player has scrolled up to read. */
let following = true;
let logHeight = 0;

/** For another game: goes back to the newest entry. */
export function followNewest(): void {
  following = true;
}

function followLog(): void {
  if (following) logList.scrollTop = logList.scrollHeight;
}

logList.addEventListener("scroll", () => {
  // Changes of size scroll too, but not on purpose.
  if (logList.clientHeight === logHeight) following = logList.scrollTop + logHeight > logList.scrollHeight - 12;
});
new ResizeObserver(() => {
  logHeight = logList.clientHeight;
  followLog();
}).observe(logList);
