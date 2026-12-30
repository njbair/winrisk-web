#!/usr/bin/env python3
"""Builds src/ui/themes/shared/page/pixel.ttf, the font of the 16-Bit 1994 and CGA 1981 themes, from the drawings below.

Usage: python3 tools/build_font.py

The letters were drawn for this project. Capitals are 7 pixels tall, and 10 pixels make one em.
"""
import struct

from tracing import ROOT, rings

# Rows from the top of the capitals, separated by /. Rows 8 and 9 are below the baseline.
GLYPHS = """
A ..#../.#.#./.#.#./#...#/#####/#...#/#...#
B ###./#..#/#..#/###./#..#/#..#/###.
C .##./#..#/#.../#.../#.../#..#/.##.
D ###./#..#/#..#/#..#/#..#/#..#/###.
E ####/#.../#.../###./#.../#.../####
F ####/#.../#.../###./#.../#.../#...
G .##./#..#/#.../#.##/#..#/#..#/.###
H #..#/#..#/#..#/####/#..#/#..#/#..#
I ###/.#./.#./.#./.#./.#./###
J ..##/...#/...#/...#/#..#/#..#/.##.
K #..#/#..#/#.#./##../#.#./#..#/#..#
L #.../#.../#.../#.../#.../#.../####
M #...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#
N #..#/##.#/##.#/#.##/#.##/#..#/#..#
O .##./#..#/#..#/#..#/#..#/#..#/.##.
P ###./#..#/#..#/###./#.../#.../#...
Q .##./#..#/#..#/#..#/#..#/#.#./.#.#
R ###./#..#/#..#/###./#.#./#..#/#..#
S .###/#.../#.../.##./...#/...#/###.
T #####/..#../..#../..#../..#../..#../..#..
U #..#/#..#/#..#/#..#/#..#/#..#/.##.
V #...#/#...#/#...#/#...#/.#.#./.#.#./..#..
W #...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#
X #...#/#...#/.#.#./..#../.#.#./#...#/#...#
Y #...#/#...#/.#.#./..#../..#../..#../..#..
Z ####/...#/..#./.#../#.../#.../####
a ..../..../.##./...#/.###/#..#/.###
b #.../#.../###./#..#/#..#/#..#/###.
c .../.../.##/#../#../#../.##
d ...#/...#/.###/#..#/#..#/#..#/.###
e ..../..../.##./#..#/####/#.../.###
f .##/#../###/#../#../#../#..
g ..../..../.###/#..#/#..#/#..#/.###/...#/.##.
h #.../#.../###./#..#/#..#/#..#/#..#
i #/./#/#/#/#/#
j .#/../.#/.#/.#/.#/.#/.#/#.
k #.../#.../#..#/#.#./##../#.#./#..#
l #./#./#./#./#./#./.#
m ...../...../####./#.#.#/#.#.#/#.#.#/#.#.#
n ..../..../###./#..#/#..#/#..#/#..#
o ..../..../.##./#..#/#..#/#..#/.##.
p ..../..../###./#..#/#..#/#..#/###./#.../#...
q ..../..../.###/#..#/#..#/#..#/.###/...#/...#
r .../.../#.#/##./#../#../#..
s ..../..../.###/#.../.##./...#/###.
t #../#../###/#../#../#../.##
u ..../..../#..#/#..#/#..#/#..#/.###
v ...../...../#...#/#...#/.#.#./.#.#./..#..
w ...../...../#...#/#.#.#/#.#.#/#.#.#/.#.#.
x ..../..../#..#/#..#/.##./#..#/#..#
y ..../..../#..#/#..#/#..#/#..#/.###/...#/.##.
z ..../..../####/...#/.##./#.../####
0 .##./#..#/#..#/#..#/#..#/#..#/.##.
1 .#./##./.#./.#./.#./.#./###
2 .##./#..#/...#/..#./.#../#.../####
3 ###./...#/...#/.##./...#/...#/###.
4 #..#/#..#/#..#/####/...#/...#/...#
5 ####/#.../#.../###./...#/...#/###.
6 .##./#.../#.../###./#..#/#..#/.##.
7 ####/...#/...#/..#./..#./.#../.#..
8 .##./#..#/#..#/.##./#..#/#..#/.##.
9 .##./#..#/#..#/.###/...#/...#/.##.
. ./././././#/#
, ../../../../../.#/.#/#.
: ././#/#/./#/#
; ../../.#/.#/../.#/.#/#.
! #/#/#/#/#/./#
? ##./..#/..#/.#./.#./.../.#.
' #/#
" #.#/#.#
- .../.../.../###
+ ...../...../..#../..#../#####/..#../..#..
= .../.../.../###/.../###
_ ..../..../..../..../..../..../####
/ ..#/..#/.#./.#./.#./#../#..
\\ #../#../.#./.#./.#./..#/..#
( .#/#./#./#./#./#./.#
) #./.#/.#/.#/.#/.#/#.
[ ##/#./#./#./#./#./##
] ##/.#/.#/.#/.#/.#/##
{ .##/.#./.#./#../.#./.#./.##
} ##./.#./.#./..#/.#./.#./##.
< .../..#/.#./#../.#./..#
> .../#../.#./..#/.#./#..
| #/#/#/#/#/#/#
* .../#.#/.#./#.#
# .#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.
$ ..#../.####/#.#../.###./..#.#/####./..#..
% #...#/#..#./...#./..#../.#.../.#..#/#...#
& .##../#..#./#.#../.#.../#.#.#/#..#./.##.#
@ .###./#...#/#.###/#.#.#/#.###/#..../.###.
^ .#./#.#
` #./.#
~ ...../...../...../.#..#/#.##.
· ././././#
"""
CELL, EM = 100, 1000


