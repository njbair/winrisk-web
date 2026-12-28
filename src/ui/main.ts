import pkg from "../../package.json" with { type: "json" };
import {
  applyAction, areAdjacent, canAttackAgain, canUndo, chooseComputerAction, CONTINENTS, defaultConfig, isComputerTurn, isFull, newGame, SeededRng, TERRITORIES, WORLD_MAPS,
  type Action, type Amount, type GameConfig, type GameState, type Level, type Seat, type TerritoryId, type WorldMap,
} from "../engine/index.ts";
import { Board, MAPS, thumbnail, type MapStyle, type Marks, type Press } from "./board.ts";
import { drawDie, playerIcon } from "./icons.ts";
import { describeCards, describeDice, describeEvent, pairDice, prompt, type DiceRow } from "./status.ts";

const $ = <T extends HTMLElement = HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;

// --- Saved data ---

const SAVE_KEY = "winrisk-game-1";
const MAP_KEY = "winrisk-map";
const CONFIG_KEY = "winrisk-config-1";
const CARDS_KEY = "winrisk-show-cards";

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
let event = "";
/** The dice behind `event`. */
let dice: DiceRow[] | null = null;
let intent: "attackFrom" | "moveFrom" = "attackFrom";
let amount: Amount = 1;
let timer: ReturnType<typeof setTimeout> | undefined;

const showCards = $<HTMLInputElement>("#show-cards");
const board = new Board($("#board"), press, renderHover);

function act(action: Action): boolean {
  if (!game) return false;
  const next = applyAction(game, action, rng);
  if (next === game) return false;
  const news = describeEvent(game, next);
  if (news) {
    event = news;
    // After a repeated attack, the last roll alone would not explain the losses.
    dice = action.type === "select" && action.territory !== null ? pairDice(game, next, action.territory) : null;
  } else if (next.currentPlayer !== game.currentPlayer) {
    event = "";
    dice = null;
  }
  if (next.currentPlayer !== game.currentPlayer) intent = "attackFrom";
  game = next;
  return true;
}

function update(): void {
  render();
  if (!game) return;
  if (game.phase === "GAME_OVER") {
    save(SAVE_KEY, null);
    if (game.winner !== null) announceWinner(game.config.players[game.winner].name);
    return;
  }
  save(SAVE_KEY, { game, seed: rng.state });
  if (game.paused) askToKeepWatching();
  else if (isComputerTurn(game)) scheduleComputer();
}

function start(state: GameState, generator: SeededRng): void {
  game = state;
  drawBoard();
  rng = generator;
  event = "";
  dice = null;
  intent = "attackFrom";
  amount = 1;
  update();
}

// --- Computer turns ---

/** Milliseconds before the computer's next step, at normal speed. */
const DELAYS: Partial<Record<GameState["phase"], number>> = {
  CLAIM: 90, DEPLOY: 45, REINFORCE: 110, CHOOSE_ACTION: 300, ATTACK_TARGET: 350, BATTLE_RESULT: 600, ADVANCE: 180, MOVE_MORE: 120,
  MOVE_TARGET: 350,
};

function scheduleComputer(): void {
  clearTimeout(timer);
  timer = setTimeout(computerStep, DELAYS[game!.phase]! * Number($<HTMLSelectElement>("#speed").value));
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
  if (e.key.toLowerCase() === "z" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && !document.querySelector("dialog[open]")) {
    e.preventDefault();
    return undo();
  }
  const button = ({ ArrowLeft: "left", ArrowUp: "middle", ArrowRight: "right" } as const)[e.key as "ArrowLeft"];
  if (!button || document.querySelector("dialog[open]") || (e.target as Element).closest("select, input")) return;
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

for (const button of document.querySelectorAll(".help-button")) {
  button.addEventListener("click", () => {
    $<HTMLDialogElement>("#help").showModal();
    $("#help > div").scrollTop = 0;
  });
}

$("#end-game").addEventListener("click", () => {
  if (!game || game.phase === "GAME_OVER") return openSetup();
  clearTimeout(timer);
  ask("End this game?", "It will not be saved.", {
    "End Game": endGame,
    "Keep playing": () => { if (game && isComputerTurn(game)) scheduleComputer(); },
  });
});

function endGame(): void {
  clearTimeout(timer);
  act({ type: "endGame" });
  update();
  openSetup();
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
  return { from: s.from, to: s.to, targets };
}

function render(): void {
  document.body.classList.toggle("idle", !game);
  const over = !game || game.phase === "GAME_OVER";
  $("#end-game").textContent = over ? "New Game" : "End Game";
  $("#end-game").classList.toggle("primary", over);
  if (!game) {
    $("#mode").textContent = world() === "traditional" ? "Traditional map" : "";
    $("#cards").textContent = "";
    return renderHover();
  }
  const s = game;
  const mine = s.phase !== "GAME_OVER" && !s.paused && !isComputerTurn(s);
  board.render(s, marksFor(s));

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
    if (showCards.checked && s.phase !== "GAME_OVER") li.append(handOf(owned.length || s.phase === "CLAIM" ? s.players[p].cards : []));
    return li;
  }));

  document.body.classList.toggle("with-cards", showCards.checked);
  $("#cards").textContent = showCards.checked && s.phase !== "GAME_OVER" ? describeCards(s, mine) : "";

  $("#turn").textContent = s.phase === "GAME_OVER" ? "" : `It is ${s.config.players[s.currentPlayer].name}'s turn.`;
  $("#event").textContent = event;
  $("#roll").textContent = dice ? describeDice(dice) : "";
  $("#prompt").textContent = mine ? prompt(s) : "";

  $("#intent").hidden = !(mine && s.phase === "CHOOSE_ACTION");
  $("#amounts").hidden = !(mine && ["REINFORCE", "MOVE_TARGET", "MOVE_MORE", "ADVANCE"].includes(s.phase));
  $("#undo").hidden = !(mine && canUndo(s));
  // Undo needs the room more: it only shows once new armies have been placed.
  $("#dice").hidden = !dice || !$("#undo").hidden;
  $("#dice").replaceChildren(...(dice ?? []).map(rowOfDice));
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

