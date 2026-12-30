// Status messages, using the original's wording. See WINRISK-SPEC.md section 12.
import { setValue, territoriesOf, type GameState } from "../engine/index.ts";
import type { Entry, RollEntry } from "./log.ts";

const name = (s: GameState, t: number | null) => (t === null ? "" : territoriesOf(s)[t].name);

export const count = (n: number, one = "army", many = "armies"): string => `${n} ${n === 1 ? one : many}`;

/** A log entry in words. */
export function describeEntry(s: GameState, e: Entry): string {
  switch (e.kind) {
    case "turn": return `Turn ${e.number}: ${s.config.players[e.player].name}`;
    case "trade": return `Traded cards for ${count(e.armies)}.`;
    case "place": {
      const placed = Object.entries(e.armies);
      const total = placed.reduce((sum, [, n]) => sum + n, 0);
      if (placed.length === 1) return `Placed ${count(total)} in ${name(s, Number(placed[0][0]))}.`;
      return `Placed ${count(total)}: ${placed.map(([t, n]) => `${name(s, Number(t))} ${n}`).join(", ")}.`;
    }
    case "battle": return `${name(s, e.from)} attacks ${name(s, e.to)}.`;
    case "roll": return describeRoll(s, e);
    case "move": return `Moved ${count(e.armies)} from ${name(s, e.from)} to ${name(s, e.to)}.`;
  }
}

function describeRoll(s: GameState, e: RollEntry): string {
  const [attacker, defender] = e.losses;
  // Only humans repeat an attack.
  const totals = e.repeated ? ` You lost ${attacker}, they lost ${defender}.` : "";
  if (e.conquered) {
    return `${name(s, e.to)} was conquered.${e.eliminated ? ` ${s.config.players[e.defender].name} is out of the game.` : ""}${totals}`;
  }
  if (totals) return `The attack ran out of armies.${totals}`;
  if (attacker && defender) return "Both sides lose 1 army.";
  return `${attacker ? "Attacker" : "Defender"} loses ${count(attacker || defender)}.`;
}

export interface Die { value: number; result: "won" | "lost" | "unused" }

/** The attacker's dice, then the defender's, both highest first so that the dice compared line up. */
export function pairDice([attacker, defender]: [number[], number[]]): [Die[], Die[]] {
  const [a, d] = [attacker, defender].map((dice) => dice.toSorted((x, y) => y - x));
  const judge = (dice: number[], against: number[], wins: (mine: number, theirs: number) => boolean): Die[] =>
    dice.map((value, i) => ({ value, result: i >= against.length ? "unused" : wins(value, against[i]) ? "won" : "lost" }));
  return [judge(a, d, (mine, theirs) => mine > theirs), judge(d, a, (mine, theirs) => mine >= theirs)];
}

/** The dice in words, for screen readers. */
export function describeDice(s: GameState, e: RollEntry): string {
  if (!e.dice) return "";
  return pairDice(e.dice).map((dice, i) =>
    `${s.config.players[i ? e.defender : e.attacker].name} rolled ${dice.map((d) => d.value).join(", ")}.`).join(" ");
}

const CARD_NAMES = ["infantry", "cavalry", "artillery", "wild"];

/** The next set's value and, only when `showHand`, the current player's cards. */
export function describeCards(s: GameState, showHand: boolean): string {
  const next = `Next set: ${setValue(s.setsTraded + 1, s.config.lowerCardSetValues)} armies`;
  if (!showHand) return next;
  const held = s.players[s.currentPlayer].cards.flatMap((n, type) => (n ? [`${n}\u00a0${CARD_NAMES[type]}`] : []));
  return `Your cards: ${held.join(", ") || "none"} · ${next}`;
}

export function prompt(s: GameState): string {
  const pool = s.players[s.currentPlayer].pool;
  const left = `You have ${count(pool)} left to place.`;
  switch (s.phase) {
    case "CLAIM": return "Please claim a territory.";
    case "DEPLOY":
    case "REINFORCE": return `${left} Please place an army.`;
    case "CHOOSE_ACTION": return "Please choose a territory to attack from (Left) or move from (Right) or pass (Middle).";
    case "ATTACK_TARGET": return `Attack from ${name(s, s.from)}. Please choose a territory to attack.`;
    case "MOVE_TARGET": return `Move from ${name(s, s.from)}. Please choose a territory to move to.`;
    case "BATTLE_RESULT": return "Click mouse to continue.";
    case "ADVANCE":
    case "MOVE_MORE": return `Click ${name(s, s.to)} to move armies. Click elsewhere to continue.`;
    case "GAME_OVER": return "";
  }
}
