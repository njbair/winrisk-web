import pkg from "../../package.json" with { type: "json" };
import {
  applyAction, areAdjacent, canAttackAgain, canUndo, chooseComputerAction, CONTINENTS, defaultConfig, isComputerTurn, isFull, newGame, SeededRng, TERRITORIES, WORLD_MAPS, worldOf,
  type Action, type Amount, type GameConfig, type GameState, type Level, type PlayerId, type Seat, type TerritoryId, type WorldMap,
} from "../engine/index.ts";
import { THEMES, themeOf } from "./themes/index.ts";
import type { MapScene, Theme, VictoryScene } from "./themes/theme.ts";
import { Board, type Marks, type Press } from "./board.ts";
import { askToKeepWatching, connectDialogs, dismiss, fillSidebar, holding, labelPauseMenu, playable, setup } from "./dialogs.ts";
import { playerIcon } from "./icons.ts";
import { campaign, numberTurns, record, type Entry } from "./log.ts";
import { followNewest, renderLog } from "./log-panel.ts";
import { $ } from "./page.ts";
import { conquests, LAST_ATTACK, nearlyWon, rehearsedWinner } from "./rehearsal.ts";
import { addThemeCards, chosenWorld, drawThemePictures, form, readSetup } from "./setup.ts";
import { count, describeCards, prompt } from "./status.ts";
import { CONFIG_KEY, load, save, SAVE_KEY, SPEED_KEY, THEME_KEY } from "./storage.ts";

// --- Game ---

let game: GameState | null = null;
let rng = new SeededRng(0);
let log: readonly Entry[] = [];
let intent: "attackFrom" | "moveFrom" = "attackFrom";
let amount: Amount = 1;
let timer: ReturnType<typeof setTimeout> | undefined;

const board = new Board($("#map"), press, renderHover, (zoomed) => $("#zoom-out").hidden = !zoomed);
$("#zoom-out").addEventListener("click", () => board.zoom.reset());
$("#board").addEventListener("pointerdown", () => theme.victory.stop());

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
  followNewest();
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
  if (holding()) return dismiss();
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

function resume(): void {
  if (game?.paused) {
    act({ type: "keepWatching" });
    update();
  } else if (game && game.phase !== "GAME_OVER" && isComputerTurn(game)) scheduleComputer();
}

