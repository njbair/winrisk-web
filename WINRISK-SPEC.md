# WinRisk game logic specification

Target: a browser recreation of **Windows Risk 2.11** (Steve Stancliff, December 1992).
Scope: rules, state, turn flow and computer players. Visual design and the modem-play menu (`Comm`) are out of scope.

## 1. Sources and precedence

Each rule is tagged with where it comes from. When sources disagree, the higher one wins.

| Tag | Source | Used for |
|---|---|---|
| **[H]** | `WINRISK.HLP` | The author's stated rules and options |
| **[X]** | `WINRISK.EXE`, read by static disassembly (never run) | Everything the help file leaves out: map, turn flow, AI |
| **[R]** | Parker Brothers Risk rulebook ©1993, the PDF linked from the officialgamerules.org page | Confirmation and gaps |
| **[D]** | Decision made in this spec | Bug fixes and browser adaptations |

The officialgamerules.org page itself omits most numbers (starting armies, card values, continent bonuses), so **[R]** always means the linked PDF. The PDF points to the printed board for continent bonuses; those values come from **[X]**.

### 1.1 How WinRisk differs from the rulebook

| Topic | Rulebook | WinRisk |
|---|---|---|
| Players | 2–6 | Always exactly 3 seats, each human or computer [H][X] |
| Dice | Players choose how many | Always the maximum allowed [H] |
| Card sets | May be held until 5+ cards | Every available set is traded automatically at the start of the turn [H][X] |
| Territory shown on a traded card | +2 armies | No bonus; cards have only a symbol [X] |
| Cards won by elimination | Trade only if holding 6+ | Trade every available set at once [X] |
| Map | Printed board | Three links differ in Asia (section 3.2); several territories renamed [H][X]. The Traditional map undoes both [D] |

## 2. Configuration

```ts
interface GameConfig {
  players: [Seat, Seat, Seat];
  lowerCardSetValues: boolean;       // default false
  limitArmiesPerTerritory: boolean;  // default false; the limit is 12
  mode: "standard" | "authentic";    // default "standard"; section 10
  map?: "winrisk" | "traditional";   // default "winrisk"; section 3.3
}
interface Seat {
  name: string;                        // max 10 characters
  kind: "human" | "computer";
  level?: "easy" | "normal" | "hard";  // computers only, default "normal"; section 9
}
```

- Defaults: seat 0 is human, seats 1 and 2 are computers, named `Player1`, `Player2`, `Player3`. [X]
- Colours: seat 0 red, seat 1 green, seat 2 blue, unclaimed grey. [X]
- Any mix is valid, including three computers. [H]
- **Mode**: `standard` fixes three bugs in the original; `authentic` reproduces them. Everything else is identical. [D]
- **Map**: `winrisk` is the original's map; `traditional` uses the board game's names and links. A saved game without this field is on the WinRisk map. [D]
- **Level**: each computer has its own. Authentic mode offers only `normal` and ignores any other value. [D]
- Both options [X], the levels, the mode and the map [D] are locked once a game starts. The mode and map are saved with the game and shown during play.
- **End Game** is available at any time during a game, including during computer turns, from the pause button, and there is no winner. [X] The board stays as it was when the game ended, until **New Game** opens setup; the original went straight to setup. [D]

## 3. Map

### 3.1 Continents [X]

| Continent | Territory IDs | Size | Bonus armies |
|---|---|---:|---:|
| North America | 0–8 | 9 | 5 |
| South America | 9–12 | 4 | 2 |
| Europe | 13–19 | 7 | 5 |
| Africa | 20–25 | 6 | 3 |
| Asia | 26–37 | 12 | 7 |
| Australia | 38–41 | 4 | 2 |

### 3.2 Territories and adjacency [X]

Extracted from the EXE's data segment. 42 territories, 82 two-way links.

| ID | Territory | Continent | Adjacent IDs |
|---:|---|---|---|
| 0 | Alaska | North America | 1, 3, 31 |
| 1 | Northwest Territory | North America | 0, 2, 3, 4 |
| 2 | Greenland | North America | 1, 4, 5, 13 |
| 3 | Alberta | North America | 0, 1, 4, 6 |
| 4 | Ontario | North America | 1, 2, 3, 5, 6, 7 |
| 5 | Quebec | North America | 2, 4, 7 |
| 6 | Western US | North America | 3, 4, 7, 8 |
| 7 | Eastern US | North America | 4, 5, 6, 8 |
| 8 | Central America | North America | 6, 7, 9 |
| 9 | Venezuela | South America | 8, 10, 11 |
| 10 | Peru | South America | 9, 11, 12 |
| 11 | Brazil | South America | 9, 10, 12, 20 |
| 12 | Argentina | South America | 10, 11 |
| 13 | Iceland | Europe | 2, 14, 15 |
| 14 | Scandinavia | Europe | 13, 15, 17, 19 |
| 15 | Great Britain | Europe | 13, 14, 16, 17 |
| 16 | Western Europe | Europe | 15, 17, 18, 20 |
| 17 | Northern Europe | Europe | 14, 15, 16, 18, 19 |
| 18 | Southern Europe | Europe | 16, 17, 19, 20, 21, 26 |
| 19 | Ukraine | Europe | 14, 17, 18, 26, 27, 28 |
| 20 | North Africa | Africa | 11, 16, 18, 21, 22, 23 |
| 21 | Egypt | Africa | 18, 20, 22, 26 |
| 22 | East Africa | Africa | 20, 21, 23, 24, 25, 26 |
| 23 | Congo | Africa | 20, 22, 24 |
| 24 | South Africa | Africa | 22, 23, 25 |
| 25 | Madagascar | Africa | 22, 24 |
| 26 | Middle East | Asia | 18, 19, 21, 22, 27, 36 |
| 27 | Kazakhstan | Asia | 19, 26, 28, 35, 36 |
| 28 | Yamal-Nemets | Asia | 19, 27, 29, 33 |
| 29 | Taymyr | Asia | 28, 30, 32, 33 |
| 30 | Yakut | Asia | 29, 31, 32 |
| 31 | Koryak | Asia | 0, 30, 32, 33, 34 |
| 32 | Buryat | Asia | 29, 30, 31, 33 |
| 33 | Mongolia | Asia | 28, 29, 31, 32, 34, 35 |
| 34 | Japan | Asia | 31, 33 |
| 35 | China | Asia | 27, 33, 36, 37 |
| 36 | India | Asia | 26, 27, 35, 37 |
| 37 | Siam | Asia | 35, 36, 38 |
| 38 | Indonesia | Australia | 37, 39, 40 |
| 39 | New Guinea | Australia | 38, 40, 41 |
| 40 | Western Australia | Australia | 38, 39, 41 |
| 41 | Eastern Australia | Australia | 39, 40 |

