# Local academic advisor

## Inspection and implementation plan

The existing `/student/chatbot` route uses a first-match English regular expression and has no conversational state. The PDF UI sends a filename only. `Ai-chatbot.py` is a print stub. There is no trained prediction model or usable Python runtime. Node reports 8 GB RAM and 12 logical CPUs; no local LLM weights/runtime have been established. Existing student middleware and `loadAcademicView` already enforce authenticated ownership and prefer official records over separately imported demo records. These will be reused without changing authentication or importing data.

MongoDB exposes semesters, CGPA/SGPA/LCGPA, course attempts, credits, grades, attendance, warnings and study plans. Normalized demo records omit catalog prerequisites and grade points; these can be joined read-only against synthetic course codes. Historical GPA snapshots, complete attempted-credit denominators, approved grading/retake rules and official progression policies are not generally available. Demo progression settings explicitly are not official. No official eligibility decision or validated risk score can be produced.

Implementation order: (1) English-only statistical intent recognition and entity extraction, (2) read-only personal academic analysis and prerequisite reasoning, (3) bounded session conversation state, (4) conversational hypothetical guidance and knowledge retrieval, (5) bounded PDF extraction, (6) held-out evaluation, route/security tests and frontend build. Separate modules cover NLP, retrieval, calculations, recommendations, context, knowledge, PDF analysis and response generation. The existing chatbot UI and Academic Support transfer will be reused. No external inference API or downloaded LLM is required.

Feasible: records-based summaries, multi-intent responses, retake priorities, provisional registration suggestions, attendance advice, missing-evidence explanations, extractive document retrieval and conversational discussion of hypothetical academic outcomes. Unsupported: unrestricted generative tutoring, OCR, reliable marking of arbitrary exam answers, official eligibility without verified policy, exact graduation dates, exact GPA forecasts without a denominator/grading basis, and trained ML predictions.

## Problem-analysis upgrade and live fallback diagnosis

The exact message "I failed Database Systems" was reproduced through the existing login and live port-3002 API using synthetic demo account DEMO2600006. The running Node process (PID 7624, started before the advisor edits) returned the old provider-configuration fallback. The source on disk contained no such backend fallback: the frontend posted to the correct route, the source route invoked the local advisor, and the local classifier recognized the message as a retake concern. The stale process was identified from the listening port and its Node command, then restarted from this workspace. The final live API reports engine `local-academic-advisor-v2` in its response and `X-Academic-Advisor` header. The chatbot honors its configured API base URL; if an old server returns that provider error again, the UI identifies the outdated backend and offers the existing support action.

`server/advisor/problems.js` adds record-driven decision support. It matches course names/codes only against the authenticated student's transcript and plan, checks latest outcomes and prior failed attempts, separates student claims from recorded facts, traverses direct and transitive prerequisite links with cycle detection, and produces provisional registration priorities. It explains missing policy, offering and scheduling evidence rather than assigning an official eligibility result or a graduation delay. Course focus is retained within the existing student/session-scoped context and recalculated against fresh academic records on each request. It supports instructor-feedback, retake and study recommendations, asks a relevant follow-up, and retrieves topic-specific SQL/normalization/modeling guidance from the existing knowledge base. PDF questions retain document-grounded retrieval even when they mention one of those topics.

**Approach limitation:** response wording uses explicit rules/templates. The new capability is deterministic decision support driven by record checks and prerequisite-graph traversal, alongside statistical intent classification and knowledge retrieval. It is not a local language model or unrestricted generative reasoning. No new model, external inference dependency or paid service was added. Node 24, approximately 8 GiB RAM and 12 logical CPUs are available; no Ollama/llama runtime or GGUF/ONNX model artifact was found in the project. A larger local model would need a separate runtime, memory/performance assessment and evaluation before installation.

The live verification ran four turns: the exact failed-course statement, graduation-delay follow-up, next-semester planning, and a SQL joins/normalization follow-up. All retained course DEMO-0101-13 (Database Systems); its actual synthetic record contains one failed attempt with grade F. The demo plan has no recorded downstream prerequisite link to that course, so the response does not invent one. Academic-record content was identical before and after the conversation. Existing credentials were read locally, never printed, changed or committed; normal login/logout created and removed only its test session. The report contains synthetic academic answers and no password or cookie: `docs/ADVISOR_LIVE_VERIFICATION.json`.

Repeat on an already-running local API with existing demo accounts:

`node server/advisor/verifyLive.js`