function endGame(): void {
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
  // The theme celebrates when a game is won, but not when it is chosen after that. It then only shows what stays.
  if (winner === null) clearVictory();
  else if (playing) {
    board.zoom.reset();
    theme.victory.start(victoryScene(game!));
  } else theme.victory.rest?.(victoryScene(game!));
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
    const holds = document.createElement("span");
    const armies = owned.reduce((n, t) => n + t.armies, 0);
    holds.textContent = `${count(owned.length, "territory", "territories")}, ${count(armies)}`;
    li.append(playerIcon(seat.kind === "human" ? "human" : levelOf(s, seat)), who, holds);
    // In authentic mode an eliminated player can keep cards, but they are out of play (Q2).
    if (s.phase !== "GAME_OVER") li.append(handOf(owned.length || s.phase === "CLAIM" ? s.players[p].cards : []));
    return li;
  }));

  $("#cards").textContent = s.phase !== "GAME_OVER" ? describeCards(s, mine) : "";

  renderLog(s, log);
  setPrompt([$("#turn"), winner !== null ? `${winner} Has Conquered The World!` : s.phase === "GAME_OVER" ? "" : `It is ${s.config.players[s.currentPlayer].name}'s turn.`],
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

function setPrompt(...texts: [element: HTMLElement, text: string][]): void {
  const lines = texts.map(([element, text]) => ({ element, text, before: element.textContent! }));
  const changed = lines.filter(({ before, text }) => text !== before);
  if (!changed.length) return;
  for (const { element, text } of changed) element.textContent = text;
  theme.on?.promptChange?.(lines);
}

function victoryScene(s: GameState): VictoryScene {
  const winner = s.winner!;
  return {
    map: $("#map"), winner, last: s.to!, pieces: board.pieces(s), campaign: campaign(log, winner), onBoard: !!gameOnBoard(),
    color: getComputedStyle($("#map .territory")).getPropertyValue(`--p${winner}`).trim(),
    adjacent: (a, b) => areAdjacent(s, a, b),
  };
}

function clearVictory(): void {
  theme.victory.stop();
  theme.victory.clear?.();
}

/** Authentic mode has only the original computer player, which is Normal. */
function levelOf(s: GameState, seat: Seat): Level {
  return s.config.mode === "authentic" ? "normal" : seat.level ?? "normal";
}

/** Face-down cards: everyone may see how many a player holds, but not which. */
function handOf(cards: number[]): HTMLElement {
  const hand = document.createElement("span");
  hand.className = "hand";
  const n = cards.reduce((a, b) => a + b, 0);
  if (n) {
    hand.role = "img";
    hand.title = hand.ariaLabel = count(n, "card", "cards");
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
    (!shown || owner === null ? "" : `: ${shown.config.players[owner].name}, ${count(armies)}`);
}

// --- Theme ---

let theme: Theme = THEMES[0];
const mapScene: MapScene = { board: $("#board"), map: $("#map"), pauseOverlay: $("#paused") };

$("#theme-choice").append(...THEMES.map(({ id, name }) => new Option(name, id)));
addThemeCards(THEMES);

/** The map on the board: the choice in setup while that is open, else the game's, else the one last chosen. */
function world(): WorldMap {
  if (setup.open) return chosenWorld();
  return worldOf(game?.config ?? load<GameConfig>(CONFIG_KEY));
}

/** Setup can show another map than the one a finished game was played on. The game is then left off it. */
function gameOnBoard(): GameState | null {
  return game && worldOf(game.config) === world() ? game : null;
}

function drawBoard(): void {
  // Before the territories that they change are gone.
  theme.victory.stop();
  board.setMap(theme.map, world());
}

/** Draws the board and the page again, for example when setup shows another map. */
function redraw(): void {
  drawBoard();
  render();
}

function setTheme(next: Theme): void {
  if (next !== theme) {
    clearVictory();
    theme.on?.themeLeave?.(mapScene);
  }
  theme = next;
  const page = document.documentElement;
  page.dataset.theme = theme.id;
  page.className = theme.pageClasses?.join(" ") ?? "";
  $<HTMLSelectElement>("#theme-choice").value = theme.id;
  $<HTMLInputElement>(`#setup [name="theme"][value="${theme.id}"]`).checked = true;
  save(THEME_KEY, theme.id);
  theme.on?.themeEnter?.(mapScene);
  redraw();
  if (!$("#paused").hidden) theme.on?.pause?.(mapScene);
}

$("#theme-choice").addEventListener("change", (e) => setTheme(themeOf((e.target as HTMLSelectElement).value)));

// --- Setup and the other dialogs ---

form.addEventListener("change", (e) => {
  const { name, value } = e.target as HTMLInputElement;
  if (name === "theme") setTheme(themeOf(value));
  if (name === "world") redraw();
});

form.addEventListener("submit", () => {
  const config = readSetup();
  const generator = new SeededRng(crypto.getRandomValues(new Uint32Array(1))[0]);
  start(newGame(config, generator), generator);
});

connectDialogs({
  game: () => !game ? "none" : game.phase === "GAME_OVER" ? "over" : "on",
  hold: () => clearTimeout(timer),
  resume, endGame, redraw,
  drawThemePictures: () => drawThemePictures(THEMES),
  stopVictory: () => theme.victory.stop(),
  pauseChanged: (paused) => theme.on?.[paused ? "pause" : "resume"]?.(mapScene),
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

setTheme(themeOf(load<string>(THEME_KEY)));
const saved = load<{ game: GameState; seed: number; log?: Entry[] }>(SAVE_KEY);
if (typeof PUBLISHED === "undefined" && rehearsedWinner(location.search) !== null) rehearse(rehearsedWinner(location.search)!);
else if (saved) {
  try {
    start(saved.game, new SeededRng(saved.seed), numberTurns(saved.log ?? []));
  } catch {
    // The save is damaged or incomplete. Open without a game, as if there were none.
    clearTimeout(timer);
    game = null;
    redraw();
  }
}
fillSidebar();
