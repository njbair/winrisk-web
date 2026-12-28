// State and actions. See WINRISK-SPEC.md sections 2, 4 and 6.
export type PlayerId = 0 | 1 | 2;
export type TerritoryId = number;
/** 0 infantry, 1 cavalry, 2 artillery, 3 wild */
export type CardType = 0 | 1 | 2 | 3;
export type Mode = "standard" | "authentic";
/** "traditional" uses the board game's names and links in Asia (section 3.3). */
export type WorldMap = "winrisk" | "traditional";
export type Amount = 1 | 5 | 10;

export type Level = "easy" | "normal" | "hard";

export interface Seat {
  name: string;
  kind: "human" | "computer";
  /** How well a computer plays. Missing means "normal". Authentic mode always uses "normal". */
  level?: Level;
}

export interface GameConfig {
  players: [Seat, Seat, Seat];
  lowerCardSetValues: boolean;
  limitArmiesPerTerritory: boolean;
  mode: Mode;
  /** Missing in games saved before this option existed, which means "winrisk". */
  map?: WorldMap;
}

export type Phase =
  | "CLAIM" | "DEPLOY" | "REINFORCE" | "CHOOSE_ACTION" | "ATTACK_TARGET" | "BATTLE_RESULT"
  | "ADVANCE" | "MOVE_TARGET" | "MOVE_MORE" | "GAME_OVER";

export interface TerritoryState { owner: PlayerId | null; armies: number }
export interface PlayerState { pool: number; cards: [number, number, number, number] }

export interface Roll {
  /** Dice as rolled, unsorted. In authentic mode they need not explain the losses (Q1). */
  attacker: number[];
  defender: number[];
  attackerLosses: number;
  defenderLosses: number;
}

/** One reinforcement click: the armies on the territory and in the pool before it. */
export interface Placement { territory: TerritoryId; armies: number; pool: number }

export interface GameState {
  config: GameConfig;
  phase: Phase;
  currentPlayer: PlayerId;
  territories: TerritoryState[];
  players: PlayerState[];
  deck: CardType[];
  deckIndex: number;
  setsTraded: number;
  capturedThisTurn: boolean;
  from: TerritoryId | null;
  to: TerritoryId | null;
  eliminationPending: PlayerId | null;
  lastRoll: Roll | null;
  /** What "undo" can take back, oldest first. Only kept for humans. Missing in older saved games. */
  placements?: Placement[];
  /** Null in GAME_OVER means the game was ended early. */
  winner: PlayerId | null;
  /** Player turns finished since the last human left the game or the last pause. */
  unattendedTurns: number;
  /** True while waiting for "keepWatching" or "endGame" (section 10.4). */
  paused: boolean;
}

export type Action =
  /**
   * Pick a territory in every phase except CHOOSE_ACTION and BATTLE_RESULT.
   * Null means "somewhere else": it cancels a target choice and stops an advance or move.
   * `amount` defaults to 1 and is ignored in CLAIM, DEPLOY and ATTACK_TARGET.
   */
  | { type: "select"; territory: TerritoryId | null; amount?: Amount }
  | { type: "attackFrom"; territory: TerritoryId }
  | { type: "moveFrom"; territory: TerritoryId }
  | { type: "pass" }
  /** Take back the last reinforcement click, until the player attacks, moves or passes. */
  | { type: "undo" }
  | { type: "acknowledge" }
  /** After a roll: repeat the attack until the territory falls or 1 army is left to attack with. */
  | { type: "attackUntilResolved" }
  | { type: "keepWatching" }
  | { type: "endGame" };
