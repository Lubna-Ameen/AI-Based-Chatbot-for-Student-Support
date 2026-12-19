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
| A M2F1 | Edit profile · High | Manually Accepted | The user confirmed that a phone number edit saved successfully and persisted after page refresh. Acceptance covers phone number editing only. |
| A M2F2 | View Academic Details (AC Details) · High | Partially Completed | Academic Overview has a database-backed implementation. The live academic data source and official meaning of AC Details still require verification. |
| A M3F1 | Responsive interface · High | Manually accepted for tested screens and widths | User-confirmed Student Dashboard at 320, 375, 390, 768 and 1024 px, and Admin Dashboard mobile navigation, sidebar and Reports at 390 px. |
| A M4F1 | Admin Reports PDF Generation · High | Manually Accepted | The user confirmed that the Summary, Semester and Yearly PDFs were generated, downloaded and opened in the browser. Semester and Yearly use labeled DEMO data. Acceptance covers PDF generation and download only. Official academic data verification is outside this acceptance. |
| A M4F2 | Student reports · Low | Deferred / Out of Scope by project decision, pending supervisor approval | Students can view academic progress. Report generation and download are reserved for authorized admins. |
| A M5F1 | OTP/email · High | Implemented, live delivery pending | Password recovery uses OTP. Registration and ordinary login remain separate. |
| A M6F1 | Interactive UI · High | Implemented, feature-specific checks pending | Dashboard navigation, form controls, status actions and error states. |
| A M7F1 | Authorized report export · High | Partial | Authorized admins can export PDFs. Student report export is deferred under A M4F2, pending supervisor approval. |
| A M8F1 | Input validation · High | Implemented across principal forms | Frontend and API checks. Verify per-flow success and failure cases. |
| A M9F1 | Bilingual student chatbot · High | Implemented | Chatbot → authenticated /student/chatbot. Prior live GPA checks and automated route tests. |
| B M1F1 | PDF drag/drop · Additional | Implemented | Chatbot staging and authenticated PDF upload and extraction. |
| B M2F1 | Light/dark mode · Additional | Implemented | ThemeContext and ThemeToggle. |
| B M3F1 | Arabic/English interface · Additional | Partial | Chatbot bilingual with direction selection. Student and admin pages contain English-only interface text. |
| B M4F1 | Customizable Notifications · Additional | Partial | Account-scoped preferences and in-app support updates implemented. SMTP delivery requires authorized live verification. SMS is unavailable. |
| C M1F1 | Academic chatbot integration · AI | Implemented | Dashboard AI Guidance opens the chatbot. Academic calculations and approved evidence are integrated. |
| C M2F1 | Autocomplete and Suggestions · AI | Implemented | Local inline bilingual completion and existing Suggested Questions. Browser acceptance pending. |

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
| A M2F1 | Use Case Diagram → Student Dashboard | Dashboard My Profile | The user confirmed a successful phone number save and persistence after refresh. Existing automated evidence includes FE-026 and the student profile route tests in server/index.test.js. | Manually Accepted for phone number editing only. |
| A M2F2 | Use Case Diagram → View My Progress, if this is the intended feature | Academic Overview, /my-progress and AcademicCourses | FE-006 and AcademicCourses.test.js. The code reads academic data through the signed-in student's record lookup. | Partially Completed. The live data source and official AC Details definition remain unverified. |
| A M3F1 | Official analysis reference unavailable | Student Dashboard and Admin Dashboard mobile navigation, sidebar and Reports | User-confirmed manual checks at the widths listed below. The focused automated run separately passed 23 frontend tests. | Manually accepted for the tested screens and widths. Wider application coverage remains unverified. |
| A M4F1 | Use Case Diagram → Generate Student Report | /admin/reports and /admin/academic-records | Automated evidence: FE-080–FE-082, BE-211, BE-213 and BE-214 cover Summary, Semester and Yearly PDF generation. BE-252 covers anonymous access to the individual academic PDF. Manual evidence: the user confirmed all three Admin Reports PDFs downloaded and opened in the browser. | Manually Accepted for generation and download of the Summary, Semester and Yearly PDFs. Semester and Yearly use labeled DEMO data. Official academic data verification and Review 1 sign-off remain unverified. |
| A M4F2 | Official analysis reference unavailable | /my-progress | The CSV export link and dedicated endpoint were removed. Frontend tests cover academic progress display without a download link. The API regression checks that an authenticated request to the former CSV URL returns HTTP 404 without an attachment or academic record lookup. | Low Priority. Deferred / Out of Scope by project decision, pending supervisor approval. |
| A M5F1 | Use Case Diagram → Verify Reset Code | Student password recovery | FE-032–FE-034 and server/index.test.js | Recovery OTP automated. Live email delivery pending. |
| A M6F1 | Use Case Diagram → Student Dashboard, Student Management | Portal forms, navigation and feedback controls | FE-013 and StudentDashboard.navigation.test.js | Implemented for tested flows. Broad visual/browser checks pending. |
| A M7F1 | Use Case Diagram → Generate Student Report | /admin/reports, /admin/academic-records | A M4F1/M4F2 evidence. Live student-cookie request for admin summary PDF HTTP 401. A M4F1 records the user-confirmed admin downloads. | Admin PDF exports remain implemented. Student report exports are deferred under A M4F2, pending supervisor approval. |
| A M8F1 | Use Case Diagram → Register, Login, Reset Password | Access, profile, support and chatbot forms | FE-002, FE-014–FE-017, BE-188, BE-226, studentProfilePermissions.test.js | Covered for the listed workflows. |
| A M9F1 | Use Case Diagram → Ask Chatbot Question | /chatbot | FE-012, FE-038, BE-327, bilingualAdvisor.test.js. Live registration answer HTTP 200. | Implemented. Offline bilingual model training is a separate deliverable. |
| B M1F1 | Use Case Diagram → Optionally upload PDF | /chatbot PDF drop zone | FE-040, FE-042, BE-226, BE-227. Live valid PDF HTTP 200 and invalid PDF HTTP 400. | Implemented for chatbot document context. Browser drag/drop acceptance pending. |
| B M2F1 | Official analysis reference unavailable | ThemeToggle | FE-047–FE-050 | Implemented, automated persistence. Visual acceptance pending. |
| B M3F1 | Official analysis reference unavailable | Student Portal and Admin Dashboard, including access forms and report controls | LanguageContext.test.js covers switching, direction, route persistence, registration messages, Arabic report choices and unchanged academic table values. See the B M3F1 implementation batch. | Scoped interface translation implemented. Browser acceptance and unknown server-message localization remain open. |
| B M4F1 | Use Case Diagram → View Notifications | /notifications | Notifications.test.js covers loading, saving, channel availability, unread filtering and Mark as Read. notificationPreferences.test.js covers account isolation, unauthorized requests, consent, verified destinations, SMTP failure and duplicate submissions with fixtures. | Choices are stored on the authenticated student account. Support request status changes honor the in-app and category settings. SMTP delivery is implemented for opted-in, verified UTAS accounts and awaits authorized live verification. SMS is disabled. |
| C M1F1 | Use Case Diagram → Ask Chatbot Question | Dashboard AI Guidance → /chatbot | A M9F1 evidence plus advisorRoutes.test.js | Integrated and tested. |
| C M2F1 | Official analysis reference unavailable | /chatbot and /chatbot#suggested-questions | Chatbot.test.js covers English, Arabic, mixed-language and multiline completion, Tab, Escape, caret movement, explicit acceptance and no chat request during typing. Existing deep-link, prefill and submit tests remain. | One local ghost completion at the end of the input. Tab accepts, Escape dismisses and an accessible button provides touch acceptance. |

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

