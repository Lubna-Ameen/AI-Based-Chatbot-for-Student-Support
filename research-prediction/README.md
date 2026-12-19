# Research Prediction

`uci-697-v1` is a graduation-project research prototype for the UCI dataset. The browser runs the fitted model on the separate **External Research Data → UCI Research Prediction** page at `/my-progress/research/prediction`. The examples require no account data, separate login, uploads, database writes, or prediction endpoint.

The authenticated student dashboard's **AI Prediction** panel uses the existing `/student/me` response. It displays the signed-in student's recorded indicators and, for eligible Dataset 1 demo accounts, a separate rule-based estimate. No individual ML outcome is computed. See the [Dataset 1 assessment](../docs/DATASET1_DEMO_RISK.md).

## Source and suitability

Realinho, V., Vieira Martins, M., Machado, J., & Baptista, L. (2021). *Predict Students’ Dropout and Academic Success* [Dataset]. UCI Machine Learning Repository. The official archive is CC BY 4.0. The distributed model and three examples are adaptations using six source columns, and the examples are limited to those columns plus the observed outcome. [Dataset and DOI](https://doi.org/10.24432/C5MC89) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The outcome is recorded at the end of the normal course duration. Source counts are 1,421 Dropout (32.1%), 794 Enrolled (17.9%), and 2,209 Graduate (49.9%). The source reports preprocessing for anomalies, outliers and missing values. The pinned archive contains 4,424 rows and 36 features, with zero blank cells, zero exact full-row duplicates, and finite values for all six modeled features. The six features form 3,421 distinct profiles. Across 83 profiles, identical inputs have different outcomes.

These labels and first-year predictors are suitable for a retrospective three-class UCI experiment. The six modeled features are **curricular units enrolled**, **curricular units approved**, and **semester grade (0–20)** for each of semesters 1 and 2, in that order. Unit counts are nonnegative integers. The cutoff is the end of semester 2. The model excludes demographic data, nationality, disability indicators, age, socioeconomic data, financial status, course codes and all account identifiers. Grades and course loads can still reflect program rules, uneven access, accommodations, and grading practices. Low or zero activity can reflect different circumstances, including dropout already underway by the measurement cutoff. The dataset supplies no event timing to quantify that effect.

The institution, outcome definitions, course duration, grading and student mix can differ from UTAS. The holdout measures performance on the same source institution under a random group split. There is no cohort-time validation, subgroup fairness audit, external validation, or validation for UTAS students. The low Enrolled precision and recall limit individual interpretation. The model emits an outcome class without a probability or an academic risk band.

## Evaluation

Identical six-feature profiles stay together across the outer stratified group split and the four inner training folds. The held-out fold has 886 records, and the training portion has 3,538. Seed is 697. Standardization and class balancing are fit within each training fold. Mean training CV macro F1 selects the classifier before the holdout is scored. The artifact is saved after the selected candidate exceeds the majority baseline in both CV and held-out macro F1.

| Classifier | CV macro F1 | Test accuracy | Test macro precision | Test macro recall | Test macro F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Majority baseline | 0.2221 | 0.4989 | 0.1663 | 0.3333 | 0.2219 |
| Balanced logistic regression | 0.6554 | 0.7664 | 0.7264 | 0.7227 | 0.7190 |
| Balanced depth-5 decision tree | 0.6352 | 0.7664 | 0.7098 | 0.7027 | 0.7053 |

Selected model confusion matrix, with observed rows and predicted columns.

| Observed | Dropout | Enrolled | Graduate | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dropout | 213 | 58 | 14 | 0.8838 | 0.7474 | 0.8099 |
| Enrolled | 26 | 91 | 42 | 0.4252 | 0.5723 | 0.4879 |
| Graduate | 2 | 65 | 375 | 0.8701 | 0.8484 | 0.8591 |

Full metrics and split counts are in [the evaluation artifact](./uci-697-v1-evaluation.json).

## Reproduce and test

Download the original ZIP from the [UCI dataset page](https://archive.ics.uci.edu/dataset/697/predict). Run from the repository root with Python 3.12. Keep the archive out of version control. The training script checks its SHA-256 before opening it.

```powershell
python -m pip install -r research-prediction/requirements.txt
python research-prediction/train.py path/to/uci-697.zip
$env:UCI_697_ARCHIVE = "path/to/uci-697.zip"
python -m unittest discover -s research-prediction -v
npm --prefix client test -- --run ResearchPrediction AcademicAI
```

The trainer saves the [versioned pipeline](../client/src/components/StudentDashboard/uci-697-v1.json) with the exact feature order, fitted scaler, classifier coefficients and intercepts, label order, and three held-out examples. The browser evaluates the exported scaler and classifier locally and renders the result only after the user runs a selected compatible example. Changing the example clears the prior result. The recorded outcome is shown separately, including where the prediction differs. The frontend test checks browser inference against the scikit-learn outputs for all bundled examples, account separation, unsupported inputs and Arabic presentation. The optional archive-based Python test re-runs evaluation and compares the regenerated artifacts.
