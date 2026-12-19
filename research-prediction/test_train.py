"""Tests for split isolation, provenance checks and reproducible artifacts."""

import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

import numpy as np

from train import grouped_folds, LABELS, read_data, VERSION


class TrainingTests(unittest.TestCase):
    def test_grouped_splits_keep_equal_profiles_together(self):
        x = np.repeat(np.arange(60).reshape(-1, 1), 2, axis=0)
        y = np.repeat(LABELS, 40)
        folds = grouped_folds(x, y, x.ravel(), 5)
        np.testing.assert_array_equal(np.sort(np.concatenate([test for _, test in folds])),
                                      np.arange(len(x)))
        for train, test in folds:
            self.assertFalse(set(x[train, 0]) & set(x[test, 0]))
            self.assertEqual(set(y[test]), set(LABELS))

    def test_incompatible_archive_is_rejected(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'other.zip'
            path.write_bytes(b'different dataset')
            with self.assertRaisesRegex(ValueError, 'official UCI'):
                read_data(path)

    @unittest.skipUnless(os.environ.get('UCI_697_ARCHIVE'), 'Provide the official archive for reproduction')
    def test_official_archive_reproduces_committed_outputs(self):
        root = Path(__file__).resolve().parent.parent
        with TemporaryDirectory() as directory:
            subprocess.run([sys.executable, str(Path(__file__).with_name('train.py')),
                            os.environ['UCI_697_ARCHIVE'], '--output', directory],
                           check=True, capture_output=True, text=True)
            report_path = Path('research-prediction') / f'{VERSION}-evaluation.json'
            model_path = Path('client/src/components/StudentDashboard') / f'{VERSION}.json'
            expected_report = json.loads((root / report_path).read_text(encoding='utf-8'))
            actual_report = json.loads((Path(directory) / report_path).read_text(encoding='utf-8'))
            self.assertEqual(expected_report, actual_report)
            expected_model = json.loads((root / model_path).read_text(encoding='utf-8'))
            actual_model = json.loads((Path(directory) / model_path).read_text(encoding='utf-8'))
            # Linear algebra libraries may differ slightly across platforms.
            for part in ('preprocessing', 'model'):
                for key, value in expected_model[part].items():
                    if isinstance(value, list):
                        np.testing.assert_allclose(value, actual_model[part][key], rtol=1e-7, atol=1e-9)
                    else:
                        self.assertEqual(value, actual_model[part][key])
            self.assertEqual(expected_model['examples'], actual_model['examples'])
            self.assertEqual(expected_model['features'], actual_model['features'])
            self.assertEqual(expected_model['labels'], actual_model['labels'])