- **CAT A:** An earlier batch added a student CSV, later removed under the A M4F2 scope decision. That batch also fixed admin report network-error handling and replaced simulated Contact chat with links to existing support routes. Files include `server/index.js`, `server/portalCoverage.test.js`, `MyProgress.js`, `AdminReports.js` and `Contact.js`.
- **CAT B:** Added persistent unread-only display and a portal language preference with document direction. Existing theme and PDF features were exercised. Files include `Notifications.js`, `Notifications.test.js`, `LanguageContext.js`, `LanguageContext.test.js`, `App.js`, `Navbar.js` and `StudentSidebar.js`. Full interface translation and viewport acceptance remain open.
- **CAT C:** Added dashboard navigation into curated editable suggestions and corrected add/drop intent coverage after a live failure. Files include `StudentDashboard.js`, `Chatbot.js`, `Chatbot.test.js`, `server/advisor/bilingual.js` and `server/bilingualAdvisor.test.js`.

## Historical verification run before the A M4F2 scope change

- Backend: 382 passed across 16 Jest suites. New tests also assert foreign-email rejection on the student CSV route and successful PDF generation from an admin-selected verified record.
- Frontend: 121 passed across 17 Vitest suites. My Progress exposes the CSV link for available records and omits it for unavailable records.
- Live: frontend HTTP 200. The demo student logged in, downloaded the labelled CSV, listed notifications, uploaded a valid PDF and received HTTP 400 for an invalid PDF. The student session was denied the admin summary PDF. All four English suggestions reached their expected intents. The Arabic registration suggestion returned Arabic registration guidance. Logout revoked access to the report.
- Acceptance gaps: official AC definition and source figure IDs, reviewer sign-off, page-by-page Arabic translation, live admin acceptance with authorized credentials, live password recovery through an approved mailbox, and desktop/mobile visual browser acceptance.

