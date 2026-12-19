# Chatbot response routing and integration audit

## December 1, 2026 integration audit

The frontend sends PDF bytes and a document type to `/student/chatbot/document`. Questions go to `/student/chatbot` with the existing student session cookie. The API resolves the account before loading its academic record and keys temporary documents and conversation state by account and session. The router runs the local advisor before the optional OpenAI coach. The coach sends a fixed, allowlisted study topic and language. Uploaded files, academic records and conversation text stay local.

### Confirmed routing and extraction fixes

- General document analysis previously exposed retrieval diagnostics and could show quiz-style output for a brief. The upload route now recognizes explicit types and recognizable document headings. Quiz answers distinguish printed marks and feedback from any claim of grading.
- Assignment help now selects the brief when the student asks about their assignment. Section and table parsing preserves deliverables, rubric entries, weights and deadlines with document/page references. Uploaded evidence stays in its source language, with Arabic or English guidance around it. An outline can also produce a topic-based review schedule.
- A personal study plan can proceed while the document assistant awaits a total time budget. A later standalone time reply can still complete the document plan. Switching document scope clears stale deadlines and hours. Short numerical document follow-ups inherit the conversation language in automatic mode.
- The upload path caps the session at two files, returns a size-specific error, and explains the OCR limitation when there is no extractable text. The UI offers a quiz slot and shows a student-facing unavailable message when an older provider-error response is detected.

### Reusable evaluation and live trace

Run `npm.cmd --prefix server run test:chatbot` for the targeted 208-case suite. It includes verified Dataset 2 policies, GPA and credit math, course and prerequisite context, bilingual routing, independent study and document plans, quiz evidence, document errors, privacy, and mocked OpenAI fallback. Assertions check required and prohibited content, provenance, arithmetic, and permissions. The separate legacy classifier benchmark returned 103 of 120 exact English intent matches. That score measures the legacy classifier alone.

| Targeted suite | Passed | Failed |
| --- | ---: | ---: |
| Authenticated advisor routes | 62 | 0 |
| Advisor calculations, routing and document limits | 35 | 0 |
| Academic problem and course follow-ups | 29 | 0 |
| Study support and bilingual planning | 20 | 0 |
| Remaining-course logic | 19 | 0 |
| Student academics and isolation | 19 | 0 |
| Bilingual policies and guidance | 12 | 0 |
| Mocked OpenAI and fallback | 9 | 0 |
| Course and assignment assistant | 3 | 0 |
| **Total** | **208** | **0** |

Full backend regression passed 448 tests across 22 suites. Full frontend regression passed 163 tests across 20 suites. Reproduce with `npm.cmd --prefix server test -- --runInBand` and `npm.cmd --prefix client test -- --run --maxWorkers=2 --testTimeout=30000`.

The development frontend on port 3000 served the current bundle pointing at localhost port 3002. The original Node backend on port 3002 predated the changes. It was replaced with the workspace backend, with OpenAI explicitly disabled for verification.

- Two fresh existing demo logins were used. Upload and reply requests traversed the running HTTP endpoint. Both sessions were revoked, and the linked academic record matched before and after.
- The existing Assignment Brief review PDF was auto-classified. “Help me in my Assignment” returned a checklist with deliverables, page references, documented grade weight and a deadline. The brief and Course Outline worked together, including a 240-minute assignment plan and Arabic rubric references. The second account had no access to the first account’s file.
- The same session handled a personal plan while the document assistant was waiting for an assignment time budget. The Programming and Database plan returned 600 minutes. An Arabic change to one hour daily returned 300 with the subjects and exam retained. A separate Arabic outline plan returned 180 minutes.
- The existing corrected-exam sample supported a quiz question and revision follow-up. File removal, missing context and invalid PDF handling were checked. OCR is unavailable. The automated suite checks empty extractable text, damaged/oversized uploads, and the two-file cap.

The browser automation connection was unavailable. The served bundle and authenticated HTTP flows were verified. The remaining interactive check is to open the portal, upload the two files through the UI, and confirm the upload feedback, page references, and language direction during the same conversation.

## Earlier response-routing repair

## Root cause

The frontend posts the student's question unchanged to `/student/chatbot` and displays the returned answer. Its support-category inference only prepares an escalation form; it does not select chatbot answers.

The backend's local Natural naive Bayes classifier selected `graduation` for “How can I improve my mark in this quiz?” (relative likelihood margin 1.306, vocabulary coverage 0.778). There were no assessment-specific routing rules, and the response handler trusted that classification without requiring credit or graduation wording. The graduation handler consequently returned completed credits, remaining credits and graduation guidance.