Renamed from the usual board: Yakut (Yakutsk), Koryak (Kamchatka), Buryat (Irkutsk), Yamal-Nemets (Ural), Taymyr (Siberia), Kazakhstan (Afghanistan).

Three links differ from the commonly published board, which has 83. The rulebook PDF has no adjacency list, so this compares against [a published adjacency table](https://people.sc.fsu.edu/~jburkardt/py_src/neighbor_risk/neighbor_risk.py).

| Link | WinRisk | Published board |
|---|---|---|
| Yamal-Nemets (Ural) – China | No | Yes |
| Taymyr (Siberia) – China | No | Yes |
| Yamal-Nemets (Ural) – Mongolia | Yes | No |

### 3.3 The Traditional map [D]

A game can use the published board's names and links instead (`map: "traditional"`, section 2). It has 83 links. Only these territories differ; the rest, the IDs, the continents and their bonuses are the same on both maps. The map works with either mode and changes no other rule.

| ID | Territory | Adjacent IDs |
|---:|---|---|
| 27 | Afghanistan | 19, 26, 28, 35, 36 |
| 28 | Ural | 19, 27, 29, 35 |
| 29 | Siberia | 28, 30, 32, 33, 35 |
| 30 | Yakutsk | 29, 31, 32 |
| 31 | Kamchatka | 0, 30, 32, 33, 34 |
| 32 | Irkutsk | 29, 30, 31, 33 |
| 33 | Mongolia | 29, 31, 32, 34, 35 |
| 35 | China | 27, 28, 29, 33, 36, 37 |

## 4. State

```ts
type PlayerId = 0 | 1 | 2;
type TerritoryId = number;                 // 0..41
type CardType = 0 | 1 | 2 | 3;             // infantry, cavalry, artillery, wild

interface GameState {
  config: GameConfig;                      // locked, and saved with the game
  phase: Phase;
  currentPlayer: PlayerId;
  territories: { owner: PlayerId | null; armies: number }[];   // length 42
  players: { pool: number; cards: [number, number, number, number] }[];
  deck: CardType[];                        // shuffled
  deckIndex: number;                       // next card to draw
  setsTraded: number;                      // whole game, all players
  capturedThisTurn: boolean;
  from: TerritoryId | null;
  to: TerritoryId | null;
  eliminationPending: PlayerId | null;
  lastRoll: { attacker: number[]; defender: number[];
              attackerLosses: number; defenderLosses: number } | null;
  winner: PlayerId | null;                 // null in GAME_OVER means ended early
  placements?: { territory: TerritoryId; armies: number; pool: number }[];  // for undo, section 14
  unattendedTurns: number;                 // section 10.4
  paused: boolean;                         // section 10.4
}
```

Invariants:

- After claiming, every territory has an owner and at least 1 army.
- `pool` is never negative.
- With the army limit on, no territory exceeds 12.
- A player with 0 territories (after claiming) is eliminated and never takes a turn.

Implementation [D]: write the engine as a pure reducer, `(state, action, rng) => state`, with a seedable RNG. The UI and AI submit the same actions. Actions that are not allowed return the same state object. The engine is in `src/engine`; its actions are defined in `types.ts`.

## 5. Setup

1. Give each player a pool of **35** armies. [X][R]
2. Clear cards, `setsTraded` and `capturedThisTurn`. Shuffle the deck (section 8).
3. Pick the starting player uniformly at random. [X]
4. **Claim** (`CLAIM`): the current player picks an unclaimed territory and puts 1 army on it. Play passes to the next seat after each claim, until all 42 are taken. [X][R]
5. **Deploy** (`DEPLOY`): the current player adds exactly **1** army to a territory they own. Play passes after each army, until all pools are empty. [X][R]
   The 5- and 10-army inputs do not apply here. [X]
6. The first normal turn goes to the starting player.

Seat order is always 0 → 1 → 2 → 0. Each player ends setup with 14 territories and 35 armies placed.

## 6. Turn flow

### 6.1 Phases

| Phase | Waiting for | Next |
|---|---|---|
| `CLAIM` | An unclaimed territory | `CLAIM`, or `DEPLOY` when all are claimed |
| `DEPLOY` | An own territory | `DEPLOY`, or start of turn when all pools are empty |
| `REINFORCE` | An own territory and an amount | `REINFORCE`, or `CHOOSE_ACTION` when the pool is empty |
| `CHOOSE_ACTION` | Attack source, move source, or pass | `ATTACK_TARGET`, `MOVE_TARGET`, or end of turn |
| `ATTACK_TARGET` | An adjacent enemy territory | Section 7 |
| `BATTLE_RESULT` | Acknowledgement | `CHOOSE_ACTION` |
| `ADVANCE` | More armies to move in, or stop | `ADVANCE`, `REINFORCE` or `CHOOSE_ACTION` |
| `MOVE_TARGET` | An adjacent own territory | `MOVE_MORE`, or end of turn |
| `MOVE_MORE` | More armies to move, or stop | `MOVE_MORE`, or end of turn |
| `GAME_OVER` | New game | – |

Clicks that are invalid in the current phase are ignored, except where a rule below says otherwise.

### 6.2 End of turn and start of turn [X]

Run in this order:

1. If `capturedThisTurn`, the outgoing player draws **one** card. Reset the flag. [X][R]
2. Advance to the next seat that owns at least one territory.
3. Set the pool (replacing any old value) to
   `max(3, floor(territoriesOwned / 3)) + bonuses of fully owned continents`.
4. Trade every available card set (section 8.2), adding its armies to the pool.
5. If the army limit is on and all of the player's territories hold 12, set the pool to 0. Those armies are lost. [X][R, expert variation]
6. Go to `REINFORCE` if the pool is above 0, otherwise `CHOOSE_ACTION`.

### 6.3 Reinforce

The player places **1, 5 or 10** armies per input on a territory they own. [H]

- 5 requires a pool of at least 5, and 10 a pool of at least 10. Otherwise the input places 1. [X]
- With the limit on, a territory at 12 is not a valid target, and a multi-army placement stops at 12. The rest stay in the pool. [X]
- After each placement, repeat the check in 6.2 step 5.

All reinforcements must be placed before attacking.

### 6.4 Choose action [X]

- **Attack from**: an own territory with at least 2 armies → `ATTACK_TARGET`.
- **Move from**: an own territory with at least 2 armies → `MOVE_TARGET`.
- **Pass** → end of turn.

A player may attack any number of times. A move ends the turn, so there is one move per turn and no attacking afterwards.

### 6.5 Move (fortify) [X][R]

1. The target must be owned, directly adjacent to the source and, with the limit on, below 12. An invalid target returns to `CHOOSE_ACTION`; the turn continues.
2. Choosing the target immediately moves that input's amount (section 6.6).
3. If the source still has more than 1 army and the target is not full, enter `MOVE_MORE`. Otherwise the turn ends.
4. In `MOVE_MORE`, selecting the target again moves more. Selecting anything else ends the turn.

### 6.6 Amounts when moving armies [X]

Applies to `MOVE_TARGET`, `MOVE_MORE` and `ADVANCE`. At least 1 army always stays behind.

| Input | Condition | Otherwise |
|---|---|---|
| 1 | Source has more than 1 | Not allowed |
| 5 | Source has more than 5 and, with the limit on, target has 7 or fewer | Moves 1 |
| 10 | Source has more than 10 and, with the limit on, target has 2 or fewer | Moves 1 |

## 7. Combat

### 7.1 Target selection

The target must be adjacent to the source and owned by another player. Anything else returns to `CHOOSE_ACTION`. [X]

### 7.2 One roll

Each attack selection resolves **exactly one roll**. To continue, the player selects source and target again. [X] The browser version adds a shortcut, section 14.

1. Attacker dice: `min(3, sourceArmies - 1)`. Defender dice: `min(2, targetArmies)`. [H][X][R]
2. Sort both sets from high to low.
3. In authentic mode, apply Q1 (section 10.2) to the defender's dice.
4. Compare the highest pair, then the second pair if both sides have one. The higher die wins; **ties go to the defender**. The loser of each pair loses 1 army.
5. If the target still has armies, show the result (`BATTLE_RESULT`), then return to `CHOOSE_ACTION`.

### 7.3 Capture [X]

When the target reaches 0 armies:

1. Set `capturedThisTurn`.
2. If the defender owned only this territory, set `eliminationPending` to them.
3. Move armies in automatically, using the source's count after losses: **3** if the source has more than 4, otherwise **all but 1**. This always meets the rulebook minimum of the number of dice rolled.
4. Transfer ownership.
5. If the attacker now owns all 42 territories, set `winner` and go to `GAME_OVER`.
6. If the source still has more than 1 army and, with the limit on, the target is below 12, enter `ADVANCE`. Selecting the captured territory moves more (section 6.6); selecting anything else stops.
7. When advancing is finished or was not possible, resolve any elimination (7.4). Otherwise return to `CHOOSE_ACTION`.

### 7.4 Elimination [X]

In authentic mode, skip this section if the capture did not enter `ADVANCE` (Q2, section 10.2).

1. Give all of the eliminated player's cards to the attacker.
2. Immediately trade every available set, adding the armies to the pool.
3. Apply 6.2 step 5, then go to `REINFORCE` if the pool is above 0, otherwise `CHOOSE_ACTION`. The same turn continues.

The game continues if a human is eliminated and computers remain. [X]

## 8. Cards

### 8.1 Deck

- 44 cards: 14 infantry, 14 cavalry, 14 artillery, 2 wild. [X][R]
- Shuffle uniformly at the start of the game. Draw in order.
- Before drawing, if 43 cards have been drawn, reshuffle all 44 and restart. Cards in hands are not removed first (quirk Q5). [X]

### 8.2 Trading

Trading is automatic; players never choose. Repeat until no set is found, checking in this order: [X]

1. **Three of a kind**: infantry, then cavalry, then artillery.
2. **One of each** of the three types.
3. **Wild**: at least 1 wild and at least 3 cards in total. Remove 1 wild, then 2 cards one at a time. For each, pick at random among the types still held, each type equally likely. This may use the second wild.

### 8.3 Set values [H][X]

Increment `setsTraded`; let `n` be the new value.

| n | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | n ≥ 6 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Standard | 4 | 6 | 8 | 10 | 12 | 15 | 20 | 25 | `5 × (n − 3)` |
| Lower Card Set Values | 4 | 6 | 8 | 10 | 12 | 14 | 16 | 18 | `2n + 2` |

## 9. Computer player [X]

The original has a single AI with no difficulty levels. Sections 9.1 and 9.2 describe it, and it is the **Normal** level here. Easy (9.3) and Hard (9.4) are additions for standard mode. Every level uses the same dice and armies and only what all players can see: owners, armies and how many cards each player holds. [D]

The original uses only visible information and makes one choice at a time, always with 1-army inputs. Add a short delay per action so people can follow. [D]

All selections take the highest score and break ties uniformly at random. `NONE` is −1000.

### 9.1 Helpers

```text
missing(p, c)  = size(c) - territories of c owned by p

attackValue(a, b):                    # a attacks b
  if owner(a) == owner(b) or not adjacent(a, b): return NONE
  if missing(owner(a), cont(b)) == 1: return 3    # completes a continent for the attacker
  if missing(owner(b), cont(b)) == 0: return 2    # breaks an enemy continent
  if cont(a) == cont(b):              return 1
  return 0

lead(a, b) = max(0, armies(a) - armies(b))

threat(t):
  e = first adjacent enemy territory, in ascending ID order     # quirk Q4
  if there is none: return NONE
  s = lead(e, t)
  if armies(t) == 1:                    s += 3
  if missing(owner(t), cont(t)) == 0:   s += 1
  for each player p other than owner(t):
    if missing(p, cont(t)) == 1:        s += 1
  return s
```

### 9.2 Decisions

**Claim.** Score each unclaimed territory:

1. Start at 2 if the AI owns another territory in that continent, otherwise 0.
2. Block opponents. If the AI owns at most 1 territory in the continent and some player is missing 2 or fewer there, *replace* the score with: Asia 10, North America 8, Europe 8, Africa 6, South America 4, Australia 4.
3. Add 1 if it is adjacent to any territory the AI owns.

**Deploy and reinforce.** Score each own territory `t` (skip those at 12 if the limit is on):

```text
s = max(0, max over all b of attackValue(t, b))
if s > 0: s += threat(t)
```

**Attack or stop.** For each own territory `a` with at least 2 armies, take the best `attackValue(a, b) + lead(a, b)` over enemy neighbours `b`. Pick the best `a`.

- If no attack exists, stop attacking.
- If the best score is below 4, stop attacking with 50% probability.
- Otherwise attack from `a`.

This runs again after every roll. The AI may attack while outnumbered.

**Attack target.** From `a`, pick `b` with the highest `attackValue(a, b) + lead(a, b)`.

**Move.** Once attacking stops, consider each own territory `a` that has at least 2 armies and **no** enemy neighbours:

- For each adjacent own territory `b` (below 12 if the limit is on), score `threat(b) + armies(a) - 1`.
- Pick the `a` with the best positive score. If there is none, pass.
- Then pick the adjacent own `b` with the highest `threat(b)`.

**Keep moving** (`ADVANCE`, `MOVE_MORE`). Before each further army, recompute both threats, then continue only if:

- Standard: `threat(to) > threat(from)`
- Authentic: `threat(from) > threat(to)` (Q3)

### 9.3 Easy [D]

Easy picks at random where the original scores:

- **Claim**: any free territory. **Deploy and reinforce**: any own territory with an enemy neighbour, 1 army at a time.
- **Attack**: before each roll it stops with 4% probability. Otherwise it attacks from a random territory with at least 2 armies to a random enemy neighbour that has no more armies than it does. It stops when there is none.
- **Advance**: everything if the source has no enemy neighbour left, otherwise until the two are about even.
- **Move**: all armies of a random territory without enemy neighbours, to a neighbour that has one if possible.

### 9.4 Hard [D]

Hard scores whole positions and picks the action with the best expected score. The score is its share of all three players' strength, where strength is:

- the player's armies, plus
- 4 turns of income: territories, plus continent bonuses weighed by how likely each continent is to survive the strongest neighbouring enemies, and a little for partly owned ones, plus
- cards held, each worth a third of the next set. A capture this turn counts as a card.

A small bonus for armies near the enemy brings stacks forward without ever outweighing a win.

- **Claim**: prefers continents that are easy to hold, territories next to its own, and denying an opponent a nearly complete continent.
- **Deploy and reinforce**: tries the whole pool on each border territory followed by the best attack from there, and picks the best.
- **Attack**: plans up to 9 captures by one stack, using exact odds of fighting each battle to the end, and counts an eliminated player's cards. It attacks only if the plan improves its score, and plans again after every roll.
- **Advance and move**: moves everything or nothing, whichever scores better.

### 9.5 Measured strength [D]

One player of the level against two Normal ones, taking each seat in turn. By chance each would win 33%.

| Level | Options | Games | Won |
|---|---|---:|---:|
| Easy | none | 1000 | 2% |
| Easy | Traditional map | 500 | 2% |
| Hard | none | 217 | 75% |
| Hard | 12-army limit | 159 | 81% |
| Hard | Traditional map | 109 | 83% |

All of these games finished within 400 turns. So did 44 games between three Hard players and 799 of 800 between three Easy ones.

## 10. Standard and authentic modes

### 10.1 Differences

These behaviours come from reading the disassembly and look unintentional. A single `mode` setting controls them; there are no separate flags. [D]

| ID | Original behaviour | Standard | Authentic |
|---|---|---|---|
| **Q1** Defender dice | The defender's lower die can be replaced by the attacker's highest die | Fixed | Original |
| **Q2** Lost cards | An eliminated player's cards are awarded only if the capture enters `ADVANCE` | Fixed | Original |
| **Q3** AI moves | The AI's test for moving more armies is backwards, so it moves a single army when fortifying from a safe territory | Fixed | Original |
| **Q4** AI threat | `threat` considers only the lowest-ID enemy neighbour, not the strongest | Original | Original |
| **Q5** Reshuffle | Includes cards still in hands; the 44th card is never drawn | Original | Original |

Q1 and Q2 apply to humans and computers alike. Q3 affects computers only.

### 10.2 Authentic behaviour in detail [X]

**Q1.** Applies only when the defender rolls 2 dice. Roll order matters, so keep the unsorted rolls `d1` and `d2`; `a1` is the attacker's highest die.

```text
if d2 > d1: defender = [d2, a1]     # should have been [d2, d1]
else:       defender = [d1, d2]
```

The attacker's second die can never beat `a1`, so the defender always wins the second pair when `d2 > d1`. If the attacker rolled 1 die, only the first pair is compared and Q1 changes nothing.

**Q2.** `ADVANCE` is skipped when the source had 4 or fewer armies at capture (section 7.3). In that case the eliminated player keeps their cards, which are out of play for the rest of the game. No sets are traded, `eliminationPending` is cleared and the turn returns to `CHOOSE_ACTION`. The normal end-of-turn card is still earned.

**Q3.** A safe territory has a threat of −1000, so when fortifying from one the authentic test always stops after the first army.

### 10.3 Presentation [D]

- Setup offers **Standard** (default) and **Authentic**, described as: "Plays like the 1992 original, including its bugs. Defenders are stronger, computer-only games may never finish, and computers play only at Normal."
- In authentic mode show only the loss messages from section 12, as the original did, not the dice. Dice shown under Q1 would appear to contradict the result.
- Do not reproduce 16-bit integer limits or 1992 timing.

### 10.4 Stalled games [D]

Applies in either mode once no human is left in the game, whether from the start or by elimination:

- After every 400 player turns, pause and offer **Keep watching** or **End Game**. Never end the game automatically.
- Stacks and reinforcements can reach thousands. The engine still places armies one at a time, but the UI should group the animation so that a turn takes a few seconds at most.

### 10.5 Measured effect

Effect of Q1, computed over all dice outcomes:

| Dice | Mode | Defender loses 2 | Each loses 1 | Attacker loses 2 |
|---|---|---:|---:|---:|
| 3 v 2 | Standard | 37.17% | 33.58% | 29.26% |
| 3 v 2 | Authentic | 22.06% | 36.90% | 41.05% |
| 2 v 2 | Standard | 22.76% | 32.41% | 44.83% |
| 2 v 2 | Authentic | 13.50% | 33.56% | 52.93% |

Three-computer games were simulated from this spec, 60 per combination of the two options (480 in total), with a 400-turn cutoff. A turn here is one player's turn.

| Mode | Army limit | Finished | Median turns (finished games) |
|---|---|---:|---:|
| Standard | Off | 120 of 120 | 62–64 |
| Standard | On | 120 of 120 | 59–62 |
| Authentic | Off | 20 of 120 | 55–68 |
| Authentic | On | 117 of 120 | 88–101 |

In authentic mode with no army limit, most games stalled while stacks grew into the thousands; section 10.4 handles this. Turning on the army limit avoids nearly all stalls.

## 11. Input mapping

| Action | Original mouse | Original key | Browser alternative [D] |
|---|---|---|---|
| Place or move 1; attack from | Left | ← | Click or tap |
| Place or move 5; move from | Right | → | Shift+click, or an on-screen button |
| Place or move 10; pass | Middle | ↑ | Ctrl/Cmd+click, or an on-screen button |

- The arrow keys act on the territory under the pointer. [H][X]
- Suppress the browser context menu over the board.
- On-screen 1 / 5 / 10 and Attack / Move / Pass controls are needed for touch.
- Ignore human input during a computer's turn. [X]

## 12. Prompts [X]

Original text, for the status area (`%s` is a name, `%i` a number):

- `It is %s's turn.`
- `Please claim a territory.`
- `You have %i armies left to place.` / `Please place an army.`
- `Please choose a territory to attack from (Left)` / `or move from (Right) or pass (Middle).`
- `Attack from %s.` / `Please choose a territory to attack.`
- `Move from %s.` / `Please choose a territory to move to.`
- `Defender loses 1 army.` / `Defender loses 2 armies.` / `Attacker loses 1 army.` / `Attacker loses 2 armies.` / `Both sides lose 1 army.`
- `%s was conquered.` / `Click %s to move armies.` / `Click elsewhere to continue.`
- `%s Has Conquered The World!` / `Play Again?`. The question is now the toolbar button **Play Again**. [D]

## 13. Acceptance tests

1. Adjacency is symmetric, has 82 links, and has no Yamal-Nemets – China link.
2. After setup, each player has 14 territories, 35 armies placed and an empty pool, and the starting player is up.
3. 8 territories and no continent gives 3 armies; 14 gives 4; exactly the 12 Asian territories gives 4 + 7 = 11.
4. Set values follow 4, 6, 8, 10, 12, 15, 20, 25, or 4, 6, 8, 10, 12, 14, 16, 18 with the lower-values option.
5. A hand of 3 infantry and 1 wild trades the infantry and keeps the wild.
6. Capturing three territories in one turn earns one card, drawn at the end of the turn.
7. Capturing with 5 armies left in the source moves 3 and enters `ADVANCE`. With 4 left it moves 3 and skips `ADVANCE`.
8. Eliminating a player with 4 armies left in the source transfers their cards in standard mode. In authentic mode it does not, and the turn returns to `CHOOSE_ACTION`.
9. With the limit on, a player whose territories all hold 12 goes straight to `CHOOSE_ACTION`.
10. Moving armies ends the turn; choosing an invalid move target does not.
11. Enumerating every 3 v 2 and 2 v 2 roll gives exactly the table in section 10.5 for each mode.
12. In both modes, a game between three computers with a fixed seed never breaks an invariant from section 4 and gives the same result when repeated. Cap the test at 400 turns, since authentic games may not finish.
13. Authentic Q1: attacker 6, 5 against defender rolls 2 then 3 costs each side 1 army. Rolls of 3 then 2 cost the defender 2. In standard mode both orders cost the defender 2.
14. Authentic Q2: eliminating a player with 5 armies left in the source enters `ADVANCE` and does transfer their cards.
15. Q3: a computer fortifying from a safe stack of 10 next to a border territory with 1 army, facing an enemy with 5, moves 1 army in authentic mode and 9 in standard mode.
16. With no humans left, the game pauses at 400 turns and continues if **Keep watching** is chosen.
17. **Roll until resolved** gives the same state as repeating the attack by hand with the same random numbers, in both modes. It is refused with 1 army left in the source and outside `BATTLE_RESULT`.
18. The text below the players names the current human's cards and the next set's value, and on a computer's turn only the value.
19. The Traditional map matches section 3.3, is symmetric and has 83 links. Attacks follow the chosen map, computers finish games on it, and a saved game without a map uses the WinRisk one.
20. In every theme, each drawing's names and shapes cover all 42 territories, and only territories that touch a changed border or name are drawn differently.
21. **Undo** restores exactly the state before each reinforcement click, including after the last army and with armies lost to the limit. It is refused once the player attacks, moves or passes, during setup, and for computers.
22. Easy, Normal and Hard finish computer-only games. One Hard player beats two Normal ones more often than chance, and one Easy player less often. Authentic mode plays the same whatever the level. Hard does not depend on which card types opponents hold.
23. In standard mode the dice shown are paired highest first, ties go to the defender, and the dice marked as lost match each side's losses for every possible roll. Authentic mode shows none.
24. The continent bonuses in the instructions match section 3.1.
25. The log accounts for every army placed and lost in whole computer games, numbers the turns, adds up placement clicks, drops undone ones, and never exceeds its limit.
26. Pinching zooms the map around the fingers, between the whole map and 4 times, and dragging never moves it out of its frame.
27. The themes are organised as section 14.1 says: imports go one way and never between themes, every folder is in the list under its own ID, only the list and `styles.css` name themes, at least two themes use each shared file, every style rule of a theme applies to that theme only, animation names are unique, each theme sets all basic values, and old saved IDs lead to their theme.

## 14. Themes and interface [D]

- Eight themes, switchable at any time without affecting the game: **Classic 1992**, copied pixel for pixel from the bitmap in the EXE, with a darker green and a lighter blue for the players, **Modern (Light)**, a smooth redrawing of the same geography with sea routes for links across water, **Modern (Dark)**, the same redrawing in dark colours, **Luna 2001**, the same redrawing in the style of Windows XP, **16-Bit 1994**, the same geography in pixel art, **Monochrome 1983**, the dark redrawing on a green phosphor screen, **CGA 1981**, the pixel art geography in four colours (all four below), and **Parchment**, the same redrawing again as an old map in brown ink with continent colours, territory names, a slight shadow under the land, worn paper grain over land and sea, and darker, torn edges. In its empty seas are, in ink, a compass rose whose course lines cross the oceans, two pirate ships, a sea serpent and a whale, only for show (`src/ui/themes/parchment/map/voyage.ts`). On narrow screens, where the map fills the width, only the top and bottom are torn. On the two Modern themes, and except for the colours on Monochrome 1983 too, the sea gets lighter toward the coasts, coastlines are heavier than borders, the land has a soft shadow in Light, borders between continents look like coastlines (in Light without the shadow between Europe and Asia), each continent's name and bonus are in the sea next to it, a faint grid covers the sea, unclaimed territories have no army counter, and the current player's row has a light tint and a stripe in the player's colour. During an attack there, all but the attacker and its possible targets, or the one it attacks, is dimmed, and an arrow points from one to the other, over the edge of the map where that is shorter. So that the map does not flicker, it stays dimmed between a computer's attacks, and computers on Fast only get the arrow. When a player wins on a Modern theme, computers included, the world fades and three waves, each weaker than the one before, spread from the last conquest and around the world. As they reach a territory, it lights up and takes on the winner's full colour, and its army counter grows for a moment. That takes about 4 seconds, ends at once on a click, and is left out on devices that ask for reduced motion (`src/ui/themes/shared/victory/ripple.ts`). On Parchment the land shows the continent, so the owner shows on the army counter. In an attack there, the same land as on the Modern themes is bleached instead of dimmed, with its name and army count paler, and the arrow is drawn with a pen in red ink: a little bent, shaky and uneven. All of Parchment's animations run at 24 frames per second, as in the cinema. When a player wins on Parchment, computers included, a quill draws a dashed line through the winner's last conquests, at most 15 and in the order of the log, over the edge of the map where that is shorter, and marks the final one with a red X. Both look like ink on paper: uneven, a little shaky, and paler until the quill is dipped again. Then a wax seal in a dull shade of the winner's colour, with a crown and laurels pressed into it, comes down in the bottom right corner (`src/ui/themes/parchment/victory/seal.ts`). The line fades after a few seconds, or at once on a click, but the seal stays until the next game. Devices that ask for reduced motion show only the seal (`src/ui/themes/parchment/victory/route.ts`).
- When a player wins on **Classic 1992**, computers included, a small flag with quarters in white and the winner's colour is planted next to the army count of the last conquest, where it covers the fewest other counts. It waves in four pictures, five a second, for 5 seconds or until a press on the board, New Game or setup, and then stays there until the next game. Devices that ask for reduced motion show it still. The original had nothing like it (`src/ui/themes/classic/victory/flag.ts`).
- **Luna 2001** draws the Modern map with glossy land over a deep blue sea with soft, glowing ribbons. The toolbar is a title bar across the page, with New Game as the green Start button, and the footer or the bar at the bottom of narrow screens is the taskbar, with the theme and the speed, or the buttons with drawings, in its tray. On narrow screens Start is at the left end of the taskbar. The prompts and the dialogs are windows with title bars, and the players and the log are task panes with headings. While paused, the map also turns grey. In an attack, as on the two Modern themes, all but the territories in it is dimmed, here toward the blue of the sea, and an arrow points from the attacker to the defender, white with a dark blue edge. The empty seas have desktop icons, only for show: My Empire, My Conquests, My Allies, War Plans and a recycle bin (`src/ui/themes/luna/map/desktop-icons.ts`). When a player wins, computers included, the territories leap off the map one by one, in a random order, and bounce across it, leaving trails that fade away after the last one (`src/ui/themes/luna/victory/cascade.ts`). A click on the map, New Game, setup or a change of theme ends it at once. Choosing Luna after a win does not start it, and devices that ask for reduced motion do not show it. Everything is drawn for this project: it uses no Microsoft artwork, and its fonts only if they are installed. Its styles are in `src/ui/themes/luna`.
- **Monochrome 1983** has only shades of green on black, with scan lines, a slight glow and a fixed-width font. The players differ in pattern on the map, solid, striped and dotted, and the same patterns are beside their names. Elsewhere they differ in brightness. The coasts glow instead of having shallows, the current player is in reverse video, and messages type themselves out, followed by a blinking cursor. In an attack the rest of the map is a wireframe without owners instead of dimmed, and instead of an arrow, dashes move in steps from the attacker, outlined solid, to the defender, outlined dashed, whose army count has square brackets around it. When a player wins, computers included, the map becomes a wireframe and a targeting cursor goes along the winner's last conquests, at most 15 and from where they began, leaving a dashed line. It stops on each, pulses and fills it in, and after the last one the whole map blinks and comes back (`src/ui/themes/monochrome/victory/targeting.ts`). As on old monitors, whose phosphor kept glowing, what disappears from the map leaves a ghost that fades in 1 to 1.5 seconds: a territory's old pattern when it is conquered or goes dark for an attack, outlines, dashes and brackets, the old army count, the light under the pointer, and the cursor on its way (`src/ui/themes/monochrome/map/ghosts.ts`). The map also goes dark slowly when the game is paused. A press on the board ends it, and devices that ask for reduced motion do not show it. Devices that ask for reduced motion show no typing, no blinking, no ghosts and still dashes (`src/ui/themes/monochrome`).
- **CGA 1981** is made from Monochrome 1983, on the pixel map of 16-Bit 1994 and without the glow and the scan lines. It uses only the four colours that IBM's first colour graphics card could show at once: black, cyan, magenta and white, the last three for the players. All territories have black outlines. The sea is black, with a magenta line one pixel wide around the outlines of the coasts, and unclaimed land is a checkerboard of magenta and cyan. The territory pointed at gets black diagonals on its owner's colour, which for unclaimed land looks like that of the player whose turn it is. While the game is paused, every other line of the map is black. Army counts have an edge in their owner's colour, as they cover some islands. Attacks are like those of Monochrome 1983, but instead of a wireframe, the rest of the map is a checkerboard of black and the owners' colours (`src/ui/themes/cga/map/map.css`). When a player wins, computers included, the land becomes a checkerboard again, and the winner's colour is poured over it pixel by pixel, from the last conquest to its neighbours and on, like the PAINT command of BASIC. Then the whole map goes through six other palettes that the card could show, some with a blue sea, 0.6 seconds each. At last the screen is cleared and the map loads again, first all even lines and then all odd ones, the order of the card's memory. That takes about 11 seconds, ends at once on a press on the board, New Game, setup or a change of theme, and is left out on devices that ask for reduced motion (`src/ui/themes/cga/victory/palettes.ts`).
- **16-Bit 1994** looks like a console role-playing game of its time. The map has pixels twice as large as the original's: land in the owners' colours with a light upper left edge, a dark lower right one and a checkerboard texture, a dark outline and surf around it, and a sea with small waves. In the North Atlantic lies an island like a horned monster's head, in a ring of rocks and with a sunken ship, a nod to the overworld maps of such games. It is only for show and cannot be clicked (`src/ui/themes/sixteen-bit/map/lair.ts`). Army counts are pixel numbers without a box. The territory attacked from has a white outline, and possible targets a yellow one. In an attack all other land gets darker in three steps, on the same occasions as on the Modern themes, and an arrow of the map's own pixels, yellow with a dark outline, points from the attacker to the defender. Light runs along it in steps. While the game is paused, the map is in big pixels. The waves move, foam rolls in and out along the coasts, the targets blink in turn, the prompts type themselves out in about a second without holding up the game, and the map breaks up and comes back in steps on pausing and resuming, darkening and lightening with each step. When a player wins, computers included, the map darkens in steps and about 13 seconds of fireworks go off over it, each from another territory and half of them in the winner's colour, with several at once at the end, drawn at ten pictures a second (`src/ui/themes/sixteen-bit/victory/fireworks.ts`). A click on the map, New Game, setup or a change of theme ends them at once. None of this moves on devices that ask for reduced motion (`src/ui/themes/sixteen-bit/map/mosaic.ts`). The panels are dark blue menus with double white frames, and an arrow points at the chosen button and the current player, except on buttons at the bottom of narrow screens. Headings, buttons and names use a pixel font, `src/ui/themes/shared/page/pixel.ttf`, which `tools/build_font.py` builds from drawings made for this project. It has the letters of a US keyboard; others appear in an ordinary font, as do the log, the prompts and Help, to keep them readable. Its styles are in `src/ui/themes/sixteen-bit`.
- `tools/build_maps.py` generates the Classic 1992, Modern and 16-Bit maps from the EXE into `src/ui/themes/classic/map/shapes.ts`, and `smooth-shapes.ts` and `large-pixel-shapes.ts` in `src/ui/themes/shared/map`. Parchment uses the Modern map's shapes and routes. `src/ui/themes/parchment/map/names.ts` only adds the names' places, and moves a few army counters to make room for them.
- Every theme draws both maps (section 3.3). On the Traditional map China reaches up to Ural and Siberia, between Ural and Mongolia. For this the western tip of Mongolia becomes China; the Classic 1992 theme is then no longer pixel for pixel there. The pictures in setup always show the WinRisk map.
- Yamal-Nemets and China touch at a point but are not linked on the WinRisk map. Valid targets are outlined when choosing one.
- **Zoom**: on touch screens, pinching the map zooms in up to 4 times, inside its frame and without zooming the page. While zoomed in, one finger drags the map; otherwise it scrolls the page. Fingers that zoom, or move the map more than 8 pixels, never count as a click or a long press when lifted. A button in the top right corner of the map, there only while zoomed in, shows the whole map again, as do a new game and a change of map. Changing the theme keeps the zoom. The view does not follow the computers' attacks.
- **Roll until resolved** appears beside Continue after a human's roll that leaves the source at least 2 armies. It repeats the same attack at once until the territory is captured or the source has 1 army, then reports both sides' losses. Each roll follows section 7 and the chosen mode, exactly as if selected by hand. There is no way to stop partway, and computers do not use it.
- **Layout.** In windows at least 1000 pixels wide, or 800 if they are at most 600 high, such as phones on their side, a sidebar stands to the right of the board, with three boxes: the prompts and buttons, the players, and the log. A game that was ended has only the last two. In narrower windows the board spans the full width, unless the window is too low for that, and the same boxes are under it in the same order, except the game's buttons, which stay in a bar at the bottom of the screen. The bar also has the computer speed, Help and **Settings**, a cog, at its right end, and New Game at its left when no game is on. There is no footer there, and the toolbar has only the title and the rules. From 768 pixels wide, if more than 600 high, the players and the log are side by side there, below the prompts. The name, continent, owner and armies of the territory under the pointer, or with the keyboard focus, show in the bottom left corner of the board, where clicks go through to the map. Otherwise nothing shows there.
- **Theme**, a dropdown at the right of the footer, switches the theme at once and leaves an open panel open. The version and the attribution are to its left, or above it where there is no room. On narrow screens the theme is in Settings, and the version and the attribution are at the end of Help, under **About**.
- **Computer speed** is a button in the footer to the right of Theme, or in the bar at the bottom of narrow screens, with one, two or three play arrows for Slow, Normal and Fast. The unused arrows stay faint. Each click moves to the next speed, and after Fast back to Slow, without pausing the game or closing a panel. It applies from the computer's next step and is remembered. A tooltip on hover or keyboard focus names the speed.
- **Setup and Help** open inside the sidebar, in place of everything else there, only as tall as they need to be, with their text scrolling above their buttons. Setup leaves out its theme pictures and Help button there, as the footer and the toolbar have them. Changing the map in setup redraws the board at once. A finished game played on the other map is left off it until its own map is chosen again. Only one is open at a time: opening Help closes setup, keeping its choices and a finished game on the board, and New Game closes Help. The board stays visible. During a game Help does not pause it: the computers play on, and in the sidebar the map and the keys still work and Help stays open until it is closed. **Pause**, a toolbar button with a pause icon and a tooltip, opens **Game Paused** there too, instead of the others. It offers **Resume**, the highlighted choice with the keyboard focus, and **End Game**, and says that an ended game is not saved. The game waits, and the pause button again, Help, Escape or a click on the board resumes it. So does **Still watching?**, where those mean Keep watching. It closes Help when it appears. While one of these two is open, the computers wait, and the map is dimmed under **Game Paused** and **Click to resume**. A click anywhere on it, with any button, closes the panel and does nothing else. The keyboard focus then returns to where it was, including to a territory. On narrow screens all of these are separate windows over the page, and Game Paused is **Settings**, with the theme above the same choices. It also opens without a game, with only the theme and **Close**. These two pause the game there too, without the text on the map, and the page is not dimmed behind Help. Setup's explanations are always visible there. In the sidebar they are tooltips on the choices with a dotted underline, on hover, keyboard focus or a tap.
- **The log** lists what happened, one line each, under a heading per turn, such as `Turn 12: Player1`: card sets traded, armies placed (one line per batch, which Undo corrects), attacks, conquests, eliminations and armies moved. Every player's turn counts, from 1 after setup, which is left out. If the log began in the middle of a game, it counts from there. An attack names both territories once, and each roll follows on its own line. Continuing the same attack does not repeat the names. Space separates the actions of a turn, but not an attack and its rolls, and there is more between turns. The log stays at its newest line, unless it is scrolled up. The heading of the turn in view stays at its top. The log looks like a text box, with a background that differs from the panels in every theme.
- **Dice** end the line of their roll. The dice that were compared stand side by side, the attacker's first, in the players' colours, highest pair first. The loser of each pair is faded and an unused die is only outlined. After **Roll until resolved** the line gives both sides' total losses instead, and in authentic mode there are never dice (section 10.3). Screen readers get the roll in words.
- In the sidebar the log fills the height that is left below the players, at least 110 pixels. It is hidden while it is empty, as when territories are claimed. Beside the players it is at least as tall as they are. On narrower screens it shows about eight lines below them.
- The log is kept as facts, not text, outside the game state, and saved with the game. It cannot be derived from the state, which only holds the present. It keeps the latest 300 entries, dropping whole turns. A game saved without a log starts an empty one.
- **Undo** (button, Ctrl+Z or ⌘Z) takes back a human's reinforcement clicks, latest first and one whole click at a time, back to the start of the current batch of armies. It still works after the last army is placed. Attacking, moving or passing makes the placements final, even if the target choice is then cancelled. An elimination that brings new armies starts a new batch. Armies lost to the 12-army limit come back. Setup placements, dice, moves and card trades cannot be undone, and computers do not use it. Each click stores the territory's armies and the pool before it, saved with the game.
- **Player icons**, in each player's colour, show who plays: a person for a human, and one, two or three chevrons, like stripes of rank, for an Easy, Normal or Hard computer. They stand beside the names in the players list and in setup, where they follow the choice at once, which teaches their meaning. They are outlined in the text colour, which changes on the highlighted row, so each theme's player colours contrast at least 3:1 with both.
- Without a saved game, the page opens on an empty board. In the sidebar layout setup is then open beside it, whenever there is neither a game in progress nor a finished one to show, except while Help is open. It has no Cancel button then, and Escape and New Game do not close it. In narrow windows it stays closed until **New Game**, highlighted in the bar at the bottom, opens it. In the sidebar layout New Game looks pressed while setup is open, and with a finished game on the board another click closes setup like Cancel.
- **Cancel** or Escape in setup closes it without starting a game. A finished game stays on the board, on its own map, with its result. Without one, in narrow windows, an empty board of the chosen map is left, to look around. Pointing at a territory shows its name and continent. The setup choices are kept, and **New Game**, in the toolbar in the place of the pause button or in the bar at the bottom, opens setup again.
- A victory opens no window. The status panel shows the winner, the log ends with the last conquest and its dice, and New Game, still highlighted, is called **Play Again** until the next game starts.
- **Help**, a button in the toolbar or the bar at the bottom with a question mark and a tooltip, and a button with its name in setup on narrow screens, opens a short summary of the rules and controls. That button looks pressed while it is open, as New Game does for setup: sunken in the Classic 1992 theme, tinted with the accent colour in the others. Close, Escape, or Help again closes it. On narrow screens so does a press outside it.
- **Cards** always show: a face-down card per card held in each player's row and, directly below the players, the current human's own hand by type and the value of the next set traded. Other players' card types are never shown, and no hand is shown on a computer's turn. Cards of eliminated players are left out (Q2). It changes only the display.
- The game and its random state are saved in the browser after every action and resume on reload. A damaged save is ignored, and the page opens as if there were none.

### 14.1 How the themes are organised

- Each theme has a folder in `src/ui/themes`, named after its ID, such as `sixteen-bit`. `index.ts` describes the theme. `page/` holds the look of the page, `map/` the look of the map and `victory/` what happens when a player wins. A theme leaves out what it does not need.
- `src/ui/themes/shared` has the same three folders, for what two or more themes use. It never names a theme. Shared styles apply to themes that opt in with a class, in `pageClasses` or in the map's `classes`.
- `src/ui/themes/theme.ts` says what a theme must provide. `src/ui/themes/index.ts` lists the themes in menu order, and the first is the default. The menu, setup's pictures and the saved choice all follow this list.
- Imports go one way. `src/engine` imports nothing from outside it. `src/ui/map`, with the map's dimensions, its types and `el()`, uses only the engine. Themes use both, but nothing else in `src/ui`, and no theme imports from another. `board.ts`, `zoom.ts` and the rest of `src/ui` take only types from `theme.ts`. `main.ts` also imports the list.
- The application draws what is the same for all themes, and never checks which one is active. It reports events, which a theme can react to: `themeEnter`, `themeLeave`, `pause`, `resume` and `promptChange` for the page, and `mapUpdate` and `hoverEnd` for the map. They are named after what happens, not after what a theme shows for it.
- The maps' geography belongs to the engine, and their drawings to the themes. Three sets of shapes serve all eight themes.
- `index.html` loads only `src/ui/styles.css`. It imports the general styles, then the shared ones, then each theme's `theme.css`. Every rule of a theme needs its ID, as `data-theme` on the page or as a class on the map, so no theme depends on another's styles. Animation names start with the theme's ID, or with `shared`, because CSS has only one set of them for the whole page.
- Importing a theme does not touch the page, so tests can load the list without a browser. Canvases and patterns are made when first used.
- The browser remembers the theme's ID. Up to version 1.8.1, five themes had other IDs, and these still work.

To add a theme:

1. Copy the folder of the most similar theme and rename it. Change the ID and the name in `index.ts`, the ID in the map's `classes`, and the ID in the styles and animation names.
2. Add it to `src/ui/themes/index.ts` and, in the same place in the order, to `src/ui/styles.css`.
3. Move files that both themes now use to `src/ui/themes/shared`.
4. Run `npm test`, which checks these rules.

## 15. Suggested additions, not in the original

Leave these out of the first version unless wanted: saved games.

## 16. Versions [D]

The version is `major.minor.patch`, kept only in `package.json` and shown in the page footer. It is this recreation's own version, unrelated to WinRisk 2.11.

- **Major**: saved games from the previous version no longer load, or the standard or authentic rules change on purpose.
- **Minor**: something new for players, such as a theme or an option.
- **Patch**: fixes and small adjustments.

To release, commit the work, then run `npm version major`, `minor` or `patch`. It runs the tests and type check, raises the number, commits it and tags it (`v1.1.0`). Then `git push --follow-tags` publishes the site. Pushing without a new version also publishes, under the old number.
