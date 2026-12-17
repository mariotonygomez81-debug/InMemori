#!/usr/bin/env python3
"""Deterministic InMemori 80 mm QR plate generator.

The STL is a closed boundary mesh of a 3-layer voxel solid. XY pitch is 0.25 mm;
Z planes are exactly 0, 2.0, 2.2 and 3.2 mm, preserving the filament-pause plane.
"""
from __future__ import annotations

import argparse
import hashlib
import math
import struct
from collections import Counter
from pathlib import Path

import numpy as np
import segno
from shapely import constrained_delaunay_triangles
from shapely.geometry import Point, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

SIZE_MM = 80.0
PITCH = 0.25
GRID = 320
Z_PLANES = (0.0, 2.0, 2.2, 3.2)
QUIET_MM = 5.0
QR_BOX_MM = 60.0
QR_DATA_MM = 50.0
DOMAIN = "inmemori.ar"
PAUSE_Z_MM = 2.2


def qr_matrix(payload: str) -> list[list[bool]]:
    qr = segno.make(payload, error="H", micro=False)
    return [[bool(value) for value in row] for row in qr.matrix]


def _text_mask() -> np.ndarray:
    # Small deterministic 5x7 vector-like bitmap font; each pixel is 1 mm wide
    # after 4x scaling on the 0.25 mm manufacturing grid.
    glyphs = {
        "i": ("00100","00000","01100","00100","00100","00100","01110"),
        "n": ("00000","11010","10110","10110","10110","10110","10110"),
        "m": ("00000","11011","10101","10101","10101","10101","10101"),
        "e": ("00000","01110","10001","11111","10000","10001","01110"),
        "o": ("00000","01110","10001","10001","10001","10001","01110"),
        "r": ("00000","10110","11001","10000","10000","10000","10000"),
        "a": ("00000","01110","00001","01111","10001","10011","01101"),
        ".": ("00000","00000","00000","00000","00000","00100","00100"),
    }
    mask = np.zeros((GRID, GRID), dtype=np.bool_)
    scale = 4
    text_width = len(DOMAIN) * 5 * scale + (len(DOMAIN) - 1) * scale
    start_x = (GRID - text_width) // 2
    start_y = 280
    for index, char in enumerate(DOMAIN):
        pattern = glyphs[char]
        left = start_x + index * 6 * scale
        for row, bits in enumerate(pattern):
            for col, bit in enumerate(bits):
                if bit == "1":
                    y0 = start_y + row * scale
                    x0 = left + col * scale
                    mask[y0:y0 + scale, x0:x0 + scale] = True
    return mask


def _bridge_diagonal_contacts(mask: np.ndarray) -> np.ndarray:
    # Resolve checkerboard 2x2 contacts by adding a single 0.25 mm bridge pixel.
    # This preserves QR readability (H correction) and prevents vertex-only mesh joins.
    a, b = mask[:-1, :-1], mask[:-1, 1:]
    c, d = mask[1:, :-1], mask[1:, 1:]
    bridges = np.zeros_like(mask)
    bridges[:-1, 1:] |= a & d & ~b & ~c
    bridges[:-1, :-1] |= b & c & ~a & ~d
    return mask | bridges