Two other broad rules could produce unrelated responses: the problem analyzer treated the word “delay” as graduation intent, and hypothetical wording could add a GPA scenario to an assessment question.

## Changes

- Require explicit credit/degree wording before using the graduation intent, and explicit progression wording before using progression, except for recognized contextual follow-ups.
- Recognize quiz, test, exam and assessment questions separately when the request does not explicitly concern GPA, registration, progression, graduation or an uploaded document.
- Give assessment feedback advice, error analysis, retrieval practice, spaced revision and timed practice. Ask for the subject and missed questions; do not invent quiz scores or fetch them from unrelated transcript fields.
- Recognize direct academic-support requests and use the existing support form.
- Keep ordinary study guidance free of automatic failed-course recommendations and unnecessary missing-record warnings.
- Require degree-related wording in graduation-delay analysis, and prevent hypothetical/concern routing from overriding assessment advice.

No UI, dashboard, authentication or academic records were changed. Existing student-specific calculations remain based on the authenticated record, and DEMO labels remain in record-based answers. Generic assessment guidance contains no student record claims. This remains a local classifier and rules-based advisor; no external AI model integration was introduced.

## Verification

- Backend: `cd server; npm.cmd test -- --runInBand` — 14 suites, 307 tests passed.
- Frontend: `cd client; npm.cmd test -- --run src/components/Chatbot.test.js` — 1 suite, 6 tests passed.
- Added coverage for the exact reported question, exam preparation, failed quizzes, hypothetical low assessment scores, general study advice, support, unrelated delays, credit/graduation requests, DEMO records, missing records, record immutability and a graduation-to-quiz topic switch. API tests exercise authenticated routing; UI tests verify the exact question and returned answer.
- Existing authored intent benchmark: 103/120 exact intent-set matches (85.8%). It retains older `study` labels for four exam questions now classified as `assessment`. Other classification errors remain; this is a small developer-authored benchmark, not independent validation or a guarantee of general language understanding. The generated `server/advisor/evaluation-results.json` records the current results.

Restart the backend process to load these changes if it is already running.

## Poster Day document tutoring audit · 8 December 2026

The previous browser transcript for “solve the assignment with me” opened with “Assignment checklist — complete the required deliverables first, then check marking and submission criteria” and ended with the 30% weight and 14 December deadline. The course-document handler treated the phrase as a request for metadata. It had no current-task or current-concept state. A shared scope could narrow a two-document answer, and “4-hour work plan” escaped the schedule matcher. The PDF classifier expected standalone titles, while the practice documents use titles with suffixes. The quiz path searched loose excerpts and marks rather than pairing the recorded attempt and answer key by question number.

### Implemented responses and observed results

| Scenario | Result |
|---|---|
| Exact assignment prompt | Live API opened with “Let’s work on Campus Club Event Booking Database” and “Step 1 of 6”. It identified the five entities and drew the relationship directions, including `Events.club_id → Clubs.club_id` and both foreign keys on Bookings. The requirement cites Assignment Brief p. 1. |
| First step, ERD and SQL | First-step and ERD prompts stayed on step 1. “Now show me the SQL” moved to the schema task. The generated five-table DDL ran in SQLite, with foreign keys from Events to both Clubs and Venues. The schema states its assumptions and identifies remaining attributes and constraints. |
| Foreign keys, continue and Arabic | The foreign-key turn explained why the database rejects an unknown club ID. “Continue to the next step” reached step 4, with executable-style sample INSERTs for the starter schema. “Explain that in Arabic” returned the same task with Arabic tutoring text and an Arabic page citation. The HTTP regression also checked that “كمل” advanced to step 5. |
| Assignment summary, requirements and answer review | Summary and requirements use separate paths from tutoring. Review asks for a draft when needed. A supplied SELECT without WHERE receives a specific explanation about filtering, conditional on what the task asks. |
| Multiple PDFs | The live combined prompt returned separately cited assignment and outline material and a 240-minute work plan. The included outline outcome supports the ERD portion, while the rest of the work blocks come from the brief’s deliverables. The regression also tested a combined request that explicitly asks to start solving. |
| Course Outline | The summary preserved the published practice assessment weights, including 50% for the final assessment. A reply of “3” produced a 180-minute study plan. The normalization request linked to p. 1 and worked through 1NF, 2NF and 3NF with an enrollment example. |
| Corrected quiz | Live output quoted the recorded 7/20 from p. 1, matched Q1, Q3 and Q4 with the correction evidence on p. 2, and explained that Q3 selected all columns and omitted the WHERE filter. A regression checked a targeted Arabic follow-up and that an unmarked question carrying five possible marks yields no earned score. |