def outlines(rows):
    """TrueType contours: corners only, with y going up from the baseline."""
    def cell(x, y):
        return int(0 <= y < len(rows) and 0 <= x < len(rows[y]) and rows[y][x] == "#")
    for ring in rings(1, cell, len(rows[0]), len(rows)):
        n = len(ring)
        yield [(x * CELL, (7 - y) * CELL) for i, (x, y) in enumerate(ring)
               if not ring[i - 1][0] == x == ring[(i + 1) % n][0] and not ring[i - 1][1] == y == ring[(i + 1) % n][1]]


def glyph(rows):
    contours = list(outlines(rows))
    points = [p for c in contours for p in c]
    if not points:
        return b"", 0, 0, (0, 0, 0, 0)
    xs, ys = zip(*points)
    box = min(xs), min(ys), max(xs), max(ys)
    data, end = struct.pack(">h4h", len(contours), *box), -1
    for c in contours:
        end += len(c)
        data += struct.pack(">H", end)
    data += struct.pack(">H", 0) + b"\x01" * len(points)  # no instructions; every point is on the curve
    for axis in (xs, ys):
        data += b"".join(struct.pack(">h", b - a) for a, b in zip((0, *axis), axis))
    return data + b"\0" * (-len(data) % 4), len(points), len(contours), box


letters = {" ": ["..."]}
for line in GLYPHS.strip().split("\n"):
    letter, rows = line[0], line[1:].replace("\\ ", " ").split()[0].split("/")
    assert letter not in letters and len({len(r) for r in rows}) == 1 and len(rows) <= 9, line
    letters[letter] = rows
assert {chr(c) for c in range(32, 127)} <= set(letters), {chr(c) for c in range(32, 127)} - set(letters)

codes = sorted(map(ord, letters))
drawings = [["###"] + ["#.#"] * 5 + ["###"]] + [letters[chr(c)] for c in codes]  # the first stands for missing letters
glyphs = [glyph(d) for d in drawings]
widths = [(len(d[0]) + 1) * CELL for d in drawings]
offsets = [0]
for g in glyphs:
    offsets.append(offsets[-1] + len(g[0]))
