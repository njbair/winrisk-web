export * from "./types.ts";
export { SeededRng, type Rng } from "./rng.ts";
export { CONTINENTS, TERRITORIES, WORLD_MAPS, areAdjacent, territoriesOf, worldOf } from "./map.ts";
export { applyAction, defaultConfig, newGame, PAUSE_AFTER_TURNS, STARTING_ARMIES } from "./engine.ts";
export { setValue } from "./cards.ts";
export { chooseComputerAction } from "./ai.ts";
export { ARMY_LIMIT, canAttackAgain, canUndo, humansRemain, isComputerTurn, isFull, missing, reinforcements, territoriesOwned } from "./queries.ts";
