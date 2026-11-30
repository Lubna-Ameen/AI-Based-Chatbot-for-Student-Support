# UTAS Muscat Academic Knowledge — Dataset 2

This retrieval corpus supports the **AI-Based Chatbot for Student Support** graduation project. It contains **34 verified academic knowledge records** checked on 21 November 2026. Each record has its own official UTAS citation, document title and article or section. Evidence consists of source-derived facts, bilingual summaries and published catalogue data. There are no authored questions, prewritten question/answer pairs, student records or model outputs.

| Record type | Count |
| --- | ---: |
| regulation | 24 |
| campus directory | 1 |
| student service | 1 |
| official web guidance | 1 |
| program listing | 1 |
| published plan excerpt | 3 |
| published prerequisite | 3 |

## Indexing and retrieval

Index one record per chunk using the stable `id`. Embed the evidence with its topic tags and Arabic search terms. Keep exact course codes searchable. Carry `sources`, `scope`, `kind`, and `branch` through retrieval so the answer can cite the title, URL and article or section. A null source version means the public page did not show a version.

Filter to UTAS Muscat and select the applicable policy by intake, award level, program and study mode. For older cohorts, the issuing decision refers to the rules in force when they enrolled. The published course sequences and prerequisites describe specific catalogue entries. A degree audit or registration decision requires the student's approved plan version and official record. When those are unavailable, give only the supported general guidance and refer the student to the academic department or Admission and Registration Centre.

This package is ready to index for RAG prototyping. Retrieval supplies evidence at answer time. Fine-tuning changes model parameters with training data. Dataset 2 supplies retrieval evidence and has no training or evaluation split. Integration and live retrieval testing are separate work.

## Official sources

- [UTAS undergraduate academic regulations](https://www.utas.edu.om/Admission/Undergraduate/Academic-Regulation) and the [published Decision 612/2022](https://www.utas.edu.om/Portals/0/pdf/academic-regulations.pdf).
- [Changing Program](https://www.utas.edu.om/Admission/Undergraduate/Changing-Program). The page provides public guidance. The regulation supplies the statutory reference in Article 14.
- [Muscat Departments and Centres](https://www.utas.edu.om/Branches/Muscat/Departments-and-Centres) and [Admission and Registration Centre](https://www.utas.edu.om/muscat/about/electronic-systems-and-student-services/admission-and-registration).
- [Pharmacy listing](https://www.utas.edu.om/Programs/Pharmacy) and [Diploma in Pharmacy](https://www.utas.edu.om/casp/Programs/Pharmacy/Diploma).
- [Photography listing](https://www.utas.edu.om/Programs/Photography) and [Diploma of Arts in Photography](https://www.utas.edu.om/cci/programs/photography/diploma).
- [Fashion Design branch listing](https://www.utas.edu.om/Study/Colleges/CCI/Fashion-Design) and [Diploma of Arts in Fashion Design](https://www.utas.edu.om/cci/programs/fashion-design/diploma).
- [Software Engineering programme and catalogue](https://www.utas.edu.om/Study/Colleges/CCIS/Software-Engineering).

The [Bylaws and Policies index](https://www.utas.edu.om/About/Bylaws-and-Policies) was checked. Its Academic Regulations download resolved to a postgraduate document. The undergraduate landing page provided the regulation used in this corpus.

## Missing coverage

- Complete current and archived Muscat plans across every department, major, award level and study route, with intake mapping, elective baskets, credit totals, approved equivalents and prerequisites.
- Authoritative mappings for students who entered before 2022/2023, and confirmation of any subsequent amendments or cohort-specific exceptions.
- The applicable foundation English criteria, recognized equivalencies and route-specific progression requirements.
- The approved, dated program-change appendix, current vacancies and individual eligibility decisions.
- Verified academic-advising operating procedures, escalation routes and current department-specific contacts beyond the published services and statutory advisor duties.
- Registration availability, individual attendance decisions, current probation standing and graduation eligibility. These require authorized, current institutional data.
- Authentic, approved student questions for evaluation. No conversational examples are included.

Dataset 1 remains in `server/dataset/`. Dataset 2 is standalone in `server/chatbot-knowledge/` and uses no Dataset 1 content.
