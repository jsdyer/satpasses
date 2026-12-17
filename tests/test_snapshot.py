"""Validate distributed data by identity and time before publishing."""
import json
import unittest
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from scripts.build import get_snapshot, snapshot

STAMP = datetime(2026,12,4,tzinfo=timezone.utc)
ORBIT = json.loads((Path(__file__).parent/'iss-vancouver.json').read_text())
# Artificial extra IDs exercise parser behaviour only.
ROWS = [dict(ORBIT, NORAD_CAT_ID=n) for n in (48274, 25544, 20580)]


class SnapshotTests(unittest.TestCase):
    def test_numeric_ids_and_naive_gp_times_are_normalized(self):
        rows = [dict(row, EPOCH=row['EPOCH'][:-1], NORAD_CAT_ID=str(row['NORAD_CAT_ID'])) for row in ROWS]
        result = snapshot(rows, STAMP)
        self.assertEqual(result['objects'][0]['omm'], ORBIT)
        self.assertEqual(result['retrieved'], '2026-12-04T00:00:00Z')

    def test_invalid_identity_epoch_frame_and_elements_are_rejected(self):
        for update in (dict(NORAD_CAT_ID=25544.1),dict(NORAD_CAT_ID='25544'),dict(EPOCH='2026-12-03'),
                       dict(EPOCH='2026-12-03T05:04:03-07:00'),dict(INCLINATION=181),dict(MEAN_ANOMALY=-5),
                       dict(MEAN_MOTION=True),dict(RA_OF_ASC_NODE=float('nan')),dict(TIME_SYSTEM='TAI'),
                       dict(MEAN_ELEMENT_THEORY='OTHER'),dict(REF_FRAME='ITRF')):
            with self.subTest(update=update), self.assertRaises(ValueError):
                snapshot([dict(ROWS[0], **update), *ROWS[1:]], STAMP)

    def test_duplicate_result_retains_dated_cache(self):
        import os
        with TemporaryDirectory() as directory:
            cache = Path(directory)
            path = cache / 'visual.json'
            path.write_text(json.dumps(ROWS))
            os.utime(path,(1,1))
            with patch('scripts.build.download',return_value=json.dumps([*ROWS,ORBIT]).encode()):
                result = get_snapshot(cache, None)
            self.assertEqual(result['retrieved'],'1970-01-01T00:00:01Z')
            self.assertEqual(json.loads(path.read_text()),ROWS)
