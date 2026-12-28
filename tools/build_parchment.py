#!/usr/bin/env python3
"""Builds src/ui/maps/parchment.ts by tracing a picture of a classic world map.

Usage: sips -s format bmp picture.webp --out picture.bmp
       python3 tools/build_parchment.py picture.bmp

The picture has the borders and names of the Traditional map. The WinRisk map changes both in central Asia.

Only the outlines are traced. The paper, colours and lettering are drawn by the game.
"""
import heapq, re, struct, sys

from tracing import LINKS, NAMES, NEUTRAL, SEA, smooth_map, write

SCALE, DROP = 0.8, 5  # 800 x 533 picture to the 640 x 436 board

data = open(sys.argv[1], "rb").read()
offset = struct.unpack_from("<I", data, 10)[0]
W, height, _, depth = struct.unpack_from("<iiHH", data, 18)
H = abs(height)
assert (W, H, depth) == (800, 533, 24), "expected the 800 x 533 picture as a 24-bit BMP"


# Coasts hidden behind the names of Great Britain, Japan and Indonesia.
HIDDEN = [
    [(307, 155), (297, 158), (290, 164), (288, 172)], [(332, 157), (340, 163), (347, 171)],
    [(730, 180), (724, 190), (719, 200)], [(748, 180), (750, 197)],
    [(633, 383), (640, 392), (648, 406)], [(647, 382), (648, 392), (653, 404)],
]
walls = set()
for line in HIDDEN:
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        for i in range(41):
            x, y = round(ax + (bx - ax) * i / 40), round(ay + (by - ay) * i / 40)
            walls |= {(x, y), (x + 1, y), (x, y + 1)}