## Follow-up acceptance evidence

### A M4F2 student reports scope decision

Student report generation and download are low priority and deferred pending supervisor approval. My Progress still displays academic progress, GPA, courses and credit hours through the existing authenticated academic progress API. The retired CSV URL returns HTTP 404 for an authenticated student. Admin PDF routes and authorization remain in place. M4F1 retains the user's manual acceptance for the Summary, Semester and Yearly PDFs.

Post-change verification passed 132 backend tests across three suites and 42 frontend tests across three suites. These runs cover the retired CSV path, My Progress display, and existing Admin PDF generation and authorization. The earlier student CSV results above are historical.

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
| A M1F2, A M7F1 | Live unauthenticated admin login with an empty payload returned HTTP 401. The authenticated demo student was denied the admin PDF with HTTP 401. The existing authenticated admin test fixtures exercise login and PDF bytes for summary, semester and yearly, and the individual academic report. | An authorized live admin session is needed for positive acceptance of these requirements. The browser access host was unavailable and the native Edge inspection timed out during the earlier audit. |
| A M4F1 | The user later confirmed that the Summary Report, Semester Report and Yearly Report PDFs each downloaded and opened successfully in the browser. This is user-confirmed manual evidence. The authenticated admin fixture results remain separate automated evidence. | Manually Accepted for PDF generation and browser download of the three reports. Semester and Yearly currently use labeled DEMO data. Acceptance does not verify official academic data. |
| A M1F1, A M1F4/A M1F5, A M5F1 | Live empty registration, Forgot Password and reset requests each returned HTTP 400. Automated registration, reset-code verification and password reset use controlled test data and mocked mail delivery. No live account was created and no test email was sent. | Positive live acceptance requires a designated registration identity and an approved UTAS test mailbox. |
| A M2F2 | Rechecked the supplied wording, repository use case diagrams and final review traceability. The diagrams identify Academic Courses and My Progress as implemented screens but provide no authoritative expansion of AC. The live database check timed out, so the source of the values served to a particular student was not confirmed. | Confirm the live academic data source and the official AC Details definition from the original tracing sheet or design reference. |
| A M3F1, B M3F1 | The language preference now covers primary headings and controls on student access/recovery forms, My Progress, admin login/recovery, reports and selected admin pages. Admin navigation includes a language switch. Logical CSS mirrors portal sidebar placement and content offset in RTL, including the closed drawer direction. Component tests verify document RTL/LTR, Arabic registration fields and all three Arabic report choices. | Viewport inspection at desktop, tablet and mobile sizes was blocked by browser access. Remaining untranslated secondary copy, server messages and screens keep full portal translation partial. |
| B M4F1 | The preferences API uses the existing student session. The support status update is claimed atomically before delivery. The in-app inbox preserves one entry per request and retains unread filtering and Mark as Read. The existing SMTP configuration is reused independently of password-reset OTP. | Dashboard academic alerts are display data and there is no announcement event in the inbox. SMS needs a configured provider and verified-phone consent flow. Tests used a stub SMTP transport. Atlas timed out, so live persistence and delivery remain unverified. |
| C M1F1/C M2F1 | Earlier live testing sent the four curated questions in both languages and received HTTP 200 with matching intent and language. The current frontend served the chatbot route over HTTP. Component tests cover the new inline interaction. | Browser access was unavailable. Visual alignment for wrapped and scrolled text, RTL/LTR, light/dark themes and mobile browser behavior await browser verification. |

The CAT B/C regression runs passed 455 backend tests across 23 suites and 171 frontend tests across 20 files. A focused frontend rerun after binding preference requests to the displayed student account passed 32 tests. The running frontend returned HTTP 200 for both `/notifications` and `/chatbot`.
