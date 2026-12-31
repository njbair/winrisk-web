// The panels of the sidebar, or windows if there is none: Help, setup, the pause menu, which is also the settings, and the
// question whether to keep watching. They decide what is open, and tell the game when it has to wait.
import { $, sidebar } from "./page.ts";
import { fillSetup, readSetup } from "./setup.ts";

/** What the dialogs need of the game. */
export interface App {
  /** Whether there is a game, and whether it is still on. */
  game(): "none" | "on" | "over";
  /** Stops the computers until `resume`. */
  hold(): void;
  resume(): void;
  endGame(): void;
  /** Draws the board and the rest of the page again, because setup opened or closed. */
  redraw(): void;
  drawThemePictures(): void;
  stopVictory(): void;
  /** The map begins or stops to show that the game waits. */
  pauseChanged(paused: boolean): void;
}

let app: App;

/** To be called once, before anything opens. */
export function connectDialogs(to: App): void {
  app = to;
  placeButtons();
}

const help = $<HTMLDialogElement>("#help");
export const setup = $<HTMLDialogElement>("#setup");
const pauseMenu = $<HTMLDialogElement>("#pause-menu");
const message = $<HTMLDialogElement>("#message");

/** Whether the open dialog holds up a game. */
export const holding = (): boolean => pauseMenu.open || message.open;

/** Keys work beside Help in the sidebar, but not under a window or while a question is open. */
export const playable = (): boolean => !setup.open && !holding() && !help.matches(":modal");

// --- Opening and closing ---

/** What had the keyboard focus before a dialog opened. */
let returnTo: Element | null = null;

/** Browsers do this too, but not to a map that is still switched off, or that was redrawn in another theme. */
function returnFocus(): void {
  if (document.querySelector("dialog[open]")) return;
  const focused = document.activeElement;
  const lost = !focused || focused === document.body || !!focused.closest("dialog, #paused");
  const territory = returnTo?.getAttribute("data-territory");
  const target = territory ? $(`#map [data-territory="${territory}"]`) : returnTo as HTMLElement | null;
  if (lost) target?.focus({ preventScroll: true });
  returnTo = null;
}

/** All dialogs open inside the sidebar, or as a window over the page if there is none. */
function show(dialog: HTMLDialogElement): void {
  // The game goes on during Help. The computers wait until the others close.
  const waits = dialog !== help;
  if (waits) app.hold();
  const focused = document.activeElement;
  if (focused && focused !== document.body && !focused.closest("dialog, #paused")) returnTo = focused;
  // In the sidebar Help stays open while the player uses the map.
  if (!waits) dialog.setAttribute("closedby", sidebar.matches ? "none" : "any");
  if (dialog === setup && !sidebar.matches) app.drawThemePictures();
  if (sidebar.matches) dialog.show();
  else dialog.showModal();
  showOpen();
}

/** The toolbar's buttons look pressed while what they opened is open, and the map beside it shows that the game waits. */
function showOpen(): void {
  $("#menu .help-button").ariaExpanded = help.open ? "true" : null;
  $("#game-button").ariaExpanded = setup.open || pauseMenu.open ? "true" : null;
  if (setup.open) app.stopVictory();
  const paused = sidebar.matches && app.game() === "on" && holding();
  if ($("#paused").hidden === paused) app.pauseChanged(paused);
  $("#paused").hidden = !paused;
  $("#map").inert = paused;
  returnFocus();
}

/** Closes the open panel, and plays on if it held up the game. */
export function dismiss(): void {
  if (help.open) help.close();
  else if (pauseMenu.open) closePauseMenu();
  else if (message.open) keepWatching();
}

// The other mouse buttons play too, so they also resume.
$("#paused").addEventListener("mousedown", (e) => e.button === 1 && e.preventDefault());
for (const type of ["click", "contextmenu", "auxclick"]) {
  $("#paused").addEventListener(type, (e) => {
    e.preventDefault();
    dismiss();
  });
}

// Watches the attribute because browsers can send the close event much later.
new MutationObserver(() => {
  showOpen();
  fillSidebar();
}).observe($("#panel"), { subtree: true, attributeFilter: ["open"] });

