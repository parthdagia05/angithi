import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.update(TH_WARN="35", TH_DANGER="100", TH_CRITICAL="200")

from common.constants import status_for  # noqa: E402
from common.ingest import IngestError, validate_reading  # noqa: E402

NOW = 1_766_000_000


class Thresholds(unittest.TestCase):
    def test_edges(self):
        self.assertEqual(
            [status_for(x) for x in (0, 34.9, 35, 99.9, 100, 199.9, 200, 900)],
            ["safe", "safe", "warn", "warn", "danger", "danger", "critical", "critical"])


class Validate(unittest.TestCase):
    def ok(self, **kw):
        base = dict(device_id="room-01", ts=NOW, co_ppm=72.44, now=NOW)
        base.update(kw)
        return validate_reading(**base)

    def test_happy_path_rounds_one_decimal(self):
        r = self.ok()
        self.assertEqual((r["co_ppm"], r["ts"], r["source"]), (72.4, NOW, "sensor"))

    def test_ts_zero_or_insane_uses_receive_time(self):
        self.assertEqual(self.ok(ts=0)["ts"], NOW)
        self.assertEqual(self.ok(ts=NOW + 10 * 86400)["ts"], NOW)

    def test_rejects_bad_ppm(self):
        for bad in (-1, 5001, "12", None, True):
            with self.assertRaises(IngestError):
                self.ok(co_ppm=bad)

    def test_rejects_missing_device(self):
        with self.assertRaises(IngestError):
            self.ok(device_id="")

    def test_unknown_source_defaults_to_sensor(self):
        self.assertEqual(self.ok(source="weird")["source"], "sensor")
        self.assertEqual(self.ok(source="simulator")["source"], "simulator")


if __name__ == "__main__":
    unittest.main()
