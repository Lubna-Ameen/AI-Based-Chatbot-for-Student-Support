# Section 5.1 implementation audit

Baseline inspection of the supplied requirement list, 27 November 2026. “Implemented” describes the code path. Live and automated evidence are recorded separately.

| ID | Requirement and priority | Baseline status | Evidence and outstanding verification |
| --- | --- | --- | --- |
| A M1F1 | Student registration · High | Implemented | Register → POST /register. Verify validation and session creation. |
| A M1F2 | Student and admin login · High | Implemented | Login and AdminAuth use separate session routes. Verify both roles. |
| A M1F3 | Help, About, Contact · High | Partial | About and Contact exist. Contact currently simulates local replies. Verify actual contact channels and discoverability. |
| A M1F4 | Forgot password · High | Implemented, live delivery pending | Forgot routes and reset-code mail transport exist. |
| A M1F5 | Reset password · High | Implemented, live delivery pending | Code verification and reset routes exist. Verify invalid/expired code and completed reset. |
| A M1F6 | Logout · High | Implemented | Separate student/admin logout. Verify revocation and navigation. |
| A M2F1 | Edit profile · High | Implemented | StudentDashboard and PUT /student/profile enforce editable fields. |
| A M2F2 | View AC Details · High | Meaning unconfirmed | Academic Courses and My Progress exist. Available repository diagrams do not establish the official expansion of AC. |
| A M3F1 | Responsive interface · High | Manually accepted for tested screens and widths | User-confirmed Student Dashboard at 320, 375, 390, 768 and 1024 px, and Admin Dashboard mobile navigation, sidebar and Reports at 390 px. |
| A M4F1 | Admin reports · High | Implemented | Overview, demo period and individual academic PDFs exist. Demo data must be labelled. Review 1 acceptance remains unverified. |
| A M4F2 | Student reports · High | Partial | My Progress displays authenticated data. No student report generation control found. |
| A M5F1 | OTP/email · High | Implemented, live delivery pending | Password recovery uses OTP. Registration and ordinary login remain separate. |
| A M6F1 | Interactive UI · High | Implemented, feature-specific checks pending | Dashboard navigation, form controls, status actions and error states. |
| A M7F1 | Authorized report export · High | Partial | Admin PDFs exist. Student export missing. |
| A M8F1 | Input validation · High | Implemented across principal forms | Frontend and API checks. Verify per-flow success and failure cases. |
| A M9F1 | Bilingual student chatbot · High | Implemented | Chatbot → authenticated /student/chatbot. Prior live GPA checks and automated route tests. |
| B M1F1 | PDF drag/drop · Additional | Implemented | Chatbot staging and authenticated PDF upload and extraction. |
| B M2F1 | Light/dark mode · Additional | Implemented | ThemeContext and ThemeToggle. |
| B M3F1 | Arabic/English interface · Additional | Partial | Chatbot bilingual with direction selection. Student and admin pages contain English-only interface text. |
| B M4F1 | Notifications/preferences · Additional | Partial | Student notification list and mark-read backed by student-scoped routes. No preferences controls found. |
| C M1F1 | Academic chatbot integration · AI | Implemented | Dashboard AI Guidance opens the chatbot. Academic calculations and approved evidence are integrated. |
| C M2F1 | Smart FAQ and suggested questions · AI | Missing | No suggested-question interaction found in the dashboard or chatbot. |

The supplied list contains no numbered figures, original tracing-sheet reference columns or reviewer feedback text. Existing analysis references are the named diagrams in `docs/uml/`. Status and evidence in this audit do not establish reviewer sign-off.

## Updated tracing sheet

Priority and descriptions are in the baseline table above. “Automated” means test fixtures or mocks. “Live API” means requests to the running application and its configured MongoDB with an existing demo student. Original published test IDs come from [TEST_CASE_RESULTS.md](TEST_CASE_RESULTS.md). New tests are identified by file and title until the test inventory is regenerated. Screen paths are implementation references. Official figure/table IDs and reviewer comments were unavailable.

