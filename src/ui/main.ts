import pkg from "../../package.json" with { type: "json" };
import {
  applyAction, areAdjacent, canAttackAgain, canUndo, chooseComputerAction, CONTINENTS, defaultConfig, isComputerTurn, isFull, newGame, SeededRng, TERRITORIES, WORLD_MAPS,
  type Action, type Amount, type GameConfig, type GameState, type Level, type PlayerId, type Seat, type TerritoryId, type WorldMap,
} from "../engine/index.ts";
import { Board, MAPS, thumbnail, type MapStyle, type Marks, type Press } from "./board.ts";
import { drawDie, playerIcon } from "./icons.ts";
import { campaign, numberTurns, record, type Entry } from "./log.ts";
import { describeCards, describeDice, describeEntry, pairDice, prompt } from "./status.ts";
import { cascade, startCascade, stopCascade } from "../themes/luna/victory/cascade.ts";
import { hideFlag, showFlag, stopWaving } from "../themes/classic/victory/flag.ts";
import { fireworks, startFireworks, stopFireworks } from "../themes/sixteen-bit/victory/fireworks.ts";
import { conquests, LAST_ATTACK, nearlyWon, rehearsedWinner } from "./rehearsal.ts";
import { palettes, startPalettes, stopPalettes } from "../themes/cga/victory/palettes.ts";
import { breakUp, mosaic, say } from "./retro.ts";
import { ripple, startRipple, stopRipple } from "../themes/shared/victory/ripple.ts";
import { tornEdges } from "../themes/parchment/map/torn-edges.ts";
import { startTargeting, stopTargeting, targeting } from "../themes/monochrome/victory/targeting.ts";
import { route, seal, showSeal, startRoute, stopRoute } from "../themes/parchment/victory/route.ts";

const $ = <T extends HTMLElement = HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;

// --- Saved data ---

const SAVE_KEY = "winrisk-game-1";
const MAP_KEY = "winrisk-map";
const CONFIG_KEY = "winrisk-config-1";
const SPEED_KEY = "winrisk-speed";

function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Playing without saving is fine, for example in a private window.
  }
}

// --- Game ---

let game: GameState | null = null;
let rng = new SeededRng(0);
let log: readonly Entry[] = [];
let intent: "attackFrom" | "moveFrom" = "attackFrom";
let amount: Amount = 1;
let timer: ReturnType<typeof setTimeout> | undefined;

const board = new Board($("#map"), press, renderHover, (zoomed) => $("#zoom-out").hidden = !zoomed);
$("#zoom-out").addEventListener("click", () => board.zoom.reset());
$("#board").append(...tornEdges());
$("#map").after(mosaic, cascade, fireworks, route, seal, ripple, targeting, palettes);
$("#board").addEventListener("pointerdown", stopCelebrating);

function stopCelebrating(): void {
  stopCascade();
  stopFireworks();
  stopRoute();
  stopRipple();
  stopTargeting();
  stopPalettes();
  stopWaving();
}

function act(action: Action): boolean {
  if (!game) return false;
  const next = applyAction(game, action, rng);
  if (next === game) return false;
  log = record(log, game, action, next);
  if (next.currentPlayer !== game.currentPlayer) intent = "attackFrom";
  game = next;
  return true;
}

function update(): void {
  render();
  if (!game) return;
  if (game.phase === "GAME_OVER") {
    save(SAVE_KEY, null);
    return;
  }
  save(SAVE_KEY, { game, seed: rng.state, log });
  if (game.paused) askToKeepWatching();
  else if (isComputerTurn(game)) scheduleComputer();
}

function start(state: GameState, generator: SeededRng, history: readonly Entry[] = []): void {
  game = state;
  board.zoom.reset();
  drawBoard();
  rng = generator;
  log = history;
  following = true;
  intent = "attackFrom";
  amount = 1;
  update();
}

// --- Computer turns ---

/** The computers' speeds, which multiply their delays. The button shows as many arrows as the place in this list. */
const SPEEDS = [{ name: "Slow", delay: 2.5 }, { name: "Normal", delay: 1 }, { name: "Fast", delay: 0.1 }];
let speed = 1;

