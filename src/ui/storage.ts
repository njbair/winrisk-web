// What the browser remembers: the game, and the player's choices.

export const SAVE_KEY = "winrisk-game-1";
/** Holds the theme's ID. */
export const THEME_KEY = "winrisk-map";
export const CONFIG_KEY = "winrisk-config-1";
export const SPEED_KEY = "winrisk-speed";

export function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Playing without saving is fine, for example in a private window.
  }
}
