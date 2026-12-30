#!/usr/bin/env python3
"""Builds the shapes of the themes' maps from the map artwork inside WINRISK.EXE 2.11.

Usage: python3 tools/build_maps.py path/to/WINRISK.EXE

The program is only read, never run. In src/ui/themes it writes:
- classic/map/shapes.ts: "pixelExact" copies the 640x480 bitmap pixel for pixel.
- shared/map/smooth-shapes.ts: "smooth" redraws the same geography with smooth borders that neighbours share exactly.
- shared/map/large-pixel-shapes.ts: "largePixel" redraws it in pixels twice as large.
All also get the borders of the Traditional map, where they differ in central Asia.
"""
import collections, re, struct, sys

from tracing import LINKS, NEUTRAL, SEA, around, flood, rings, smooth_map, write

W, H, VIEW_H = 640, 480, 436
BLACK, SEA_COLOUR, LAND = 0, 4, 7

exe = open(sys.argv[1], "rb").read()


def points(offset, n):
    return [struct.unpack_from("<hh", exe, offset + 4 * i) for i in range(n)]


def read_pixels():
    bitmap = exe[0x9200:0x9200 + 154112]
    assert struct.unpack_from("<IiiHH", bitmap) == (40, W, H, 1, 4), "not WinRisk 2.11"
    data, stride = 40 + 64, W // 2
    return [[(bitmap[data + (H - 1 - y) * stride + x // 2] >> (0 if x % 2 else 4)) & 15 for x in range(W)] for y in range(H)]


def read_fill_lists():
    """For each territory, which fill points belong to it."""
    words = struct.unpack_from("<200h", exe, 0x2C00 + 0x60E)
    lists, current = [], []
    for w in words:
        if w == -1:
            lists.append(current)
            current = []
            if len(lists) == 42:
                return lists
        else:
            current.append(w)


px = read_pixels()
seeds, labels = points(0x30800, 74), points(0x30600, 42)
land = [[SEA] * W for _ in range(H)]
for t, fills in enumerate(read_fill_lists()):
    for i in fills:
        x, y = seeds[i]
        assert px[y][x] != BLACK, (t, i)
        assert px[y][x] != SEA_COLOUR, (t, i)
        for a, b in flood(x, y, lambda a, b: px[b][a] != BLACK, W, H):
            land[b][a] = t
for y in range(H):
    for x in range(W):
        if px[y][x] == LAND and land[y][x] == SEA:
            land[y][x] = NEUTRAL


# --- Original: exact pixels ---

def pixel_path(inside, size=1):
    """The outer edge (and any holes) of a set of pixels, so it can be outlined as well as filled.

    Outer edges start at their top left corner going right. Holes never start going right;
    src/ui/themes/classic/map/layers.ts relies on this to tell them apart.
    """
    out = []
    for ring in rings(1, lambda x, y: int(0 <= x < W and 0 <= y < VIEW_H and inside(x, y)), W, H):
        n = len(ring)
        corners = [p for i, p in enumerate(ring) if not ring[i - 1][0] == p[0] == ring[(i + 1) % n][0]
                   and not ring[i - 1][1] == p[1] == ring[(i + 1) % n][1]]
        d = f"M{corners[0][0] * size} {corners[0][1] * size}"
        for (ax, ay), (bx, by) in zip(corners, corners[1:]):
            d += f"h{(bx - ax) * size}" if ay == by else f"v{(by - ay) * size}"
        out.append(d + "z")
    return "".join(out)


# --- Traditional: China takes the western tip of Mongolia, so it meets Ural and Siberia and parts Ural from Mongolia ---

BOX = range(450, 474), range(138, 169)  # all changes are in here
CUT = [(469, 140), (470, 144), (468, 148), (469, 152), (468, 156), (470, 160), (470, 165)]
CHINA, MONGOLIA = 35, 33


def in_box(x, y):
    return x in BOX[0] and y in BOX[1]


def redraw():
    black, owner = [[c == BLACK for c in row] for row in px], [row[:] for row in land]
    for (ax, ay), (bx, by) in zip(CUT, CUT[1:]):
        for y in range(ay, by + 1):
            black[y][round(ax + (bx - ax) * (y - ay) / (by - ay))] = True
    for x, y in flood(458, 150, lambda x, y: not black[y][x], W, H):
        assert land[y][x] == MONGOLIA and in_box(x, y), "the new border leaks"
        owner[y][x] = CHINA
    # The old border between the two now runs inside China.
    inside = [(x, y) for y in BOX[1] for x in BOX[0] if black[y][x] and
              {owner[b][a] for a in (x - 1, x, x + 1) for b in (y - 1, y, y + 1) if not black[b][a]} == {CHINA}]
    for x, y in inside:
        black[y][x], owner[y][x] = False, CHINA
    for x, y in CUT:
        assert black[y][x]
    for y in range(H):
        for x in range(W):
            if black[y][x]:
                owner[y][x] = SEA
    return black, owner


VERSIONS = {"winrisk": ([[c == BLACK for c in row] for row in px], land), "traditional": redraw()}


def exact(black, land):
    return dict(
        territories=[dict(path=pixel_path(lambda x, y: land[y][x] == t), label=labels[t]) for t in range(42)],
        neutral=pixel_path(lambda x, y: land[y][x] == NEUTRAL),
        lines=pixel_path(lambda x, y: black[y][x] and not in_box(x, y)),
    )


# --- Modern: grow over the border lines, fill lakes, then smooth the shared borders ---

def grown(black, land):
    grid = [row[:] for row in land]
    for y in range(H):
        for x in range(W):
            if black[y][x]:
                near = collections.Counter(land[b][a] for a, b in around(x, y, W, H) if land[b][a] != SEA)
                if near:
                    grid[y][x] = near.most_common(1)[0][0]
    seen = set()
    for y in range(H):
        for x in range(W):
            if (x, y) in seen or grid[y][x] not in (SEA, NEUTRAL):
                continue
            kind = grid[y][x]
            blob = flood(x, y, lambda a, b: grid[b][a] == kind, W, H)
            seen |= blob
            touching = collections.Counter(grid[b][a] for p in blob for a, b in around(*p, W, H) if grid[b][a] != kind)
            if kind == SEA and len(blob) < 40 and touching:  # lakes and gaps
                for a, b in blob:
                    grid[b][a] = touching.most_common(1)[0][0]
            if kind == NEUTRAL and len(blob) < 12:  # specks
                for a, b in blob:
                    grid[b][a] = SEA
    return grid


original = {name: exact(*version) for name, version in VERSIONS.items()}
original["winrisk"]["borders"] = {name: pixel_path(lambda x, y: in_box(x, y) and black[y][x]) for name, (black, _) in VERSIONS.items()}
write("pixelExact", "classic/map/shapes.ts", original["winrisk"], original["traditional"],
      "Pixel-exact copy of the map artwork by Steve Stancliff in WINRISK.EXE 2.11 (1992), except `traditional`.", "build_maps.py")
modern = {name: smooth_map(grown(*version), VIEW_H, LINKS[name]) for name, version in VERSIONS.items()}
write("smooth", "shared/map/smooth-shapes.ts", modern["winrisk"], modern["traditional"], "Smooth redrawing of the same geography. `lines` holds the sea routes.", "build_maps.py")


# --- Pixel: one pixel for each 2x2 of the grown map, with a gap of one pixel between neighbours ---

SIZE = 2


def coarse(grid, smooth):
    w, h = W // SIZE, VIEW_H // SIZE
    def most(x, y):
        block = collections.Counter(grid[y * SIZE + b][x * SIZE + a] for a in range(SIZE) for b in range(SIZE))
        return max(block, key=lambda t: (block[t], t != SEA))
    big = [[most(x, y) for x in range(w)] for y in range(h)]
    # The page draws an outline around all land, which also fills these gaps.
    gap = {(x, y) for y in range(h) for x in range(w) if 0 <= big[y][x] < NEUTRAL and
           any(a < w and b < h and 0 <= big[b][a] < NEUTRAL and big[b][a] != big[y][x] for a, b in ((x + 1, y), (x, y + 1)))}
    # Neighbours that still meet at a corner would cut the gap in two there. The larger one gives up its pixel.
    area = collections.Counter(t for row in big for t in row)
    def alone(x, y):
        return not any(0 <= a < w and 0 <= b < h and big[b][a] == big[y][x] and (a, b) not in gap for a, b in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)))
    islets = {(x, y) for y in range(h) for x in range(w) if alone(x, y)}
    for y in range(h - 1):
        for x in range(w):
            for a in (x - 1, x + 1):
                pair = [(x, y), (a, y + 1)]
                if 0 <= a < w and not gap.intersection(pair):
                    one, other = (big[q][p] for p, q in pair)
                    if one != other and 0 <= one < NEUTRAL and 0 <= other < NEUTRAL:
                        gap.add(max(pair, key=lambda p: area[big[p[1]][p[0]]]))
    gap |= {(x, y) for y in range(h) for x in range(w) if 0 <= big[y][x] < NEUTRAL and alone(x, y)} - islets  # cut off by that
    def at(x, y):
        return big[y][x] if x < w and y < h and (x, y) not in gap else SEA
    route = set()
    for line in re.findall(r"M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)", smooth["lines"]):
        ax, ay, bx, by = (float(n) / SIZE for n in line)
        steps = max(1, round(max(abs(bx - ax), abs(by - ay))))
        line = [(min(w - 1, int(ax + (bx - ax) * i / steps)), int(ay + (by - ay) * i / steps)) for i in range(steps + 1)]
        line = [(x, y) for x, y in line if big[y][x] == SEA]
        # Dashes, unless the way is too short for them.
        route |= {p for i, p in enumerate(line) if len(line) < 8 or i % 4 < 2}
    return dict(
        territories=[dict(path=pixel_path(lambda x, y: at(x, y) == t, SIZE), label=[round(n / SIZE) * SIZE for n in smooth["territories"][t]["label"]]) for t in range(42)],
        neutral=pixel_path(lambda x, y: at(x, y) == NEUTRAL, SIZE),
        lines=pixel_path(lambda x, y: (x, y) in route, SIZE),
    )


pixel = {name: coarse(grown(*version), modern[name]) for name, version in VERSIONS.items()}
write("largePixel", "shared/map/large-pixel-shapes.ts", pixel["winrisk"], pixel["traditional"], "The same geography in larger pixels. `lines` holds the sea routes.", "build_maps.py")
