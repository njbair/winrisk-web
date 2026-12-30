/** Whether the player's device asks for less movement. */
export const calm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Whether anything may move now. */
export const canMove = (): boolean => !calm() && !document.hidden;