The local tutor recognizes bilingual paraphrases, common spelling variants, short continuations and task references. Task position and language are kept apart from outline planning. Replacing the assignment resets its position, while adding the outline leaves the position available. The authenticated session still limits uploads to two documents and clears them on expiry, removal or restart. The optional OpenAI coach still restricts outgoing text to predefined public study topics and skips conversations with PDFs. The work made no academic record, dataset or account mapping changes.

### Files and verification

| Files | Role |
|---|---|
| `server/advisor/assignmentTutor.js` | Request routing, ordered assignment tasks, grounded database examples and bilingual explanations |
| `server/advisor/courseAssistant.js`, `server/advisor/orchestrate.js` | Document summaries, requirements, tutoring composition, outline planning and quiz follow-up routing |
| `server/advisor/pdf.js`, `server/index.js` | PDF type recognition, correction evidence, upload scope and authenticated language continuity |
| `server/courseAssistant.test.js`, `server/advisorRoutes.test.js` | Local and authenticated HTTP regression coverage, including optional use of the existing Poster Day PDFs |
| `server/advisor/verifyPosterDay.js`, `docs/POSTER_DAY_LIVE_VERIFICATION.json` | Repeatable localhost verifier and observed practice-PDF responses |
| `docs/CHATBOT_RESPONSE_FIX.md`, `docs/FINAL_REVIEW_TRACEABILITY.md` | Audit and evidence trace |

- Backend full suite passed **464 tests in 24 suites**, with `POSTER_DAY_PDF_DIR` pointing to the supplied files. The route tests include account isolation, GPA, policy grounding, study planning and optional OpenAI coaching. The separate English single-intent benchmark matched **103/120** exact intent sets.
- Frontend full suite passed **175 tests in 20 suites**. The React server on `localhost:3000` returned HTTP 200.
- The real MongoDB-backed API on `localhost:3002` verified **12 authenticated chat turns and three PDF uploads**, with login and logout on an existing demo account. The record returned by `/student/me` matched before and after. Starting in the restricted shell initially timed out. The subsequent startup connected using the configured direct Atlas fallback.
- Edge showed the original checklist transcript. The browser-control host was unavailable, and the native Edge window reported concurrent user input. The updated responses above were confirmed against the running API. Browser submission and RTL appearance still need a manual pass.

To reproduce the live API check with the backend running, set `POSTER_DAY_PDF_DIR` to the directory of the supplied practice PDFs and run `node server/advisor/verifyPosterDay.js` from the repository root. For the browser pass, upload the brief on `/chatbot`, submit “solve the assignment with me”, then try “Continue to the next step.” and “Explain that in Arabic.” Check that the response starts at the ERD, advances only once, and renders the Arabic explanation right to left.

### Remaining limits

The local tutor uses bilingual rules and teaching examples. It cannot reliably infer a complete arbitrary design from an unfamiliar brief, independently grade arbitrary free-form answers, or OCR scanned pages. The Poster Day SQL is a tested starting schema. Students still need to choose attributes, verify optionality, and complete the full query and submission set. Open-ended topics, inconsistent document layout and novel phrasing can require a narrower question or a pasted task. Original passages can stay in the PDF’s language when the surrounding tutoring switches to Arabic.

### Tutoring language switch regression

The previous process on port 3002 returned the English step 2 explanation for “Explain this step in Arabic.” The tutor’s language pattern missed “this step,” and the route skipped switch detection when the selector was set to a specific language. The chat controller already rendered the language returned by the API. The tutor generates each reply from the current task and language without a response cache.

Explicit English or Arabic instructions now take precedence over the selector. An unchanged selector allows a short tutoring follow-up to use the most recent tutoring language. A switch re-explains the current task or focused concept. The live test checked that all five SQL statements were identical before and after switching to Arabic.

The restarted authenticated API passed the exact six-turn sequence with the existing practice brief. It returned English step 1, English step 2, Arabic step 2, Arabic foreign-key explanation on step 2, English foreign-key explanation on step 2, then English step 3. The academic record matched before and after. The related backend suites passed 81 tests and the frontend chatbot suite passed 27, including RTL rendering with the selector set to English.

