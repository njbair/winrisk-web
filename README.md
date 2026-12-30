# WinRisk

A browser recreation of **WinRisk** (Windows Risk 2.11), Steve Stancliff's 1992 game for Windows.

**[Play it now](https://njbair.github.io/winrisk-web/)**

Three players, each a person or a computer, take turns on one screen. Your game is saved in your browser as you play.

## Features

- **Two sets of rules:** Standard, or Authentic, which keeps the 1992 original's bugs
- **Computer players:** Easy, Normal (the original computer player) or Hard
- **Two maps:** WinRisk's own, or Traditional, with the board game's territory names and borders
- **Eight themes:** Classic 1992, Luna 2001 (in the style of Windows XP), Monochrome 1983 (a green phosphor screen), CGA 1981 (the four colours of early PC graphics), 16-Bit 1994 (pixel art, in the style of console role-playing games), Parchment, Modern (Light) and Modern (Dark)

## Development

You need [Node.js](https://nodejs.org) 22.18 or later, [Bun](https://bun.sh) and [Deno](https://deno.com). There are no packages to install.

| Command | What it does |
|---|---|
| `npm run dev` | Runs the game at http://localhost:5199 |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks the types |
| `npm run build` | Builds the site into `dist/` |

| Folder | What is in it |
|---|---|
| `src/engine` | The rules, the maps' geography and the computer players |
| `src/ui` | The page and the board, the same for every theme |
| `src/ui/map` | What the board and the themes both need to draw the map |
| `src/ui/themes` | One folder for each theme, and `shared` for what several use |
| `test` | The tests |
| `tools` | Scripts that build the maps and the pixel font |

To see how winning looks without playing a game, open http://localhost:5199/?win. Player 1 wins after a second, and again each time you reload. With `?win=2` or `?win=3` another player wins. Your saved game is kept. This works only on the development server, not in the published game.

Every push to `main` publishes the site. [WINRISK-SPEC.md](WINRISK-SPEC.md) describes the rules, the computer players, how the themes are organised and how to release a version.

## Attribution

- The original WinRisk 2.11 is freeware by **Steve Stancliff** (1992). This version follows its rules, map and computer player, and the Classic 1992 theme uses its map artwork.
- This version is © 2026 Nick Bair.

Risk is a trademark of Hasbro. This is an unofficial fan project, not affiliated with or endorsed by Hasbro.
