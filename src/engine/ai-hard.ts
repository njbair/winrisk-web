// The Hard computer player. See WINRISK-SPEC.md section 9.4.
//
// It scores a position by its share of all players' strength, and picks the action that leads to the
// best expected score. It uses only what every player can see: armies, owners and card counts.
import { setValue } from "./cards.ts";
import { CONTINENTS, territoriesOf } from "./map.ts";
import { ARMY_LIMIT, isFull, PLAYERS } from "./queries.ts";
import { pick, type Rng } from "./rng.ts";
import { resolveRoll } from "./combat.ts";
import type { Action, Amount, GameState, PlayerId, TerritoryId } from "./types.ts";

/** Turns of income that count towards a player's strength. */
const HORIZON = 4;
/** How useful an army is by its distance from the nearest enemy. */
const DISTANCE_WORTH = [1, 0.6, 0.5, 0.42, 0.36, 0.3];
/** How much having armies near the enemy counts. Too small to outweigh winning. */
const READINESS = 0.05;
/** How likely an enemy is to use a good chance to break a continent. */
const AGGRESSION = 0.8;
/** Captures planned ahead in one attack. */
const DEPTH = 9;
/** Attacks must close this much of the gap to a perfect score, so that it does not trade armies for nothing. */
const WORTHWHILE = 0.002;
/** How easy each continent is to take and hold, indexed like CONTINENTS. */
const CONTINENT_APPEAL = [2, 2.6, 0.8, 1.6, 0, 3];

export function chooseHardAction(s: GameState, rng: Rng): Action {
  const select = (territory: TerritoryId | null, amount: Amount = 1): Action => ({ type: "select", territory, amount });
  switch (s.phase) {
    case "CLAIM":
      return select(claimTarget(s, rng));
    case "DEPLOY":
    case "REINFORCE": {
      const { pool } = s.players[s.currentPlayer];
      return select(placementTarget(s, rng), pool >= 10 ? 10 : pool >= 5 ? 5 : 1);
    }
    case "CHOOSE_ACTION":
      return chooseTurnAction(s, rng);
    case "ATTACK_TARGET":
      return select(new Position(s).plan(s.from!).target);
    case "ADVANCE":
      return select(shouldAdvance(s) ? s.to : null, all(s.territories[s.from!].armies));
    case "MOVE_TARGET":
      return select(bestMove(s, [s.from!], rng)!.to, all(s.territories[s.from!].armies));
    case "MOVE_MORE":
      return select(shouldMoveMore(s) ? s.to : null, all(s.territories[s.from!].armies));
    case "BATTLE_RESULT":
      return { type: "acknowledge" };
    case "GAME_OVER":
      throw new Error("The game is over");
  }
}

/** The largest amount that leaves an army behind. */
const all = (armies: number): Amount => (armies > 10 ? 10 : armies > 5 ? 5 : 1);

// --- Decisions ---

function best<T>(items: readonly T[], score: (item: T) => number, rng: Rng): { item: T; score: number } | null {
  const scored = items.map((item) => ({ item, score: score(item) }));
  const top = Math.max(...scored.map((x) => x.score));
  return scored.length ? pick(scored.filter((x) => x.score > top - 1e-9), rng) : null;
}

function claimTarget(s: GameState, rng: Rng): TerritoryId {
  const map = territoriesOf(s);
  const free = s.territories.flatMap((x, t) => (x.owner === null ? [t] : []));
  return best(free, (t) => {
    const c = map[t].continent;
    const owned = PLAYERS.map((p) => map.filter((x, i) => x.continent === c && s.territories[i].owner === p).length);
    const mine = owned[s.currentPlayer];
    const rivals = owned.filter((_, p) => p !== s.currentPlayer);
    let score = CONTINENT_APPEAL[c] * (1 - 0.6 * Math.min(1, rivals.reduce((a, b) => a + b) / CONTINENTS[c].size * 2));
    score += 4 * mine / CONTINENTS[c].size;
    if (rivals.some((n) => n >= CONTINENTS[c].size - 2) && mine === 0) score += 6; // deny it
    score += 0.4 * map[t].adjacent.filter((x) => s.territories[x].owner === s.currentPlayer).length;
    return score;
  }, rng)!.item;
}

