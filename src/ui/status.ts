// Status messages, using the original's wording. See WINRISK-SPEC.md section 12.
import { setValue, territoriesOf, type GameState, type PlayerId, type TerritoryId } from "../engine/index.ts";

const name = (s: GameState, t: number | null) => (t === null ? "" : territoriesOf(s)[t].name);

/** What just happened, or null if nothing worth reporting did. */
export function describeEvent(before: GameState, after: GameState): string | null {
  if (after.lastRoll === before.lastRoll || !after.lastRoll) return null;
  const totals = before.phase === "BATTLE_RESULT" ? ` ${describeTotals(before, after)}` : "";
  const captured = after.territories.findIndex((t, i) => t.owner !== before.territories[i].owner);
  if (captured >= 0) {
    const loser = before.territories[captured].owner!;
    const eliminated = !after.territories.some((t) => t.owner === loser);
    return `${name(after, captured)} was conquered.${eliminated ? ` ${after.config.players[loser].name} is out of the game.` : ""}${totals}`;
  }
  if (totals) return `The attack ran out of armies.${totals}`;
  const { attackerLosses, defenderLosses } = after.lastRoll;
  if (attackerLosses && defenderLosses) return "Both sides lose 1 army.";
  const lost = attackerLosses || defenderLosses;
  return `${attackerLosses ? "Attacker" : "Defender"} loses ${lost} ${lost === 1 ? "army" : "armies"}.`;
}

/** Both sides' losses over a repeated attack, which only humans make. */
function describeTotals(before: GameState, after: GameState): string {
  const from = before.from!;
  const to = before.to!;
  const captured = after.territories[to].owner === before.currentPlayer;
  const left = after.territories[from].armies + (captured ? after.territories[to].armies : 0);
  const attacker = before.territories[from].armies - left;
  const defender = before.territories[to].armies - (captured ? 0 : after.territories[to].armies);
  return `You lost ${attacker}, they lost ${defender}.`;
}

export interface Die { value: number; result: "won" | "lost" | "unused" }
export interface DiceRow { player: PlayerId; name: string; dice: Die[] }

/** The roll just made against `target`: the attacker's dice, then the defender's, both highest first so
 *  that the dice compared line up. Null without a new roll, and in authentic mode, where the dice may
 *  not explain the result (Q1). */
export function pairDice(before: GameState, after: GameState, target: TerritoryId): [DiceRow, DiceRow] | null {
  const roll = after.lastRoll;
  if (!roll || roll === before.lastRoll || after.config.mode === "authentic") return null;
  const [attacker, defender] = [roll.attacker, roll.defender].map((dice) => dice.toSorted((a, b) => b - a));
  const row = (player: PlayerId, dice: number[], against: number[], wins: (mine: number, theirs: number) => boolean): DiceRow => ({
    player,
    name: after.config.players[player].name,
    dice: dice.map((value, i) => ({ value, result: i >= against.length ? "unused" : wins(value, against[i]) ? "won" : "lost" })),
  });
  return [
    row(before.currentPlayer, attacker, defender, (a, d) => a > d),
    row(before.territories[target].owner!, defender, attacker, (d, a) => d >= a),
  ];
}

/** The dice in words, for screen readers. */
export function describeDice(rows: DiceRow[]): string {
  return rows.map(({ name, dice }) => `${name} rolled ${dice.map((d) => d.value).join(", ")}.`).join(" ");
}

const CARD_NAMES = ["infantry", "cavalry", "artillery", "wild"];

/** The next set's value and, only when `showHand`, the current player's cards. */
export function describeCards(s: GameState, showHand: boolean): string {
  const next = `Next set: ${setValue(s.setsTraded + 1, s.config.lowerCardSetValues)} armies`;
  if (!showHand) return next;
  const held = s.players[s.currentPlayer].cards.flatMap((n, type) => (n ? [`${n} ${CARD_NAMES[type]}`] : []));
  return `Your cards: ${held.join(", ") || "none"} · ${next}`;
}

export function prompt(s: GameState): string {
  const pool = s.players[s.currentPlayer].pool;
  const left = `You have ${pool} ${pool === 1 ? "army" : "armies"} left to place.`;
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