| Module ID | Analysis reference | Screen or design reference | Test case and evidence | Implementation / review status |
| --- | --- | --- | --- | --- |
| A M1F1 | Use Case Diagram → Register | Student registration, /register | FE-025, BE-158, BE-188 | Implemented, automated. Live registration pending. |
| A M1F2 | Use Case Diagram → Login, Admin Login | /login, /admin/login | FE-004, FE-019, live student login HTTP 200 | Implemented. Admin live session acceptance pending. |
| A M1F3 | Official analysis reference unavailable | /about, /contact, dashboard Support Request Center | Contact links to existing account recovery, About, chatbot and support flow. FE-013 covers the existing support destination. | Implemented navigation. Browser acceptance pending. |
| A M1F4 | Use Case Diagram → Forgot Password | /forget-password | FE-032, FE-033 | Implemented, automated. Live SMTP delivery pending. |
| A M1F5 | Use Case Diagram → Verify Reset Code, Reset Password | /verify, /reset-password | FE-032, FE-034 | Implemented, automated. Live mailbox/reset pending. |
| A M1F6 | Official analysis reference unavailable | Student and admin logout controls | BE-271, BE-329. Live student logout HTTP 200, report request with revoked cookie HTTP 401. | Implemented. Admin live acceptance pending. |
| A M2F1 | Use Case Diagram → Student Dashboard | Dashboard My Profile | FE-026 and server/studentProfilePermissions.test.js | Implemented, automated. |
| A M2F2 | Use Case Diagram → View My Progress, if this is the intended feature | /my-progress and AcademicCourses | FE-006 and AcademicCourses.test.js | Official meaning of AC remains unverified. |
| A M3F1 | Official analysis reference unavailable | Student Dashboard and Admin Dashboard mobile navigation, sidebar and Reports | User-confirmed manual checks at the widths listed below. The focused automated run separately passed 23 frontend tests. | Manually accepted for the tested screens and widths. Wider application coverage remains unverified. |
| A M4F1 | Use Case Diagram → Generate Student Report | /admin/reports and /admin/academic-records | FE-080–FE-082, BE-211, BE-213, BE-214. Summary, semester and yearly PDF generation covered. Individual academic PDF wired and anonymous access tested in BE-252. | Report generation implemented. Semester/yearly use labelled demo records. Review 1 sign-off and live admin PDF rendering pending. |
| A M4F2 | Official analysis reference unavailable | /my-progress | portalCoverage.test.js, “student report exports the session record and prevents caching.” Live CSV HTTP 200 and demo label checked. | Implemented for available student academic records. |
| A M5F1 | Use Case Diagram → Verify Reset Code | Student password recovery | FE-032–FE-034 and server/index.test.js | Recovery OTP automated. Live email delivery pending. |
| A M6F1 | Use Case Diagram → Student Dashboard, Student Management | Portal forms, navigation and feedback controls | FE-013 and StudentDashboard.navigation.test.js | Implemented for tested flows. Broad visual/browser checks pending. |
| A M7F1 | Use Case Diagram → Generate Student Report | /my-progress, /admin/reports, /admin/academic-records | A M4F1/M4F2 evidence. Live student-cookie request for admin summary PDF HTTP 401. | Implemented student CSV and admin PDFs. Admin browser download pending. |
| A M8F1 | Use Case Diagram → Register, Login, Reset Password | Access, profile, support and chatbot forms | FE-002, FE-014–FE-017, BE-188, BE-226, studentProfilePermissions.test.js | Covered for the listed workflows. |
| A M9F1 | Use Case Diagram → Ask Chatbot Question | /chatbot | FE-012, FE-038, BE-327, bilingualAdvisor.test.js. Live registration answer HTTP 200. | Implemented. Offline bilingual model training is a separate deliverable. |
| B M1F1 | Use Case Diagram → Optionally upload PDF | /chatbot PDF drop zone | FE-040, FE-042, BE-226, BE-227. Live valid PDF HTTP 200 and invalid PDF HTTP 400. | Implemented for chatbot document context. Browser drag/drop acceptance pending. |
| B M2F1 | Official analysis reference unavailable | ThemeToggle | FE-047–FE-050 | Implemented, automated persistence. Visual acceptance pending. |
| B M3F1 | Official analysis reference unavailable | Student Portal and Admin Dashboard, including access forms and report controls | LanguageContext.test.js covers switching, direction, route persistence, registration messages, Arabic report choices and unchanged academic table values. See the B M3F1 implementation batch. | Scoped interface translation implemented. Browser acceptance and unknown server-message localization remain open. |
| B M4F1 | Use Case Diagram → View Notifications | /notifications | FE-043–FE-046, BE-263, Notifications.test.js unread-filter persistence. Live student notification list HTTP 200. | Student in-app notifications and browser-local display preference implemented. Admin notification delivery and channel preferences unavailable. |
| C M1F1 | Use Case Diagram → Ask Chatbot Question | Dashboard AI Guidance → /chatbot | A M9F1 evidence plus advisorRoutes.test.js | Integrated and tested. |
| C M2F1 | Official analysis reference unavailable | Dashboard Suggested questions → /chatbot#suggested-questions | Chatbot.test.js deep-link, prefill and explicit submit. bilingualAdvisor.test.js English/Arabic add/drop. Live suggested registration question returned registration guidance. | Implemented curated bilingual suggestions. Usage-based ranking has no verified frequency data. |

