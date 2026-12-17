import tempfile
import unittest
from pathlib import Path

from workers.generate_qr_plate import build_occupancy, generate, qr_matrix, validate_stl


class QrPlateGeneratorTests(unittest.TestCase):
    def test_qr_uses_h_and_matrix_is_square(self):
        matrix = qr_matrix("https://inmemori.ar/m/test-hito-035")
        self.assertGreaterEqual(len(matrix), 21)
        self.assertTrue(all(len(row) == len(matrix) for row in matrix))

    def test_geometry_and_artifacts_are_verified(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = generate("test-hito-035", Path(tmp))
            self.assertTrue(Path(result["stl_path"]).is_file())
            self.assertTrue(Path(result["svg_path"]).is_file())
            self.assertLess(result["stl_size_bytes"], 5 * 1024 * 1024)
            self.assertLess(result["svg_size_bytes"], 5 * 1024 * 1024)
            self.assertEqual(result["plate_mm"], [80, 80])
            self.assertEqual(result["corner_radius_mm"], 3.0)
            self.assertEqual(result["base_z_mm"], [0, 2])
            self.assertEqual(result["relief_z_mm"], [2, 3.2])
            self.assertEqual(result["pause_z_mm"], 2.2)
            self.assertEqual(result["quiet_zone_mm"], 5)
            solid, _ = build_occupancy("https://inmemori.ar/m/test-hito-035")
            self.assertFalse(bool(solid[0, 0, 0]))
            self.assertTrue(bool(solid[0, 12, 12]))
            self.assertTrue(result["validation"]["watertight"])
            self.assertTrue(result["validation"]["manifold"])
            self.assertGreater(result["validation"]["volume_mm3"], 0)
            svg = Path(result["svg_path"]).read_text()
            self.assertIn("inmemori.ar", svg)
            self.assertIn('width="80mm"', svg)

    def test_rejects_unsafe_slug(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                generate("../private", Path(tmp))


if __name__ == "__main__":
    unittest.main()
