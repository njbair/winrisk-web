// The original computer player, which is also Normal. See WINRISK-SPEC.md section 9.
import { chooseEasyAction } from "./ai-easy.ts";
import { chooseHardAction } from "./ai-hard.ts";
import { areAdjacent, TERRITORIES, territoriesOf } from "./map.ts";
import { isFull, missing, PLAYERS } from "./queries.ts";
import { pick, type Rng } from "./rng.ts";
import type { Action, GameState, TerritoryId } from "./types.ts";

const NONE = -1000;
const ALL: readonly TerritoryId[] = TERRITORIES.map((_, i) => i);
/** Score for blocking a continent, indexed like CONTINENTS. */
const BLOCK_SCORES = [8, 4, 8, 6, 10, 4];

/** The computer's next action for the current player, at that player's level. */
export function chooseComputerAction(s: GameState, rng: Rng): Action {
  const { level } = s.config.players[s.currentPlayer];
  if (s.config.mode === "standard" && level === "easy") return chooseEasyAction(s, rng);
  if (s.config.mode === "standard" && level === "hard") return chooseHardAction(s, rng);
  return chooseNormalAction(s, rng);
}

function chooseNormalAction(s: GameState, rng: Rng): Action {
  switch (s.phase) {
    case "CLAIM":
      return select(claimTarget(s, rng));
    case "DEPLOY":
    case "REINFORCE":
      return select(placementTarget(s, rng));
    case "CHOOSE_ACTION":
      return chooseTurnAction(s, rng);
    case "ATTACK_TARGET":
      return select(best(enemies(s, s.from!), (b) => attackScore(s, s.from!, b), rng)!.item);
    case "MOVE_TARGET":
      return select(best(moveTargets(s, s.from!), (b) => threat(s, b), rng)!.item);
    case "ADVANCE":
    case "MOVE_MORE":
      return select(keepMoving(s) ? s.to : null);
    case "BATTLE_RESULT":
      return { type: "acknowledge" };
    case "GAME_OVER":
      throw new Error("The game is over");
  }
}

function select(territory: TerritoryId | null): Action {
  return { type: "select", territory };
}

/** The highest-scoring item, with ties broken at random. */
function best<T>(items: readonly T[], score: (item: T) => number, rng: Rng): { item: T; score: number } | null {
  let top = -Infinity;
  let tied: T[] = [];
  for (const item of items) {
    const value = score(item);
    if (value > top) {
      top = value;
      tied = [];
    }
    if (value === top) tied.push(item);
  }
  return tied.length ? { item: pick(tied, rng), score: top } : null;
}

// --- Scores ---

const cont = (t: TerritoryId) => TERRITORIES[t].continent;

function lead(s: GameState, a: TerritoryId, b: TerritoryId): number {
  return Math.max(0, s.territories[a].armies - s.territories[b].armies);
}

function enemies(s: GameState, t: TerritoryId): TerritoryId[] {
  return territoriesOf(s)[t].adjacent.filter((x) => s.territories[x].owner !== s.territories[t].owner);
}

export function attackValue(s: GameState, a: TerritoryId, b: TerritoryId): number {
  const attacker = s.territories[a].owner!;
  const defender = s.territories[b].owner!;
  if (attacker === defender || !areAdjacent(s, a, b)) return NONE;
  if (missing(s, attacker, cont(b)) === 1) return 3;
  if (missing(s, defender, cont(b)) === 0) return 2;
  return cont(a) === cont(b) ? 1 : 0;
}

function attackScore(s: GameState, a: TerritoryId, b: TerritoryId): number {
  return attackValue(s, a, b) + lead(s, a, b);
}

export function threat(s: GameState, t: TerritoryId): number {
  const { owner, armies } = s.territories[t];
  const enemy = enemies(s, t)[0]; // Q4: only the first enemy neighbour counts
  if (enemy === undefined) return NONE;
  let score = lead(s, enemy, t);
  if (armies === 1) score += 3;
  for (const p of PLAYERS) {
    if (missing(s, p, cont(t)) === (p === owner ? 0 : 1)) score++;
  }
  return score;
}

// --- Decisions ---

function claimTarget(s: GameState, rng: Rng): TerritoryId {
  const me = s.currentPlayer;
  const free = ALL.filter((t) => s.territories[t].owner === null);
  return best(free, (t) => {
    const c = cont(t);
    const owned = TERRITORIES.filter((x, i) => x.continent === c && s.territories[i].owner === me).length;
    let score = owned > 0 ? 2 : 0;
    if (owned <= 1 && PLAYERS.some((p) => missing(s, p, c) <= 2)) score = BLOCK_SCORES[c];
    if (territoriesOf(s)[t].adjacent.some((x) => s.territories[x].owner === me)) score++;
    return score;
  }, rng)!.item;
}

function placementTarget(s: GameState, rng: Rng): TerritoryId {
  const open = ALL.filter((t) => s.territories[t].owner === s.currentPlayer && !isFull(s, t));
  return best(open, (t) => {
    const value = Math.max(0, ...enemies(s, t).map((b) => attackValue(s, t, b)));
    return value > 0 ? value + threat(s, t) : 0;
  }, rng)!.item;
}

function chooseTurnAction(s: GameState, rng: Rng): Action {
  const ready = ALL.filter((t) => s.territories[t].owner === s.currentPlayer && s.territories[t].armies >= 2);

  const attackers = ready.filter((t) => enemies(s, t).length > 0);
  const attack = best(attackers, (a) => Math.max(...enemies(s, a).map((b) => attackScore(s, a, b))), rng);
  if (attack && (attack.score >= 4 || rng.int(2) === 1)) return { type: "attackFrom", territory: attack.item };

  const safe = ready.filter((t) => enemies(s, t).length === 0 && moveTargets(s, t).length > 0);
  const source = best(safe, (a) =>
    Math.max(...moveTargets(s, a).map((b) => threat(s, b))) + s.territories[a].armies - 1, rng);
  if (source && source.score > 0) return { type: "moveFrom", territory: source.item };
  return { type: "pass" };
}

function moveTargets(s: GameState, from: TerritoryId): TerritoryId[] {
  return territoriesOf(s)[from].adjacent.filter((b) =>
    s.territories[b].owner === s.territories[from].owner && !isFull(s, b));
}

function keepMoving(s: GameState): boolean {
  const from = threat(s, s.from!);
  const to = threat(s, s.to!);
  return s.config.mode === "authentic" ? from > to : to > from; // Q3
}
