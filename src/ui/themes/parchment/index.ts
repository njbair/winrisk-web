// A hand-drawn chart on old paper.
import type { Theme } from "../theme.ts";
import { map } from "./map/layers.ts";
import { addTornEdges, removeTornEdges } from "./map/torn-edges.ts";
import { victory } from "./victory/route.ts";

export const parchment: Theme = {
  id: "parchment",
  name: "Parchment",
  pageClasses: ["tinted-buttons"],
  map,
  victory,
  on: { themeEnter: addTornEdges, themeLeave: removeTornEdges },
};