## Implementation batches

### B M3F1 Student Portal and Admin Dashboard multilingual interface

The shared language preference now applies to the student dashboard and admin navigation as well as the public entry forms. Language switching preserves the current route and sets the document language and direction to Arabic RTL or English LTR. Portal tables and lists use direction-aware alignment. Email addresses, report periods and mixed-language content retain their own text direction where needed.

| Portal area | Interface coverage reviewed and updated |
| --- | --- |
| Student access | Login, registration, password recovery, code verification, password reset and logout, including known form validation messages |
| Student dashboard | Navigation, profile and editing, academic overview, course tables, progress, recommendations, risk, alerts and academic support requests |
| Other student screens | My Progress, notifications, theme controls and chatbot interface controls |
| Admin access and navigation | Login, password recovery, password change and the shared admin sidebar |
| Admin dashboard | Overview, profile, student management, academic records, risk monitoring, support requests and summary, semester and yearly report controls |

Translations apply to interface copy and fixed status labels. Stored academic and student values, submitted text, notification body content, chatbot replies and generated report files retain their existing content. Unknown messages returned by the server are shown as received. Standard GPA acronyms and existing date formats are retained.

The final frontend run from `client` (`npm.cmd test -- --maxWorkers=2 --testTimeout=15000`) passed all 126 tests across 17 suites. The language tests check Arabic RTL and English LTR, language persistence through navigation, switching without leaving the route, registration validation updating without resubmission, all three Arabic report choices, and unchanged academic values in Arabic course tables. This run used automated component tests.

Browser acceptance is open for B M3F1. In each language, check the authenticated student and admin screens at desktop, tablet and mobile widths. Verify sidebar placement and mobile drawer behavior, form validation after a language switch, keyboard focus, mixed-direction table content and the three report controls. Confirm the language persists on refresh and when navigating between available portal pages.

Student Portal follow-up corrected the Arabic availability fallback, Level GPA and credits labels, recognized semester strings, and the reported department and specialization names. Localization happens at render time. English mode uses the original values and academic records remain unchanged. The focused language and course-table run passed 10 tests across two suites, including both directions and restoration of the original labels after switching to English. Full multilingual acceptance remains open pending an authenticated browser review. Unknown server messages and uncatalogued academic names can still appear as supplied.

The broader frontend rerun passed 66 tests across seven suites with one worker and a 45-second test timeout. The initial two-worker run timed out in one existing sidebar navigation test; that test passed on the rerun.

