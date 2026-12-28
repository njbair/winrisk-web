#!/usr/bin/env python3
"""Builds src/ui/maps/original.ts and modern.ts from the map artwork inside WINRISK.EXE 2.11.

Usage: python3 tools/build_maps.py path/to/WINRISK.EXE

The program is only read, never run. "Original" copies the 640x480 bitmap pixel for pixel.
"Modern" redraws the same geography with smooth borders that neighbours share exactly.
"""
import collections, json, math, pathlib, re, struct, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
W, H, VIEW_H = 640, 480, 436
BLACK, SEA_COLOUR, LAND = 0, 4, 7
SEA, NEUTRAL = -1, 42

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


def around(x, y):
    return [(a, b) for a, b in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)) if 0 <= a < W and 0 <= b < H]


def flood(x, y, inside):
    seen, todo = {(x, y)}, [(x, y)]
    while todo:
        for p in around(*todo.pop()):
            if p not in seen and inside(*p):
                seen.add(p)
                todo.append(p)
    return seen


px = read_pixels()
seeds, labels = points(0x30800, 74), points(0x30600, 42)
land = [[SEA] * W for _ in range(H)]
for t, fills in enumerate(read_fill_lists()):
    for i in fills:
        x, y = seeds[i]
        assert px[y][x] != BLACK, (t, i)
        assert px[y][x] != SEA_COLOUR, (t, i)
        for a, b in flood(x, y, lambda a, b: px[b][a] != BLACK):
            land[b][a] = t
for y in range(H):
    for x in range(W):
        if px[y][x] == LAND and land[y][x] == SEA:
            land[y][x] = NEUTRAL

spec = (ROOT / "WINRISK-SPEC.md").read_text()
adjacent = {int(m[0]): set(map(int, m[1].split(","))) for m in re.findall(r"^\| (\d+) \| [^|]+ \| [^|]+ \| ([\d, ]+) \|$", spec, re.M)}
assert len(adjacent) == 42


def rings(t, cell):
    """Outlines of a region as lattice points, with the region on the right."""
    edges = collections.defaultdict(list)
    for y in range(H):
        for x in range(W):
            if cell(x, y) != t:
                continue
            if cell(x, y - 1) != t: edges[x, y].append((x + 1, y))
            if cell(x + 1, y) != t: edges[x + 1, y].append((x + 1, y + 1))
            if cell(x, y + 1) != t: edges[x + 1, y + 1].append((x, y + 1))
            if cell(x - 1, y) != t: edges[x, y + 1].append((x, y))
    out = []
    while edges:
        start = next(iter(edges))
        ring, p, heading = [start], start, None
        while True:
            options = edges[p]
            if heading and len(options) > 1:  # corner touch: turn right to keep the pieces separate
                right = (-heading[1], heading[0])
                options.sort(key=lambda q: (q[0] - p[0], q[1] - p[1]) != right)
            q = options.pop(0)
            if not options:
                del edges[p]
            heading, p = (q[0] - p[0], q[1] - p[1]), q
            if p == start:
                break
            ring.append(p)
        out.append(ring)
    return out


# --- Original: exact pixels ---

def pixel_path(inside):
    """The outer edge (and any holes) of a set of pixels, so it can be outlined as well as filled.

    Outer edges start at their top left corner going right. Holes never start going right;
    src/ui/board.ts relies on this to tell them apart.
    """
    out = []
    for ring in rings(1, lambda x, y: int(0 <= x < W and 0 <= y < VIEW_H and inside(x, y))):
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
            near = collections.Counter(land[b][a] for a, b in around(x, y) if land[b][a] != SEA)
            if near:
                grid[y][x] = near.most_common(1)[0][0]
seen = set()
for y in range(H):
    for x in range(W):
        if (x, y) in seen or grid[y][x] not in (SEA, NEUTRAL):
            continue
        kind = grid[y][x]
        blob = flood(x, y, lambda a, b: grid[b][a] == kind)
        seen |= blob
        touching = collections.Counter(grid[b][a] for p in blob for a, b in around(*p) if grid[b][a] != kind)
        if kind == SEA and len(blob) < 40 and touching:  # lakes and gaps
            for a, b in blob:
                grid[b][a] = touching.most_common(1)[0][0]
        if kind == NEUTRAL and len(blob) < 12:  # specks
            for a, b in blob:
                grid[b][a] = SEA


def cell(x, y):
    # Repeat the edge pixels outside the map, so land cut off by the frame is closed neatly there.
    return grid[y][x] if 0 <= x < W and 0 <= y < H else None


def is_junction(x, y):
    a, b, c, d = cell(x - 1, y - 1), cell(x, y - 1), cell(x - 1, y), cell(x, y)
    return len({a, b, c, d}) > 2 or (a == d and b == c and a != b)


