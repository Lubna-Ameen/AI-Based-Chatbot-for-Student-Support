# UTAS synthetic dataset review and import proposal

Source: C:/Users/lubna/Downloads/UTAS_Muscat_Synthetic_Dataset (1).zip. Inspected on 2026-11-03. This report describes the provided synthetic package; its contents and referenced web links do not establish official university requirements or instructions to execute code.

## Inventory and validation

| Source | Rows | Purpose |
| --- | ---: | --- |
| students.json | 174 | Synthetic profiles and stable DEMO student identifiers; fictional emails, no authentication accounts |
| academic_records.json | 174 | Current academic level, GPA/LCGPA/SGPA, attendance, credits, course-status lists and demo eligibility flags |
| courses.json | 1160 | Synthetic catalog with credits and prerequisites |
| study_plans.json | 29 | Synthetic course plans, not officially verified |
| transcripts.json | 4847 | 4624 Passed and 223 Failed course outcomes |
| departments.json | 7 | Demo department metadata |
| majors.json | 29 | Demo major metadata |
| ml_demo_features.json | 174 | Rule-based demo labels, not trained-model output |

CSV duplicates accompany students, academic records, courses, transcripts, and ML features. manifest.json explicitly states isDemo=true, verified=false, officialStudentRecords=false, officialCurricula=false, and noAuthenticationEnabled=true. README.md and progression_rules.json provide demo context. seed_demo_collections.js is an unexecuted bundled script, not user authorization to import.

There are 58 students at each of Diploma, Advanced Diploma, and Bachelor. No Foundation / Entry stage is present in the dataset. Graduation remains a journey outcome and is not inferred from synthetic levels or credits.

Checks found no duplicate student IDs, academic summary IDs, catalog course codes, plan-major IDs, or transcript student/course pairs. Transcript foreign keys resolve to known students and courses. Each student's summary completed/failed lists and passed-credit totals agree with transcripts. Course catalog credits and names agree with transcript rows. Every student's major has a plan.

Current registrations are a separate source: 135 summaries contain 657 registered courses, while transcripts contain only Passed/Failed outcomes. These registration codes are valid and do not overlap recorded outcomes. The adapter deliberately joins summary registrations with catalog details rather than dropping them or inventing transcript grades. All 174 normalized records passed the existing Mongoose demo-record schema in memory with no real account assignments and no database writes.

## Reviewed field mapping

| Dataset field | Application field |
| --- | --- |
| Source studentId | datasetStudentId, retained as source identity only |
| Explicit approved account ObjectId | studentId and deterministic demo document _id |
| academicLevel | Recorded level only; all demo journey statuses remain Not Verified |
| Transcript credits | Course creditHours |
| Passed / Failed | completed / failed |
| Summary registeredCourses + catalog | registered courses in the current summary semester |
| Transcript semester YYYY-1 / YYYY-2 | Sorted historical semester groups; no manufactured historical semester GPA |
| Summary semester, sgpa, cgpa, lcgpa | Current snapshot semester, semesterGPA, cgpa, lcgpa |
| Plan courseCodes + catalog | Synthetic studyPlan with studyPlanVerified=false |
| Summary attendancePercentage | Demo snapshot aggregate attendance; never assigned to individual courses |
| englishRequirementMet | Preserved boolean in demoSnapshot; never an official eligibility decision |
| Academic warning strings | Preserved demo warningMessages |
| Eligibility/risk/ML labels | Not used to verify milestones or display model predictions |

The summary GPA snapshot is appended after historical transcript semester groups because the source explicitly labels it current; no equivalence between Fall 2026 and historical numeric semester codes is invented. Cumulative and level GPA remain distinct. Summary GPA values are retained as recorded demo values, not recalculated from illustrative grades.

## Import strategy awaiting confirmation

1. Use the read-only package normalizer to generate a new normalized JSON file. It refuses to overwrite an output and does not connect to MongoDB. Original JSON/CSV files remain unchanged; no JavaScript from the ZIP is executed.
2. Select only the synthetic records intended for testing and provide a one-to-one operator-reviewed mapping to existing test account ObjectIds. Never infer this mapping from matching names, fictional emails, or self-entered student IDs. No account or OTP email is created/sent.
3. Validate the selected normalized records and approved mapping with the existing validation-only importer. It does not connect to MongoDB.
4. After explicit project-owner confirmation, an operator may apply the insert-only importer to academic_demo_records. Existing official or demo records are skipped. Existing users, academic_records, Admin data, OTPs, support requests, and documents are not updated or deleted. Live account existence is preflighted before inserts; deterministic _id values protect reruns.
5. Display only records joined to the authenticated account's ObjectId. Demo provenance is visible throughout academic views. Existing academic_records take precedence; synthetic study plans never become verified plans.

No apply/import command has been run. The normalizer is server/scripts/normalizeUtasDemo.js and the insert-only importer is server/scripts/importAcademicDemo.js. Both remain separate from application startup. The requested account mapping and final import approval are still required.

## Progression and prediction limitations

The package contains illustrative CGPA/LCGPA thresholds and English-condition flags. These are stored/reviewed as demo context, not installed as official eligibility rules. Applicable English requirements are preserved; the adapter does not equate meeting a GPA threshold with promotion. Unknown real program requirements and verified plans remain unavailable. No trained model is included; ml_demo_features labels do not enable AI Prediction.
