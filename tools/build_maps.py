#!/usr/bin/env python3
"""Builds src/ui/maps/original.ts and modern.ts from the map artwork inside WINRISK.EXE 2.11.

Usage: python3 tools/build_maps.py path/to/WINRISK.EXE

The program is only read, never run. "Original" copies the 640x480 bitmap pixel for pixel.
"Modern" redraws the same geography with smooth borders that neighbours share exactly.
"""
import collections, struct, sys

from tracing import NEUTRAL, SEA, around, flood, rings, smooth_map, write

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

def pixel_path(inside):
    """The outer edge (and any holes) of a set of pixels, so it can be outlined as well as filled.

    Outer edges start at their top left corner going right. Holes never start going right;
    src/ui/board.ts relies on this to tell them apart.
    """
    out = []
    for ring in rings(1, lambda x, y: int(0 <= x < W and 0 <= y < VIEW_H and inside(x, y)), W, H):
        n = len(ring)
        corners = [p for i, p in enumerate(ring) if not ring[i - 1][0] == p[0] == ring[(i + 1) % n][0]
                   and not ring[i - 1][1] == p[1] == ring[(i + 1) % n][1]]
        d = f"M{corners[0][0]} {corners[0][1]}"
        for (ax, ay), (bx, by) in zip(corners, corners[1:]):
            d += f"h{bx - ax}" if ay == by else f"v{by - ay}"
        out.append(d + "z")
    return "".join(out)


original = dict(
    territories=[dict(path=pixel_path(lambda x, y: land[y][x] == t), label=labels[t]) for t in range(42)],
    neutral=pixel_path(lambda x, y: land[y][x] == NEUTRAL),
    lines=pixel_path(lambda x, y: px[y][x] == BLACK),
)

# --- Modern: grow over the border lines, fill lakes, then smooth the shared borders ---

grid = [row[:] for row in land]
for y in range(H):
    for x in range(W):
        if px[y][x] == BLACK:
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

write("original", original, "Pixel-exact copy of the map artwork by Steve Stancliff in WINRISK.EXE 2.11 (1992).", "build_maps.py")
write("modern", smooth_map(grid, VIEW_H), "Smooth redrawing of the same geography. `lines` holds the sea routes.", "build_maps.py")
