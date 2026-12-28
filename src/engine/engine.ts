// Rules and turn flow. See WINRISK-SPEC.md sections 5 to 7.
import { drawCard, shuffledDeck, tradeAllSets } from "./cards.ts";
import { resolveRoll } from "./combat.ts";
import { areAdjacent, TERRITORIES } from "./map.ts";
import { ARMY_LIMIT, canAttackAgain, canUndo, humansRemain, isFull, PLAYERS, reinforcements, territoriesOwned } from "./queries.ts";
import type { Rng } from "./rng.ts";
import type { Action, Amount, GameConfig, GameState, PlayerId, TerritoryId } from "./types.ts";

export const STARTING_ARMIES = 35;
/** Unattended games pause after this many player turns. */
export const PAUSE_AFTER_TURNS = 400;

export function defaultConfig(): GameConfig {
  return {
    players: [
      { name: "Player1", kind: "human" },
      { name: "Player2", kind: "computer" },
      { name: "Player3", kind: "computer" },
    ],
    lowerCardSetValues: false,
    limitArmiesPerTerritory: false,
    mode: "standard",
    map: "winrisk",
  };
}

export function newGame(config: GameConfig, rng: Rng): GameState {
  return {
    config: { ...config, players: [{ ...config.players[0] }, { ...config.players[1] }, { ...config.players[2] }] },
    phase: "CLAIM",
    currentPlayer: rng.int(3) as PlayerId,
    territories: TERRITORIES.map(() => ({ owner: null, armies: 0 })),
    players: PLAYERS.map(() => ({ pool: STARTING_ARMIES, cards: [0, 0, 0, 0] })),
    deck: shuffledDeck(rng),
    deckIndex: 0,
    setsTraded: 0,
    capturedThisTurn: false,
    from: null,
    to: null,
    eliminationPending: null,
    lastRoll: null,
    winner: null,
    unattendedTurns: 0,
    paused: false,
  };
}

/**
 * Applies an action and returns the new state. The input state is never changed.
 * An action that is not allowed right now returns the same state object.
 */
export function applyAction(state: GameState, action: Action, rng: Rng): GameState {
  if (state.phase === "GAME_OVER") return state;
  const s = copy(state);
  return step(s, action, rng) ? s : state;
}

function copy(s: GameState): GameState {
  return {
    ...s,
    territories: s.territories.map((t) => ({ ...t })),
    players: s.players.map((p) => ({ pool: p.pool, cards: [...p.cards] })),
  };
}

/** Changes `s` in place. Returns false if the action is not allowed. */
function step(s: GameState, action: Action, rng: Rng): boolean {
  if (action.type === "endGame") {
    s.phase = "GAME_OVER";
    s.paused = false;
    return true;
  }
  if (s.paused) {
    if (action.type !== "keepWatching") return false;
    s.paused = false;
    return true;
  }

  if (action.type === "undo") return undo(s);

  switch (s.phase) {
    case "CLAIM":
      return action.type === "select" && claim(s, action.territory);
    case "DEPLOY":
      return action.type === "select" && deploy(s, action.territory, rng);
    case "REINFORCE":
      return action.type === "select" && reinforce(s, action.territory, action.amount ?? 1);
    case "CHOOSE_ACTION":
      return chooseAction(s, action, rng);
    case "BATTLE_RESULT":
      if (action.type === "attackUntilResolved") return attackUntilResolved(s, rng);
      if (action.type !== "acknowledge") return false;
      toChooseAction(s);
      return true;
    case "ATTACK_TARGET":
      return action.type === "select" && attack(s, action.territory, rng);
    case "ADVANCE":
      return action.type === "select" && advance(s, action.territory, action.amount ?? 1, rng);
    case "MOVE_TARGET":
    case "MOVE_MORE":
      return action.type === "select" && move(s, action.territory, action.amount ?? 1, rng);
    case "GAME_OVER":
      return false;
  }
}

function owns(s: GameState, t: TerritoryId | null): t is TerritoryId {
  return t !== null && s.territories[t]?.owner === s.currentPlayer;
}