function rowOfDice({ player, name, dice }: DiceRow): HTMLElement {
  const row = document.createElement("div");
  row.dataset.owner = String(player);
  const who = document.createElement("span");
  who.textContent = name;
  row.append(who, ...dice.map(drawDie));
  return row;
}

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
  if (t === null) {
    $("#hover").textContent = "Point at a territory to see its name.";
    return;
  }
  const { owner, armies } = game?.territories[t] ?? { owner: null, armies: 0 };
  const continent = CONTINENTS[TERRITORIES[t].continent];
  $("#hover").textContent = `${WORLD_MAPS[world()][t].name}, ${continent.name} (+${continent.bonus})` +
    (!game || owner === null ? "" : `: ${game.config.players[owner].name}, ${armies} ${armies === 1 ? "army" : "armies"}`);
}

// --- Card display ---

showCards.checked = load<boolean>(CARDS_KEY) ?? true;
showCards.addEventListener("change", () => {
  save(CARDS_KEY, showCards.checked);
  render();
});

// --- Theme ---

let theme: MapStyle = "original";

/** The game's map. Without a game, the one last chosen in setup. */
function world(): WorldMap {
  return (game?.config ?? load<GameConfig>(CONFIG_KEY))?.map ?? "winrisk";
}

function drawBoard(): void {
  board.setStyle(theme, world());
}

function setMap(style: MapStyle): void {
  document.documentElement.dataset.map = style;
  $<HTMLSelectElement>("#map-choice").value = style;
  save(MAP_KEY, style);
  theme = style;
  drawBoard();
  render();
}

$("#map-choice").addEventListener("change", (e) => setMap((e.target as HTMLSelectElement).value as MapStyle));

// --- Dialogs ---

const message = $<HTMLDialogElement>("#message");
message.addEventListener("cancel", (e) => e.preventDefault());

function ask(title: string, text: string, choices: Record<string, () => void>): void {
  $("#message h2").textContent = title;
  $("#message p").textContent = text;
  $("#message .buttons").replaceChildren(...Object.entries(choices).map(([label, run]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", () => {
      message.close();
      run();
    });
    return b;
  }));
  if (!message.open) message.showModal();
}

function announceWinner(name: string): void {
  ask(`${name} Has Conquered The World!`, "Play Again?", { Yes: openSetup, No: () => {} });
}

function askToKeepWatching(): void {
  ask("Still watching?", "Only computers are left, and they have played another 400 turns.", {
    "Keep watching": () => {
      act({ type: "keepWatching" });
      update();
    },
    "End Game": endGame,
  });
}

const setup = $<HTMLDialogElement>("#setup");
const form = $<HTMLFormElement>("#setup form");
setup.addEventListener("cancel", (e) => e.preventDefault());
for (const span of document.querySelectorAll<HTMLElement>("[data-thumb]")) span.append(thumbnail(span.dataset.thumb as MapStyle));

function openSetup(): void {
  const config = load<GameConfig>(CONFIG_KEY) ?? defaultConfig();
  $("#seats").replaceChildren(...config.players.map((seat, p) => {
    const row = document.createElement("div");
    row.className = "seat";
    row.dataset.owner = String(p);
    const name = document.createElement("input");
    Object.assign(name, { name: `name${p}`, value: seat.name, maxLength: 10, required: true, ariaLabel: `Player ${p + 1} name` });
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
  setup.showModal();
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
  if (input.name.startsWith("kind")) showSeatIcons();
});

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

// Leaves an empty board to look at. The choices are kept for when setup opens again.
function cancelSetup(): void {
  readSetup();
  setup.close();
  game = null;
  drawBoard();
  render();
}

$("#cancel-setup").addEventListener("click", cancelSetup);

// Handled here because browsers can close Help and setup together on one press.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.repeat || e.isComposing || !setup.open || $<HTMLDialogElement>("#help").open) return;
  e.preventDefault();
  cancelSetup();
});

form.addEventListener("submit", () => {
  const config = readSetup();
  const generator = new SeededRng(crypto.getRandomValues(new Uint32Array(1))[0]);
  start(newGame(config, generator), generator);
});

// --- Start ---

$("#version").textContent = `Version ${pkg.version}`;

const savedMap = load<MapStyle>(MAP_KEY);
setMap(savedMap && Object.hasOwn(MAPS, savedMap) ? savedMap : "original");
const saved = load<{ game: GameState; seed: number }>(SAVE_KEY);
if (saved) start(saved.game, new SeededRng(saved.seed));
