// What drives the animations that do not simply draw every frame. Each clock returns what stops it.

/** For pictures that must keep in time with animations of the page's elements: calls `paint` with the time in seconds, some
 *  times a second, and `end` when the time is over. Ticks can be left out, but the time never goes back. */
export function runTicks(canvas: HTMLCanvasElement, seconds: number, perSecond: number, paint: (time: number) => void, end: () => void): () => void {
  // Does nothing but tell the time, as an animation like the others, so that they cannot drift apart.
  const clockwork = canvas.animate({ opacity: [1, 1] }, { duration: seconds * 1000, fill: "forwards" });
  let shown = -1;
  const run = () => {
    if (clockwork.playState === "finished") return end();
    const tick = Math.floor(Number(clockwork.currentTime ?? 0) / 1000 * perSecond + 1e-6);
    if (tick !== shown) paint((shown = tick) / perSecond);
    frame = requestAnimationFrame(run);
  };
  let frame = requestAnimationFrame(run);
  return () => {
    cancelAnimationFrame(frame);
    clockwork.cancel();
  };
}

/** For movement that must be the same on every screen: calls `step` as often as the time that went by asks for, but at most
 *  `most` times in a frame, so that after a pause, such as in another tab, it goes on where it was. `owed` is how many steps
 *  the first frame starts with. Goes on while there is `more`, and then calls `end`. */
export function runSteps(
  { perSecond, most, owed = 0 }: { perSecond: number; most: number; owed?: number }, step: () => void, more: () => boolean, end: () => void,
): () => void {
  let last = performance.now();
  const run = (now: number) => {
    owed = Math.min(owed + (now - last) * perSecond / 1000, most);
    last = now;
    for (; owed >= 1; owed--) step();
    if (more()) frame = requestAnimationFrame(run);
    else end();
  };
  let frame = requestAnimationFrame(run);
  return () => cancelAnimationFrame(frame);
}