// --- Setup ---

function claim(s: GameState, t: TerritoryId | null): boolean {
  if (t === null || !s.territories[t] || s.territories[t].owner !== null) return false;
  s.territories[t] = { owner: s.currentPlayer, armies: 1 };
  s.players[s.currentPlayer].pool--;
  if (s.territories.every((x) => x.owner !== null)) s.phase = "DEPLOY";
  s.currentPlayer = nextSeat(s.currentPlayer);
  return true;
}

function deploy(s: GameState, t: TerritoryId | null, rng: Rng): boolean {
  if (!owns(s, t) || isFull(s, t)) return false;
  s.territories[t].armies++;
  s.players[s.currentPlayer].pool--;
  s.currentPlayer = nextSeat(s.currentPlayer);
  if (s.players.every((p) => p.pool === 0)) startTurn(s, rng);
  return true;
}

// --- Turns ---

function nextSeat(p: PlayerId): PlayerId {
  return ((p + 1) % 3) as PlayerId;
}

function startTurn(s: GameState, rng: Rng): void {
  s.players[s.currentPlayer].pool = reinforcements(s, s.currentPlayer);
  s.lastRoll = null;
  tradeAndPlace(s, rng);
}

function endTurn(s: GameState, rng: Rng): void {
  if (s.capturedThisTurn) drawCard(s, s.currentPlayer, rng);
  s.capturedThisTurn = false;
  do s.currentPlayer = nextSeat(s.currentPlayer);
  while (territoriesOwned(s, s.currentPlayer) === 0);
  startTurn(s, rng);

  if (humansRemain(s)) return;
  s.unattendedTurns++;
  if (s.unattendedTurns >= PAUSE_AFTER_TURNS) {
    s.unattendedTurns = 0;
    s.paused = true;
  }
}

/** Trades all sets, then reinforces if there is anything to place. */
function tradeAndPlace(s: GameState, rng: Rng): void {
  tradeAllSets(s, s.currentPlayer, rng);
  s.placements = [];
  toReinforce(s);
}

function toReinforce(s: GameState): void {
  const p = s.players[s.currentPlayer];
  // With every territory full, the remaining armies are lost.
  if (s.territories.every((t, i) => t.owner !== s.currentPlayer || isFull(s, i))) p.pool = 0;
  if (p.pool === 0) return toChooseAction(s);
  s.phase = "REINFORCE";
  s.from = s.to = null;
}

function toChooseAction(s: GameState): void {
  s.phase = "CHOOSE_ACTION";
  s.from = s.to = null;
}

function reinforce(s: GameState, t: TerritoryId | null, amount: Amount): boolean {
  if (!owns(s, t) || isFull(s, t)) return false;
  const p = s.players[s.currentPlayer];
  if (s.config.players[s.currentPlayer].kind === "human") {
    s.placements = [...(s.placements ?? []), { territory: t, armies: s.territories[t].armies, pool: p.pool }];
  }
  let n: number = p.pool >= amount ? amount : 1;
  if (s.config.limitArmiesPerTerritory) n = Math.min(n, ARMY_LIMIT - s.territories[t].armies);
  s.territories[t].armies += n;
  p.pool -= n;
  toReinforce(s);
  return true;
}

function undo(s: GameState): boolean {
  if (!canUndo(s)) return false;
  const { territory, armies, pool } = s.placements!.at(-1)!;
  s.placements = s.placements!.slice(0, -1);
  s.territories[territory].armies = armies;
  s.players[s.currentPlayer].pool = pool;
  s.phase = "REINFORCE";
  return true;
}

function chooseAction(s: GameState, action: Action, rng: Rng): boolean {
  if (action.type === "pass") {
    endTurn(s, rng);
    return true;
  }
  if (action.type !== "attackFrom" && action.type !== "moveFrom") return false;
  if (!owns(s, action.territory) || s.territories[action.territory].armies < 2) return false;
  s.placements = [];
  s.from = action.territory;
  s.phase = action.type === "attackFrom" ? "ATTACK_TARGET" : "MOVE_TARGET";
  return true;
}