function setSpeed(index: number): void {
  speed = SPEEDS[index] ? index : 1;
  $("#speed").dataset.speed = String(speed);
  $("#speed").ariaLabel = `Computer speed: ${SPEEDS[speed]!.name}`;
}

setSpeed(load<number>(SPEED_KEY) ?? 1);
$("#speed").addEventListener("click", () => {
  setSpeed((speed + 1) % SPEEDS.length);
  save(SPEED_KEY, speed);
});

/** Milliseconds before the computer's next step, at normal speed. */
const DELAYS: Partial<Record<GameState["phase"], number>> = {
  CLAIM: 90, DEPLOY: 45, REINFORCE: 110, CHOOSE_ACTION: 300, ATTACK_TARGET: 350, BATTLE_RESULT: 600, ADVANCE: 180, MOVE_MORE: 120,
  MOVE_TARGET: 350,
};

function scheduleComputer(): void {
  clearTimeout(timer);
  timer = setTimeout(computerStep, DELAYS[game!.phase]! * SPEEDS[speed]!.delay);
}

function computerStep(): void {
  if (!game || !isComputerTurn(game)) return;
  const { phase, currentPlayer } = game;
  // Large stacks move several armies per step, so a turn never drags on.
  const waiting = phase === "REINFORCE" ? game.players[currentPlayer].pool
    : phase === "ADVANCE" || phase === "MOVE_MORE" ? game.territories[game.from!].armies : 1;
  const stop = performance.now() + 60; // keeps the page responsive while Hard thinks
  for (let i = Math.ceil(waiting / 20); i > 0 && performance.now() < stop && game.phase === phase && game.currentPlayer === currentPlayer && !game.paused; i--) {
    act(chooseComputerAction(game, rng));
  }
  update();
}

// --- Player input ---

function press(territory: TerritoryId | null, button: Press): void {
  // These cover the messages and buttons in the sidebar, so the first click only closes them.
  if (pauseMenu.open || message.open) return dismiss();
  if (!game || game.paused || game.phase === "GAME_OVER" || isComputerTurn(game)) return;
  if (act(actionFor(game, territory, button))) update();
}

function actionFor(s: GameState, territory: TerritoryId | null, button: Press): Action {
  if (s.phase === "BATTLE_RESULT") return { type: "acknowledge" };
  if (s.phase === "CHOOSE_ACTION") {
    if (button === "middle") return { type: "pass" };
    return { type: button === "right" ? "moveFrom" : intent, territory: territory ?? -1 };
  }
  return { type: "select", territory, amount: button === "middle" ? 10 : button === "right" ? 5 : amount };
}

/** Keys work beside Help in the sidebar, but not under a window or while a question is open. */
const playable = () => !setup.open && !pauseMenu.open && !message.open && !help.matches(":modal");

function undo(): void {
  if (game && !isComputerTurn(game) && act({ type: "undo" })) update();
}

$("#undo").addEventListener("click", undo);

document.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "z" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && playable()) {
    e.preventDefault();
    return undo();
  }
  const button = ({ ArrowLeft: "left", ArrowUp: "middle", ArrowRight: "right" } as const)[e.key as "ArrowLeft"];
  if (!button || !playable() || (e.target as Element).closest("select, input, dialog")) return;
  e.preventDefault();
  press(board.hovered, button);
});

$("#intent").addEventListener("click", (e) => {
  const choice = (e.target as HTMLElement).dataset.intent;
  if (choice) intent = choice as typeof intent;
  render();
});

$("#amounts").addEventListener("click", (e) => {
  const choice = (e.target as HTMLElement).dataset.amount;
  if (choice) amount = Number(choice) as Amount;
  render();
});

$("#next").addEventListener("click", () => {
  if (!game) return;
  press(null, game.phase === "CHOOSE_ACTION" ? "middle" : "left");
});

$("#resolve").addEventListener("click", () => {
  if (game && !isComputerTurn(game) && act({ type: "attackUntilResolved" })) update();
});