/** Tries putting everything on each border territory, followed by the best attack from there. */
function placementTarget(s: GameState, rng: Rng): TerritoryId {
  const position = new Position(s);
  const open = position.own().filter((t) => !isFull(s, t));
  const border = open.filter((t) => position.enemies(t).length > 0);
  return best(border.length ? border : open, (t) => {
    const before = position.armies[t];
    position.armies[t] = position.cap(before + s.players[s.currentPlayer].pool);
    const { score } = position.plan(t);
    position.armies[t] = before;
    return score;
  }, rng)!.item;
}

function chooseTurnAction(s: GameState, rng: Rng): Action {
  const position = new Position(s);
  const now = position.score();
  const ready = position.own().filter((t) => position.armies[t] >= 2);
  const attack = best(ready.filter((t) => position.enemies(t).length > 0), (t) => {
    const plan = position.plan(t);
    return plan.target === null ? -1 : plan.score;
  }, rng);
  if (attack && attack.score > now + WORTHWHILE * (1 - now)) return { type: "attackFrom", territory: attack.item };
  const move = bestMove(s, ready, rng);
  return move && move.score > now + 1e-6 ? { type: "moveFrom", territory: move.from } : { type: "pass" };
}

function bestMove(s: GameState, sources: readonly TerritoryId[], rng: Rng) {
  const position = new Position(s);
  const moves = sources.flatMap((from) => position.map[from].adjacent
    .filter((to) => position.owner[to] === position.me && !isFull(s, to)).map((to) => ({ from, to })));
  const move = best(moves, ({ from, to }) => position.afterMoving(from, to, () => position.score()), rng);
  return move && { ...move.item, score: move.score };
}

function shouldAdvance(s: GameState): boolean {
  const position = new Position(s);
  const stay = Math.max(position.plan(s.from!).score, position.plan(s.to!).score);
  return position.afterMoving(s.from!, s.to!, () => position.plan(s.to!).score) > stay;
}

function shouldMoveMore(s: GameState): boolean {
  const position = new Position(s);
  return position.afterMoving(s.from!, s.to!, () => position.score()) > position.score();
}

// --- Judging a position ---

interface Plan { score: number; target: TerritoryId | null }

/** A scratch copy of the board for trying things out. */
class Position {
  readonly me: PlayerId;
  readonly map;
  readonly owner: PlayerId[];
  readonly armies: number[];
  private readonly cards: number[];
  private readonly limited: boolean;
  private readonly cardWorth: number;
  private captured: boolean;

  constructor(s: GameState) {
    this.me = s.currentPlayer;
    this.map = territoriesOf(s);
    this.owner = s.territories.map((t) => t.owner!);
    this.armies = s.territories.map((t) => t.armies);
    this.cards = s.players.map((p) => p.cards.reduce((a, b) => a + b, 0));
    this.limited = s.config.limitArmiesPerTerritory;
    this.cardWorth = setValue(s.setsTraded + 1, s.config.lowerCardSetValues) / 3;
    this.captured = s.capturedThisTurn;
  }

  own(): TerritoryId[] {
    return this.owner.flatMap((p, t) => (p === this.me ? [t] : []));
  }

  enemies(t: TerritoryId): TerritoryId[] {
    return this.map[t].adjacent.filter((x) => this.owner[x] !== this.owner[t]);
  }

  cap(armies: number): number {
    return this.limited ? Math.min(armies, ARMY_LIMIT) : armies;
  }

  /** Runs `judge` as if everything but 1 army had moved. */
  afterMoving(from: TerritoryId, to: TerritoryId, judge: () => number): number {
    const { armies } = this;
    const [a, b] = [armies[from], armies[to]];
    armies[to] = this.cap(a + b - 1);
    armies[from] = a + b - armies[to];
    const result = judge();
    [armies[from], armies[to]] = [a, b];
    return result;
  }

