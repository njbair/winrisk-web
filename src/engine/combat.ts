// One roll of the dice. See WINRISK-SPEC.md sections 7.2 and 10.2.
import type { Mode, Roll } from "./types.ts";

export function resolveRoll(attacker: number[], defender: number[], mode: Mode): Roll {
  const a = attacker.toSorted((x, y) => y - x);
  const d = defender.toSorted((x, y) => y - x);
  // Q1: a higher second die pushes the attacker's best die, not the first die, into second place.
  if (mode === "authentic" && defender.length === 2 && defender[1] > defender[0]) d[1] = a[0];

  let attackerLosses = 0;
  let defenderLosses = 0;
  for (let i = 0; i < Math.min(a.length, d.length); i++) {
    if (a[i] > d[i]) defenderLosses++;
    else attackerLosses++;
  }
  return { attacker, defender, attackerLosses, defenderLosses };
}