### Shared follow-up context

Assignment progress was stored separately from ordinary answers, and the legacy conversation history kept questions and intent labels without a reference to the assistant reply. An ordinary contextual prompt therefore reached routing without the topic it referred to. The new dispatcher resolves references before generic advising. It uses the active assignment when it was the latest relevant subject. For other topics it can rerun the original question in the requested language from a copy of its planning state, with the same document references. A missing referent gets a short question and no support flag. No browser-supplied history or identifiers are trusted for this.

The [authenticated live transcript](POSTER_DAY_LIVE_VERIFICATION.json) opens with the fresh-session seven-turn assignment sequence. Simplification and the worked example stay on step 2 in Arabic even with the selector set to English. Switching back preserves step 2 and the final “Continue” advances to step 3. A no-PDF sequence verifies both a concise clarification in an empty session and an Arabic explanation of an earlier CGPA calculation answer. The academic record matched before and after. The full backend suite passed 466 tests and the frontend chatbot suite passed 27.

### Browser session continuity

The browser kept a list of uploaded files independently of the server's in-memory context. After an expiry, reset, or backend restart, the browser could show the previous reply and selected PDFs even though the API had no prior turn. The API now issues a conversation identifier bound to the existing authenticated session. The browser echoes it on each subsequent question. If the context is gone, the API returns a short clarification in the requested language. The browser keeps the visible transcript and reattaches the selected PDFs on the next submission. An expired step is not inferred from browser history.

The live verifier sends the React origin, checks credentialed CORS, and checks that the conversation identifier remains stable across the seven-turn assignment flow and the no-PDF exchange. It also deliberately clears context and confirms that submitting the old identifier returns HTTP 409 with an Arabic clarification and no advisor-confirmation flag. The updated backend suite passed 467 tests, and 28 chatbot component tests passed.

### Course Outline and Quiz response quality

The old API treated “study” inside an explanation request as a schedule request. The exact prompt returned repeated learning outcomes and asked for available hours. The outline handler now composes summary, teaching, practice and explicit scheduling independently. It prefers the outline’s weekly topics over repeated learning outcomes when both are available and adds explanations and examples from the local teaching library.

The live Database Systems outline answer cited all seven distinct topics and the published practice assessment split of 20% quiz, 30% assignment and 50% final assessment. It explained each topic and omitted the hours question. Follow-ups verified Arabic re-explanation, deeper normalization teaching, a deliberately requested 180-minute plan, and Arabic practice with answer feedback. A separate test retained personal weekly planning while course documents were attached.

The live corrected quiz answer cited the recorded 7/20 and feedback for Q1, Q3 and Q4. The score analysis reported 35% after confirming that the recorded item marks sum to the recorded total. The targeted Arabic Q3 response preserved the supplied SQL and explained SELECT and WHERE. Practice selected topics supported by recorded lost marks and correction evidence. Practice responses are assessed independently from recorded marks.

The [live transcript](POSTER_DAY_LIVE_VERIFICATION.json) records 36 authenticated turns. The full backend suite passed 467 tests, the targeted route suite passed 66, and the frontend chatbot suite passed 28. The demo academic record matched before and after. The browser automation host was unavailable, so live verification used the authenticated browser-facing API with the frontend origin. Topic explanations and interactive practice depend on the local teaching library and extractable PDF structure.

### Automatic PDF recovery after session expiry

An expired chat ID previously blocked every request before intent routing. The page also treated an earlier upload as valid for the lifetime of the selected file, even after the API restarted. The API now accepts standalone questions with old chat IDs. It validates opaque upload receipts against documents in the current authenticated session. When a receipt is missing, the page re-uploads only the affected selected file and retries the original question once. It keeps the visible history and asks for a fresh upload when file bytes are unavailable. An explicit continuation with no remaining step gets a localized question about where to resume.

Edge displayed the original expiry message in the existing transcript. With the corrected quiz still selected, a backend restart followed by the exact request returned 7/20 (35%) and corrections for Q1, Q3 and Q4. No additional submission or file selection was required. The authenticated API replay also recovered the outline and assignment after context deletion, verified that Continue advanced an active assignment and gave a concise Arabic clarification when its step was gone, and rejected attempts to use the quiz receipt from a second demo account. The demo academic record matched before and after. The refreshed tab can use a document still present in the authenticated server session. If the browser file and server document are both gone, the student must select the file again.
