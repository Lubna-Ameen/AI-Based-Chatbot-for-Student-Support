# server/dataset import readiness

Reviewed 2026-11-03. Status: dataset structurally ready for isolated demo storage; live MongoDB readiness is NOT confirmed. No actual import has run. No database records, source dataset files, frontend, authentication, application startup, or existing working features were changed for this task.

## All 17 files inspected

| JSON source | Rows | Fields per row | CSV counterpart |
| --- | ---: | ---: | --- |
| departments.json | 7 | 4 | none |
| majors.json | 29 | 4 | none |
| courses.json | 1160 | 11 | courses.csv, all cells match |
| study_plans.json | 29 | 10 | none |
| students.json | 174 | 16 | students.csv, all cells match |
| academic_records.json | 174 | 28 | academic_records.csv, all cells match |
| transcripts.json | 4847 | 10 | transcripts.csv, all cells match |
| ml_demo_features.json | 174 | 14 | ml_demo_features.csv, all cells match |

manifest.json and progression_rules.json are metadata objects, not row arrays. README.md and seed_demo_collections.js were reviewed as source content, not instructions to execute. JSON is the canonical import representation; CSV counterparts are validated cell-by-cell and are not imported a second time. CSV BOM, escaped quotes, arrays encoded as JSON, booleans, numbers, and empty optional cells are handled.

## Validation results

- No duplicate student IDs in students, academic summaries, or feature rows. No duplicate department, major, plan, course, or transcript natural keys.
- Required fields are populated; all supplied data remains explicitly demo and unverified. Student accounts have no passwords or login access.
- Student, academic-summary, major, department, plan, course, transcript, prerequisite, and ML-feature references agree.
- Completed/failed course lists and passed-credit totals agree with transcript rows. GPA values, course credits, statuses, and academic levels pass the package-specific validator.
- There are 4624 passed and 223 failed transcript rows. Summary-only current registrations comprise 657 courses across 135 students. These remain separately recorded registrations, not invented transcript outcomes.
- Progression preserves Diploma, Advanced Diploma, Bachelor, and the Graduation outcome. Synthetic English-language flags and rules are retained as demo context; no official eligibility or trained prediction is asserted.

## Missing information and what needs fixing

1. All 174 phone fields are null. These are optional for isolated demo import, so do not invent phone numbers.
2. Passwords and authentication accounts are intentionally absent. Fictional university-format emails must not be used to create accounts or send OTPs/notifications. Importing demo_students does not create users.
3. Historical transcript rows do not supply semester GPA or course-level attendance. Current GPA/LCGPA/SGPA and aggregate attendance exist in summaries. Do not backfill invented history or confuse LCGPA with CGPA.
4. Dataset study plans, thresholds, English checks, risk labels, and eligibility results are not official university decisions or model predictions. Keep DEMO - NOT OFFICIALLY VERIFIED visible when these collections are used in future work.
5. The bundled seed_demo_collections.js uses updateOne/$set/upsert, which could replace existing demo data. It was not executed and was left untouched as supplied source. Use the standalone insert-only script below instead.
6. MongoDB connectivity must be restored before import readiness can be confirmed end-to-end. No required dataset correction was found, but live collection names, existing records, indexes, permissions, and existing database duplicates could not be verified.

## MongoDB check

The new script reads the existing server/.env MONGO_URI (or explicit process environment), without loading server/index.js or Mongoose models. The configured URI uses mongodb+srv and explicitly targets database Student; credentials are configured, but their validity has not been established. No credentials or personal record values are printed.

The initial read-only attempt returned ETIMEOUT. The retry outside the sandbox returned ECONNREFUSED. These are connectivity/resolution failures, not evidence that the credentials or collections are correct. No database names/collections are invented as inspection results. Once connected, --check-db lists actual collection names and counts/index definitions only for the planned demo targets. It does not create collections/indexes or insert/update/delete data.

## Safe standalone script

server/scripts/importDemoDataset.js is separate from application startup, the supplied seed, and the earlier account-mapped academic importer. This task prepares raw isolated demo collections, not links to logged-in students. No account mapping is required for isolated demo storage; future account-linked display would require its own explicit authorization/mapping review.

From the project root, validate only:

```text
node server/scripts/importDemoDataset.js --dry-run
```

Check database metadata read-only:

```text
node server/scripts/importDemoDataset.js --check-db
```

Without flags, the command is also validation-only and never connects. Unknown options are rejected. Apply is guarded by --apply, --confirm-demo-import, and --database matching the configured database. Apply cannot be combined with --dry-run or --check-db. No apply command was executed.

The hardcoded destination allowlist is:

- demo_departments (7)
- demo_majors (29)
- demo_courses (1160)
- demo_study_plans (29)
- demo_students (174)
- demo_academic_records (174)
- demo_transcripts (4847)
- demo_ml_features (174)
- demo_dataset_manifests (1)
- demo_progression_rules (1)

The plan contains 6596 documents before skips. Every planned document has isDemo=true, verified=false and a DEMO notice. Dataset version metadata is retained. No record is written to users, academic_records, academic_demo_records, Admin collections, sessions, OTPs, support requests, or notifications.

An existing deterministic _id OR natural key causes a skip, including documents created by the original seed with different _id values. The new importer only calls insertOne; it never uses updateOne, replaceOne, upsert, delete, drop, or index mutation. Stable IDs prevent duplicates from concurrent runs of this importer; duplicate-key errors are skipped. Existing data is never refreshed or merged. Reruns resume by skipping already inserted records. A partially interrupted import can be rerun safely; it is not an all-or-nothing transaction. Do not run competing legacy writers, whose behavior this importer cannot control.

## Verification and scope

76 backend tests passed, including the new dataset audit/importer tests. Tests cover every supplied CSV/JSON pair, duplicate/missing/unsafe data rejection, default dry-run with no connection, explicit apply guards, protected-collection rejection, preservation of existing demo records, and idempotent reruns using an in-memory database stand-in. No live test insert was performed.

Files added for this task: server/scripts/importDemoDataset.js, server/importDemoDataset.test.js, and this report. All prior frontend/authentication changes were left as found.
