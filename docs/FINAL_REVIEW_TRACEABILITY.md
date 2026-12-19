# Final Review Traceability

This repository did not contain UML or tracking-sheet source files when the final review was received. This document records the implementation-aligned structure and avoids claiming changes to absent external files.

| Review item | Implemented system location | Status |
|---|---|---|
| PDF drag/drop | `/chatbot`; PDF-only, 10 MB limit, filename/size shown | Implemented |
| Question flow | Student explicitly enters a question; selecting a PDF never creates one | Implemented |
| Forgot/reset password | `/forget-password` → `/verify` → `/reset-password` → `/login` | Implemented |
| Notifications | Independent `/notifications` page, linked from dashboard navigation | Implemented |
| My Progress | Independent `/my-progress` page, linked from dashboard navigation | Implemented |
| Search | Kept as a dashboard search control; `/search` retained only as a compatibility route | Restructured |
| Student details | Name, email, student ID, phone, program, academic year, department | Implemented in data model/admin editing |
| Student Management | Admin can list and update student details | Implemented |
| Admin Update Profile | No such feature is exposed | Confirmed absent |
| Generate Report | Live total, verified/unverified counts, and students by program | Implemented |
| UML consistency | Use case, activity, and sequence definitions below use the same names/routes | Implemented in `docs/uml` |

The original chatbot UI staged a PDF plus a manually entered question. It now sends authenticated PDF uploads to `/student/chatbot/document` and questions to `/student/chatbot`. The local advisor extracts text, keeps up to two PDFs in the authenticated session, and returns page-grounded tutoring or document evidence. The optional provider receives predefined public study topics from eligible conversations.

| Chatbot verification | Evidence |
|---|---|
| Assignment intent and continuation | The authenticated Poster Day trace starts with an ERD, opens the SQL task by request, advances to INSERTs and repeats that task in Arabic. |
| Multiple PDFs and study time | The trace contains a 240-minute work plan grounded in the brief and outline, plus a separate 180-minute outline review plan. |
| Quiz evidence and privacy | The recorded 7/20 and item corrections cite their source pages. Authenticated route tests cover missing correction evidence and account isolation. The live demo record matched before and after. |
| Verification scope | The updated browser submission and RTL display still require a manual pass. The live trace confirms actual HTTP responses from port 3002. |

See [the chatbot audit](CHATBOT_RESPONSE_FIX.md#poster-day-document-tutoring-audit--8-december-2026) and [the authenticated API trace](POSTER_DAY_LIVE_VERIFICATION.json).
