// What the scripts of the page share.

export const $ = <T extends HTMLElement = HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;

/** When the page has a sidebar. The same as in page.css. */
export const sidebar = matchMedia("(min-width: 1000px), (min-width: 800px) and (max-height: 600px)");
