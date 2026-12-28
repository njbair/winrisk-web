"""Turns a grid of numbered regions into smooth SVG shapes. Used by the map builders."""
import collections, json, math, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SEA, NEUTRAL = -1, 42

spec = (ROOT / "WINRISK-SPEC.md").read_text()
adjacent = {int(m[0]): set(map(int, m[1].split(","))) for m in re.findall(r"^\| (\d+) \| [^|]+ \| [^|]+ \| ([\d, ]+) \|$", spec, re.M)}
names = [m.strip() for m in re.findall(r"^\| \d+ \| ([^|]+) \| [^|]+ \| [\d, ]+ \|$", spec, re.M)]
assert len(adjacent) == len(names) == 42


def links_of(adjacent):
    return {(a, b) for a in adjacent for b in adjacent[a] if a < b}


# The Traditional map differs in a few territories, listed in their own table without continents.
changed = re.findall(r"^\| (\d+) \| ([^|]+) \| ([\d, ]+) \|$", spec, re.M)
LINKS = {
    "winrisk": links_of(adjacent),
    "traditional": links_of(adjacent | {int(t): set(map(int, near.split(","))) for t, _, near in changed}),
}
NAMES = {"winrisk": names, "traditional": [{int(t): name for t, name, _ in changed}.get(i, name) for i, name in enumerate(names)]}
assert (len(LINKS["winrisk"]), len(LINKS["traditional"])) == (82, 83)


def around(x, y, W, H):
    return [(a, b) for a, b in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)) if 0 <= a < W and 0 <= b < H]


def flood(x, y, inside, W, H):
    seen, todo = {(x, y)}, [(x, y)]
    while todo:
        for p in around(*todo.pop(), W, H):
            if p not in seen and inside(*p):
                seen.add(p)
                todo.append(p)
    return seen


def rings(t, cell, W, H):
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


def number(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def smooth_map(grid, VIEW_H, links, drawn=None):
    """Smooth territory shapes, label points and sea routes. Neighbours share their borders exactly.

    `links` are the pairs of territories that are adjacent in the game.
    `drawn` gives the ends of each sea route. Without it, routes take the shortest way across.
    """
    W, H = len(grid[0]), len(grid)

    def cell(x, y):
        # Repeat the edge pixels outside the map, so land cut off by the frame is closed neatly there.
        return grid[y][x] if 0 <= x < W and 0 <= y < H else None


    def is_junction(x, y):
        a, b, c, d = cell(x - 1, y - 1), cell(x, y - 1), cell(x - 1, y), cell(x, y)
        return len({a, b, c, d}) > 2 or (a == d and b == c and a != b)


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


    def curve_path(t):
        out = []
        for ring in rings(t, cell, W, H):
            if len(ring) >= 8:
                out.append("M" + "L".join(f"{number(x)} {number(y)}" for x, y in smooth_ring(ring)) + "z")
        return "".join(out)


    def inner_point(t):
        """The point furthest from the region's edge, for the army label."""
        cells = {(x, y) for y in range(VIEW_H) for x in range(W) if grid[y][x] == t}
        edge = [p for p in cells if any(q not in cells for q in around(*p, W, H))]
        middle = [(sum(p[i] for p in cells) / len(cells)) for i in (0, 1)]
        def score(p):
            room = min(min(math.hypot(p[0] - e[0], p[1] - e[1]) for e in edge), 11)
            return room - 0.04 * math.hypot(p[0] - middle[0], p[1] - middle[1])
        x, y = max(cells, key=score)
        return [x + 0.5, y + 0.5], edge

    inner = [inner_point(t) for t in range(42)]
    borders = {frozenset((grid[y][x], grid[b][a])) for y in range(H) for x in range(W) for a, b in around(x, y, W, H) if grid[y][x] != grid[b][a]}
    borders = {tuple(sorted(p)) for p in borders if SEA not in p and NEUTRAL not in p}
    drawn = dict(drawn or {})
    wrap = drawn.pop((0, 31), None)
    print("touching but not linked:", sorted(borders - links))
    if drawn:
        assert wrap and borders | set(drawn) | {(0, 31)} == links, "the map does not match the links in the spec"
        assert not borders & set(drawn), f"joined by both land and sea: {borders & set(drawn)}"
        links = set()
    routes = [(a, b, *ends) for (a, b), ends in drawn.items()]
    for a, b in sorted(links - borders):
        if (a, b) == (0, 31):
            continue
        p, q = min(((p, q) for p in inner[a][1] for q in inner[b][1]), key=lambda s: math.dist(*s))
        routes.append((a, b, p, q))
    print("sea routes:", [(a, b) for a, b, _, _ in routes], "+ Alaska-Koryak")
    west, east = wrap or (min(inner[0][1]), max(inner[31][1]))  # Alaska-Koryak runs off both sides
    route_path = "".join(f"M{p[0] + .5} {p[1] + .5}L{q[0] + .5} {q[1] + .5}" for _, _, p, q in routes)
    route_path += f"M{-9 if wrap else 0} {west[1] + .5}L{west[0] + .5} {west[1] + .5}M{east[0] + .5} {east[1] + .5}L{W + 9 if wrap else W} {east[1] + .5}"

    return dict(
        territories=[dict(path=curve_path(t), label=inner[t][0]) for t in range(42)],
        neutral=curve_path(NEUTRAL),
        lines=route_path,
    )


def write(name, data, traditional, note, tool):
    """Saves the WinRisk map, plus only the territories that are drawn differently on the Traditional one."""
    assert (data["neutral"], data["lines"]) == (traditional["neutral"], traditional["lines"])
    data = data | dict(traditional={t: b for t, (a, b) in enumerate(zip(data["territories"], traditional["territories"])) if a != b})
    print(name, "drawn differently on the Traditional map:", list(data["traditional"]))
    path = ROOT / "src/ui/maps" / f"{name}.ts"
    body = json.dumps(data, separators=(",", ":")).replace('{"path"', '\n{"path"')
    path.write_text(f'// Generated by tools/{tool}. Do not edit.\n// {note}\nimport type {{ MapArt }} from "./types.ts";\n\nexport const {name}: MapArt = {body};\n')
    print(name, path.stat().st_size // 1024, "KB")
