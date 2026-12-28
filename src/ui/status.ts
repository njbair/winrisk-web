// Status messages, using the original's wording. See WINRISK-SPEC.md section 12.
import { TERRITORIES, type GameState } from "../engine/index.ts";

const name = (t: number | null) => (t === null ? "" : TERRITORIES[t].name);

/** What just happened, or null if nothing worth reporting did. */
export function describeEvent(before: GameState, after: GameState): string | null {
  if (before.phase !== "ATTACK_TARGET" || after.lastRoll === before.lastRoll || !after.lastRoll) return null;
  const captured = after.territories.findIndex((t, i) => t.owner !== before.territories[i].owner);
  if (captured >= 0) {
    const loser = before.territories[captured].owner!;
    const eliminated = !after.territories.some((t) => t.owner === loser);
    return `${name(captured)} was conquered.${eliminated ? ` ${after.config.players[loser].name} is out of the game.` : ""}`;
  }
  const { attackerLosses, defenderLosses } = after.lastRoll;
  if (attackerLosses && defenderLosses) return "Both sides lose 1 army.";
  const lost = attackerLosses || defenderLosses;
  return `${attackerLosses ? "Attacker" : "Defender"} loses ${lost} ${lost === 1 ? "army" : "armies"}.`;
}

/** The dice, except in authentic mode, where they may not explain the result. */
export function describeDice(s: GameState): string {
  if (!s.lastRoll || s.config.mode === "authentic") return "";
  const show = (dice: number[]) => dice.toSorted((a, b) => b - a).join(" ");
  return ` (${show(s.lastRoll.attacker)} against ${show(s.lastRoll.defender)})`;
}

export function prompt(s: GameState): string {
  const pool = s.players[s.currentPlayer].pool;
  const left = `You have ${pool} ${pool === 1 ? "army" : "armies"} left to place.`;
  switch (s.phase) {
    case "CLAIM": return "Please claim a territory.";
    case "DEPLOY":
    case "REINFORCE": return `${left} Please place an army.`;
    case "CHOOSE_ACTION": return "Please choose a territory to attack from (Left) or move from (Right) or pass (Middle).";
    case "ATTACK_TARGET": return `Attack from ${name(s.from)}. Please choose a territory to attack.`;
    case "MOVE_TARGET": return `Move from ${name(s.from)}. Please choose a territory to move to.`;
    case "BATTLE_RESULT": return "Click mouse to continue.";
    case "ADVANCE":
    case "MOVE_MORE": return `Click ${name(s.to)} to move armies. Click elsewhere to continue.`;
    case "GAME_OVER": return "";
  }
}
