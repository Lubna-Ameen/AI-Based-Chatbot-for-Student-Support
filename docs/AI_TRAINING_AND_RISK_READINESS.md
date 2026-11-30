# AI training and academic risk readiness

| Deliverable | Status | Eligible evidence |
| --- | --- | --- |
| Final bilingual chatbot intent model | Blocked | 0 verified training questions and 0 verified evaluation questions in the available project files |
| Student academic risk model | Blocked | 0 authorized, verified historical records supplied for training and 0 usable outcome labels |

No final model or evaluation artifact was created. Accuracy, precision, recall, F1 and confusion matrices are unavailable for both final models. The read-only database count attempt did not complete successfully. The risk counts describe eligible files available for this work and do not establish the contents of the live database.

## Chatbot

The existing `ai-training/` pipeline validates language, intent, provenance and split isolation. It fits word and character TF-IDF plus logistic regression and saves a trusted local joblib artifact and evaluation JSON with split hashes, class metrics and bilingual results. The two-intent template validation stopped with zero independent groups for each language and intent in both splits. The repository has no filled authentic data directory. The local 80/20 synthetic pilot and its development-only observer remain separate. Production routing still uses existing knowledge retrieval, context, GPA planning and rules.

Collect the approved, de-identified Arabic and English student questions described in [the existing collection guide](../ai-training/README.md). Freeze the independent split before fitting. For natural phrasing coverage, include authentic Omani Arabic, English and code-switching and group rephrasings or repeated questions. The first milestone needs 20 independent groups per intent/language combination for training and five for evaluation. Broader coverage needs separately collected examples and a new holdout. Before production activation, approve task and language coverage, per-intent acceptance thresholds and the fallback policy, then assess the candidate with authentic holdout and existing chatbot regression tests.

## Risk data and current integration

| Feature | What the repository can represent | Training evidence |
| --- | --- | --- |
| CGPA and LCGPA | Semester snapshots on academic records | No authorized historical export to establish coverage or timing |
| Attendance | Course-level percentages where recorded | No verified coverage estimate. Demo attendance is excluded |
| Passed and failed courses | Transcript attempt status | Derive counts using attempts available at the prediction cutoff |
| Completed and registered credits | Course credit hours and status | Aggregate as of the cutoff. Retain missing values when attempts are incomplete |
| Level, department and specialization | Academic record level and account program fields | Verify the historical value at the cutoff before use |
| Historical performance | Semester and course history in the academic schema | No approved dated feature/outcome extract available |
| Risk outcome | Existing active academic warnings and admin rule indicators serve monitoring | No approved later outcome definition or labels. The 174 synthetic dataset records and their rule-based demo bands are excluded |

The student profile API and existing admin risk route expose an unavailable risk status. The student dashboard uses its existing AI Prediction and Risk Status components and ignores legacy score/status text as prediction evidence. Verified admin indicators remain rule-based and separate from the ML column. Existing reports still describe available records and monitoring statistics. No predicted risk bands are emitted.

## Prepare the approved risk export

Use two UTF-8 JSONL files under the git-ignored `ai-training/data/` directory. Each row covers one student snapshot before the approved outcome horizon. Required fields are `student_group` (stable opaque ID), `feature_date` and `outcome_date` (ISO calendar dates), `outcome` (`at_risk` or `not_at_risk` under one approved definition), `outcome_definition_ref`, `authorization_ref`, `source_kind` (`verified_academic_record`) and `review` (`approved_deidentified`). Keep identities and authorization documents outside the files. Feature fields are `cgpa`, `lcgpa`, `attendance_percent`, `passed_courses`, `failed_courses`, `completed_credits`, `registered_credits`, `academic_level`, `department` and `specialization`. Omit missing features or set them to null. Neither an approval reference nor a declaration independently proves permission.

From `ai-training/`, run the preflight with the existing Python environment:

```powershell
.\.venv\Scripts\python.exe risk_preflight.py --train data/risk-train.jsonl --evaluation data/risk-evaluation.jsonl
```

The preflight validates numeric ranges, missing data, provenance declarations, outcome timing and definition consistency. It rejects duplicate snapshots, overlapping student groups and evaluation snapshots that begin before training outcomes finish. It reports aggregate coverage and separates metadata and labels from the allowlisted feature dictionary. It does not establish sample sufficiency or generate a model.

Before fitting, approve the actual outcome definition, forecast horizon, decision use, sample requirements, and minimum recall and precision for the at-risk class. Keep a later, student-disjoint holdout. Compare a majority baseline, class-weighted logistic regression and random forest with train-only imputation and category encoding and group-aware validation. Report accuracy, precision, recall, F1, and the confusion matrix with per-class support. Confirm the at-risk error tradeoff and performance on cohorts with adequate sample sizes. Save validated preprocessing and model artifacts with provenance. Assign Low, Medium or High categories only after the institution approves their meanings and operating thresholds.

## Verification

- Python preflight: three tests passed, using temporary fixtures for provenance declarations, missing or invalid values, feature separation and student/time leakage.
- Backend: 170 tests passed across six suites covering bilingual advisor routing, natural GPA questions and follow-ups, failed courses, prerequisites, student session isolation, disabled-model availability and student/admin API errors.
- Frontend: all 74 selected tests passed across separate runs. The broader rerun passed 71 assertions across five suites before a worker startup timeout for Admin Risk Monitoring. That suite passed its three tests separately using the threads pool. Two dashboard tests that timed out earlier passed on rerun.
- Model validation: the authentic NLP validator stopped on zero coverage. The risk preflight stopped on missing approved inputs. Neither command started training.