def build_occupancy(payload: str) -> tuple[np.ndarray, list[list[bool]]]:
    matrix = qr_matrix(payload)
    # Occupancy has three non-uniform Z intervals: base, pause layer, top relief.
    solid = np.zeros((3, GRID, GRID), dtype=np.bool_)
    solid[0, :, :] = True
    corner_radius_mm = 3.0
    radius_px = round(corner_radius_mm / PITCH)
    for y in range(radius_px):
        for x in range(radius_px):
            if ((x + 0.5 - radius_px) ** 2 + (y + 0.5 - radius_px) ** 2) * PITCH ** 2 > corner_radius_mm ** 2:
                solid[0, y, x] = False
                solid[0, y, GRID - 1 - x] = False
                solid[0, GRID - 1 - y, x] = False
                solid[0, GRID - 1 - y, GRID - 1 - x] = False
    qr_mask = np.zeros((GRID, GRID), dtype=np.bool_)
    # QR matrix occupies 50 x 50 mm; a 5 mm quiet zone surrounds it inside 60 mm.
    data_px = round(QR_DATA_MM / PITCH)
    start_x = round(15.0 / PITCH)
    start_y = round(10.0 / PITCH)
    n = len(matrix)
    for py in range(data_px):
        my = min(n - 1, (py * n) // data_px)
        for px in range(data_px):
            mx = min(n - 1, (px * n) // data_px)
            if matrix[my][mx]:
                qr_mask[start_y + py, start_x + px] = True
    domain_mask = _text_mask()
    relief = _bridge_diagonal_contacts(qr_mask | domain_mask)
    solid[1, :, :] = relief
    solid[2, :, :] = relief
    return solid, matrix


def _quad_triangles(vertices: tuple[tuple[float, float, float], ...], normal: tuple[float, float, float]):
    a, b, c, d = vertices
    return ((a, b, c, normal), (a, c, d, normal))


def _row_runs(row: np.ndarray):
    padded = np.concatenate((np.array([False]), row, np.array([False])))
    changes = np.diff(padded.astype(np.int8))
    starts = np.flatnonzero(changes == 1)
    ends = np.flatnonzero(changes == -1)
    for left, right in zip(starts, ends):
        yield int(left), int(right)


def _iter_polygons(geometry):
    if geometry.geom_type == "Polygon":
        yield geometry
    elif hasattr(geometry, "geoms"):
        for child in geometry.geoms:
            yield from _iter_polygons(child)


def _base_shape():
    # Rounded 80 mm square, 3 mm radius, with exact 0..80 mm bounds.
    shape = box(3, 0, 77, 80).union(box(0, 3, 80, 77))
    for cx, cy in ((3,3),(77,3),(3,77),(77,77)):
        shape = shape.union(Point(cx, cy).buffer(3, resolution=16))
    return unary_union(shape)


def _relief_shape(mask: np.ndarray):
    rectangles = []
    for y, row in enumerate(mask):
        y0, y1 = y * PITCH, (y + 1) * PITCH
        for left, right in _row_runs(row):
            rectangles.append(box(left * PITCH, y0, right * PITCH, y1))
    if not rectangles:
        raise ValueError("QR and domain relief are empty")
    return unary_union(rectangles)


def _triangulated_faces(geometry, z: float, upward: bool):
    for polygon in _iter_polygons(geometry):
        for triangle in constrained_delaunay_triangles(polygon).geoms:
            coords = list(triangle.exterior.coords)[:3]
            a, b, c = [(float(x), float(y), z) for x, y in coords]
            signed_area = (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0])
            if signed_area < 0:
                b, c = c, b
            if not upward:
                b, c = c, b
            yield (a, b, c, (0,0,1 if upward else -1))


def _side_faces(geometry, z0: float, z1: float):
    for polygon in _iter_polygons(geometry):
        polygon = orient(polygon, sign=1.0)
        rings = [polygon.exterior, *polygon.interiors]
        for ring in rings:
            coords = list(ring.coords)
            for (x0,y0),(x1,y1) in zip(coords, coords[1:]):
                dx, dy = x1-x0, y1-y0
                if abs(dx) + abs(dy) <= 1e-9:
                    continue
                normal = (dy, -dx, 0)
                yield from _quad_triangles(
                    ((x0,y0,z0),(x1,y1,z0),(x1,y1,z1),(x0,y0,z1)), normal
                )


def surface_triangles(base_shape, relief_shape):
    # Triangulate exact 2D boundaries; raised islands are unioned before extrusion,
    # eliminating voxel T-junctions and keeping the binary STL compact.
    if not base_shape.covers(relief_shape):
        raise ValueError("QR relief lies outside the rounded plate")
    base_top = base_shape.difference(relief_shape)
    yield from _triangulated_faces(base_shape, Z_PLANES[0], upward=False)
    yield from _triangulated_faces(base_top, Z_PLANES[1], upward=True)
    yield from _triangulated_faces(relief_shape, Z_PLANES[3], upward=True)
    yield from _side_faces(base_shape, Z_PLANES[0], Z_PLANES[1])
    yield from _side_faces(relief_shape, Z_PLANES[1], Z_PLANES[3])


def write_binary_stl(path: Path, triangles) -> tuple[int, float, float]:
    count = 0
    volume = 0.0
    with path.open("wb") as output:
        output.write(b"InMemori QR plate | mm | 80x80 | Z0-3.2".ljust(80, b"\0"))
        output.write(struct.pack("<I", 0))
        for tri in triangles:
            points = np.asarray(tri[:3], dtype=np.float64)
            expected_normal = np.asarray(tri[3], dtype=np.float64)
            cross = np.cross(points[1] - points[0], points[2] - points[0])
            area2 = float(np.linalg.norm(cross))
            if not math.isfinite(area2) or area2 <= 1e-10:
                raise ValueError("Degenerate triangle detected")
            if float(np.dot(cross, expected_normal)) <= 0:
                raise ValueError("Triangle winding does not match its outward face normal")
            normal = cross / area2
            volume += float(np.dot(points[0], np.cross(points[1], points[2]))) / 6.0
            output.write(struct.pack("<12fH", *(normal.tolist() + points.flatten().tolist()), 0))
            count += 1
        output.seek(80)
        output.write(struct.pack("<I", count))
    if volume <= 0:
        raise ValueError("STL winding is not globally outward")
    return count, volume, path.stat().st_size


def validate_stl(path: Path, expected_volume: float) -> dict:
    data = path.read_bytes()
    if len(data) < 84:
        raise ValueError("STL header is incomplete")
    count = struct.unpack_from("<I", data, 80)[0]
    if len(data) != 84 + count * 50:
        raise ValueError("STL triangle count does not match file size")
    edge_counts: Counter = Counter()
    vertices = []
    volume = 0.0
    for index in range(count):
        offset = 84 + index * 50
        values = struct.unpack_from("<12fH", data, offset)
        normal = values[:3]
        points = np.asarray(values[3:12], dtype=np.float64).reshape(3, 3)
        cross = np.cross(points[1] - points[0], points[2] - points[0])
        norm = float(np.linalg.norm(cross))
        if norm <= 1e-10 or not np.isfinite(norm):
            raise ValueError("STL contains a degenerate triangle")
        if not np.all(np.isfinite(normal)) or abs(float(np.linalg.norm(normal)) - 1.0) > 1e-4:
            raise ValueError("STL contains invalid facet normals")
        if float(np.dot(cross, normal)) <= 0:
            raise ValueError("STL facet normal orientation is inconsistent")
        volume += float(np.dot(points[0], np.cross(points[1], points[2]))) / 6.0
        keys = [tuple(round(float(v), 5) for v in point) for point in points]
        vertices.extend(keys)
        for a, b in ((keys[0], keys[1]), (keys[1], keys[2]), (keys[2], keys[0])):
            edge_counts[tuple(sorted((a, b)))] += 1
    bad = [(edge, uses) for edge, uses in edge_counts.items() if uses != 2]
    if bad:
        raise ValueError(f"STL is not a closed 2-manifold: {len(bad)} boundary/nonmanifold edges; sample={bad[:12]}")
    xs = [v[0] for v in vertices]; ys = [v[1] for v in vertices]; zs = [v[2] for v in vertices]
    bounds = (min(xs), max(xs), min(ys), max(ys), min(zs), max(zs))
    expected_bounds = (0.0, 80.0, 0.0, 80.0, 0.0, 3.2)
    if any(not math.isclose(actual, expected, rel_tol=0.0, abs_tol=1e-5)
           for actual, expected in zip(bounds, expected_bounds)):
        raise ValueError(f"Unexpected STL dimensions: {bounds}")
    if volume <= 0:
        raise ValueError("STL has inward or inconsistent global winding")
    signed_volume = volume
    if abs(signed_volume - expected_volume) > max(0.05, expected_volume * 0.002):
        raise ValueError("STL volume does not match the voxel solid")
    return {"triangles": count, "watertight": True, "manifold": True,
            "bounds_mm": [0,80,0,80,0,3.2], "volume_mm3": round(signed_volume, 3),
            "units": "mm", "pause_z_mm": PAUSE_Z_MM}


def write_svg(path: Path, payload: str, matrix: list[list[bool]]) -> None:
    n = len(matrix)
    module = QR_DATA_MM / n
    parts = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<svg xmlns="http://www.w3.org/2000/svg" width="80mm" height="80mm" viewBox="0 0 80 80">',
        '<title>InMemori QR plate 80 x 80 mm</title>',
        '<desc>Vector review file. Solid base 2 mm, raised QR and inmemori.ar 1.2 mm; pause at Z 2.2 mm.</desc>',
        '<rect x="0" y="0" width="80" height="80" rx="3" ry="3" fill="#fff" stroke="#111" stroke-width=".2"/>',
        '<g fill="#000">',
    ]
    for row, values in enumerate(matrix):
        runs = []
        col = 0
        while col < n:
            if not values[col]:
                col += 1
                continue
            start = col
            while col < n and values[col]:
                col += 1
            runs.append((start, col - start))
        for start, length in runs:
            x = 15 + start * module
            y = 10 + row * module
            parts.append(f'<rect x="{x:.5f}" y="{y:.5f}" width="{length*module:.5f}" height="{module:.5f}"/>')
    parts.extend([
        '</g>',
        '<text x="40" y="75.5" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.6" font-weight="700">inmemori.ar</text>',
        '<text x="40" y="79" text-anchor="middle" font-family="Arial, sans-serif" font-size="1.2" fill="#555">80 × 80 mm · QR error correction H</text>',
        '</svg>',
    ])
    path.write_text("\n".join(parts), encoding="utf-8")


