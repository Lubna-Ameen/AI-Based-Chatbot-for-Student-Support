# Authentic student-question collection audit

**Project:** AI-Based Chatbot for Student Support — UTAS Muscat  
**Review date:** 23 November 2026  
**Accepted question rows:** 0 English, 0 Arabic, 0 naturally mixed. No questions or answers were copied into the training pipeline.

Publisher-reported counts describe the source, including entries whose provenance or relevance may differ by row. They are distinct from the number this project can use. An official FAQ is evidence of what the institution publishes. Keep its provenance as an institutional FAQ unless the publisher confirms that a heading preserves the original question from a student.

## Source and rights review

| Source | Original language and reported material | License or permission finding | Collection decision | Accepted EN / AR / mixed |
| --- | --- | --- | --- | ---: |
| [UTAS part-time admissions FAQ](https://ptadmission.utas.edu.om/Documents/FAQ.pdf) | Arabic. Counted 15 published question headings across admission, fees, registration, grades, credits, course failure, postponement, attendance and regulations. | [UTAS Open Data Use Licence](https://www.utas.edu.om/en-us/Licence), Arts. 2–5, allows processing and reuse of covered open data with attribution and excludes personal data. Inclusion of this specific PDF in the licensed open-data release was not confirmed. | Retain as a topic and permission lead. Question author and originality are unspecified. Exclude FAQ answers from the corpus. | 0 / 0 / 0 |
| [UTAS Muscat Admission and Registration Centre](https://www.utas.edu.om/muscat/en-us/about/electronic-systems-and-student-services/admission-and-registration) | English service directory covering admissions, enrolment, credentials and timetables. No original student question rows located on the page. | Published service directory. No question dataset or question-text license to assess. | Use to identify collection owners and topic coverage. | 0 / 0 / 0 |
| [SQUbot study, Sultan Qaboos University](https://www.mdpi.com/2227-7080/13/9/416) | Bilingual deployment, with over 300 user messages reported. The study also describes authored training phrases and web-derived content. | The published study describes the data collection. No downloadable original bilingual user-message export or ML reuse grant for those messages was verified. | High-priority Oman lead. Request only an approved, de-identified release of original user messages, with training and evaluation rights and guidance on grouping. Exclude authored training variants. | 0 / 0 / 0 |
| [Birzeit Arabic query-completion study](https://fada.birzeit.edu/handle/20.500.11889/7196) | Arabic queries collected directly from students. Topics include courses, majors and exams. | The repository lists the paper PDF. No separately reusable row-level corpus or dataset license was verified. | High-priority Arabic lead. Require an approved export and rights statement before review. | 0 / 0 / 0 |
| [Politecnico di Torino admissions help desk study](https://iris.polito.it/retrieve/handle/11583/2996042/777305), §III | 260 institutional FAQ pairs, mostly English with some Italian. The paper reports 34,459 English and 8,738 Italian tickets. Tickets and individual questions are different units. | No public ticket dataset with reuse permission verified. The paper's copyright notice covers the paper. | Strong English admissions and transfer lead if a rights-cleared question-only export becomes available. | 0 / 0 / 0 |
| [Saint Mary's University FAQ compilation](https://huggingface.co/datasets/tootooba/SMU_FAQDataset) | English official-site FAQ compilation. Hub viewer lists 250 rows. The card describes scraping and manual compilation. | Uploader declares MIT and mentions model training. The upstream university's permission covering the scraped question text was not established. See [SMU Copyright Guide](https://libguides.smu.ca/copyright). | Candidate institutional FAQ material only. No confirmed original student utterances or upstream permission. | 0 / 0 / 0 |
| [UVaBot enrollment dataset](https://uvadoc.uva.es/handle/10324/85038?locale-attribute=es) | Spanish. 234 real interaction questions paired with regenerated answers. | Repository identifies CC BY-NC-SA 4.0. | Outside the target languages. Do not translate and count as original English or Arabic. | 0 / 0 / 0 |
| [StudyChat, UMass Amherst](https://huggingface.co/datasets/wmcnicho/StudyChat) | English student dialogues from an AI course, focused on programming assignments. | Publisher specifies CC BY 4.0. Dataset license supports reuse subject to attribution. | Authentic classroom material. Course-assignment dialogue acts are outside the university-service intent scope. | 0 / 0 / 0 |
| [Prof. Leodar, Nanyang Technological University](https://data.mendeley.com/datasets/9mrxwtfh6w/1) | An anonymized one-semester course chatbot release. A [secondary analysis of the release](https://pmc.ncbi.nlm.nih.gov/articles/PMC13317064/) reports 12,335 published learner queries from 34 students. No target-language breakdown was verified here. | Publisher specifies CC BY 4.0. | Course-specific corpus. No administrative subset with reviewed intent labels and reliable student-level split groups was established, so no rows were accepted for this pass. | 0 / 0 / 0 |
| [NajahUniv Arabic University Chatbot QA](https://huggingface.co/datasets/NajahUniv/arabic-univeristy-chatbot-qa) | 50,000 multilingual rows in release v0.8.0. Publisher documents model generation of every question. | Provenance already excludes the release regardless of license. | Exclude all synthetic rows. | 0 / 0 / 0 |
| [AAFAQ Arabic benchmark](https://datadryad.org/dataset/doi:10.5061/dryad.9w0vt4brx) | 5,009 MSA records labeled for a general question taxonomy. Deposit lists a separate translated file. | Repository record reviewed for provenance. No claim of original university-support student questions was established, so license was not used as an eligibility basis. | Exclude from this student-support corpus. | 0 / 0 / 0 |

### Public source follow-up on 23 November 2026

| Source | Wording, relevance and rights finding | Questions collected |
| --- | --- | ---: |
| SQU College of Science undergraduate FAQs ([English](https://www.squ.edu.om/science/About/Assistants-Deans/Assistant-Dean-for-Undergraduate-studies/FAQs), [Arabic](https://www.squ.edu.om/science-ar/عن-الكلية/إدارة-الكلية/مساعد-العميد-للدراسات-الجامعية-الاولى/الاسئلة-الشائعة)) | The official pages cover registration, academic probation, course repetition and graduation-related resits. Some topics appear in both editions. No reuse grant covering these FAQ texts was verified. If cleared, review cross-language counterparts for shared split groups. | 0 |
| [SQU Admissions and Registration FAQ](https://www.squ.edu.om/admissions/Services/STUDENTS/FAQ) and [Arabic Customer Services FAQ](https://www.squ.edu.om/customerservice-ar/الأسئلة-الشائعة) | Official leads for GPA, advising, registration, academic policies and student support. The registration page includes navigation headings. No reuse grant covering the question text was verified. | 0 |
| [UniWay](https://msensis.com/en/research-and-development/uniway/) | Publisher reports 2,337 English and 2,176 Greek entries under CC BY-NC-SA 4.0. Graduate students supplied questions for simulated back-office interactions, sometimes in two languages. The publisher documents lowercasing and punctuation removal. The release does not meet this project's original-wording and no-demo criteria. | 0 |
| [Dataset for an Academic Advising Chatbot](https://zenodo.org/records/23657403) | The [release README](https://zenodo.org/records/23657403/files/readme.txt?download=1) identifies the intended-domain rows as synthetic Indonesian questions and paraphrases. | 0 |
| [University FAQ intent-classification project](https://albarron.github.io/uploads/nlp25/dit_nlp25_finalproject_Santangelo.pdf) | The report describes 3,500 English rows collected from websites and FAQ pages, plus generated augmentation. No row-level release and reuse terms for the original website wording were verified. | 0 |

The [SMU project repository](https://github.com/toobajaved/SMU-FAQ-Chatbot) and [dataset card](https://huggingface.co/datasets/tootooba/SMU_FAQDataset) both declare MIT. The card describes scraping the university website, and the Hub viewer lists 250 rows. Upstream permission for the question wording remains unverified.

**Corpus outcome:** 0 authentic questions retained, 0 eligible for training and 0 eligible for independent evaluation. The counts exclude source inventories and publisher-reported dataset sizes. With zero retained rows, deduplication and splitting had no inputs. No classifier was fitted, so no model, accuracy, precision, recall, F1-score or confusion matrix was produced.

The existing validator requires 20 independent training groups and 5 independent evaluation groups per supported intent in **each** of English and Arabic. The default 15 intents therefore require at least 600 training rows and 150 evaluation rows. All 15 intents are at zero in both languages, including advising and student support, GPA/CGPA and GPA improvement, registration, failed courses, prerequisites, graduation, and academic improvement recommendations. There are also zero naturally code-switched questions for evaluating mixed-language use.

## Intent map and coverage

### Two-intent bilingual pilot

The current trainer accepts a subset via `--intents` and requires at least two labels. The proposed pair is `course_registration` (enrolment, add/drop and sections) and `academic_support` (finding an advisor or requesting human academic help). These are collection priorities based on topic coverage. Both labels still lack eligible original questions in both languages.

| Reviewed lead | Evidence and specific blocker | Eligible Arabic / English |
| --- | --- | ---: |
| [SQUbot](https://www.mdpi.com/2227-7080/13/9/416), §§5.8, 6.2 and Data Availability | The bilingual study reports 318 user messages across five sessions. Its research authorization covered the authors’ access to anonymized data. The authors explicitly say the supporting data are unavailable. Neither a row-level language/intent breakdown nor a reuse grant for this pilot was verified. | 0 / 0 |
| [UTAS academic advising chatbot study](https://www.ijcesen.com/index.php/ijcesen/article/download/1893/762/6540) | Direct institutional fit. The authors make study data available on request and cite privacy or ethical restrictions on public release. The paper's examples do not establish a released corpus of original student questions. | 0 / 0 |
| [Tayseer](https://www.mdpi.com/2076-3417/14/6/2547), §4.1 and Data Availability | Reports approximately 265 Arabic examples spanning 75 intents, including registration and counseling. The data are available on request only because of privacy. Original student wording and permission for external ML use have not been verified. | 0 / 0 |
| [Arabic NLP University Routing](https://github.com/Daliaalkilani/Arabic-Nlp-University-Routing) | The repository describes a four-category routing system. No accessible student-question release with verified provenance and a data license was found. Published model claims do not establish permission to reuse its questions. | 0 / 0 |
| [SIAAA-C](https://pmc.ncbi.nlm.nih.gov/articles/PMC8251213/) | Relevant bilingual university assistant. The data availability statement provides no corpus for reuse. | 0 / 0 |

**Observed split:** 0 training and 0 evaluation questions. No eligible source was verified for either label or language. A split of actual data cannot be calculated yet.

**Conditional collection target:** At the existing gate, each of the four intent-language combinations needs at least 20 independent training groups and five independent evaluation groups. With one question per group, that is **80 training and 20 evaluation questions** across the two labels. This is the existing pipeline’s minimum for this pilot, and the resulting evaluation would be exploratory. Each language-label cell would have just five observations. Expand the holdout if more approved data arrive.

Before splitting, confirm that each source grants reuse for ML training and evaluation of original, de-identified student wording. Record the permission and source version against each existing `source_ref` in the provenance register. Use two reviewers to label questions and adjudicate disagreement. Remove duplicates, group questions by student/session where available, and keep all versions of the same question together. Freeze a group-disjoint evaluation set before fitting. If combining institutions, check that neither source nor campus vocabulary predicts the label, and report UTAS-only performance separately if a UTAS holdout is available.

The closest collection path is an approved question-only export from UTAS Muscat Registration and Advising through [UTAS Request Data](https://www.utas.edu.om/Open-Data/Request-Data). The pilot would classify questions offline into the two labels. Academic answers and policy retrieval stay within the existing chatbot, which continues to serve its full bilingual coverage through Dataset 2 and the response orchestrator.

**Training status:** No model fitted or saved. Accuracy, precision, recall, F1-score and confusion matrix are unavailable.

Every row below currently has **0 English / 0 Arabic / 0 mixed** accepted questions. A verified Dataset 2 article can support an answer even when the corresponding classification corpus is empty. Candidate labels below are a collection taxonomy. They do not change the live classifier or expose a new answer route.

| Student need | Existing or proposed intent | Labeling boundary |
| --- | --- | --- |
| Admissions and applications | Proposed `admissions` | Eligibility, documents, applying and admission status. Keep program changes after enrolment under `academic_regulations`. |
| Enrolment and class schedules | `course_registration` | Sections, add/drop, seats and registration holds. A question specifically about dependency belongs to `prerequisites`. |
| GPA, CGPA and GPA calculation | `gpa_cgpa` | Calculations, scale and GPA interpretation. |
| Grades and result release | Proposed `grades_and_results` | Grade access, corrections and appeals about an individual result. |
| Exams | Proposed `exams` | Timetable, absence from an exam, assessment logistics and resits requested as an exam arrangement. |
| Attendance | `attendance` | Class absence, attendance warnings and evidence. |
| Course failure and repetition | `failed_courses` | Unsuccessful course outcome and repeat or substitution. |
| Academic probation | `academic_probation` | Official observation, warning status and recovery requirements. |
| Academic risk | `academic_risk` | Risk indicators and likelihood of future difficulty. |
| Graduation | `graduation_requirements` | Award eligibility, required components and graduation audits. |
| Course counting and outstanding requirements | `remaining_courses`, `credit_hours` | Outstanding courses go to `remaining_courses`. Credit counts, workload or accepted credit totals go to `credit_hours`. |
| Study plans and prerequisites | `study_plan`, `prerequisites` | Plan or cohort requirements use the former. Dependencies and approved exceptions use the latter. |
| Level transition | `level_transition` | Progression between qualifications or levels. |
| Scholarships, financial aid and fees | Proposed `student_finance` | Retain scholarship, sponsorship, fee and payment as review subtopics. Split labels only if approved data and distinct routing justify it. |
| Advising and course choice | `academic_support`, `recommendations` | Advisor contact or case routing uses the former. An individualized course or workload suggestion uses the latter. |
| Academic policy and academic status | `academic_regulations` | Program changes, withdrawal, leave, readmission and policy interpretation. |
| Campus and student services | Proposed `student_services` | Library, housing, accessibility, student activities, credentials and service navigation. Keep subtopics for coverage review. |
| IT help | Proposed `it_support` | Authentication trouble, portal access, email, connectivity and help-desk routing. Never collect credentials. |
| Placements and internships | Proposed `internships` | Placement search, placement paperwork, supervision and related processes. An award eligibility question stays with graduation. |
| Irrelevant or unauthorized requests | `out_of_scope` | Collect distinct real examples for assessing rejection. |

## Collection and split handoff

The advisor also supports coaching. Collect authentic utterances that distinguish the student's goal from a policy lookup. These are proposed training subdivisions, with **0 eligible examples** so far. Keep existing broader intent labels until reviewed data shows that a finer classifier label improves routing.

| Existing intent family | Coaching requests to collect separately |
| --- | --- |
| `gpa_cgpa` | GPA/CGPA improvement planning, target feasibility and scenario inputs |
| `failed_courses` | Recovery plans, feedback after failure and repeat-course preparation |
| `recommendations` | Performance improvement, motivation, time management, study scheduling, exam preparation, learning strategies, course selection and academic goal setting |
| `academic_risk` | Prevention and early interventions, distinct from prediction requests |
| `academic_support` | Academic stress and requests for human support. Use an approved, privacy-reviewed collection process for sensitive topics |
| `study_plan` / `remaining_courses` | Personalized progress review and next milestones |

Collect genuine follow-up turns with their preceding topic and turn role recorded in the reviewer-controlled register. Keep whole conversations in the same split. Evaluate short follow-ups and missing context separately from single-turn intent classification. Keep urgent wellbeing escalation independent of classifier confidence.

1. Seek a question-only export for UTAS Muscat through the [UTAS Open Data request channel](https://opendata.utas.edu.om/) and the relevant campus offices. Prioritize Registration and Advising, campus IT, student services, funding, and training and career guidance. Request written scope for supervised training, independent evaluation, attribution and any planned sharing. An opt-in collection can fill gaps where approved historical logs are unavailable. No request was submitted in this audit.
2. Preserve original student wording after removing personal details, including names, account identifiers, contact information and sensitive narrative details. Keep public course codes where appropriate. Record the source release, applicable rights and a stable opaque source reference in a reviewer-controlled register. Keep the identity mapping outside the project and avoid exporting raw transcripts or answers.
3. Label the primary student goal and original language, including naturally code-switched messages. Keep staff FAQ headings separately attributed if their rights are confirmed. Use two reviewers and adjudicate conflicting labels. Add proposed labels to the offline taxonomy only after the first approved export confirms the distinctions.
4. Assign student, session, repeat, paraphrase and bilingual-equivalence links to common group IDs before splitting. Reserve an independently collected UTAS Muscat test set where feasible. Run the existing `train.py --validate-only` gate for identifiers, group overlap, duplicate text, close cross-split rewordings and language/intent coverage. Human review remains necessary for semantic duplicates.
5. Train only when reviewed data clears those checks. Publish held-out accuracy, precision, recall, F1 and the confusion matrix from that run. Keep external source answers and institutional rules outside both the classifier and retrieval index. A new label can route to an answer only when verified UTAS evidence in Dataset 2 supports it.

## Results

Training rows: **0**. Evaluation rows: **0**. No split files, model or evaluation artifacts were produced. Accuracy, precision, recall, F1 and confusion matrix are unavailable. The current chatbot and Dataset 2 were left unchanged.