function toggleHelp(): void {
  if (help.open) return help.close();
  // The sidebar holds one panel at a time. The choices are kept for when setup opens again.
  if (setup.open && sidebar.matches) {
    readSetup();
    setup.close();
    drawBoard();
    render();
  }
  if (pauseMenu.open) closePauseMenu();
  if (message.open) keepWatching();
  show(help);
  $("#help > div").scrollTop = 0;
}

for (const button of document.querySelectorAll(".help-button")) button.addEventListener("click", toggleHelp);

$("#game-button").addEventListener("click", () => {
  if (setup.open) return cancelSetup();
  if (pauseMenu.open) return closePauseMenu();
  if (!game || game.phase === "GAME_OVER") return openSetup();
  openPauseMenu();
});
$("#settings-button").addEventListener("click", openPauseMenu);

function openPauseMenu(): void {
  help.close();
  message.close();
  show(pauseMenu);
}

function closePauseMenu(): void {
  pauseMenu.close();
  resume();
}

function resume(): void {
  if (game?.paused) {
    act({ type: "keepWatching" });
    update();
  } else if (game && game.phase !== "GAME_OVER" && isComputerTurn(game)) scheduleComputer();
}

$("#resume").addEventListener("click", closePauseMenu);
$("#end-game").addEventListener("click", () => {
  pauseMenu.close();
  endGame();
});

function endGame(): void {
  help.close();
  clearTimeout(timer);
  act({ type: "endGame" });
  update();
}

// --- Drawing ---

const NEXT_LABEL: Partial<Record<GameState["phase"], string>> = {
  CHOOSE_ACTION: "End turn", ATTACK_TARGET: "Cancel", MOVE_TARGET: "Cancel", BATTLE_RESULT: "Continue", ADVANCE: "Done moving",
  MOVE_MORE: "End turn",
};

function marksFor(s: GameState): Marks {
  const targets = s.phase !== "ATTACK_TARGET" && s.phase !== "MOVE_TARGET" ? [] : TERRITORIES.flatMap((_, t) => {
    if (!areAdjacent(s, s.from!, t)) return [];
    const own = s.territories[t].owner === s.currentPlayer;
    return (s.phase === "ATTACK_TARGET" ? !own : own && !isFull(s, t)) ? [t] : [];
  });
  const attack = s.phase === "ATTACK_TARGET" || s.phase === "BATTLE_RESULT" || s.phase === "ADVANCE";
  const human = s.config.players[s.currentPlayer].kind === "human";
  // The map would flicker if it got brighter between a computer's attacks. Fast ones attack too often for any dimming.
  const dim = human ? attack ? "on" : "off"
    : SPEEDS[speed]!.name === "Fast" ? "off"
    : attack && s.to !== null ? "on"
    : attack || s.phase === "CHOOSE_ACTION" ? "keep" : "off";
  return { from: s.from, to: s.to, targets, attack, dim };
}

/** Whether the last render showed a game that was still on. */
let playing = false;