- **CAT A:** Added a session-scoped, non-cacheable CSV from the existing academic view and exposed it in My Progress. Fixed admin report network-error handling. Replaced simulated Contact chat with links to existing support routes. Files include `server/index.js`, `server/portalCoverage.test.js`, `MyProgress.js`, `AdminReports.js` and `Contact.js`.
- **CAT B:** Added persistent unread-only display and a portal language preference with document direction. Existing theme and PDF features were exercised. Files include `Notifications.js`, `Notifications.test.js`, `LanguageContext.js`, `LanguageContext.test.js`, `App.js`, `Navbar.js` and `StudentSidebar.js`. Full interface translation and viewport acceptance remain open.
- **CAT C:** Added dashboard navigation into curated editable suggestions and corrected add/drop intent coverage after a live failure. Files include `StudentDashboard.js`, `Chatbot.js`, `Chatbot.test.js`, `server/advisor/bilingual.js` and `server/bilingualAdvisor.test.js`.

## Verification run

- Backend: 382 passed across 16 Jest suites. New tests also assert foreign-email rejection on the student CSV route and successful PDF generation from an admin-selected verified record.
- Frontend: 121 passed across 17 Vitest suites. My Progress exposes the CSV link for available records and omits it for unavailable records.
- Live: frontend HTTP 200. The demo student logged in, downloaded the labelled CSV, listed notifications, uploaded a valid PDF and received HTTP 400 for an invalid PDF. The student session was denied the admin summary PDF. All four English suggestions reached their expected intents. The Arabic registration suggestion returned Arabic registration guidance. Logout revoked access to the report.
- Acceptance gaps: official AC definition and source figure IDs, reviewer sign-off, page-by-page Arabic translation, live admin acceptance with authorized credentials, live password recovery through an approved mailbox, and desktop/mobile visual browser acceptance.

## Follow-up acceptance evidence

### A M3F1 responsive follow-up and manual acceptance

| Tested screen or flow | Viewport widths | Evidence and result |
| --- | --- | --- |
| Student Dashboard | 320, 375, 390, 768 and 1024 px | The user manually tested these widths and confirmed that the final layouts work correctly. Accepted. |
| Admin Dashboard mobile navigation, sidebar and Reports | 390 px | The user manually tested these flows and confirmed that the final layout works correctly. Accepted. |

The acceptance above is based on the user's manual confirmation. No final-layout screenshots were supplied with that confirmation or independently reviewed for this update. Earlier automated tests and CSS reviews are supporting evidence. Acceptance applies only to the screens, flows and widths listed above.

The 1024 × 768 follow-up extends the content-sized welcome section and mixed-direction name treatment through 1100 px. At 961–1100 px the copy uses up to 40 rem of the available content width. Actions stay in a wrapping row with 44 px touch targets. The existing sidebar offset, campus image and desktop styling above 1100 px are preserved.

The focused run passed 23 tests across four suites. Dashboard component tests simulated 320, 375, 390, 768 and 1024 px, toggled the sidebar, and checked the isolated English name in the Arabic heading and all three action destinations in both sidebar states. These tests exercise component behavior.

The second mobile pass addressed the reported Arabic profile wrapping. At 320, 375 and 390 px, the reviewed CSS uses a one-column profile and edit form, a separate 44 px edit button row, and a header with the menu, logo and controls. At 768 and 1024 px it uses a two-column profile grid and reduces header crowding. Above 1100 px it retains the desktop arrangement. Names, program names and email addresses keep their original text with isolated direction.

An earlier run passed 18 tests across four Student Dashboard and language suites, including a long Arabic name and specialization, an LTR email inside the RTL view, and existing profile editing behavior. That run used CSS breakpoint review for width checks because the browser access host was unavailable and the existing Edge dashboard window was minimized.

At widths up to 620 px, the header uses the existing logo as the dashboard link and hides the long visual wordmark. The menu, theme, language and notification controls remain visible. Up to 700 px, the welcome copy and actions use tighter spacing and the action buttons wrap with a 44 px minimum height. Up to 960 px, the hero no longer reserves a minimum banner height. The desktop wordmark and hero rules remain in place. These are dashboard-specific CSS changes.

