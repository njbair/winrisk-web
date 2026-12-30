// Pinch-to-zoom for the map on touch screens. The map stays in its frame, and shows a smaller part of itself.
import { MAP_HEIGHT, MAP_WIDTH } from "../themes/shared/map/types.ts";

const MAX_ZOOM = 4;
const RATIO = MAP_HEIGHT / MAP_WIDTH;
/** A finger that moves further than this, in pixels, drags the map instead of tapping it. */
const TAP_SLOP = 8;

/** The part of the map that shows, in the map's own units. Its height follows from the width. */
export interface View { x: number; y: number; width: number }
/** A place in the frame, in pixels from its top left corner. */
export type Point = readonly [x: number, y: number];

export const WHOLE_MAP: View = { x: 0, y: 0, width: MAP_WIDTH };

const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high);
const middle = (points: readonly Point[]): Point =>
  [0, 1].map((i) => points.reduce((sum, p) => sum + p[i]!, 0) / points.length) as unknown as Point;
const spread = ([a, b]: readonly Point[]) => a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;

/** The view after one or two fingers move, in a frame `frameWidth` pixels wide. What was between them stays there. */
export function follow(view: View, from: readonly Point[], to: readonly Point[], frameWidth: number): View {
  const factor = spread(from) && spread(to) ? spread(from) / spread(to) : 1;
  const width = clamp(view.width * factor, MAP_WIDTH / MAX_ZOOM, MAP_WIDTH);
  const [x0, y0] = middle(from), [x1, y1] = middle(to);
  const x = view.x + (x0 * view.width - x1 * width) / frameWidth;
  const y = view.y + (y0 * view.width - y1 * width) / frameWidth;
  return { x: clamp(x, 0, MAP_WIDTH - width), y: clamp(y, 0, MAP_HEIGHT * (1 - width / MAP_WIDTH)), width };
}

export class Zoom {
  private view = WHOLE_MAP;
  /** What the drawing shows. It differs from the view while fingers move the map. */
  private drawn = WHOLE_MAP;
  /** Where the fingers were when the map last started to follow them, and what it showed. */
  private start: { view: View; points: Point[] } = { view: WHOLE_MAP, points: [] };
  /** Whether the fingers on the map move it. If so, lifting them is not a tap. */
  private moving = false;
  private endedAt = -Infinity;
  private frame = 0;
  private readonly host: HTMLElement;
  private readonly onChange: (zoomed: boolean) => void;

  constructor(host: HTMLElement, onChange: (zoomed: boolean) => void) {
    this.host = host;
    this.onChange = onChange;
    // Touch events, because the browser must not scroll or zoom the page with fingers that move the map.
    host.addEventListener("touchstart", (e) => {
      const points = this.points(e);
      if (points.length === 1) {
        this.moving = false;
        this.endedAt = -Infinity;
      } else this.take(e);
      this.start = { view: this.view, points };
    }, { passive: false });
    host.addEventListener("touchmove", (e) => this.move(e), { passive: false });
    for (const type of ["touchend", "touchcancel"] as const) {
      host.addEventListener(type, (e) => {
        if (!this.moving) return;
        this.take(e);
        const points = this.points(e);
        this.start = { view: this.view, points };
        if (points.length) return;
        this.moving = false;
        this.endedAt = e.timeStamp;
        this.apply();
      }, { passive: false });
    }
    // Some browsers still report a click, or a long press as a right click, for fingers that moved the map.
    for (const type of ["click", "contextmenu"] as const) {
      host.addEventListener(type, (e) => {
        if (!this.moving && e.timeStamp - this.endedAt > 400) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      }, { capture: true });
    }
  }

  reset(): void {
    this.moving = false;
    this.view = WHOLE_MAP;
    this.start = { view: WHOLE_MAP, points: this.start.points };
    this.apply();
  }

  /** Draws the view sharply. Also needed after the map is drawn again. */
  apply(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    const { x, y, width } = this.drawn = this.view;
    const svg = this.host.querySelector("svg");
    svg?.setAttribute("viewBox", `${x} ${y} ${width} ${width * RATIO}`);
    svg?.removeAttribute("style");
    const zoomed = width < MAP_WIDTH;
    this.host.classList.toggle("zoomed", zoomed);
    this.onChange(zoomed);
  }

  /** Saves drawing the map again for every movement, which slow phones may not keep up with: the last drawing moves until the fingers lift. */
  private slide(): void {
    this.frame = 0;
    const { drawn, view } = this;
    const svg = this.host.querySelector("svg");
    if (!svg) return;
    const x = 100 * (drawn.x - view.x) / view.width, y = 100 * (drawn.y - view.y) / (view.width * RATIO);
    // The rest of the map shows as it moves into the frame.
    svg.style.cssText = "overflow: visible; transform-origin: 0 0; will-change: transform; " +
      `transform: translate(${x}%, ${y}%) scale(${drawn.width / view.width});`;
  }

  private move(e: TouchEvent): void {
    const points = this.points(e);
    // One finger scrolls the page, unless the map is zoomed in.
    if (!this.moving && points.length === 1) {
      if (this.view.width >= MAP_WIDTH || spread([points[0]!, this.start.points[0] ?? points[0]!]) <= TAP_SLOP) return;
      // Starts from here, so that the map does not jump.
      this.start = { view: this.view, points };
    }
    this.take(e);
    if (points.length !== this.start.points.length) this.start = { view: this.view, points };
    this.view = follow(this.start.view, this.start.points, points, this.host.clientWidth);
    // Fingers can move more often than the screen is drawn.
    this.frame ||= requestAnimationFrame(() => this.slide());
  }

  /** Keeps these fingers from doing anything else. */
  private take(e: TouchEvent): void {
    this.moving = true;
    if (e.cancelable) e.preventDefault();
  }

  /** The first two fingers on the map. */
  private points(e: TouchEvent): Point[] {
    const { left, top } = this.host.getBoundingClientRect();
    return [...e.touches].filter((t) => this.host.contains(t.target as Node)).slice(0, 2)
      .map((t) => [t.clientX - left, t.clientY - top]);
  }
}