def generate(slug: str, output_dir: Path) -> dict:
    if not slug or len(slug) > 80 or any(c not in "abcdefghijklmnopqrstuvwxyz0123456789-" for c in slug):
        raise ValueError("Invalid memorial slug")
    output_dir.mkdir(parents=True, exist_ok=True)
    payload = f"https://inmemori.ar/m/{slug}"
    solid, matrix = build_occupancy(payload)
    base_shape = _base_shape()
    relief_shape = _relief_shape(solid[1])
    expected_volume = base_shape.area * 2.0 + relief_shape.area * 1.2
    stl_path = output_dir / "inmemori-qr-plate.stl"
    triangles, volume, stl_size_bytes = write_binary_stl(stl_path, surface_triangles(base_shape, relief_shape))
    validation = validate_stl(stl_path, expected_volume)
    svg_path = output_dir / "inmemori-qr-plate.svg"
    write_svg(svg_path, payload, matrix)
    return {
        "payload_sha256": hashlib.sha256(payload.encode()).hexdigest(),
        "stl_sha256": hashlib.sha256(stl_path.read_bytes()).hexdigest(),
        "stl_size_bytes": stl_size_bytes,
        "svg_sha256": hashlib.sha256(svg_path.read_bytes()).hexdigest(),
        "qr_error_correction": "H",
        "qr_matrix_modules": len(matrix),
        "quiet_zone_mm": QUIET_MM,
        "plate_mm": [80, 80],
        "corner_radius_mm": 3.0,
        "base_z_mm": [0, 2],
        "relief_z_mm": [2, 3.2],
        "pause_z_mm": PAUSE_Z_MM,
        "domain": DOMAIN,
        "validation": validation,
        "stl_path": str(stl_path),
        "svg_path": str(svg_path),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--slug", required=True)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()
    result = generate(args.slug, Path(args.output_dir))
    import json
    print(json.dumps(result))


if __name__ == "__main__":
    main()
