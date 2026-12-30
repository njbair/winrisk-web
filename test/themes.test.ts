// Guards how the themes are organised. What a theme must provide is in src/ui/themes/theme.ts, and WINRISK-SPEC.md explains the folders.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { THEMES, themeOf } from "../src/ui/themes/index.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const files = (folder: string, ending: string) =>
  readdirSync(join(ROOT, folder), { recursive: true }).map(String).filter((f) => f.endsWith(ending)).map((f) => join(folder, f)).sort();
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** The files that a script or a style file imports, from the project's folder. */
const imports = (file: string) =>
  [...read(file).matchAll(/^(?:import|export)\b[^;"']*?from ["'](\.[^"']+)["']|@import "([^"]+)"/gm)].map(([, ts, css]) => join(dirname(file), (ts ?? css)!));

/** A file and all that it imports, directly or not. */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  if (/\.(ts|css)$/.test(file)) for (const next of imports(file)) reach(next, seen);
  return seen;
}

const IDS = THEMES.map((theme) => theme.id);
const SHARED = "src/ui/themes/shared";
/** The application itself, without the themes. */
const application = (ending: string) => files("src/ui", ending).filter((f) => !f.startsWith("src/ui/themes/"));
const folderOf = (file: string) => relative("src/ui/themes", file).split("/")[0]!;
const classesOf = (theme: typeof THEMES[number]) => [...theme.pageClasses ?? [], ...theme.map.classes];

test("themes: imports go one way, and never between themes", () => {
  const scripts = files("src", ".ts");
  assert.ok(scripts.length > 60);
  for (const file of [...scripts, ...files("src/ui/themes", ".css")]) for (const target of imports(file)) {
    const wrong = `${file} imports ${target}`;
    if (file.startsWith("src/engine/")) assert.match(target, /^src\/engine\//, wrong);
    else if (file.startsWith("src/ui/map/")) assert.match(target, /^src\/(engine|ui\/map)\//, wrong);
    else if (file.startsWith("src/ui/themes/")) {
      assert.match(target, /^src\/(engine|ui\/map|ui\/themes)\//, wrong);
      if (file !== "src/ui/themes/index.ts" && IDS.includes(folderOf(target))) assert.equal(folderOf(target), folderOf(file), wrong);
    } else if (target.startsWith("src/ui/themes/")) {
      assert.ok(target === "src/ui/themes/theme.ts" || (file === "src/ui/main.ts" && target === "src/ui/themes/index.ts"), wrong);
    }
  }
  // It is only types, so the application gets no values from the themes except the list.
  for (const file of scripts) for (const [statement] of read(file).matchAll(/^(?:import|export)\b[^;"']*?from ["'][^"']*\/theme\.ts["']/gm)) {
    assert.match(statement, /^import type /, `${file}: ${statement}`);
  }
});

test("themes: every folder is in the list and in styles.css, under its own ID", () => {
  const folders = readdirSync(join(ROOT, "src/ui/themes"), { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name);
  assert.deepEqual([...IDS, "shared"].sort(), folders.sort());
  const names = new Map([...read("src/ui/themes/index.ts").matchAll(/^import \{ (\w+) \} from "\.\/([\w-]+)\/index\.ts";$/gm)].map(([, name, folder]) => [name, folder]));
  const listed = read("src/ui/themes/index.ts").match(/THEMES\b[^=]*= \[([^\]]+)\]/)![1]!.split(",").map((name) => names.get(name.trim()));
  assert.deepEqual(listed, IDS);
  assert.deepEqual(imports("src/ui/styles.css"), ["src/ui/page.css", ...["shared", ...IDS].map((id) => `src/ui/themes/${id}/theme.css`)]);
  for (const id of ["shared", ...IDS]) {
    assert.deepEqual(imports(`src/ui/themes/${id}/theme.css`).sort(), files(`src/ui/themes/${id}`, ".css").filter((f) => !f.endsWith("/theme.css")), id);
  }
  for (const theme of THEMES) assert.ok(theme.map.classes.includes(theme.id), theme.id);
});

test("themes: only the list and styles.css name them", () => {
  assert.equal(read("index.html").match(/data-theme="([^"]*)"/)![1], IDS[0], "index.html starts with the first theme");
  const named = new RegExp(`(?<![\\w-])(${[...IDS, ...THEMES.map(({ name }) => name.replace(/[()]/g, "\\$&"))].join("|")})(?![\\w-])`, "i");
  const shared = [".ts", ".css"].flatMap((ending) => files(SHARED, ending));
  for (const file of [...shared, ...application(".ts"), ...application(".css").filter((f) => f !== "src/ui/styles.css"), "index.html"]) {
    assert.doesNotMatch(read(file).replace(/data-theme="[^"]*"/, ""), named, file);
  }
});

test("themes: at least two use each shared file", () => {
  const reached = new Map(IDS.map((id) => [id, reach(`src/ui/themes/${id}/index.ts`)]));
  const optIns = new Set(THEMES.flatMap(classesOf));
  const users = (file: string) => THEMES.filter((theme) => {
    if (file.endsWith(".ts")) return reached.get(theme.id)!.has(file);
    const css = withoutComments(read(file)), font = css.match(/@font-face \{ font-family: ("[^"]+")/)?.[1];
    if (font) return files(`src/ui/themes/${theme.id}`, ".css").some((own) => read(own).includes(font));
    // Styles that belong to a script of the same name.
    const script = file.replace(/\.css$/, ".ts");
    if (files(SHARED, ".ts").includes(script)) return reached.get(theme.id)!.has(script);
    // Else a theme uses the file if it has all classes at the start of one of its rules.
    return [...css.matchAll(/^(?::root)?((?:\.[\w-]+)+)/gm)].some(([, start]) => {
      const needed = start!.slice(1).split(".").filter((name) => optIns.has(name));
      return needed.length > 0 && needed.every((name) => classesOf(theme).includes(name));
    });
  }).map((theme) => theme.id);
  const shared = [...files(SHARED, ".ts"), ...files(SHARED, ".css").filter((f) => !f.endsWith("/theme.css"))];
  assert.ok(shared.length > 15);
  for (const file of shared) assert.ok(users(file).length >= 2, `${file} is used by: ${users(file).join(", ") || "none"}`);
});

/** The selectors of all rules that are not inside another rule, split at their commas. Those in @media count too. */
function selectorsOf(css: string): string[] {
  const found: string[] = [];
  const open: ("media" | "other")[] = [];
  let text = "", depth = 0;
  for (const c of withoutComments(css)) {
    if (c === "{") {
      const start = text.trim(), media = start.startsWith("@media");
      if (!start.startsWith("@") && !open.includes("other")) {
        let part = "";
        for (const s of start + ",") {
          depth += s === "(" ? 1 : s === ")" ? -1 : 0;
          if (s === "," && depth === 0) found.push(part.trim()), part = "";
          else part += s;
        }
      }
      open.push(media ? "media" : "other");
      text = "";
    } else if (c === "}") {
      open.pop();
      text = "";
    } else if (c === ";") text = "";
    else text += c;
  }
  return found;
}

test("themes: every style rule of a theme applies to that theme only", () => {
  assert.deepEqual(selectorsOf("/* .x {} */ .a:is(.b, .c), #d { e: f; &:hover { g: h; } } @media (i) { .j { k: l; } } @keyframes m { to { n: o; } } .p { q: r }"),
    [".a:is(.b, .c)", "#d", ".j", ".p"]);
  const needs = (id: string) => new RegExp(`\\[data-theme="${id}"\\]|\\.${id}(?![\\w-])`);
  for (const id of IDS) for (const file of files(`src/ui/themes/${id}`, ".css")) for (const selector of selectorsOf(read(file))) {
    assert.match(selector, needs(id), `${file}: ${selector}`);
    for (const other of IDS) if (other !== id) assert.doesNotMatch(selector, needs(other), `${file}: ${selector}`);
  }
});

test("themes: animation names are unique, defined, and start with their theme", () => {
  const defined: string[] = [], used = new Set<string>();
  for (const file of files("src", ".css")) {
    const css = withoutComments(read(file));
    for (const [, name] of css.matchAll(/@keyframes\s+([\w-]+)/g)) {
      defined.push(name!);
      if (file.startsWith("src/ui/themes/")) assert.ok(name!.startsWith(folderOf(file) + "-"), `${name} in ${file}`);
    }
    for (const [, value] of css.matchAll(/\banimation(?:-name)?:\s*([^;}]+)/g)) {
      for (const [name] of value!.matchAll(new RegExp(`(?<![\\w-])(?:shared|${IDS.join("|")})-[\\w-]+`, "g"))) used.add(name);
    }
  }
  assert.ok(defined.length > 0);
  assert.equal(new Set(defined).size, defined.length, defined.join(", "));
  assert.deepEqual([...used].sort(), defined.sort());
});

test("themes: each sets all basic values itself", () => {
  const basic = ["p0", "p1", "p2", "none", "page", "ink", "muted", "panel", "field", "accent", "accent-ink", "edge", "edge-colour", "edge-in", "radius", "font"];
  for (const id of IDS) {
    const block = withoutComments(read(`src/ui/themes/${id}/page/page.css`)).match(new RegExp(`^:root\\[data-theme="${id}"\\] \\{([^{}]*)`, "m"))![1]!;
    const set = [...block.matchAll(/--([\w-]+):/g)].map(([, name]) => name!);
    assert.deepEqual(basic.filter((name) => !set.includes(name)), [], id);
  }
});

test("themes: saved IDs lead to their theme, also old ones", () => {
  for (const theme of THEMES) assert.equal(themeOf(theme.id), theme);
  const old = { original: "classic", mono: "monochrome", pixel: "sixteen-bit", modern: "modern-light", dark: "modern-dark" };
  for (const [before, now] of Object.entries(old)) assert.equal(themeOf(before).id, now);
  for (const none of [null, "", "nonsense", "toString"]) assert.equal(themeOf(none), THEMES[0]);
});
