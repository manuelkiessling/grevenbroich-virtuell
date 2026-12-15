"""Model the paper surface in metres, using the same datum for mesh and objects."""

import gzip
import json
from pathlib import Path
import subprocess
import shapely as geo
import struct
from collections import defaultdict

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import Delaunay

DATUM = 51.5  # NHN at the model courtyard
STEP = 4
TOLERANCE = 0.18  # maximum vertical error at the smoothed grid nodes


def read_heights(source, bounds):
    west, south, east, north = bounds
    tiles = []
    for n in range((north - 1) // 1000, south // 1000 - 1, -1):
        row = []
        for e in range(west // 1000, (east - 1) // 1000 + 1):
            name = f"dgm1_32_{e}_{n}_1_nw_2022.tif"
            path = source(
                name, "https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/" + name
            )
            with Image.open(path) as tile:
                if (
                    tile.size != (1000, 1000)
                    or tile.tag_v2[33550][:2] != (1, 1)
                    or tile.tag_v2[33922][3:5] != (e * 1000, (n + 1) * 1000)
                ):
                    raise ValueError(f"Unerwartetes DGM-Raster in {name}")
                row.append(np.asarray(tile))
        tiles.append(row)
    x, y = west % 1000, (-north) % 1000
    data = np.block(tiles)[y : y + north - south, x : x + east - west]
    if not np.all(np.isfinite(data) & (data > 0) & (data < 100)):
        raise ValueError("Fehlende oder ungültige Höhen im Stadtausschnitt")
    print(f"DGM1 · {data.size} Werte · {data.min():.2f} bis {data.max():.2f} m NHN")
    return data


def interpolate(mesh, heights, coords):
    cells = mesh.find_simplex(coords)
    if np.any(cells < 0):
        raise ValueError("Punkt außerhalb des Geländes")
    t = mesh.transform[cells]
    uv = np.einsum("ijk,ik->ij", t[:, :2], coords - t[:, 2])
    a, b, c = heights[mesh.simplices[cells]].T
    return cells, c + (a - c) * uv[:, 0] + (b - c) * uv[:, 1]


def simplify(points, heights, plinth):
    # Refit where needed. Insert only the worst sample of each triangle per
    # pass to avoid filling a mostly flat square with redundant points.
    selected = (points % 40 == 0).all(axis=1) | (plinth & (points % 8 == 0).all(axis=1))
    while True:
        mesh = Delaunay(points[selected])
        levels = heights[selected]
        cells, predicted = interpolate(mesh, levels, points)
        error = np.abs(predicted - heights)
        unsatisfied = np.flatnonzero(error > TOLERANCE)
        if not len(unsatisfied):
            return mesh, levels
        worst = unsatisfied[np.argsort(-error[unsatisfied], kind="stable")]
        _, first = np.unique(cells[worst], return_index=True)
        selected[worst[first]] = True


class Terrain:
    def __init__(self, source, bounds, anchor):
        west, south, east, north = bounds
        self.origin = np.array([west - anchor[0], anchor[1] - north])
        raw = read_heights(source, bounds)
        h, w = raw.shape
        # The TIFF samples are pixel centres. The cut sheet spans the
        # outer edges. Keep the bespoke castle on its own level plinth.
        z, x = np.ogrid[:h, :w]
        distance = np.hypot(
            np.maximum(0, abs(x + 0.5 + self.origin[0]) - 40),
            np.maximum(0, abs(z + 0.5 + self.origin[1]) - 30),
        )
        t = np.clip(distance / 10, 0, 1)
        self.field = ((gaussian_filter(raw, 1.8) - DATUM) * t * t * (3 - 2 * t) - (1 - t) / 32).astype(
            np.float32
        )
        grid = np.mgrid[0 : w + 1 : STEP, 0 : h + 1 : STEP].reshape(2, -1).T
        levels = map_coordinates(self.field, grid[:, ::-1].T - 0.5, order=1, mode="nearest")
        plinth = (np.abs(grid + self.origin) <= (42, 32)).all(axis=1)
        self.mesh, self.levels = simplify(grid, np.rint(levels * 32) / 32, plinth)
        self.points = self.mesh.points + self.origin
        print(f"Gelände · {len(self.points)} Stützpunkte · {len(self.mesh.simplices)} Dreiecke")

    def sample(self, coords):
        return interpolate(self.mesh, self.levels, np.asarray(coords) - self.origin)[1]

    def shade(self, size):
        # Bake continuous hill shading into the light map. Both renderers
        # then use the same soft light regardless of triangle density.
        dz, dx = np.gradient(self.field)
        hollow = gaussian_filter(self.field, 5) - self.field
        light = (1 + 1.12 * dx - 0.60 * dz) / np.sqrt(1 + dx * dx + dz * dz) - 1 - 0.11 * hollow
        soft = gaussian_filter(np.clip(light, -0.405, 0.14), 1.25)
        return np.asarray(Image.fromarray(soft).resize(size, Image.Resampling.BILINEAR))


# Every material has a real cut line. Positive and negative offsets make
# layered edges where sheets overlap or meet the recessed water surface.
papers = {
    "field": ("c6d679", 0),
    "garden": ("cfd98e", 0),
    "town": ("ecd5a2", 0),
    "park": ("a9c962", 0),
    "wood": ("8bb65a", 0),
    "tracks": ("d6bc92", 0),
    "bed": ("aec86a", 0),
    "square": ("f1d29e", 1),
    "path": ("ffe9bd", 2),
    "street": ("fce6bd", 2),
    "water": ("51acb7", -4),
    "rail": ("a88264", 4),
    "track": ("cd714f", 2),
    "pitch": ("91be58", 4),
    "line": ("fff2cb", 5),
}


def pieces(plots, bounds, rails, stadium):
    by_kind = defaultdict(list)
    for k, p, _ in plots:
        by_kind[k].append(p)
    for k in papers:
        if not by_kind[k]:
            continue
        region = geo.union_all(by_kind[k]).intersection(bounds).simplify(0.55)
        # Discard fragments smaller than the width of a cut.
        large = [p for p in geo.get_parts(region) if p.area > 3]
        if large:
            yield k, geo.union_all(large)
    railbed = geo.union_all(rails).intersection(bounds).simplify(0.35)
    yield "rail", railbed.buffer(1.05, quad_segs=1, join_style="mitre").intersection(bounds)
    if stadium:
        yield from stadium


def cuts(terrain, bounds, sheets):
    # Work in eighths of a metre and snap all shared lines together. Independent
    # triangulation per sheet would leave gaps along the banks and roads.
    lines = geo.union_all([bounds.boundary] + [p.boundary for _, p in sheets], grid_size=0.125)
    lines = geo.node(lines)
    pts, index = geo.get_coordinates(geo.get_parts(lines), return_index=True)
    nodes, inverse = np.unique(pts, axis=0, return_inverse=True)
    edges = np.column_stack([inverse[:-1], inverse[1:]])[index[1:] == index[:-1]]
    edges = np.unique(np.sort(edges, axis=1), axis=0)
    edges = edges[edges[:, 0] != edges[:, 1]]
    west, _, _, north = bounds.bounds
    origin = np.array([west, north])
    local = (nodes - origin) * [1, -1]
    terrain_xy = terrain.mesh.points
    candidates = origin + terrain_xy * [1, -1]
    tree = geo.STRtree(geo.get_parts(lines))
    close, _ = tree.query(geo.points(candidates), predicate="dwithin", distance=0.4)
    xy = np.concatenate((local, np.delete(terrain_xy, np.unique(close), axis=0)))
    payload = json.dumps(dict(points=np.rint(xy * 8).astype(int).tolist(), edges=edges.tolist()))
    faces = np.asarray(
        json.loads(
            subprocess.check_output(["node", Path(__file__).with_name("cuts.cjs")], input=payload, text=True)
        ),
        dtype=np.int32,
    )
    centers = xy[faces].mean(axis=1)
    x, z = (centers * [1, -1] + origin).T
    ids = np.zeros(len(faces), np.int16)
    for k, region in sheets:
        geo.prepare(region)
        ids[geo.contains_xy(region, x, z)] = list(papers).index(k)
    a, b, c = xy[faces].transpose(1, 0, 2)
    u, v = b - a, c - a
    area = np.abs(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]).sum() * 0.5
    if abs(area - bounds.area) > 0.001:
        raise ValueError(f"Offene Papierfläche · {area}")
    return xy, faces, ids, centers


def ground(terrain, bounds, sheets, path, emit):
    xy, faces, ids, centers = cuts(terrain, bounds, sheets)
    pos = xy + terrain.origin
    levels = np.rint(terrain.sample(pos) * 32).astype(int)
    verts = np.column_stack((pos[:, 0] * 32, levels, pos[:, 1] * 32)).astype(int)
    colors = [bytes.fromhex(tone) for tone, _ in papers.values()]
    steps = [level for _, level in papers.values()]
    blocks = defaultdict(list)
    seams = {}

    def point(index, lift):
        x, y, z = verts[index]
        return (int(x), int(y) + lift, int(z))

    for (a, b, c), i, cell in zip(faces, ids, (centers // 80).astype(int)):
        delta = steps[i]
        block = blocks[tuple(cell)]
        block.append((colors[i], [point(j, delta) for j in (a, b, c)]))
        for p, q in ((a, b), (b, c), (c, a)):
            edge = (min(p, q), max(p, q))
            if edge not in seams:
                seams[edge] = delta
                continue
            other = seams.pop(edge)
            if other == delta:
                continue
            lo, hi = sorted([other, delta])
            tint = bytes.fromhex("637f53" if lo < 0 else "be9261")
            block.append((tint, [point(p, lo), point(q, lo), point(q, hi), point(p, hi)]))
    # The remaining edges must lie on the outside of the board.
    for (a, b), delta in seams.items():
        if not np.any((xy[a] == xy[b]) & ((xy[a] == 0) | (xy[a] == np.array(terrain.field.shape[::-1])))):
            raise ValueError("Offene Schnittkante")
        x, y, z = np.array(point(a, delta)) / 32
        u, v, w = np.array(point(b, delta)) / 32
        cell = (*map(int, xy[a] // 80), 0)
        last = [(x, y, z), (u, v, w)]
        for low, tone in [
            ([(x, y - 2.8, z), (u, v - 2.8, w)], (166, 181, 74)),
            ([(x, y - 4.3, z), (u, v - 4.3, w)], (252, 219, 138)),
            ([(x, -14.8, z), (u, -14.8, w)], (199, 138, 82)),
            ([(x, -16, z), (u, -16, w)], (148, 89, 51)),
        ]:
            emit(cell, tone, [*last, *reversed(low)])
            last = low
    count = sum(len(poly) - 2 for block in blocks.values() for _, poly in block)
    with path.open("wb") as out, gzip.GzipFile(fileobj=out, filename="", mode="wb", mtime=0) as data:
        data.write(struct.pack("<4sII", b"GVT1", len(blocks), count))
        for key, polygons in sorted(blocks.items()):
            # Local indices keep the download small and avoid splitting shared edges.
            table = {}
            encoded = bytearray()
            for color, poly in polygons:
                encoded.extend(bytes([len(poly)]) + color)
                for vertex in poly:
                    encoded.extend(struct.pack("<H", table.setdefault(vertex, len(table))))
            data.write(struct.pack("<HH", len(table), len(polygons)))
            data.write(np.asarray(list(table), dtype="<i2").tobytes())
            data.write(encoded)
    print(f"Papierboden · {len(faces)} Flächen · {count} Dreiecke · {path.stat().st_size} Bytes")