function render(): void {
  document.body.classList.toggle("idle", !game);
  const over = !game || game.phase === "GAME_OVER";
  const winner = game && game.winner !== null ? game.config.players[game.winner].name : null;
  // During a game the button is a pause icon.
  $("#game-button span").textContent = over ? winner !== null ? "Play Again" : "New Game" : "";
  $("#game-button svg").toggleAttribute("hidden", over);
  $("#game-button").classList.toggle("icon", !over);
  $("#game-button").ariaLabel = over ? null : "Pause";
  $("#game-button").classList.toggle("primary", over);
  document.body.classList.toggle("over", over);
  labelPauseMenu();
  document.body.classList.toggle("won", winner !== null);
  // All themes celebrate when a game is won, but not when the theme changes after that. Only the seal and the flag are there then too.
  if (winner === null || theme !== "luna") stopCascade();
  if (winner === null || theme !== "pixel") stopFireworks();
  if (winner === null || theme !== "parchment") showSeal(null);
  if (winner === null) stopRipple();
  if (winner === null) stopTargeting();
  if (winner === null) stopPalettes();
  if (winner === null || theme !== "original") hideFlag();
  if (winner !== null) {
    const color = getComputedStyle($("#map .territory")).getPropertyValue(`--p${game!.winner}`).trim();
    if (playing) {
      board.zoom.reset();
      const pieces = board.pieces(game!);
      if (theme === "original") showFlag($("#map"), game!.to!, pieces, color, true);
      else if (theme === "luna") startCascade(pieces, color);
      else if (theme === "pixel") startFireworks(game!.winner!, pieces.map((piece) => piece.label));
      else if (theme === "parchment") startRoute(campaign(log, game!.winner!), pieces, color);
      else if (theme === "mono") startTargeting($("#map"), campaign(log, game!.winner!), pieces);
      else if (theme === "cga") startPalettes($("#map"), game!.to!, pieces, (a, b) => areAdjacent(game!, a, b), game!.winner!);
      else startRipple($("#map"), pieces.map((piece) => piece.label), game!.to!, color);
    } else if (theme === "parchment") showSeal(color);
    else if (theme === "original" && gameOnBoard()) showFlag($("#map"), game!.to!, board.pieces(game!), color, false);
  }
  playing = !over;
  if (!game) {
    $("#mode").textContent = world() === "traditional" ? "Traditional map" : "";
    $("#cards").textContent = "";
    return renderHover();
  }
  const s = game;
  const mine = s.phase !== "GAME_OVER" && !s.paused && !isComputerTurn(s);
  if (gameOnBoard()) board.render(s, marksFor(s));

  $("#mode").textContent = [
    s.config.mode === "authentic" ? "Authentic rules" : "Standard rules",
    s.config.map === "traditional" ? "Traditional map" : "",
    s.config.limitArmiesPerTerritory ? "12-army limit" : "",
    s.config.lowerCardSetValues ? "lower card values" : "",
  ].filter(Boolean).join(" · ");

  $("#players").replaceChildren(...s.config.players.map((seat, p) => {
    const owned = s.territories.filter((t) => t.owner === p);
    const li = document.createElement("li");
    li.dataset.owner = String(p);
    li.classList.toggle("current", p === s.currentPlayer);
    li.classList.toggle("out", s.phase !== "CLAIM" && owned.length === 0);
    const who = document.createElement("strong");
    who.textContent = seat.name;
    const count = document.createElement("span");
    const armies = owned.reduce((n, t) => n + t.armies, 0);
    count.textContent = `${owned.length} ${owned.length === 1 ? "territory" : "territories"}, ${armies} ${armies === 1 ? "army" : "armies"}`;
    li.append(playerIcon(seat.kind === "human" ? "human" : levelOf(s, seat)), who, count);
    // In authentic mode an eliminated player can keep cards, but they are out of play (Q2).
    if (s.phase !== "GAME_OVER") li.append(handOf(owned.length || s.phase === "CLAIM" ? s.players[p].cards : []));
    return li;
  }));

  $("#cards").textContent = s.phase !== "GAME_OVER" ? describeCards(s, mine) : "";

  renderLog();
  say([$("#turn"), winner !== null ? `${winner} Has Conquered The World!` : s.phase === "GAME_OVER" ? "" : `It is ${s.config.players[s.currentPlayer].name}'s turn.`],
    [$("#prompt"), mine ? prompt(s) : ""]);

  $("#intent").hidden = !(mine && s.phase === "CHOOSE_ACTION");
  $("#amounts").hidden = !(mine && ["REINFORCE", "MOVE_TARGET", "MOVE_MORE", "ADVANCE"].includes(s.phase));
  $("#undo").hidden = !(mine && canUndo(s));
  $("#resolve").hidden = !(mine && canAttackAgain(s));
  $("#next").hidden = !(mine && NEXT_LABEL[s.phase]);
  $("#next").textContent = NEXT_LABEL[s.phase] ?? "";
  for (const b of document.querySelectorAll<HTMLElement>("#intent button")) b.ariaPressed = String(b.dataset.intent === intent);
  for (const b of document.querySelectorAll<HTMLElement>("#amounts button")) b.ariaPressed = String(b.dataset.amount === String(amount));
  renderHover();
}

