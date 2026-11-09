# Chatbot response routing fix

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