/** Without a sidebar, a bar at the bottom of the screen replaces the toolbar's buttons and the footer. */
function placeButtons(): void {
  if (sidebar.matches) {
    $("header").append($("#menu"));
    $("#menu").append($("#game-button"));
    $("#play").append($("#controls"));
    $("footer").prepend($("#attribution"));
    $("#options").append($("#theme"), $("#speed"));
  } else {
    $("#bar").append($("#controls"), $("#game-button"), $("#menu"));
    $("#menu").prepend($("#speed"));
    $("#about").append($("#attribution"));
    $("#pause-menu h2").after($("#theme"));
  }
  labelPauseMenu();
}

/** On narrow screens it holds the settings too, and opens without a game. */
export function labelPauseMenu(): void {
  const title = sidebar.matches ? "Game Paused" : "Settings";
  $("#pause-menu h2").textContent = pauseMenu.ariaLabel = title;
  $("#resume").textContent = app.game() === "on" ? "Resume" : "Close";
}

/** Without a game to show, the sidebar has setup, unless Help is open. */
export function fillSidebar(): void {
  if (app.game() !== "none" || !sidebar.matches || document.querySelector("dialog[open]")) return;
  const focused = document.activeElement;
  openSetup();
  // The player did not ask for it, so it does not take the keyboard focus.
  if (focused instanceof HTMLElement && focused !== document.body && !focused.closest("dialog")) focused.focus({ preventScroll: true });
  else (document.activeElement as HTMLElement | null)?.blur();
}
for (const dialog of [setup, pauseMenu, message]) dialog.addEventListener("cancel", (e) => e.preventDefault());

sidebar.addEventListener("change", () => {
  placeButtons();
  if (sidebar.matches && setup.open) help.close();
  // Settings without a game are only for narrow screens.
  if (sidebar.matches && app.game() !== "on") pauseMenu.close();
  for (const dialog of [setup, pauseMenu, message, help]) {
    if (!dialog.open) continue;
    dialog.close();
    show(dialog);
  }
  fillSidebar();
});

export function askToKeepWatching(): void {
  help.close();
  if (!message.open) show(message);
}

function keepWatching(): void {
  message.close();
  app.resume();
}

$("#keep-watching").addEventListener("click", keepWatching);
$("#stop-watching").addEventListener("click", () => {
  message.close();
  endGame();
});

// --- Help and the pause menu ---

function toggleHelp(): void {
  if (help.open) return help.close();
  // The sidebar holds one panel at a time.
  if (setup.open && sidebar.matches) closeSetup();
  if (pauseMenu.open) closePauseMenu();
  if (message.open) keepWatching();
  show(help);
  $("#help > div").scrollTop = 0;
}

for (const button of document.querySelectorAll(".help-button")) button.addEventListener("click", toggleHelp);

$("#game-button").addEventListener("click", () => {
  if (setup.open) return cancelSetup();
  if (pauseMenu.open) return closePauseMenu();
  if (app.game() !== "on") return openSetup();
  openPauseMenu();
});
$("#settings-button").addEventListener("click", openPauseMenu);

function openPauseMenu(): void {
  help.close();
  message.close();
  show(pauseMenu);
}

function closePauseMenu(): void {
  pauseMenu.close();
  app.resume();
}

$("#resume").addEventListener("click", closePauseMenu);
$("#end-game").addEventListener("click", () => {
  pauseMenu.close();
  endGame();
});

function endGame(): void {
  help.close();
  app.endGame();
}

// --- Setup ---

function openSetup(): void {
  help.close();
  fillSetup();
  show(setup);
  app.redraw();
}

/** The choices are kept for when setup opens again. */
function closeSetup(): void {
  readSetup();
  setup.close();
  app.redraw();
}

/** Leaves the finished game on the board, or an empty one to look at. */
function cancelSetup(): void {
  if (app.game() === "none" && sidebar.matches) return; // There is nothing to go back to.
  closeSetup();
}

$("#cancel-setup").addEventListener("click", cancelSetup);

// Handled here because browsers can close Help and setup together on one press, and close nothing in the sidebar.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.repeat || e.isComposing || help.matches(":modal")) return;
  if (help.open || holding()) dismiss();
  else if (setup.open) cancelSetup();
  else return;
  e.preventDefault();
});