/** Authentic mode has only the original computer player, which is Normal. */
function levelOf(s: GameState, seat: Seat): Level {
  return s.config.mode === "authentic" ? "normal" : seat.level ?? "normal";
}

// --- Log ---

const logList = $<HTMLOListElement>("#log");
/** The entries on the page. Only changes are drawn, so that screen readers read each entry once. */
let drawnLog: readonly Entry[] = [];

function renderLog(): void {
  if (log === drawnLog || !game) return;
  // Older entries drop out at the start. Another game replaces them all.
  const start = log.length ? drawnLog.indexOf(log[0]) : -1;
  const kept = start < 0 ? [] : drawnLog.slice(start);
  while (logList.childElementCount > kept.length) logList.firstElementChild!.remove();
  log.forEach((entry, i) => {
    if (entry === kept[i]) return;
    const line = drawEntry(game!, entry);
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

/** Face-down cards: everyone may see how many a player holds, but not which. */
function handOf(cards: number[]): HTMLElement {
  const hand = document.createElement("span");
  hand.className = "hand";
  const n = cards.reduce((a, b) => a + b, 0);
  if (n) {
    hand.role = "img";
    hand.title = hand.ariaLabel = `${n} ${n === 1 ? "card" : "cards"}`;
    hand.append(...Array.from({ length: n }, () => document.createElement("i")));
  }
  return hand;
}

function renderHover(): void {
  const t = board.hovered;
  $("#hover").hidden = t === null;
  if (t === null) return;
  const shown = gameOnBoard();
  const { owner, armies } = shown?.territories[t] ?? { owner: null, armies: 0 };
  const continent = CONTINENTS[TERRITORIES[t].continent];
  $("#hover").textContent = `${WORLD_MAPS[world()][t].name}, ${continent.name} (+${continent.bonus})` +
    (!shown || owner === null ? "" : `: ${shown.config.players[owner].name}, ${armies} ${armies === 1 ? "army" : "armies"}`);
}

// --- Theme ---

let theme: MapStyle = "original";

/** The map on the board: the choice in setup while that is open, else the game's, else the one last chosen. */
function world(): WorldMap {
  if (setup.open) return (form.elements.namedItem("world") as RadioNodeList).value as WorldMap;
  return (game?.config ?? load<GameConfig>(CONFIG_KEY))?.map ?? "winrisk";
}

/** Setup can show another map than the one a finished game was played on. The game is then left off it. */
function gameOnBoard(): GameState | null {
  return game && (game.config.map ?? "winrisk") === world() ? game : null;
}

function drawBoard(): void {
  // Before the territories that they change are gone.
  stopRipple();
  stopTargeting();
  stopPalettes();
  hideFlag();
  board.setStyle(theme, world());
}

/** What each theme uses of the shared page styles. */
const PAGE_CLASSES: Partial<Record<MapStyle, string>> = {
  mono: "old-screen", cga: "old-screen", parchment: "tinted-buttons", modern: "tinted-buttons tinted-row", dark: "tinted-buttons tinted-row",
};

function setMap(style: MapStyle): void {
  document.documentElement.dataset.map = style;
  document.documentElement.className = PAGE_CLASSES[style] ?? "";
  $<HTMLSelectElement>("#map-choice").value = style;
  $<HTMLInputElement>(`#setup [name="map"][value="${style}"]`).checked = true;
  save(MAP_KEY, style);
  theme = style;
  drawBoard();
  render();
  breakUp($("#map"), $("#paused"), !$("#paused").hidden);
}

$("#map-choice").addEventListener("change", (e) => setMap((e.target as HTMLSelectElement).value as MapStyle));

// --- Dialogs ---

/** When the page has a sidebar. The same as in page.css. */
const sidebar = matchMedia("(min-width: 1000px), (min-width: 800px) and (max-height: 600px)");
const help = $<HTMLDialogElement>("#help");
const setup = $<HTMLDialogElement>("#setup");
const pauseMenu = $<HTMLDialogElement>("#pause-menu");
const message = $<HTMLDialogElement>("#message");

/** What had the keyboard focus before a dialog opened. */
let returnTo: Element | null = null;

/** Browsers do this too, but not to a map that is still switched off, or that was redrawn in another theme. */
function returnFocus(): void {
  if (document.querySelector("dialog[open]")) return;
  const focused = document.activeElement;
  const lost = !focused || focused === document.body || !!focused.closest("dialog, #paused");
  const territory = returnTo?.getAttribute("data-territory");
  const target = territory ? $(`#map [data-territory="${territory}"]`) : returnTo as HTMLElement | null;
  if (lost) target?.focus({ preventScroll: true });
  returnTo = null;
}

/** All dialogs open inside the sidebar, or as a window over the page if there is none. */
function show(dialog: HTMLDialogElement): void {
  // The game goes on during Help. The computers wait until the others close.
  const waits = dialog !== help;
  if (waits) clearTimeout(timer);
  const focused = document.activeElement;
  if (focused && focused !== document.body && !focused.closest("dialog, #paused")) returnTo = focused;
  // In the sidebar Help stays open while the player uses the map.
  if (!waits) dialog.setAttribute("closedby", sidebar.matches ? "none" : "any");
  if (sidebar.matches) dialog.show();
  else dialog.showModal();
  showOpen();
}

/** The toolbar's buttons look pressed while what they opened is open, and the map beside it shows that the game waits. */
function showOpen(): void {
  $("#menu .help-button").ariaExpanded = help.open ? "true" : null;
  $("#game-button").ariaExpanded = setup.open || pauseMenu.open ? "true" : null;
  if (setup.open) stopCelebrating();
  const paused = sidebar.matches && !!game && game.phase !== "GAME_OVER" && (pauseMenu.open || message.open);
  if ($("#paused").hidden === paused) breakUp($("#map"), $("#paused"), paused);
  $("#paused").hidden = !paused;
  $("#map").inert = paused;
  returnFocus();
}

/** Closes the open panel, and plays on if it held up the game. */
function dismiss(): void {
  if (help.open) help.close();
  else if (pauseMenu.open) closePauseMenu();
  else if (message.open) keepWatching();
}

// The other mouse buttons play too, so they also resume.
$("#paused").addEventListener("mousedown", (e) => e.button === 1 && e.preventDefault());
for (const type of ["click", "contextmenu", "auxclick"]) {
  $("#paused").addEventListener(type, (e) => {
    e.preventDefault();
    dismiss();
  });
}

// Watches the attribute because browsers can send the close event much later.
new MutationObserver(() => {
  showOpen();
  fillSidebar();
}).observe($("#panel"), { subtree: true, attributeFilter: ["open"] });

/** Without a sidebar, a bar at the bottom of the screen replaces the toolbar's buttons and the footer. */
function placeButtons(): void {
  if (sidebar.matches) {
    $("header").append($("#menu"));
    $("#menu").append($("#game-button"));
    $("#play").append($("#controls"));
    $("footer").prepend($("#attribution"));
    $("#options").append($("#theme"), $("#speed"));
  } else {
    $("#bar").append($("#controls"), $("#game-button"), $("#menu"));
    $("#menu").prepend($("#speed"));
    $("#about").append($("#attribution"));
    $("#pause-menu h2").after($("#theme"));
  }
  labelPauseMenu();
}

/** On narrow screens it holds the settings too, and opens without a game. */
function labelPauseMenu(): void {
  const title = sidebar.matches ? "Game Paused" : "Settings";
  $("#pause-menu h2").textContent = pauseMenu.ariaLabel = title;
  $("#resume").textContent = !game || game.phase === "GAME_OVER" ? "Close" : "Resume";
}
placeButtons();

/** Without a game to show, the sidebar has setup, unless Help is open. */
function fillSidebar(): void {
  if (game || !sidebar.matches || document.querySelector("dialog[open]")) return;
  const focused = document.activeElement;
  openSetup();
  // The player did not ask for it, so it does not take the keyboard focus.
  if (focused instanceof HTMLElement && focused !== document.body && !focused.closest("dialog")) focused.focus({ preventScroll: true });
  else (document.activeElement as HTMLElement | null)?.blur();
}
for (const dialog of [setup, pauseMenu, message]) dialog.addEventListener("cancel", (e) => e.preventDefault());

sidebar.addEventListener("change", () => {
  placeButtons();
  if (sidebar.matches && setup.open) help.close();
  // Settings without a game are only for narrow screens.
  if (sidebar.matches && (!game || game.phase === "GAME_OVER")) pauseMenu.close();
  for (const dialog of [setup, pauseMenu, message, help]) {
    if (!dialog.open) continue;
    dialog.close();
    show(dialog);
  }
  fillSidebar();
});

function askToKeepWatching(): void {
  help.close();
  if (!message.open) show(message);
}

function keepWatching(): void {
  message.close();
  resume();
}

$("#keep-watching").addEventListener("click", keepWatching);
$("#stop-watching").addEventListener("click", () => {
  message.close();
  endGame();
});

const form = $<HTMLFormElement>("#setup form");
for (const span of document.querySelectorAll<HTMLElement>("[data-thumb]")) span.append(thumbnail(span.dataset.thumb as MapStyle));

function openSetup(): void {
  help.close();
  const config = load<GameConfig>(CONFIG_KEY) ?? defaultConfig();
  $("#seats").replaceChildren(...config.players.map((seat, p) => {
    const row = document.createElement("div");
    row.className = "seat";
    row.dataset.owner = String(p);
    const name = document.createElement("input");
    Object.assign(name, { name: `name${p}`, value: seat.name, maxLength: 10, required: true, autofocus: p === 0, ariaLabel: `Player ${p + 1} name` });
    const kind = document.createElement("select");
    Object.assign(kind, { name: `kind${p}`, ariaLabel: `Player ${p + 1} is played by` });
    kind.append(new Option("Human", "human"), new Option("Easy", "easy"), new Option("Normal", "normal"),
      new Option("Hard", "hard"));
    kind.value = seat.kind === "human" ? "human" : seat.level ?? "normal";
    row.append(playerIcon(kind.value as "human" | Level), name, kind);
    return row;
  }));
  const field = (name: string) => form.elements.namedItem(name);
  (field("lower") as HTMLInputElement).checked = config.lowerCardSetValues;
  (field("limit") as HTMLInputElement).checked = config.limitArmiesPerTerritory;
  (field("mode") as RadioNodeList).value = config.mode;
  (field("world") as RadioNodeList).value = config.map ?? "winrisk";
  (field("map") as RadioNodeList).value = document.documentElement.dataset.map!;
  offerLevels();
  show(setup);
  drawBoard();
  render();
}

/** Authentic mode has only the original computer player. Choices it rules out come back with Standard. */
function offerLevels(): void {
  const authentic = (form.elements.namedItem("mode") as RadioNodeList).value === "authentic";
  for (const kind of document.querySelectorAll<HTMLSelectElement>("#seats select")) {
    for (const option of kind.options) option.disabled = authentic && (option.value === "easy" || option.value === "hard");
    if (authentic && kind.selectedOptions[0].disabled) {
      kind.dataset.standard = kind.value;
      kind.value = "normal";
    } else if (!authentic && kind.dataset.standard) {
      if (kind.value === "normal") kind.value = kind.dataset.standard;
      delete kind.dataset.standard;
    }
  }
  showSeatIcons();
}

/** The icons follow the choices, which also teaches what they mean during the game. */
function showSeatIcons(): void {
  for (const row of document.querySelectorAll("#seats .seat")) {
    row.querySelector(".player")!.replaceWith(playerIcon(row.querySelector("select")!.value as "human" | Level));
  }
}

form.addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  if (input.name === "map") setMap(input.value as MapStyle);
  if (input.name === "mode") offerLevels();
  if (input.name === "world") {
    drawBoard();
    render();
  }
  if (input.name.startsWith("kind")) showSeatIcons();
});

/** In the sidebar: puts the tooltip that shows under its choice, or above it at the bottom of the window. */
function placeTooltip(): void {
  if (!sidebar.matches) return;
  for (const tip of form.querySelectorAll<HTMLElement>(".explains")) {
    if (!tip.offsetHeight) continue;
    const choice = tip.previousElementSibling!.getBoundingClientRect();
    const fits = choice.bottom + tip.offsetHeight <= innerHeight;
    tip.style.left = `${choice.left}px`;
    tip.style.top = `${fits ? choice.bottom : choice.top - tip.offsetHeight}px`;
  }
}

form.addEventListener("mouseover", placeTooltip);
form.addEventListener("focusin", placeTooltip);
document.addEventListener("scroll", placeTooltip, true);

/** Reads the form and remembers it for next time. */
function readSetup(): GameConfig {
  const data = new FormData(form);
  const seat = (p: number): Seat => {
    const name = String(data.get(`name${p}`)).trim() || `Player${p + 1}`;
    const kind = data.get(`kind${p}`) as "human" | Level;
    return kind === "human" ? { name, kind } : { name, kind: "computer", level: kind };
  };
  const config: GameConfig = {
    players: [seat(0), seat(1), seat(2)],
    lowerCardSetValues: data.has("lower"),
    limitArmiesPerTerritory: data.has("limit"),
    mode: data.get("mode") as GameConfig["mode"],
    map: data.get("world") as WorldMap,
  };
  save(CONFIG_KEY, config);
  return config;
}

// Leaves the finished game on the board, or an empty one to look at. The choices are kept for when setup opens again.
function cancelSetup(): void {
  if (!game && sidebar.matches) return; // There is nothing to go back to.
  readSetup();
  setup.close();
  drawBoard();
  render();
}

$("#cancel-setup").addEventListener("click", cancelSetup);

// Handled here because browsers can close Help and setup together on one press, and close nothing in the sidebar.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.repeat || e.isComposing || help.matches(":modal")) return;
  if (help.open || pauseMenu.open || message.open) dismiss();
  else if (setup.open) cancelSetup();
  else return;
  e.preventDefault();
});