boxes = [g[3] for g in glyphs if g[1]]
box = min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)
count, up, down = len(glyphs), 800, 200

# Each letter is its own segment of the character map, plus the required last one.
segments = [(c, i + 1) for i, c in enumerate(codes)] + [(0xFFFF, 0)]
n = len(segments)
power = n.bit_length() - 1
cmap = struct.pack(">HHHHHHH", 4, 16 + 8 * n, 0, 2 * n, 2 << power, power, 2 * n - (2 << power))
cmap += b"".join(struct.pack(">H", c) for c, _ in segments) + b"\0\0" + b"".join(struct.pack(">H", c) for c, _ in segments)
cmap += b"".join(struct.pack(">H", (g - c) & 0xFFFF) for c, g in segments) + b"\0\0" * n
cmap = struct.pack(">HHHHL", 0, 1, 3, 1, 12) + cmap

names = {1: "WinRisk Pixel", 2: "Regular", 3: "WinRisk Pixel 1", 4: "WinRisk Pixel", 5: "Version 1.0", 6: "WinRiskPixel"}
text, records = b"", b""
for k, v in names.items():
    v = v.encode("utf-16-be")
    records += struct.pack(">6H", 3, 1, 0x409, k, len(v), len(text))
    text += v

tables = {
    "OS/2": struct.pack(">Hh3H10hh10s4L4s3H3h2H2L2h3H", 4, sum(widths) // count, 400, 5, 0,
                        500, 500, 0, 0, 500, 500, 0, 0, 100, 400, 0, b"\0" * 10, 1, 0, 0, 0, b"WRSK", 0x40,
                        codes[0], codes[-1], up, -down, 0, up, down, 1, 0, 500, 700, 0, 32, 1),
    "cmap": cmap,
    "glyf": b"".join(g[0] for g in glyphs),
    "head": struct.pack(">4L2H2q4h2H3h", 0x10000, 0x10000, 0, 0x5F0F3CF5, 3, EM, 0, 0, *box, 0, 8, 2, 1, 0),
    "hhea": struct.pack(">L3hH11hH", 0x10000, up, -down, 0, max(widths), 0, 0, box[2], 1, *[0] * 7, count),
    "hmtx": b"".join(struct.pack(">Hh", w, g[3][0]) for w, g in zip(widths, glyphs)),
    "loca": struct.pack(f">{len(offsets)}L", *offsets),
    "maxp": struct.pack(">L14H", 0x10000, count, max(g[1] for g in glyphs), max(g[2] for g in glyphs), 0, 0, 2, *[0] * 8),
    "name": struct.pack(">3H", 0, len(names), 6 + len(records)) + records + text,
    "post": struct.pack(">2L2h5L", 0x30000, 0, -100, 100, 0, 0, 0, 0, 0),
}


def total(data):
    data += b"\0" * (-len(data) % 4)
    return sum(struct.unpack(f">{len(data) // 4}L", data)) & 0xFFFFFFFF


power = len(tables).bit_length() - 1
header = struct.pack(">L4H", 0x10000, len(tables), 16 << power, power, 16 * len(tables) - (16 << power))
at, directory, body = len(header) + 16 * len(tables), b"", b""
for tag in sorted(tables):
    data = tables[tag]
    directory += tag.encode() + struct.pack(">3L", total(data), at + len(body), len(data))
    if tag == "head":
        head_at = at + len(body)
    body += data + b"\0" * (-len(data) % 4)
font = bytearray(header + directory + body)
struct.pack_into(">L", font, head_at + 8, (0xB1B0AFBA - total(bytes(font))) & 0xFFFFFFFF)
(ROOT / "src/ui/themes/shared/page/pixel.ttf").write_bytes(font)
print(count, "glyphs,", len(font) // 1024, "KB")