  /** The best run of captures by one stack, weighed by its chances. It may stop at any point. */
  plan(from: TerritoryId, depth = DEPTH): Plan {
    const none = { score: this.score(), target: null };
    if (depth === 0 || this.armies[from] < 2) return none;
    let top: { value: number; target: TerritoryId; chance: number; failed: number }[] = [];
    for (const target of this.enemies(from)) {
      const odds = fight(this.armies[from], this.armies[target]);
      if (odds.chance < 0.2) continue;
      const failed = this.afterLosing(from, target, odds.defenders);
      const value = odds.chance * this.afterWinning(from, target, odds.attackers, () => this.score()) + (1 - odds.chance) * failed;
      top.push({ value, target, chance: odds.chance, failed });
    }
    top.sort((a, b) => b.value - a.value);
    // Look at a few options closely at first, then follow the most promising one.
    top = top.slice(0, depth > DEPTH - 2 ? 3 : 1);
    let result: Plan = none;
    for (const { target, chance, failed } of top) {
      const { attackers } = fight(this.armies[from], this.armies[target]);
      const score = chance * this.afterWinning(from, target, attackers, () => this.plan(target, depth - 1).score) + (1 - chance) * failed;
      if (score > result.score) result = { score, target };
    }
    return result;
  }

  private afterLosing(from: TerritoryId, target: TerritoryId, defenders: number): number {
    const [a, b] = [this.armies[from], this.armies[target]];
    this.armies[from] = 1;
    this.armies[target] = defenders;
    const score = this.score();
    [this.armies[from], this.armies[target]] = [a, b];
    return score;
  }

  private afterWinning(from: TerritoryId, target: TerritoryId, attackers: number, judge: () => number): number {
    const { armies, owner, cards } = this;
    const [a, b, loser, captured, myCards, theirCards] =
      [armies[from], armies[target], owner[target], this.captured, cards[this.me], cards[owner[target]]];
    owner[target] = this.me;
    armies[target] = this.cap(attackers - 1);
    armies[from] = attackers - armies[target];
    this.captured = true;
    if (!owner.includes(loser)) {
      cards[this.me] += theirCards;
      cards[loser] = 0;
    }
    const result = judge();
    armies[from] = a;
    armies[target] = b;
    owner[target] = loser;
    this.captured = captured;
    cards[this.me] = myCards;
    cards[loser] = theirCards;
    return result;
  }

  /** This player's share of everyone's strength, from 0 to 1, plus a little for having armies near the enemy. */
  score(): number {
    const { owner, armies, map } = this;
    const strength = [0, 0, 0];
    const count = [0, 0, 0];
    const distance = this.distances();
    let mine = 0;
    let ready = 0;
    for (let t = 0; t < owner.length; t++) {
      count[owner[t]]++;
      strength[owner[t]] += armies[t];
      if (owner[t] !== this.me) continue;
      mine += armies[t] - 1;
      ready += (armies[t] - 1) * DISTANCE_WORTH[Math.min(distance[t], DISTANCE_WORTH.length - 1)];
    }
    const income = count.map((n) => (n === 0 ? 0 : Math.max(3, n / 3) + n * 0.06));
    // How firmly each player holds each continent, and how close they are to having it.
    const held = CONTINENTS.map(() => [0, 0, 0]);
    const safety = CONTINENTS.map(() => 1);
    for (let t = 0; t < owner.length; t++) {
      const c = map[t].continent;
      held[c][owner[t]]++;
      let threat = 0;
      for (const x of map[t].adjacent) if (owner[x] !== owner[t] && armies[x] > threat) threat = armies[x];
      if (threat > 0) safety[c] *= 1 - AGGRESSION * fight(threat + 3, armies[t]).chance;
    }
    CONTINENTS.forEach(({ bonus, size }, c) => {
      for (const p of PLAYERS) {
        if (held[c][p] === size) income[p] += bonus * (0.35 + 0.65 * safety[c]);
        else income[p] += bonus * 0.3 * (held[c][p] / size) ** 3;
      }
    });
    let total = 0;
    for (const p of PLAYERS) {
      if (count[p] === 0) {
        strength[p] = 0;
        continue;
      }
      const cards = this.cards[p] + (p === this.me && this.captured ? 1 : 0);
      strength[p] += HORIZON * income[p] + cards * this.cardWorth;
      total += strength[p];
    }
    const share = strength[this.me] / total;
    return share + (1 - share) * READINESS * (mine ? ready / mine : 0);
  }