def colour(x, y):
    """Blue, green, red."""
    row = y if height < 0 else H - 1 - y
    i = offset + row * ((W * 3 + 3) // 4 * 4) + x * 3
    return data[i:i + 3]


def darkness(x, y):
    return 255 if (x, y) in walls else 255 - sum(colour(x, y)) // 3


# Points known to be inside each territory, including its islands.
INSIDE = {
    0: [(45, 70)], 1: [(100, 85)], 2: [(270, 70)], 3: [(110, 108)], 4: [(165, 120)], 5: [(220, 115)],
    6: [(115, 160)], 7: [(190, 185)], 8: [(120, 240), (142, 285)], 9: [(170, 290)], 10: [(150, 330), (195, 395)],
    11: [(230, 330)], 12: [(195, 480)], 13: [(330, 95)], 14: [(385, 100), (418, 72), (400, 125), (424, 90)], 15: [(315, 135), (330, 178), (290, 185)],
    16: [(350, 215), (320, 265)], 17: [(395, 160)], 18: [(385, 215)], 19: [(480, 110), (430, 70)],
    20: [(360, 310)], 21: [(430, 300)], 22: [(450, 350)], 23: [(425, 390)], 24: [(425, 450)], 25: [(495, 490)],
    26: [(475, 250), (510, 330)], 27: [(530, 180)], 28: [(540, 110), (528, 50)], 29: [(600, 60)], 30: [(660, 45)],
    31: [(720, 45), (672, 100), (731, 115)], 32: [(650, 115)], 33: [(650, 170)], 34: [(740, 155), (738, 175), (720, 215)],
    35: [(620, 230)], 36: [(580, 260)], 37: [(645, 295)],
    38: [(617, 378), (645, 415), (667, 375), (693, 385), (668, 424)], 39: [(700, 358), (735, 390)],
    40: [(700, 490)], 41: [(760, 470)],
    # Seas closed off by land or by the picture's red-dotted routes.
    SEA: [(270, 220), (278, 160), (190, 80), (200, 95), (185, 100), (348, 133), (357, 149), (352, 165), (374, 142), (353, 163), (360, 165), (364, 166), (358, 168), (354, 180), (353, 172), (350, 188), (407, 132),
          (458, 83), (450, 226), (503, 226), (365, 250), (400, 259), (440, 275), (465, 319), (480, 350), (510, 291),
          (480, 450), (485, 430), (688, 374), (697, 402), (710, 405), (662, 414), (725, 140), (710, 172), (707, 192), (700, 110), (690, 207)],
}

# Flood outwards from the points, light areas first, so that regions meet on the dark outlines.
grid = [[None] * W for _ in range(H)]
queue, order = [], 0


def add(x, y, region, level):
    global order
    if 0 <= x < W and 0 <= y < H and grid[y][x] is None:
        grid[y][x] = region
        order += 1
        heapq.heappush(queue, (max(level, darkness(x, y)), order, x, y))


for region, points in INSIDE.items():
    for x, y in points:
        add(x, y, region, 0)
for x in range(W):
    add(x, 0, SEA, 0), add(x, H - 1, SEA, 0)
for y in range(H):
    add(0, y, SEA, 0), add(W - 1, y, SEA, 0)
while queue:
    level, _, x, y = heapq.heappop(queue)
    for a, b in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
        add(a, b, grid[y][x], level)

for y in range(145, 190):
    for x in range(155, 205):
        blue, _, red = colour(x, y)
        if blue > red + 40:
            grid[y][x] = NEUTRAL  # the Great Lakes

grids = {"traditional": [row[:] for row in grid], "winrisk": grid}

# In the picture Ural meets China. In WinRisk it meets Mongolia instead, so give Mongolia the land between them.
WEDGE = [(574, 184), (581, 168), (589, 160), (600, 168), (608, 178), (616, 178), (616, 196), (604, 190), (592, 190), (582, 185)]


def in_wedge(x, y):
    odd = False
    for (ax, ay), (bx, by) in zip(WEDGE, WEDGE[1:] + WEDGE[:1]):
        if (ay > y) != (by > y) and x < ax + (y - ay) * (bx - ax) / (by - ay):
            odd = not odd
    return odd


for y in range(160, 200):
    for x in range(570, 620):
        if grid[y][x] == 35 and in_wedge(x + 0.5, y + 0.5):
            grid[y][x] = 33
grid[184][576] = 27  # so the four corners meet at a point, and Ural and China share no border

# Where the picture draws its routes across water.
ROUTES = {
    (0, 31): ((20, 62), (774, 62)),  # off both sides
    (1, 2): ((198, 64), (240, 64)), (2, 4): ((240, 64), (165, 111)), (2, 5): ((240, 64), (217, 92)),
    (2, 13): ((288, 77), (315, 92)), (13, 14): ((343, 115), (368, 128)), (13, 15): ((343, 115), (332, 157)),
    (14, 15): ((368, 128), (332, 157)), (14, 17): ((368, 128), (371, 163)), (15, 17): ((332, 157), (371, 163)),
    (15, 16): ((327, 190), (328, 205)), (11, 20): ((293, 343), (311, 343)), (18, 20): ((381, 265), (378, 273)),
    (18, 21): ((416, 270), (424, 292)), (22, 26): ((470, 341), (483, 335)), (22, 25): ((488, 408), (494, 463)),
    (24, 25): ((459, 488), (494, 463)), (31, 34): ((707, 157), (731, 180)), (33, 34): ((695, 190), (731, 180)),
    (37, 38): ((669, 337), (674, 359)), (38, 39): ((674, 359), (704, 372)), (38, 40): ((691, 412), (699, 422)),
    (39, 40): ((704, 372), (699, 422)), (39, 41): ((704, 372), (718, 411)),
}


def place(path):
    return re.sub(r"(-?[\d.]+) (-?[\d.]+)", lambda m: f"{float(m[1]) * SCALE:.1f} {float(m[2]) * SCALE + DROP:.1f}", path).replace(".0", "")


def spot(x, y):
    return [round(x * SCALE, 1), round(y * SCALE + DROP, 1)]


# Army counter, then the middle of the first line of the name. | starts a new line.
LABELS = [
    ((47, 87), (43, 72), "Alaska"), ((84, 81), (136, 84), "Northwest Territory"), ((270, 67), (270, 49), "Greenland"),
    ((111, 129), (111, 111), "Alberta"), ((157, 112), (164, 134), "Ontario"), ((222, 140), (222, 122), "Quebec"),
    ((115, 196), (115, 178), "Western US"), ((171, 216), (175, 199), "Eastern US"), ((121, 243), (82, 262), "Central|America"),
    ((160, 301), (194, 303), "Venezuela"), ((168, 361), (195, 384), "Peru"), ((235, 371), (235, 353), "Brazil"),
    ((196, 454), (200, 436), "Argentina"), ((336, 102), (336, 84), "Iceland"), ((386, 109), (392, 57), "Scandinavia"),
    ((322, 166), (258, 160), "Great|Britain"), ((334, 268), (337, 244), "Western|Europe"), ((393, 162), (393, 181), "Northern|Europe"),
    ((415, 243), (397, 219), "Southern|Europe"), ((470, 150), (470, 132), "Ukraine"), ((368, 363), (368, 345), "North Africa"),
    ((412, 312), (438, 316), "Egypt"), ((468, 391), (470, 373), "East Africa"), ((424, 415), (424, 398), "Congo"),
    ((427, 484), (427, 466), "South Africa"), ((505, 477), (500, 522), "Madagascar"), ((484, 285), (484, 267), "Middle East"),
    ((536, 211), (536, 193), "Kazakhstan"), ((552, 146), (548, 121), "Yamal-|Nemets"), ((596, 98), (596, 80), "Taymyr"),
    ((660, 77), (660, 60), "Yakut"), ((722, 77), (724, 60), "Koryak"), ((645, 144), (648, 128), "Buryat"),
    ((655, 199), (655, 182), "Mongolia"), ((738, 190), (771, 194), "Japan"), ((630, 253), (630, 235), "China"),
    ((580, 295), (580, 277), "India"), ((650, 316), (645, 301), "Siam"), ((664, 388), (630, 445), "Indonesia"),
    ((713, 363), (738, 372), "New|Guinea"), ((688, 493), (688, 467), "Western|Australia"), ((758, 477), (752, 451), "Eastern|Australia"),
]
BOARD_NAMES = {27: "Afghanistan", 28: "Ural", 29: "Siberia", 30: "Yakutsk", 31: "Kamchatka", 32: "Irkutsk"}


def draw(world):
    art = smooth_map(grids[world], H, LINKS[world], ROUTES)
    texts = [text if world == "winrisk" else BOARD_NAMES.get(t, text) for t, (_, _, text) in enumerate(LABELS)]
    assert [text.replace("-|", "-").replace("|", " ") for text in texts] == NAMES[world], "names do not match the spec"
    for t, (counter, name, _), text in zip(art["territories"], LABELS, texts):
        t.update(path=place(t["path"]), label=spot(*counter), name=dict(at=spot(*name), lines=text.split("|")))
    art["neutral"], art["lines"] = place(art["neutral"]), place(art["lines"])
    return art


write("parchment", draw("winrisk"), draw("traditional"), "Traced from a picture of a classic world map. `lines` holds the sea routes.", "build_parchment.py")