The focused Student Dashboard navigation and LanguageContext suites passed all nine tests. They cover navigation, language persistence and RTL/LTR direction. The 390 px, 768 px and desktop CSS paths were reviewed. The headless Edge check failed to produce layout measurements, so visual acceptance remains open. In an authenticated session, check Arabic and English at 390 × 844, 768 px and desktop. Confirm no horizontal overflow, correct header order and drawer behavior, and that all three welcome actions are reachable without excessive scrolling. Verify 390 × 844 on iPhone Safari if available.

### C M1F1 synthetic NLP shadow verification

The offline synthetic pilot trained on 80 authored questions and was evaluated on 20 authored questions. Its 100% synthetic holdout result is a pipeline smoke test. Authentic student benchmark acceptance and production readiness have not been established.

The optional observer requires both `NODE_ENV=development` and `NLP_SYNTHETIC_SHADOW=true`. It records sanitized local diagnostic events while the existing chatbot continues to own routing and responses. The authenticated demo smoke test compared five requests to the normal local API against an isolated shadow-enabled API. English, Arabic, Omani Arabic, graduation and punctuation-only requests all returned the same HTTP 200 body and advisor header. The real worker logged a registration prediction, a low-confidence support prediction, two outside-existing-route statuses, and one no-prediction status. The five relevant Jest suites passed all 144 tests. Shadow execution is verified in development. Genuine model acceptance remains open.

- Full suites: 382 backend tests passed across 16 suites and 123 frontend tests passed across 17 suites.
- Final focused frontend rerun after the last translation edits: 42 tests passed across three suites.

| Scope | Evidence from this follow-up | Open items |
| --- | --- | --- |
| A M1F2, A M4F1, A M7F1 | Live unauthenticated admin login with an empty payload returned HTTP 401. The authenticated demo student was denied the admin PDF with HTTP 401. The existing authenticated admin test fixtures exercise login and PDF bytes for summary, semester and yearly, and the individual academic report. | An authorized live admin session is needed for positive acceptance. The browser access host was unavailable and the native Edge inspection timed out, so actual browser PDF downloads remain unverified. |
| A M1F1, A M1F4/A M1F5, A M5F1 | Live empty registration, Forgot Password and reset requests each returned HTTP 400. Automated registration, reset-code verification and password reset use controlled test data and mocked mail delivery. No live account was created and no test email was sent. | Positive live acceptance requires a designated registration identity and an approved UTAS test mailbox. |
| A M2F2 | Rechecked the supplied wording, repository use case diagrams and final review traceability. The diagrams identify Academic Courses and My Progress as implemented screens but provide no authoritative expansion of AC. | Confirm the original tracing-sheet or design reference before reconciling this item. |
| A M3F1, B M3F1 | The language preference now covers primary headings and controls on student access/recovery forms, My Progress, admin login/recovery, reports and selected admin pages. Admin navigation includes a language switch. Logical CSS mirrors portal sidebar placement and content offset in RTL, including the closed drawer direction. Component tests verify document RTL/LTR, Arabic registration fields and all three Arabic report choices. | Viewport inspection at desktop, tablet and mobile sizes was blocked by browser access. Remaining untranslated secondary copy, server messages and screens keep full portal translation partial. |
| B M4F1 | The supplied requirement calls for receiving and viewing notifications and verification of supported preferences. The repository design specifies a student notifications page. Existing in-app delivery, mark-read, and browser-local unread preference cover the documented path. | No documented requirement for email/SMS choices, account synchronization of display preferences, or admin notification delivery was found. No new channel was added. |
| C M1F1/C M2F1 | Sent the four curated suggestions in both languages through a live authenticated demo session. All eight requests returned HTTP 200 with matching intent and language. The component suite checks deep-link entry, editable prefill and explicit authenticated submission. | Browser click-through remains unverified. |