  /** Steps from each of this player's territories to their nearest one with an enemy neighbour. Infinity for the others'.
   *  Plain loops, because this runs for every position that is scored. */
  private distances(): number[] {
    const { owner, map, me } = this;
    const distance = new Array<number>(owner.length).fill(Infinity);
    const queue: TerritoryId[] = [];
    for (let t = 0; t < owner.length; t++) {
      if (owner[t] !== me) continue;
      for (const x of map[t].adjacent) {
        if (owner[x] === me) continue;
        distance[t] = 0;
        queue.push(t);
        break;
      }
    }
    for (const t of queue) {
      for (const x of map[t].adjacent) {
        if (owner[x] !== me || distance[x] !== Infinity) continue;
        distance[x] = distance[t] + 1;
        queue.push(x);
      }
    }
    return distance;
  }
}

// --- Odds ---

interface Odds {
  /** Chance to capture when attacking until it is decided. */
  chance: number;
  /** Average armies left in the source after a win, before moving in. */
  attackers: number;
  /** Average armies left on the target after a failed attack. */
  defenders: number;
}

/** Larger armies are scaled down to this, which barely changes the odds. */
const LARGEST = 60;
let table: Odds[][] | null = null;

/** The odds of `attackers` (with 1 staying behind) fighting `defenders` to the end. */
function fight(attackers: number, defenders: number): Odds {
  table ??= buildTable();
  const scale = Math.max(1, attackers / LARGEST, defenders / LARGEST);
  const odds = table[Math.max(1, Math.round(attackers / scale))][Math.max(1, Math.round(defenders / scale))];
  return scale === 1 ? odds : { chance: odds.chance, attackers: Math.max(2, odds.attackers * scale), defenders: odds.defenders * scale };
}

function buildTable(): Odds[][] {
  const rolls = [1, 2, 3].map((a) => [1, 2].map((d) => outcomes(a, d)));
  const odds: Odds[][] = [[]];
  for (let a = 1; a <= LARGEST; a++) {
    odds.push([]);
    for (let d = 0; d <= LARGEST; d++) {
      if (d === 0) odds[a][d] = { chance: 1, attackers: a, defenders: 0 };
      else if (a === 1) odds[a][d] = { chance: 0, attackers: 0, defenders: d };
      else {
        let chance = 0, attackers = 0, defenders = 0;
        for (const [p, lostA, lostD] of rolls[Math.min(3, a - 1) - 1][Math.min(2, d) - 1]) {
          const next = odds[a - lostA][d - lostD];
          chance += p * next.chance;
          attackers += p * next.chance * next.attackers;
          defenders += p * (1 - next.chance) * next.defenders;
        }
        odds[a][d] = { chance, attackers: chance ? attackers / chance : 0, defenders: chance < 1 ? defenders / (1 - chance) : 0 };
      }
    }
  }
  return odds;
}

/** Chance and losses of each result of one roll. */
function outcomes(attacker: number, defender: number): [chance: number, attackerLosses: number, defenderLosses: number][] {
  const n = attacker + defender;
  const seen = new Map<number, number>();
  for (let i = 0; i < 6 ** n; i++) {
    const dice = Array.from({ length: n }, (_, k) => Math.floor(i / 6 ** k) % 6);
    const { attackerLosses, defenderLosses } = resolveRoll(dice.slice(0, attacker), dice.slice(attacker), "standard");
    seen.set(attackerLosses * 10 + defenderLosses, (seen.get(attackerLosses * 10 + defenderLosses) ?? 0) + 1);
  }
  return [...seen].map(([key, times]) => [times / 6 ** n, Math.floor(key / 10), key % 10]);
}
