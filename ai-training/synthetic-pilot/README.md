# Synthetic bilingual intent pilot

These 100 questions were AI-authored for a technical smoke test. No students, student identities, or consent records are represented. Every CSV row carries the `SYNTHETIC` review marker. IDs and source references are synthetic row identifiers.

`train.csv` has 80 rows and `evaluation.csv` has 20. Each contains an equal number of Arabic and English questions for `course_registration` and `academic_support`. Evaluation questions were drafted separately. The existing validator checks overlap in normalized text, source references, groups and character trigrams. That check does not establish semantic independence.

Run from the repository root in PowerShell with Python 3.12:

```powershell
python -m venv ai-training/.venv
& ai-training/.venv/Scripts/python.exe -m pip install -r ai-training/requirements.txt
$inputs = @(
    '--train', 'ai-training/synthetic-pilot/train.csv',
    '--evaluation', 'ai-training/synthetic-pilot/evaluation.csv',
    '--intents', 'course_registration', 'academic_support',
    '--synthetic-pilot'
)
& ai-training/.venv/Scripts/python.exe -B ai-training/train.py @inputs --validate-only
& ai-training/.venv/Scripts/python.exe -B ai-training/train.py @inputs --output ai-training/artifacts/synthetic-pilot-001
Get-Content -Raw -Encoding UTF8 ai-training/artifacts/synthetic-pilot-001/evaluation.json
```

Choose a fresh output directory for each run. The standard training command requires approved human provenance. The synthetic mode requires its separate CSV schema and marker and writes `dataset_kind: SYNTHETIC` in the evaluation report. The saved model is offline. Synthetic scores measure performance on these authored questions only and cannot establish accuracy on real student questions.

## Completed smoke test

The completed run is `ai-training/artifacts/synthetic-pilot-003/` (local, Git-ignored). Python 3.12.14 and scikit-learn 1.9.1 were used with seed 42. The initial workspace virtual-environment runs stalled during dependency loading and were stopped. The successful rerun used the same pinned dependencies copied out of the OneDrive workspace to a temporary directory with `robocopy`, then ran:

```powershell
$env:PYTHONPATH = Join-Path $env:TEMP 'utas-nlp-8444d8a0ee0e45239fa0b6f3c5a5bac5'
$env:OPENBLAS_NUM_THREADS = '1'
$runtime = "$env:USERPROFILE/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe"
& $runtime -B ai-training/train.py @inputs --output ai-training/artifacts/synthetic-pilot-003
'{"question":"Can a placement module be enrolled through the same portal as taught classes?"}' |
    & $runtime -B ai-training/predict.py --model ai-training/artifacts/synthetic-pilot-003/intent_model.joblib
```

The run measured 20/20 overall, 10/10 Arabic and 10/10 English. Precision, recall and F1 were 1.00 for both intents overall and in each language. The majority baseline was 10/20. The overall confusion matrix is `[[10, 0], [0, 10]]` and each language matrix is `[[5, 0], [0, 5]]`. Rows are true intents and columns are predicted intents, ordered `course_registration`, `academic_support`. The saved model reloaded successfully for offline prediction.