form.addEventListener("submit", () => {
  const config = readSetup();
  const generator = new SeededRng(crypto.getRandomValues(new Uint32Array(1))[0]);
  start(newGame(config, generator), generator);
});

// --- Start ---

/** Shows how winning looks, on the development server only. */
function rehearse(winner: PlayerId): void {
  const generator = new SeededRng(Date.now());
  const state = nearlyWon(load<GameConfig>(CONFIG_KEY) ?? defaultConfig(), winner, generator);
  start(state, generator, conquests(state, winner, generator));
  clearTimeout(timer);
  save(SAVE_KEY, saved); // The player's own game stays saved.
  setTimeout(() => {
    act({ type: "attackFrom", territory: LAST_ATTACK.from });
    act({ type: "select", territory: LAST_ATTACK.to, amount: 1 });
    act({ type: "attackUntilResolved" });
    update();
    save(SAVE_KEY, saved);
  }, 1000);
}

$("#version").textContent = `Version ${pkg.version}`;

const savedMap = load<MapStyle>(MAP_KEY);
setMap(savedMap && Object.hasOwn(MAPS, savedMap) ? savedMap : "original");
const saved = load<{ game: GameState; seed: number; log?: Entry[] }>(SAVE_KEY);
if (typeof PUBLISHED === "undefined" && rehearsedWinner(location.search) !== null) rehearse(rehearsedWinner(location.search)!);
else if (saved) {
  try {
    start(saved.game, new SeededRng(saved.seed), numberTurns(saved.log ?? []));
  } catch {
    // The save is damaged or incomplete. Open without a game, as if there were none.
    clearTimeout(timer);
    game = null;
    drawBoard();
    render();
  }
}
fillSidebar();
