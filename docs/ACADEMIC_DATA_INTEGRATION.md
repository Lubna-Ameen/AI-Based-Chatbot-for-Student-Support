# Academic data integration and import review

## Current source status

The supplied archive UTAS_Muscat_Synthetic_Dataset (1).zip has now been inspected read-only. It contains 174 synthetic students, 174 academic summaries, 1,160 courses, 29 study plans, 4,847 transcript rows, seven departments, 29 majors, and demo ML features/rules. All source records are explicitly DEMO and NOT OFFICIALLY VERIFIED. No source student has a login account. JSON is the canonical adapter input; duplicate CSV representations are not imported a second time.

The archive's seed_demo_collections.js was read as untrusted source material and was not executed. The separate project adapter/importer follows the user's insert-only requirements. All 174 normalized records passed schema validation in memory. No import, account mapping, or database record changes have been performed. A prior read-only Atlas inspection failed with ECONNREFUSED; live collection contents remain unconfirmed.

The remaining prerequisite is an explicit approved mapping of selected source DEMO student IDs to existing test account ObjectIds, followed by confirmation of the import strategy. See UTAS_DATASET_REVIEW.md for the reviewed field mapping and validation results.

## Account authorization

Login and registration keep their existing screens and routes and now issue an opaque HttpOnly SameSite=Lax student cookie. Only a hash of its random token is stored in student_sessions, with an eight-hour expiration and an account ObjectId. Sessions are invalid after password changes. Logout revokes the current session. Existing localStorage-only logins must sign in again.

All /student endpoints require a valid session. Personal queries derive identity from the session's users._id, never from an email or student ID supplied by the browser. Conflicting email arguments are rejected. Student IDs supplied during self-registration are not sufficient proof of a dataset-to-account relationship. /getUsers now requires the existing Admin session; the Admin Portal already uses /admin/students and its routes remain unchanged.

## Collections

- users: existing accounts; only whitelisted profile fields are returned to students.
- academic_records: existing academic data, joined by studentId referencing users._id. An existing record takes precedence over demo data, even if unverified.
- academic_demo_records: separate optional demo collection, joined by an explicitly approved account mapping. Does not overwrite academic_records or accounts.
- student_sessions: new hashed student session tokens and expiration; unrelated Admin sessions and OTP collections are unchanged.
- Existing support-request and notification collections continue to serve their existing routes behind student-session authorization. No import writes to them.

## Endpoints and UI

GET /student/me returns the session owner's profile, academic data, source provenance, and progress. GET /student/academic-progress returns the same progress source. The existing Academic Overview, My Progress, Academic Journey Map, GPA/credit summaries, AI Prediction, and Recommendations consume this response. AcademicCourses is one shared course-list component reused by Academic Overview and My Progress.

POST /student/chatbot uses only the authenticated owner's academic data and prefixes unverified/demo answers with the provenance label. PUT /student/profile can still edit only name and phone. POST /student/auth/logout revokes the authenticated session. Login, registration, logout, and existing student feature requests send credentials; no API route or page was renamed.

Academic stages remain Diploma, Advanced Diploma, Bachelor, Graduation. Imported data is always DEMO ? NOT OFFICIALLY VERIFIED; dataset presence, grades, and credit totals do not verify academic milestones. Recorded demo GPA and courses may be displayed with that source label while every academic milestone remains Not Verified. Missing values remain unavailable, not invented.

Course counts/credits use the last stored attempt for each normalized course code, so retakes do not double-count credits. The original semester/attempt history is retained. Semester arrays must be supplied in academic chronological order; source chronology must be inspected during mapping. GPA comes from recorded semester/cumulative GPA, not a fabricated calculation. A missing current GPA is not replaced by account-profile/demo estimates.

Remaining credits/course counts and graduation percentages require an explicitly verified academic record and study plan. Only completed courses belonging to that plan count toward its percentage. Credit percentage alone does not establish graduation/promotion eligibility. Official English-language, GPA, course, and other eligibility thresholds are not currently configured; no new thresholds are assumed. Predictions remain unavailable because no trained model is integrated. Recommendations are rules based on recorded registered/failed courses or missing verification and explain those reasons; they are not ML predictions.

## Proposed separate import process ? approval pending

1. Inspect the actual dataset headers, data types, source provenance, semester ordering, course statuses, duplicate/repeated rows, GPA scale, and stable source student identifiers.
2. Review an explicit mapping from each source student identifier to an existing users._id, using an authoritative roster or account-owner confirmation. Do not infer this from a name, email supplied by the browser, or self-entered studentId. Do not auto-create accounts.
3. Normalize JSON/CSV source data into the JSON contract below. The inspected package is handled by server/scripts/normalizeUtasDemo.js. It reads only the expected JSON files and never executes bundled scripts. CSV is not accepted directly because the archive already provides matching JSON datasets.
4. Run the default validation-only command. It validates all rows and Mongoose academic constraints and rejects unmapped students, unexpected verification/account fields, duplicate student mappings, duplicate source rows, duplicate courses per semester, invalid course statuses, negative credits, and invalid GPA types. It does not connect to MongoDB.
5. Review the validation report and confirm the import strategy and account mapping with the project owner. Only then may an operator use the explicit apply/confirmation options. This implementation has not executed them.
6. Apply preflights all mapped accounts before inserting any demo records. It inserts only into academic_demo_records, skips any account with an existing official or demo record, never updates a record, and uses the account ObjectId as the deterministic demo _id so concurrent reruns cannot duplicate its inserts. On interruption, rerun safely; completed inserts are skipped. It never writes accounts, official records, Admin data, OTPs, support requests, or documents.

Normalized records contain datasetStudentId, academicLevel, semesters, optional studyPlan, and an optional strictly validated demoSnapshot (attendance, warning text, and the demo English requirement status), matching the existing semester/course schema. All verification flags are set false by the importer. An example shape (illustration only, not an actual dataset):

```json
[{ "datasetStudentId": "SOURCE_STUDENT_KEY", "academicLevel": "Diploma", "semesters": [{ "semester": "SOURCE_SEMESTER", "cgpa": 3.2, "courses": [{ "courseCode": "SOURCE_CODE", "courseName": "SOURCE_NAME", "creditHours": 3, "status": "registered" }] }] }]
```

The approved mapping file is an array of objects with datasetStudentId and accountId. accountId must be an existing student account's MongoDB ObjectId. Keep the mapping and source data out of public frontend assets and source control.

From the project root, validate with:

```text
node server/scripts/importAcademicDemo.js normalized.json approved-mapping.json
```

The importer accepts --apply only together with --confirm-reviewed-import. These are operator actions after source/mapping approval, not startup tasks. There is no automatic import on server startup.

## Limitations and verification

Dataset-specific normalization is complete and schema-validated. Actual source-to-account mapping and import remain pending explicit account mapping and approval. Atlas data contents/provenance must be reviewed before calling legacy unlabelled records official. Pre-existing academic_records.verified flags are honored; importing does not set or upgrade them. A dataset's academic-level text may be retained as recorded data but does not establish eligibility.

Frontend unit tests, backend authorization/academic tests, and importer validation tests cover the integration without a live database. A frontend production build checks packaging. Deployment must restart the backend and frontend and users with previous local-only sessions must sign in again. Existing green-and-white classes and layouts are reused; no new page or duplicate academic journey implementation was added.
