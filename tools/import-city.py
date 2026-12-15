"""Rebuild the miniature from NRW CityGML and ALKIS. See docs/innenstadt.md."""

from collections import defaultdict
from pathlib import Path
from math import hypot, sin, cos, pi
from random import Random
from urllib.request import urlretrieve
import gzip
import struct
import sys

from lxml import etree
import mapbox_earcut as earcut
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapely import Polygon, Point, box, STRtree, LineString
from terrain import Terrain, pieces, ground

OUT = Path("public/innenstadt")
CACHE = Path(sys.argv[1] if len(sys.argv) > 1 else "node_modules/.cache/grevenbroich/nrw")
OUT.mkdir(exist_ok=True, parents=True)
CACHE.mkdir(exist_ok=True, parents=True)
WEST, SOUTH, EAST, NORTH = 330420, 5661920, 331660, 5663040
X, Z = 331117, 5662166
bounds = box(WEST, SOUTH, EAST, NORTH)
castle = {"DENW32AL0000rrif", "DENW32AL0000rrid", "DENW32AL0000rrig", "DENW32AL0000rriB"}
rng = Random(1701)


def source(name, url):
    path = CACHE / name
    if not path.exists():
        print("Lade", name, flush=True)
        urlretrieve(url, path.with_suffix(".tmp"))
        path.with_suffix(".tmp").replace(path)
    return path


def survey(layer):
    service, ns = ("vereinfacht", "ave") if layer == "Nutzung" else ("aaa-modell-basiert", "adv")
    url = f"https://www.wfs.nrw.de/geobasis/wfs_nw_alkis_{service}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES={ns}:{layer}&SRSNAME=EPSG:25832&BBOX=330220,5661850,331880,5663080,EPSG:25832"
    data = etree.parse(source(layer + ".xml", url))
    for obj in data.findall(".//{*}" + layer):
        coord = [np.fromstring(p.text, sep=" ").reshape(-1, 2) for p in obj.findall(".//{*}posList")]
        yield obj, coord


# All miniature layers use the same local east/up/south basis as the palace.
def xyz(p, y=0):
    return p[0] - X, y, Z - p[1]


def color(tone, light=1):
    return tuple(min(255, round(int(tone[i : i + 2], 16) * light)) for i in [0, 2, 4])


terrain = Terrain(source, (WEST, SOUTH, EAST, NORTH), (X, Z))

# Group solid-colour paper by location. UVs only modulate the light on folds.
groups = defaultdict(bytearray)
limits = {}


def emit(cell, rgb, poly, uv=None):
    if uv is None:
        uv = [(249, 249)] * len(poly)
    group = groups[cell]
    group.extend(bytes([len(poly), *rgb]))
    rect = limits.setdefault(cell, [32767, 32767, -32768, -32768])
    for (x, y, z), (u, v) in zip(poly, uv):
        a, b, c = round(x * 32), round(y * 32), round(z * 32)
        rect[0] = min(rect[0], a)
        rect[1] = min(rect[1], c)
        rect[2] = max(rect[2], a)
        rect[3] = max(rect[3], c)
        group.extend(struct.pack("<hhhBB", a, b, c, u, v))


def surface(cell, rgb, p, coords):
    # Triangulate in the plane of the face, preserving slope and cutouts.
    if len(p) < 3:
        return
    # Cut a piece out of the same creased stock for each face. Use local
    # metre coordinates to keep the bend width independent of house size.
    us, vs = zip(*coords)
    scale = min(8, 248 / max(0.01, max(us) - min(us), max(vs) - min(vs)))
    u0 = (abs(p[0][0] * 31) % 1) * (248 - scale * (max(us) - min(us)))
    v0 = (abs(p[0][2] * 19) % 1) * (248 - scale * (max(vs) - min(vs)))
    tex = [(3 + round(u0 + (u - min(us)) * scale), 3 + round(v0 + (v - min(vs)) * scale)) for u, v in coords]
    if len(p) == 4:
        a, b, c, d = coords

        def side(i, j, k):
            return (j[0] - i[0]) * (k[1] - j[1]) - (j[1] - i[1]) * (k[0] - j[0])

        if side(a, b, c) * side(c, d, a) > 0 and side(b, c, d) * side(d, a, b) > 0:
            emit(cell, rgb, p, tex)
            return
    for tri in earcut.triangulate_float64(
        np.array(coords, dtype="float64"), np.array([len(p)], dtype="uint32")
    ).reshape(-1, 3):
        emit(cell, rgb, [p[j] for j in tri], [tex[j] for j in tri])