The existing `npm.cmd run dev` backend command can be used during development to reload source changes. A backend launched with `npm.cmd start` needs a restart after code edits. This upgrade preserves those commands and all existing routes.

## English-only conversational interface update

The interface contains only the academic question field, PDF controls and existing conversation/support actions. The GPA calculator section and all four numeric fields are removed. Arabic NLP training examples, normalization/entity rules, response branches and knowledge translations have been removed. Non-Latin requests receive an English-only prompt without replacing prior conversation context. Existing authenticated MongoDB retrieval and normal GPA/performance/improvement answers remain in place.

## Implemented architecture

The existing chatbot endpoint and component are upgraded in place. Authentication, OTP, password reset, dashboard design, admin features, notifications and support submission logic are unchanged by this upgrade. Pre-existing workspace changes are preserved. No import, seed, student provisioning or MongoDB update was run.

| Module | Responsibility |
| --- | --- |
| `server/advisor/nlp.js` + `training.json` | Natural naive Bayes with balanced intent classes trained locally on English-only word and character-trigram features. Clause segmentation supports multiple intents. Extracts course codes, mentioned GPA, quantities, grades, academic levels, semester references, proposed credits, course counts and study concerns. Includes an out-of-scope class. |
| `data.js` | Reads the existing authenticated academic view. Computes latest outcomes and joins synthetic prerequisites only for demo records. Never retrieves a different student from a name, email or ID in a message. |
| `calculations.js` | Weighted-GPA utilities and remaining plan credits. Normal recorded GPA answers remain available; the standalone projection calculator and its API payload have been removed. |
| `recommendations.js` | Ranks failed courses by the number of later plan courses they block, then credits. Explains the evidence for each recommendation. |
| `context.js` | One bounded conversation per authenticated student/session pair; eight recent turns, document context and prior intents; 30-minute idle expiration and at most 200 conversations. |
| `knowledge.json` + `knowledge.js` | Intent-indexed English-only academic guidance. Every entry is labeled general guidance. Official UTAS eligibility is unavailable; synthetic progression rules remain explicitly illustrative. |
| `pdfWorker.js` + `pdf.js` | Local PDF.js text extraction in a worker and TF-IDF passage retrieval. Detects question passages, mark labels and possible correction notes, and suggests revision based on explicit correction evidence. Summaries are leading excerpts rather than generative summaries. |
| `problems.js` | Course identity, recorded versus reported outcomes, repeated attempts, prerequisite graph, course-focus continuity, registration obstacles, graduation evidence gaps and topic-specific recommendations. |
| `respond.js` | Combines recorded facts, recommendations, general guidance, missing-information prompts, conversational hypothetical guidance and support escalation into English-only responses. |

The NLP classifier balances intent-class document counts so expanded problem examples do not bias the existing small-corpus classifier against those intents. It is a trained statistical intent model, **not a trained language model**. Response wording and academic reasoning are implemented in explicit functions. Relative likelihood margins are not calibrated confidence probabilities. The system uses no OpenAI API, external inference service, subscription, or downloaded language-model weights.

## Academic evidence boundaries

- User-provided GPA, failed-course claims and course counts do not overwrite or become verified records. Explicit scenario inputs remain hypothetical.
- Retake ordering is provisional. A course's direct prerequisite count is not a complete degree-optimization algorithm. Missing prerequisites are never assumed to be empty prerequisites.
- Demo registration candidates do not include higher-level courses until progression is established. Course availability, timetable clashes, permitted load and advisor approval remain unverified.
- Demo progression explains the LCGPA threshold, English flag and uncompleted current-level courses when available. It never issues an official eligibility result. No synthetic rule is applied to an official student record.
- Remaining credits cover the full recorded study plan. An unverified plan remains an estimate. Credits alone cannot prove graduation or a graduation date.
- Historical CGPA snapshots are displayed when available. Exact per-course contribution to a CGPA change is not calculated because the persisted schema lacks an authoritative grade-point mapping, full inclusion/exclusion metadata and a retake policy. Synthetic transcripts even contain the same letter grade with different point values, so inferring a letter-to-point scale would be unsafe.
- The standalone four-point GPA calculator, checkbox, numeric fields, scenario state and request payload are removed. Students ask GPA, academic performance and hypothetical questions in natural conversation. Missing course details, included-attempt metadata or grading rules are explained in the chat; no removed form is referenced.
- No validated risk model is configured. Rule-based demo risk bands are not presented as ML predictions.

## PDF and conversation handling

