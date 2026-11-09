# Semester automated testing review

Reviewed and executed on 8 November 2026 (Asia/Muscat).

All 22 pre-existing test files were retained and rerun: 9 frontend files and 13 backend files. The initial baseline passed 323 cases (73 frontend, 250 backend). No existing tests needed repair. StudentAcademicSupport.test.js was extended in place; six new frontend test files and one backend test file cover modules with missing dedicated coverage. The final suite adds 82 cases to that baseline.

The repository has no semester release tags or instructor table attachment identifying exactly which features were added this semester. The following inventory identifies currently implemented features and the coverage reviewed, rather than guessing their implementation dates. Existing uncommitted application changes were preserved.

| Portal / module | Implemented features and coverage |
| --- | --- |
| Student authentication | University-email registration, department selection, login, invalid credentials, legacy credential migration, reset OTP, reset token, email delivery failures, authenticated sessions, session expiry/password change, logout and origin restrictions. Existing App/index/studentAcademics/provisionDemoStudents tests reused. |
| Student dashboard / academics | Session-owned records, official record precedence, unverified DEMO fallback, missing metrics, four-stage journey, course outcomes, course expansion, remaining-course calculation and credit deduplication. Existing dashboard, journey, courses, remainingCourses and studentAcademics tests reused. |
| Student profile | Read-only academic identity fields, editable phone, cancel, server field permissions, invalid phone and academic year. Existing profile and permission tests reused; new profileValidation tests exercise valid and invalid boundaries. |
| Student AI advisor | Academic questions, multi-intent reasoning, GPA, retakes, prerequisites, registration, progression, warnings, missing-data handling, context isolation/clearing, authenticated PDF upload, invalid documents, escalation to support. Existing advisor, advisorRoutes, advisorProblems, Chatbot and App tests reused. |
| Student academic support | Email-only contact, authenticated registered address, legacy history, chatbot transfer and submission. Existing support suites reused and extended with invalid subject, insufficient detail, failed submission and retained input tests. |
| Student notifications | Existing support-status-to-notification integration retained. New component/API cases cover unread counts, mark-read success/failure, owner-filtered writes, foreign email denial, missing records, load errors and malformed cached identity. |
| Shared theme | New tests cover saved theme restoration, invalid saved values, persistent toggling and unavailable storage. |
| Admin authentication / navigation | Fixed admin identity, configured bcrypt credentials, session cookies, rate limits, reset email, dashboard navigation and CSRF. Existing App/index/adminLoginDiagnostics tests retained. New route-guard tests cover pending authorization, authorized content, public login and rejected sessions. |
| Admin students | Listing/detail, mapped department/program options, metadata editing, academic year, cancellation, locked fields, validation, audit and preservation of academic records. Existing suites retained. |
| Admin academic records | Semester/study-plan/warning tabs, validated record save, audit and invalid academic values. Existing App/index tests retained. |
| Admin reports | Verified summary/PDF, student PDF permission, DEMO semester/year reports, period discovery, missing DEMO rows and HTTP error propagation. Existing reports/API/index suites retained. |
| Admin risk monitoring | New component tests exercise healthy/monitor/critical labels, missing thresholds, no verified records and load failure; protected backend route included in access matrix. |
| Admin support requests | Existing API status-update/notification integration retained. New component tests cover save, failed save with prior status retained, and Refresh recovery; backend checks missing/invalid CSRF. |
| Admin profile / password / logout | Protected endpoints covered by anonymous-access matrix. New authenticated tests cover session-owned trimmed profile changes, overlong fields, failed writes, logout cookie/session revocation, incorrect current password, weak new password, bcrypt hash storage and revocation of all sessions after changing password. |
| Dataset utilities | Existing import, normalization and provisioning tests retain JSON/CSV integrity, dry-run, demo-only destination, duplicate/conflict protection, account-linkage, hash and rerun coverage. |

## Isolation and execution

Run both suites and regenerate the tables from the repository root:

```powershell
node scripts/testing/run.cjs
```

Individual commands:

```powershell
npm.cmd --prefix client test -- --run --reporter=json --outputFile=../docs/frontend-test-results.json
npm.cmd --prefix server test -- --runInBand --json --testLocationInResults --outputFile=../docs/backend-test-results.json
node scripts/testing/report.cjs
```

PowerShell blocks npm.ps1 on this machine; npm.cmd or the Node runner avoids changing execution policy. The runner deletes only the previous result artifact for the suite being started, preventing an interrupted launch from reusing stale Pass results.

Frontend tests mock Axios/adminApi and use jsdom storage. Backend HTTP tests import the Express app without starting its production listener and mock Mongoose model operations; dataset tests use in-memory fake databases, mocked file reads or temporary fixture directories. No live database connection, dataset import, provisioning command or real email delivery was run. Application functionality, UI assets and academic data were not edited for this work.

The CSV and Markdown tables contain one row per executed runner case, including parameterized cases. Test-specific actions and assertions come from the test source; shared setup hooks also apply. The JSON files preserve runner titles, status, timings and failures. The instructor's exact table was unavailable, so the requested columns are used with an additional source reference.

## Application bugs

No application bugs were demonstrated by the executed assertions. This does not establish that all application behavior is correct. No functionality was changed to obtain a passing result.

## Remaining verification limits

These are component, API and unit tests using mocks; no full browser-to-live-server end-to-end run was performed. Actual MongoDB casting/index behavior, SMTP delivery, real downloaded-PDF rendering and deployed browser cookies need separate integration acceptance testing. Admin profile/password forms have API coverage but no dedicated component tests. Theme tests check state and persistence, not visual design. Public informational pages and purely presentational dashboard widgets do not all have dedicated tests. No statement of complete line or branch coverage is made. These limitations are not counted as passed test cases.
