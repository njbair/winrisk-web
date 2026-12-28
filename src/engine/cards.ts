// Cards. See WINRISK-SPEC.md section 8.
import { pick, type Rng } from "./rng.ts";
import type { CardType, GameState, PlayerId } from "./types.ts";

/** The original reshuffles before it would draw the 44th card (Q5). */
const DRAWS_PER_SHUFFLE = 43;

export function shuffledDeck(rng: Rng): CardType[] {
  const deck: CardType[] = [];
  for (const type of [0, 1, 2] as const) for (let i = 0; i < 14; i++) deck.push(type);
  deck.push(3, 3);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Value of the nth set traded in the game, counting from 1. */
export function setValue(n: number, lowerValues: boolean): number {
  return lowerValues || n < 6 ? 2 * n + 2 : 5 * (n - 3);
}

export function drawCard(s: GameState, player: PlayerId, rng: Rng): void {
  if (s.deckIndex >= DRAWS_PER_SHUFFLE) {
    s.deck = shuffledDeck(rng);
    s.deckIndex = 0;
  }
  s.players[player].cards[s.deck[s.deckIndex++]]++;
}

/** Trades every set the player holds, adding the armies to their pool. */
export function tradeAllSets(s: GameState, player: PlayerId, rng: Rng): void {
  const p = s.players[player];
  while (removeSet(p.cards, rng)) {
    s.setsTraded++;
    p.pool += setValue(s.setsTraded, s.config.lowerCardSetValues);
  }
}

function removeSet(cards: number[], rng: Rng): boolean {
  for (const type of [0, 1, 2]) {
    if (cards[type] >= 3) {
      cards[type] -= 3;
      return true;
    }
  }
  if (cards[0] && cards[1] && cards[2]) {
    for (const type of [0, 1, 2]) cards[type]--;
    return true;
  }
  if (cards[3] && cards[0] + cards[1] + cards[2] + cards[3] >= 3) {
    cards[3]--;
    for (let i = 0; i < 2; i++) cards[pick([0, 1, 2, 3].filter((type) => cards[type] > 0), rng)]--;
    return true;
  }
  return false;
}