`POST /student/chatbot/document` accepts authenticated `application/pdf` binary content, at most 10 MiB, with PDF signature validation. A maximum of two extraction workers run concurrently. Each has a 256 MiB JavaScript heap cap and a 20-second timeout; the heap cap does not bound native allocations. Extraction stops at 60 pages or 100,000 text characters. PDF.js reads package-local font/CMap assets; documents are supplied as bytes rather than remote URLs. Dynamic evaluation is disabled. Uploaded content never supplies system instructions or official policy.

PDF text is stored only in the bounded process-local conversation cache. No shared upload directory or public document ID is created. Other sessions, including another login by the same student, cannot read it. Context expires logically after 30 minutes of inactivity, is discarded on a server restart, and can be cleared with the existing screen's New conversation button. Clear/remove routes require the same authentication middleware. Cache pruning occurs on access; this is not durable or distributed conversation storage. A multi-instance deployment would need a student/session-scoped shared store with expiration.

Scanned PDFs, encrypted or damaged files and extraction failures produce limitations. There is no OCR, automatic answer-key inference, independent exam marking or verified topic-level diagnosis. The document response quotes relevant passages and correction notes; revision suggestions depend on that evidence.

## Runtime and verification

Inspected runtime: Node 24.15.0, approximately 8 GiB RAM, 12 logical CPUs. Python could not execute. No local LLM or prediction-model artifact was established. Added dependencies are Natural 8.1.0 and PDF.js 6.5.438, locked in `server/package-lock.json`. The installed PDF.js release requires Node 22.13+ or Node 24+; use the inspected Node 24 runtime for PDF support. Other application endpoints retain their existing architecture.

Commands on this Windows environment:

```powershell
cd server
npm.cmd test -- --runInBand --testTimeout=30000
npm.cmd run evaluate:advisor
cd ../client
npm.cmd test -- --run --maxWorkers=1 --testTimeout=30000
npm.cmd run build
```

The new executable problem suite contains **29 varied academic-problem scenarios**, with additional route-level access-control and PDF tests. The executable evaluation corpus comprises 120 held-out English academic questions (48 replacement English cases were added when the Arabic cases were removed; this score is not directly comparable to the earlier bilingual benchmark) in `server/advisor/evaluation.json`, plus realistic multi-turn, multi-issue, missing-data, privacy, scenario and document cases in `server/advisor.test.js` and `server/advisorRoutes.test.js`. Training examples are in a separate file. The evaluation output preserves every misclassified question.

| Check | Actual result |
| --- | --- |
| Exact intent-set match, 120 authored held-out questions | 107/120 = **89.17%** |
| GPA / registration / warnings / prediction | 10/10 each |
| Retake / progression / graduation / attendance / document | 9/10 each |
| Workload / study | 8/10 each |
| Scenario | 6/10 |
| Backend regression and advisor tests | **171 passed, 10 suites** |
| Frontend component and regression tests | **45 passed, 4 suites** |
| Frontend production build | Passed; existing warnings in Notifications (`useEffect` dependency) and StudentDashboard (unused `FaCompass`), plus stale Browserslist data |

Calculation tests retain normal credit-weighted GPA validation and missing-scale/credit handling. Calculator-only projection tests were removed with the unused projection function. Retrieval tests check recorded versus claimed GPA, retake outcomes, missing prerequisites and exact authenticated record filters. Conversation tests check retake follow-ups and a subsequent four-course workload question in English. Privacy tests check anonymous access, mismatched email, ignored foreign IDs, disallowed origin, expired sessions, session-isolated PDF content, cache expiration and clearing. PDF tests use a real in-memory text PDF, malformed and oversized input, no-text documents, unrelated questions and untrusted correction content.

Tests were run sequentially with a 30-second timeout because the machine hit default five-second timeouts under resource contention. No production timeout behavior was relaxed.

The 89.17% metric measures intent recognition only. It is a small developer-authored benchmark, not independent validation or a measure of overall advice quality. Workload wording and implicit multi-issue wording remain weaknesses. Behavioral test passes do not imply universal correctness. Most tests mock MongoDB. Separate verification exercised a real existing demo login and read-only academic analysis against the live database; no real-student document trial was performed.

## Follow-on work requiring more evidence

Obtain approved program-specific study plans and policy documents with version/source review, an authoritative grading scale and retake rules, complete GPA-attempted credit metadata, historical semester snapshots, course availability and allowed-load rules. These would enable more precise progression, historical GPA attribution and registration planning. Better English-only training coverage and an independently labeled evaluation set are needed before claiming broader NLU performance. OCR and a locally hosted language model would require separate dependency, hardware and quality evaluation. None is silently assumed to exist.
