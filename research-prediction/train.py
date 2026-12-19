"""Evaluate UCI 697 and export a versioned, browser-readable fitted pipeline."""

import argparse
from collections import Counter
import csv
import hashlib
import io
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import StratifiedGroupKFold, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

VERSION = 'uci-697-v1'
SEED = 697
ARCHIVE_HASH = 'e90e55fd65ec462ae283ebeb2cca409319e3460ed898d8754f62fb35cc83a65d'
LABELS = ['Dropout', 'Enrolled', 'Graduate']
FIELDS = [f'Curricular units {semester} sem ({metric})'
          for semester in ('1st', '2nd')
          for metric in ('enrolled', 'approved', 'grade')]


def read_data(path):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != ARCHIVE_HASH:
        raise ValueError('Expected the pinned official UCI 697 ZIP archive')
    with ZipFile(io.BytesIO(raw)) as archive:
        csv_bytes = archive.read('data.csv')
    reader = csv.DictReader(io.StringIO(csv_bytes.decode('utf-8-sig')), delimiter=';')
    rows = list(reader)
    if len(reader.fieldnames) != 37 or len(rows) != 4424:
        raise ValueError('Unexpected UCI 697 dimensions')
    missing = sum(not value.strip() for row in rows for value in row.values())
    source_duplicates = len(rows) - len({tuple(row.values()) for row in rows})
    x = np.array([[float(row[field]) for field in FIELDS] for row in rows])
    y = np.array([row['Target'] for row in rows])
    if (missing or set(y) != set(LABELS) or not np.isfinite(x).all()
            or (x < 0).any() or (x[:, [2, 5]] > 20).any()):
        raise ValueError('Unexpected missing values, labels or feature ranges')
    quality = {'rows': len(rows), 'source_features': 36, 'blank_cells': missing,
               'full_row_duplicates': source_duplicates,
               'csv_sha256': hashlib.sha256(csv_bytes).hexdigest(),
               'feature_min': x.min(axis=0).tolist(), 'feature_max': x.max(axis=0).tolist()}
    return x, y, quality


def grouped_folds(x, y, groups, folds):
    split = StratifiedGroupKFold(n_splits=folds, shuffle=True, random_state=SEED)
    partitions = list(split.split(x, y, groups))
    for train, test in partitions:
        if set(groups[train]) & set(groups[test]) or set(y[test]) != set(LABELS):
            raise ValueError('Invalid stratified group split')
    return partitions


def evaluate(y, predicted):
    report = classification_report(y, predicted, labels=LABELS, output_dict=True, zero_division=0)
    return {'accuracy': accuracy_score(y, predicted), 'macro': report['macro avg'],
            'per_class': {label: report[label] for label in LABELS},
            'confusion_matrix': confusion_matrix(y, predicted, labels=LABELS).tolist()}


def export_pipeline(pipeline, x, y):
    scaler, classifier = pipeline.steps[0][1], pipeline.steps[1][1]
    preprocessing = {'mean': scaler.mean_.tolist(), 'scale': scaler.scale_.tolist()}
    if isinstance(classifier, LogisticRegression):
        model = {'type': 'logistic', 'weights': classifier.coef_.tolist(),
                 'intercept': classifier.intercept_.tolist()}
    else:
        tree = classifier.tree_
        model = {'type': 'tree', 'nodes': [
            [int(left), int(right), int(feature), float(threshold), int(np.argmax(values[0]))]
            for left, right, feature, threshold, values in zip(
                tree.children_left, tree.children_right, tree.feature, tree.threshold, tree.value)]}
    examples = []
    predictions = pipeline.predict(x)
    for label in LABELS:
        # Pick distinct held-out profiles by observed outcome, independent of correctness.
        index = next(i for i, actual in enumerate(y)
                     if actual == label and x[i].tolist() not in [row['values'] for row in examples])
        examples.append({'values': x[index].tolist(), 'observed': label,
                         'expected': str(predictions[index])})
    return {'version': VERSION, 'features': FIELDS, 'labels': LABELS,
            'preprocessing': preprocessing, 'model': model, 'examples': examples}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parent.parent)
    args = parser.parse_args()
    x, y, quality = read_data(args.archive)
    _, groups = np.unique(x, axis=0, return_inverse=True)
    quality['distinct_feature_profiles'] = len(set(groups))
    quality['conflicting_profiles'] = sum(
        len(set(y[groups == group])) > 1 for group in set(groups))
    train, test = next(iter(grouped_folds(x, y, groups, 5)))
    folds = grouped_folds(x[train], y[train], groups[train], 4)
    dummy = make_pipeline(ColumnTransformer([], remainder='passthrough'),
                          DummyClassifier(strategy='most_frequent'))
    candidates = {
        'majority_baseline': dummy,
        'balanced_logistic_regression': make_pipeline(
            StandardScaler(), LogisticRegression(max_iter=2000, class_weight='balanced')),
        'balanced_depth_5_tree': make_pipeline(
            StandardScaler(), DecisionTreeClassifier(
                max_depth=5, min_samples_leaf=20, class_weight='balanced', random_state=SEED)),
    }
    scores = {name: cross_val_score(model, x[train], y[train], cv=folds, scoring='f1_macro').tolist()
              for name, model in candidates.items()}
    selected = max((name for name in candidates if name != 'majority_baseline'),
                   key=lambda name: np.mean(scores[name]))
    metrics = {}
    for name, model in candidates.items():
        model.fit(x[train], y[train])
        metrics[name] = evaluate(y[test], model.predict(x[test]))
    if (np.mean(scores[selected]) <= np.mean(scores['majority_baseline'])
            or metrics[selected]['macro']['f1-score'] <= metrics['majority_baseline']['macro']['f1-score']):
        raise RuntimeError('Selected model did not outperform the majority baseline')
    report = {'version': VERSION, 'scikit_learn': sklearn.__version__, 'seed': SEED,
              'archive_sha256': ARCHIVE_HASH, 'quality': quality, 'labels': LABELS,
              'features': FIELDS, 'counts': dict(Counter(y)),
              'train_counts': dict(Counter(y[train])), 'test_counts': dict(Counter(y[test])),
              'training_cv_macro_f1': scores, 'selected': selected, 'holdout': metrics}
    artifact = export_pipeline(candidates[selected], x[test], y[test])
    for path, payload in (
        (args.output / 'research-prediction' / f'{VERSION}-evaluation.json', report),
        (args.output / 'client/src/components/StudentDashboard' / f'{VERSION}.json', artifact),
    ):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=False) + '\n',
                        encoding='utf-8')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
