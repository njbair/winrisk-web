// The form that starts a new game.
import { defaultConfig, worldOf, type GameConfig, type Level, type Seat, type WorldMap } from "../engine/index.ts";
import { thumbnail } from "./board.ts";
import { playerIcon } from "./icons.ts";
import { $, sidebar } from "./page.ts";
import { CONFIG_KEY, load, save } from "./storage.ts";
import type { Theme } from "./themes/theme.ts";

export const form = $<HTMLFormElement>("#setup form");

/** Adds a choice for each theme, still without its picture. */
export function addThemeCards(themes: readonly Theme[]): void {
  $(".theme-cards").append(...themes.map(({ id, name }) => {
    const card = document.createElement("label"), choice = document.createElement("input"), picture = document.createElement("span");
    Object.assign(choice, { type: "radio", name: "theme", value: id });
    picture.className = "thumb";
    card.append(choice, picture, name);
    return card;
  }));
}

/** Adds the pictures of the themes when setup first shows them. The sidebar never does. */
export function drawThemePictures(themes: readonly Theme[]): void {
  document.querySelectorAll(".theme-cards .thumb:empty").forEach((picture, i) => picture.append(thumbnail(themes[i]!.map)));
}

/** The map chosen in the form, which the board shows while setup is open. */
export const chosenWorld = (): WorldMap => (form.elements.namedItem("world") as RadioNodeList).value as WorldMap;

/** Fills in the choices of last time. */
export function fillSetup(): void {
  const config = load<GameConfig>(CONFIG_KEY) ?? defaultConfig();
  $("#seats").replaceChildren(...config.players.map((seat, p) => {
    const row = document.createElement("div");
    row.className = "seat";
    row.dataset.owner = String(p);
    const name = document.createElement("input");
    Object.assign(name, { name: `name${p}`, value: seat.name, maxLength: 10, required: true, autofocus: p === 0, ariaLabel: `Player ${p + 1} name` });
    const kind = document.createElement("select");
    Object.assign(kind, { name: `kind${p}`, ariaLabel: `Player ${p + 1} is played by` });
    kind.append(new Option("Human", "human"), new Option("Easy", "easy"), new Option("Normal", "normal"),
      new Option("Hard", "hard"));
    kind.value = seat.kind === "human" ? "human" : seat.level ?? "normal";
    row.append(playerIcon(kind.value as "human" | Level), name, kind);
    return row;
  }));
  const field = (name: string) => form.elements.namedItem(name);
  (field("lower") as HTMLInputElement).checked = config.lowerCardSetValues;
  (field("limit") as HTMLInputElement).checked = config.limitArmiesPerTerritory;
  (field("mode") as RadioNodeList).value = config.mode;
  (field("world") as RadioNodeList).value = worldOf(config);
  (field("theme") as RadioNodeList).value = document.documentElement.dataset.theme!;
  offerLevels();
}

/** Authentic mode has only the original computer player. Choices it rules out come back with Standard. */
function offerLevels(): void {
  const authentic = (form.elements.namedItem("mode") as RadioNodeList).value === "authentic";
  for (const kind of document.querySelectorAll<HTMLSelectElement>("#seats select")) {
    for (const option of kind.options) option.disabled = authentic && (option.value === "easy" || option.value === "hard");
    if (authentic && kind.selectedOptions[0].disabled) {
      kind.dataset.standard = kind.value;
      kind.value = "normal";
    } else if (!authentic && kind.dataset.standard) {
      if (kind.value === "normal") kind.value = kind.dataset.standard;
      delete kind.dataset.standard;
    }
  }
  showSeatIcons();
}

/** The icons follow the choices, which also teaches what they mean during the game. */
function showSeatIcons(): void {
  for (const row of document.querySelectorAll("#seats .seat")) {
    row.querySelector(".player")!.replaceWith(playerIcon(row.querySelector("select")!.value as "human" | Level));
  }
}

form.addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  if (input.name === "mode") offerLevels();
  if (input.name.startsWith("kind")) showSeatIcons();
});

/** In the sidebar: puts the tooltip that shows under its choice, or above it at the bottom of the window. */
function placeTooltip(): void {
  if (!sidebar.matches) return;
  for (const tip of form.querySelectorAll<HTMLElement>(".explains")) {
    if (!tip.offsetHeight) continue;
    const choice = tip.previousElementSibling!.getBoundingClientRect();
    const fits = choice.bottom + tip.offsetHeight <= innerHeight;
    tip.style.left = `${choice.left}px`;
    tip.style.top = `${fits ? choice.bottom : choice.top - tip.offsetHeight}px`;
  }
}

form.addEventListener("mouseover", placeTooltip);
form.addEventListener("focusin", placeTooltip);
document.addEventListener("scroll", placeTooltip, true);

/** Reads the form and remembers it for next time. */
export function readSetup(): GameConfig {
  const data = new FormData(form);
  const seat = (p: number): Seat => {
    const name = String(data.get(`name${p}`)).trim() || `Player${p + 1}`;
    const kind = data.get(`kind${p}`) as "human" | Level;
    return kind === "human" ? { name, kind } : { name, kind: "computer", level: kind };
  };
  const config: GameConfig = {
    players: [seat(0), seat(1), seat(2)],
    lowerCardSetValues: data.has("lower"),
    limitArmiesPerTerritory: data.has("limit"),
    mode: data.get("mode") as GameConfig["mode"],
    map: data.get("world") as WorldMap,
  };
  save(CONFIG_KEY, config);
  return config;
}
