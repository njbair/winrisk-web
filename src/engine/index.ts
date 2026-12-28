export * from "./types.ts";
export { SeededRng, type Rng } from "./rng.ts";
export { CONTINENTS, TERRITORIES, areAdjacent } from "./map.ts";
export { applyAction, defaultConfig, newGame, PAUSE_AFTER_TURNS, STARTING_ARMIES } from "./engine.ts";
export { chooseComputerAction } from "./ai.ts";
export { ARMY_LIMIT, humansRemain, isComputerTurn, isFull, missing, reinforcements, territoriesOwned } from "./queries.ts";