def simplify(line, tolerance):
    if len(line) < 3:
        return line
    (ax, ay), (bx, by) = line[0], line[-1]
    length = math.hypot(bx - ax, by - ay)
    def off(p):
        if length == 0:
            return math.hypot(p[0] - ax, p[1] - ay)
        return abs((bx - ax) * (ay - p[1]) - (ax - p[0]) * (by - ay)) / length
    i = max(range(1, len(line) - 1), key=lambda k: off(line[k]))
    if off(line[i]) <= tolerance:
        return [line[0], line[-1]]
    return simplify(line[:i + 1], tolerance)[:-1] + simplify(line[i:], tolerance)


def smooth(arc, closed):
    """Gaussian smoothing along the line. Ends stay put, so borders still meet."""
    n = len(arc)
    sigma = min(1.9, n / 14)
    if sigma < 0.4:
        return arc
    reach = int(sigma * 3) + 1
    out = []
    for i in range(n):
        if not closed and i in (0, n - 1):
            out.append(arc[i])
            continue
        r = reach if closed else min(reach, i, n - 1 - i)
        total = sx = sy = 0
        for k in range(-r, r + 1):
            w = math.exp(-k * k / (2 * sigma * sigma))
            x, y = arc[(i + k) % n]
            total, sx, sy = total + w, sx + w * x, sy + w * y
        out.append((sx / total, sy / total))
    return out


cache = {}


def smooth_arc(arc):
    """The same border gives the same curve from either side."""
    key = min(tuple(arc), tuple(reversed(arc)))
    if key not in cache:
        cache[key] = simplify(smooth(list(key), False), 0.12)
    return cache[key] if key == tuple(arc) else cache[key][::-1]


def smooth_ring(ring):
    cuts = [i for i, p in enumerate(ring) if is_junction(*p)]
    if not cuts:
        k = min(range(len(ring)), key=lambda i: ring[i])
        loop = smooth(ring[k:] + ring[:k], True)
        half = len(loop) // 2
        return simplify(loop[:half + 1], 0.12)[:-1] + simplify(loop[half:] + loop[:1], 0.12)[:-1]
    ring = ring[cuts[0]:] + ring[:cuts[0]]
    cuts = [c - cuts[0] for c in cuts] + [len(ring)]
    ring.append(ring[0])
    out = []
    for a, b in zip(cuts, cuts[1:]):
        out += smooth_arc(ring[a:b + 1])[:-1]
    return out


def number(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def curve_path(t):
    out = []
    for ring in rings(t, cell):
        if len(ring) >= 8:
            out.append("M" + "L".join(f"{number(x)} {number(y)}" for x, y in smooth_ring(ring)) + "z")
    return "".join(out)


def inner_point(t):
    """The point furthest from the region's edge, for the army label."""
    cells = {(x, y) for y in range(VIEW_H) for x in range(W) if grid[y][x] == t}
    edge = [p for p in cells if any(q not in cells for q in around(*p))]
    middle = [(sum(p[i] for p in cells) / len(cells)) for i in (0, 1)]
    def score(p):
        room = min(min(math.hypot(p[0] - e[0], p[1] - e[1]) for e in edge), 11)
        return room - 0.04 * math.hypot(p[0] - middle[0], p[1] - middle[1])
    x, y = max(cells, key=score)
    return [x + 0.5, y + 0.5], edge


inner = [inner_point(t) for t in range(42)]
borders = {frozenset((grid[y][x], grid[b][a])) for y in range(H) for x in range(W) for a, b in around(x, y) if grid[y][x] != grid[b][a]}
borders = {tuple(sorted(p)) for p in borders if SEA not in p and NEUTRAL not in p}
links = {(a, b) for a in adjacent for b in adjacent[a] if a < b}
print("touching but not linked:", sorted(borders - links))
routes = []
for a, b in sorted(links - borders):
    if (a, b) == (0, 31):
        continue
    p, q = min(((p, q) for p in inner[a][1] for q in inner[b][1]), key=lambda s: math.dist(*s))
    routes.append((a, b, p, q))
print("sea routes:", [(a, b) for a, b, _, _ in routes], "+ Alaska-Koryak")
west = min(inner[0][1]); east = max(p for p in inner[31][1])
route_path = "".join(f"M{p[0] + .5} {p[1] + .5}L{q[0] + .5} {q[1] + .5}" for _, _, p, q in routes)
route_path += f"M0 {west[1] + .5}L{west[0] + .5} {west[1] + .5}M{east[0] + .5} {east[1] + .5}L{W} {east[1] + .5}"

modern = dict(
    territories=[dict(path=curve_path(t), label=inner[t][0]) for t in range(42)],
    neutral=curve_path(NEUTRAL),
    lines=route_path,
)

for name, data, note in (
    ("original", original, "Pixel-exact copy of the map artwork by Steve Stancliff in WINRISK.EXE 2.11 (1992)."),
    ("modern", modern, "Smooth redrawing of the same geography. `lines` holds the sea routes."),
):
    path = ROOT / "src/ui/maps" / f"{name}.ts"
    body = json.dumps(data, separators=(",", ":")).replace('{"path"', '\n{"path"')
    path.write_text(f'// Generated by tools/build_maps.py. Do not edit.\n// {note}\nimport type {{ MapArt }} from "./types.ts";\n\nexport const {name}: MapArt = {body};\n')
    print(name, path.stat().st_size // 1024, "KB")