# The only ground texture is a monochrome light map. All land use is geometry.
S = 2.5
size = round((EAST - WEST) * S), round((NORTH - SOUTH) * S)


def xy(p):
    return round((p[0] - WEST) * S), round((NORTH - p[1]) * S)


def shape(d, path, fill):
    d.polygon([xy(p) for p in path], fill=fill)


def land(k, b):
    if b == "Begleitfläche Straßenverkehr":
        return "bed"
    if b == "Fußgängerzone":
        return "square"
    if b in ("Gewässerbegleitfläche", "Grünanlage", "Garten", "Park", "Kleingarten"):
        return "park"
    return {
        "Straßenverkehr": "street",
        "Weg": "path",
        "Platz": "square",
        "Wald": "wood",
        "Gehölz": "wood",
        "Bahnverkehr": "tracks",
        "Fließgewässer": "water",
        "Stehendes Gewässer": "water",
        "Sport-, Freizeit- und Erholungsfläche": "park",
        "Wohnbaufläche": "garden",
        "Fläche gemischter Nutzung": "town",
        "Fläche besonderer funktionaler Prägung": "town",
        "Industrie- und Gewerbefläche": "town",
    }.get(k, "field")


plots = []
for obj, coord in survey("Nutzung"):
    poly = Polygon(coord[0], coord[1:])
    if not poly.intersects(bounds):
        continue
    k = land(obj.findtext("{*}nutzart"), obj.findtext("{*}bez"))
    plots.append((k, poly, coord))
rails = [LineString(path) for _, lines in survey("AX_Gleis") for path in lines]
sports = []


def stadium(foot):
    rect = list(foot.minimum_rotated_rectangle.exterior.coords)
    a, b, c = rect[:3]
    if hypot(a[0] - b[0], a[1] - b[1]) < hypot(b[0] - c[0], b[1] - c[1]):
        a, b = b, c
    l = hypot(a[0] - b[0], a[1] - b[1])
    ux, uy = (b[0] - a[0]) / l, (b[1] - a[1]) / l

    def point(u, v):
        return foot.centroid.x + ux * u - uy * v, foot.centroid.y + uy * u + ux * v

    def oval(r):
        return Polygon(
            [
                point((42 if cos(i * pi / 24) >= 0 else -42) + r * cos(i * pi / 24), r * sin(i * pi / 24))
                for i in range(48)
            ]
        )

    sports.extend([("track", oval(39)), ("pitch", oval(31))])
    # Thin strips of ivory card for the boundary, midfield and centre circle.
    outline = LineString([point(u, v) for u, v in [(-50, -29), (50, -29), (50, 29), (-50, 29), (-50, -29)]])
    middle = LineString([point(0, -29), point(0, 29)])
    circle = Point(point(0, 0)).buffer(9, quad_segs=8).boundary
    strips = outline.buffer(0.35, join_style="mitre").union(middle.buffer(0.35)).union(circle.buffer(0.35))
    sports.append(("line", strips))


shadow = Image.new("L", size)
contact = Image.new("L", size)
sun = ImageDraw.Draw(shadow)
ao = ImageDraw.Draw(contact)


def cast(poly):
    shape(sun, [(X + x + 0.74 * y, Z - z + 0.38 * y) for x, y, z in poly], 255)


