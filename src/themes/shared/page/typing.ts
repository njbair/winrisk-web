// Text that types itself out, as on old computers and consoles.
import { canMove } from "../motion.ts";

let styled = false;

/** Not in a style file, because the build tool does not know highlights. */
function addStyle(): void {
  if (styled) return;
  styled = true;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync("::highlight(untyped) { color: transparent; }");
  document.adoptedStyleSheets.push(sheet);
}

let typing: ReturnType<typeof setInterval> | undefined;
let typed = 0;

/** Sets the texts of these elements, which type themselves out from the first letter that changed.
 *  The whole text is there at once, for screen readers and so that nothing moves. A highlight hides what is
 *  not typed yet. Browsers without highlights show it all. `types` tells whether the theme does this. It is asked again
 *  while text is being typed, as the theme can change. */
export function say(types: () => boolean, ...lines: [element: HTMLElement, text: string][]): void {
  const before = lines.map(([element]) => element.textContent!);
  if (lines.every(([, text], i) => text === before[i])) return;
  let same = 0;
  const old = before.join("\n"), whole = lines.map(([, text]) => text).join("\n");
  while (same < whole.length && whole[same] === old[same]) same++;
  typed = typing === undefined ? same : Math.min(typed, same);
  stopTyping();
  lines.forEach(([element, text], i) => { if (text !== before[i]) element.textContent = text; });
  if (!types() || !canMove() || !("highlights" in CSS)) return;
  addStyle();
  const step = () => {
    let start = 0;
    const hidden: Range[] = [];
    for (const [element, text] of lines) {
      const from = Math.max(0, typed - start);
      if (from < text.length) {
        const range = new Range();
        range.setStart(element.firstChild!, from);
        range.setEnd(element.firstChild!, text.length);
        hidden.push(range);
      }
      start += text.length + 1;
    }
    if (!hidden.length || !types() || !canMove()) return stopTyping();
    CSS.highlights.set("untyped", new Highlight(...hidden));
    document.body.classList.add("typing");
    typed += 2;
  };
  typing = setInterval(step, 25);
  step();
}

function stopTyping(): void {
  clearInterval(typing);
  typing = undefined;
  document.body.classList.remove("typing");
  if ("highlights" in CSS) CSS.highlights.delete("untyped");
}