// --- Moving armies ---

/** Moves armies from `from` to `to`, falling back to 1 if the full amount is not possible. */
function transfer(s: GameState, from: TerritoryId, to: TerritoryId, amount: Amount): void {
  const source = s.territories[from];
  const target = s.territories[to];
  const fits = !s.config.limitArmiesPerTerritory || target.armies + amount <= ARMY_LIMIT;
  const n = source.armies > amount && fits ? amount : 1;
  source.armies -= n;
  target.armies += n;
}

function canSendMore(s: GameState, from: TerritoryId, to: TerritoryId): boolean {
  return s.territories[from].armies > 1 && !isFull(s, to);
}

function move(s: GameState, t: TerritoryId | null, amount: Amount, rng: Rng): boolean {
  const from = s.from!;
  if (s.phase === "MOVE_TARGET") {
    if (!owns(s, t) || !areAdjacent(s, from, t) || isFull(s, t)) {
      toChooseAction(s);
      return true;
    }
    s.to = t;
  } else if (t !== s.to) {
    endTurn(s, rng);
    return true;
  }
  const to = s.to!;
  transfer(s, from, to, amount);
  if (canSendMore(s, from, to)) s.phase = "MOVE_MORE";
  else endTurn(s, rng);
  return true;
}

// --- Combat ---

function attack(s: GameState, t: TerritoryId | null, rng: Rng): boolean {
  const from = s.from!;
  if (t === null || !s.territories[t] || owns(s, t) || !areAdjacent(s, from, t)) {
    toChooseAction(s);
    return true;
  }
  const source = s.territories[from];
  const target = s.territories[t];
  const roll = (n: number) => Array.from({ length: n }, () => rng.int(6) + 1);
  s.to = t;
  s.lastRoll = resolveRoll(
    roll(Math.min(3, source.armies - 1)),
    roll(Math.min(2, target.armies)),
    s.config.mode,
  );
  source.armies -= s.lastRoll.attackerLosses;
  target.armies -= s.lastRoll.defenderLosses;
  if (target.armies === 0) capture(s, from, t, rng);
  else s.phase = "BATTLE_RESULT";
  return true;
}

/** Every roll costs at least 1 army, so this always ends. */
function attackUntilResolved(s: GameState, rng: Rng): boolean {
  if (!canAttackAgain(s)) return false;
  while (canAttackAgain(s)) attack(s, s.to, rng);
  return true;
}

function capture(s: GameState, from: TerritoryId, to: TerritoryId, rng: Rng): void {
  const source = s.territories[from];
  const defender = s.territories[to].owner!;
  const moved = source.armies > 4 ? 3 : source.armies - 1;
  source.armies -= moved;
  s.territories[to] = { owner: s.currentPlayer, armies: moved };
  s.capturedThisTurn = true;

  if (s.territories.every((t) => t.owner === s.currentPlayer)) {
    s.winner = s.currentPlayer;
    s.phase = "GAME_OVER";
    return;
  }
  if (territoriesOwned(s, defender) === 0) s.eliminationPending = defender;
  if (canSendMore(s, from, to)) {
    s.phase = "ADVANCE";
    return;
  }
  // Q2: the original only awards the cards after an advance.
  if (s.config.mode === "authentic") s.eliminationPending = null;
  finishCapture(s, rng);
}

function advance(s: GameState, t: TerritoryId | null, amount: Amount, rng: Rng): boolean {
  const from = s.from!;
  const to = s.to!;
  if (t === to) {
    transfer(s, from, to, amount);
    if (canSendMore(s, from, to)) return true;
  }
  finishCapture(s, rng);
  return true;
}

function finishCapture(s: GameState, rng: Rng): void {
  const loser = s.eliminationPending;
  if (loser === null) return toChooseAction(s);
  s.eliminationPending = null;
  const won = s.players[loser].cards;
  won.forEach((n, type) => (s.players[s.currentPlayer].cards[type] += n));
  s.players[loser].cards = [0, 0, 0, 0];
  tradeAndPlace(s, rng);
}