def positions(surface):
    return np.fromstring(surface.find(".//{*}posList").text, sep=" ").reshape(-1, 3)[:-1]


buildings = []


def building(b):
    ident = b.attrib.values()[0]
    use = b.findtext("{*}function", "")
    if not use.startswith("31001") and use != "51006_1442":
        return
    floors = [positions(q) for q in b.findall(".//{*}GroundSurface")]
    if not floors:
        return
    if not (WEST + 1 < floors[0][0][0] < EAST - 1 and SOUTH + 1 < floors[0][0][1] < NORTH - 1):
        return
    footprint = np.vstack(floors)
    if not (
        footprint[:, 0].min() > WEST + 1
        and footprint[:, 0].max() < EAST - 1
        and footprint[:, 1].min() > SOUTH + 1
        and footprint[:, 1].max() < NORTH - 1
    ):
        return
    if use == "51006_1442":
        field = Polygon(floors[0][:, :2])
        buildings.append(field)
        stadium(field)
        return
    base = footprint[:, 2].min()
    samples = terrain.sample([(e - X, Z - n) for e, n, _ in footprint])
    elevation = float(np.median(samples))
    # A single level for the whole building keeps roof pitches and wall
    # proportions. Tuck a short plinth below the lowest contact with land.
    foot = float(samples.min()) - 0.38
    area = 0
    for ring in floors:
        poly = Polygon(ring[:, :2])
        area += poly.area
        buildings.append(poly)
        shape(ao, ring, 255)
    x, z = footprint[0][:2]
    cell = (int(x - WEST) // 80, int(NORTH - z) // 80, 1 if area < 26 else 0)
    church = use == "31001_3041"
    wall = rng.choice(
        [
            "f7dbab",
            "fcdfaf",
            "fff0c9",
            "ffd592",
            "faa879",
            "f6b477",
            "e68d60",
            "efb89b",
            "f3cd9b",
            "f2d79c",
            "d97750",
            "f4ebcb",
            "ffebc5",
            "fff2ce",
        ]
    )
    roof = rng.choice(
        [
            "cb5334",
            "ec7041",
            "b24b34",
            "de5630",
            "dc693b",
            "bd5138",
            "547681",
            "476379",
            "5f797b",
            "436275",
            "9a5540",
            "db5d32",
        ]
    )
    if church:
        wall, roof = "d78351", "355971"
    if area > 1000:
        wall, roof = "f2c084", "638990"
    for typ in ["RoofSurface", "WallSurface"]:
        for face in b.findall(".//{*}" + typ):
            p = [xyz(q, max(0, q[2] - base)) for q in positions(face)]
            if len(p) < 3:
                continue
            cast(p)
            if ident in castle:
                continue
            p = [(x, foot if y < 0.01 and typ == "WallSurface" else y + elevation, z) for x, y, z in p]
            # Newell normal stays stable even with collinear vertices.
            nx = ny = nz = 0
            for (a, y, c), (d, e, f) in zip(p, p[1:] + p[:1]):
                nx += y * f - e * c
                ny += c * d - f * a
                nz += a * e - d * y
            norm = hypot(nx, ny, nz)
            if norm < 0.04:
                continue
            light = max(0, (-0.74 * nx + ny + 0.38 * nz) / (1.30 * norm))
            if typ == "RoofSurface":
                tone = (
                    roof
                    if abs(ny / norm) < 0.993 or church
                    else rng.choice(["93a9a0", "899691", "caa77c", "70888d", "a2b3a5"])
                )
                surface(cell, color(tone, 0.69 + 0.42 * light), p, [(x, z) for x, y, z in p])
            else:
                d = hypot(nx, nz)
                if d < 0.01:
                    continue
                along = [(x * nz - z * nx) / d for x, y, z in p]
                coords = list(zip(along, [y for x, y, z in p]))
                surface(cell, color(wall, 0.71 + 0.41 * light), p, coords)
    return ident


ids = set()
for e in [330, 331]:
    for n in [5661, 5662, 5663]:
        file = f"LoD2_32_{e}_{n}_1_NW.gml"
        path = source(file, "https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/" + file)
        for _, b in etree.iterparse(str(path), tag="{*}Building"):
            ident = building(b)
            if ident:
                ids.add(ident)
            b.clear()
assert castle <= ids
print(len(ids), "Gebäude, davon", len(castle), "im Schlossmodell", flush=True)

# Trees are designed paper cutouts, placed only in plausible open spaces.
search = STRtree(buildings)
tree_points = {}


def tree(x, z, r):
    a = rng.uniform(-1.25, 1.25)
    col = rng.choice(
        ["459067", "67a153", "659c3e", "82b54b", "3c8969", "acbe45", "40855a", "df9b32", "e6ae3b", "b3c84c"]
    )
    cell = int(x - WEST) // 80, int(NORTH - z) // 80, 0

    def q(u, v, bend=0):
        return x - X + r * (u * cos(a) + bend * sin(a)), r * v, Z - z + r * (bend * cos(a) - u * sin(a))

    base = terrain.sample([[x - X, Z - z]])[0]

    def place(poly):
        cast(poly)
        return [(u, base + (v if v > 0 else -0.45), w) for u, v, w in poly]

    trunk = [q(-0.115, 0), q(0.115, 0), q(0.115, 1.25), q(-0.115, 1.25)]
    emit(cell, color("75452d"), place(trunk))
    for sign in (-1, 1):
        crown = [
            q(sign * sin(i * pi / 6), 1.85 + cos(i * pi / 6), 0.02 - 0.17 * sin(i * pi / 6)) for i in range(7)
        ]
        crown = place(crown)
        rgb = color(col, 0.94 + 0.08 * sign)
        emit(cell, rgb, [crown[j] for j in [0, 1, 2, 3]])
        emit(cell, rgb, [crown[j] for j in [0, 3, 4, 5]])
        emit(cell, rgb, [crown[j] for j in [0, 5, 6]])


for k, poly, _ in plots:
    spacing = {"wood": 70, "park": 168, "garden": 410, "bed": 110, "field": 410, "town": 1200}.get(k)
    if not spacing:
        continue
    zone = poly.intersection(bounds)
    if zone.is_empty:
        continue
    a, b, c, d = zone.bounds
    for _ in range(round(2.4 * zone.area / spacing)):
        x, z = rng.uniform(a, c), rng.uniform(b, d)
        if not (WEST + 6 < x < EAST - 6 and SOUTH + 6 < z < NORTH - 6):
            continue
        if abs(x - X) < 43 and abs(z - Z) < 33:
            continue
        key = int(x / 7), int(z / 7)
        if key in tree_points:
            continue
        p = Point(x, z)
        if not zone.contains(p) or zone.boundary.distance(p) < 1.9:
            continue
        if len(search.query(p, predicate="dwithin", distance=4.8)):
            continue
        if any(
            hypot(x - u, z - v) < 7
            for i in range(-1, 2)
            for j in range(-1, 2)
            for u, v in [tree_points.get((key[0] + i, key[1] + j), (0, 0))]
        ):
            continue
        tree_points[key] = (x, z)
        tree(x, z, rng.uniform(3.2, 6) if k in ("wood", "park") else rng.uniform(2.4, 4.6))


def bridge(polygon):
    # The laser terrain goes under bridges. Derive a separate cardboard deck
    # from the cadastral footprint and the ground beyond its two ends.
    rect = np.array(polygon.minimum_rotated_rectangle.exterior.coords[:4])
    if np.linalg.norm(rect[1] - rect[0]) < np.linalg.norm(rect[2] - rect[1]):
        rect = np.roll(rect, -1, axis=0)
    direction = rect[1] - rect[0]
    direction /= np.linalg.norm(direction)
    half = np.linalg.norm(rect[2] - rect[1]) / 2
    first = (rect[0] + rect[3]) / 2 - 2 * direction
    last = (rect[1] + rect[2]) / 2 + 2 * direction
    cell = (int(polygon.centroid.x - WEST) // 80, int(NORTH - polygon.centroid.y) // 80, 0)

    def position(t, across):
        x, z = first + (last - first) * t + np.array([-direction[1], direction[0]]) * across
        return float(x - X), float(Z - z)

    # Terminate at the edge for a crossing cut by the board boundary.
    corners = [position(t, s) for t in (0, 1) for s in (-half, half)]
    if not all(WEST <= X + x <= EAST and SOUTH <= Z - z <= NORTH for x, z in corners):
        return False
    ends = terrain.sample(corners + [position(0, 0), position(1, 0)])
    start = max(ends[0], ends[1], ends[4]) + 0.12
    finish = max(ends[2], ends[3], ends[5]) + 0.12

    def q(t, across, h=0):
        x, z = position(t, across)
        return x, start + t * (finish - start) + 0.21 * sin(pi * t) + h, z

    for i in range(4):
        a, b = i / 4, (i + 1) / 4
        emit(cell, color("fad69e"), [q(a, -half), q(b, -half), q(b, half), q(a, half)])
        for sign in (-1, 1):
            u, v = half * sign, (half - 0.24) * sign
            emit(cell, color("955c41"), [q(a, u, -0.36), q(b, u, -0.36), q(b, u, 0.17), q(a, u, 0.17)])
            emit(cell, color("dda068"), [q(a, u, 0.17), q(b, u, 0.17), q(b, v, 0.17), q(a, v, 0.17)])
            emit(cell, color("b67950"), [q(a, v, 0.17), q(b, v, 0.17), q(b, v), q(a, v)])
    for t in (0, 1):
        emit(cell, color("ba845a"), [q(t, half), q(t, -half), q(t, -half, -1.3), q(t, half, -1.3)])
    shape(sun, [(x + 1.15, z - 0.64) for x, z in polygon.exterior.coords], 180)
    return True


sheets = list(pieces(plots, bounds, rails, sports))
bridges = 0
for obj, coord in survey("AX_BauwerkImVerkehrsbereich"):
    if obj.findtext("{*}bauwerksfunktion") != "1800":
        continue
    polygon = Polygon(coord[0])
    if not polygon.intersects(bounds):
        continue
    if bridge(polygon):
        bridges += 1
    else:
        sheets.append(("street", polygon.intersection(bounds)))
print(bridges, "Brücken")
ground(terrain, bounds, sheets, OUT / "gelaende.bin", emit)

# Combine soft directional shadows with narrow contact shadows. Keep the
# full-resolution light and folds on the palace in its own chart.
occ = np.array(contact.filter(ImageFilter.GaussianBlur(2.3 * S)), dtype=np.float32) / 255
shade = np.array(shadow.filter(ImageFilter.GaussianBlur(1.35 * S)), dtype=np.float32) / 255
light = (1 + terrain.shade(size)) * (1 - 0.34 * shade - 0.29 * occ)
image = np.clip(np.rint(224 * light), 0, 255).astype(np.uint8)
Image.fromarray(image).save(OUT / "licht.webp", quality=89, method=6)

with (OUT / "karton.bin").open("wb") as out:
    with gzip.GzipFile(fileobj=out, filename="", mode="wb", mtime=0) as data:
        data.write(struct.pack("<4sIII", b"GVP1", len(ids), len(tree_points), len(groups)))
        for key, chunk in sorted(groups.items(), key=lambda item: item[0][2]):
            data.write(struct.pack("<hhhhII", *limits[key], key[2], len(chunk)))
            data.write(chunk)
print(len(tree_points), "Bäume", len(groups), "Gruppen", sum(map(len, groups.values())), "Bytes")
mat = Image.new("L", (512, 482))
ImageDraw.Draw(mat).rectangle((42, 33, 485, 433), 132)
mat.filter(ImageFilter.GaussianBlur(12)).save(OUT / "schatten.png")
