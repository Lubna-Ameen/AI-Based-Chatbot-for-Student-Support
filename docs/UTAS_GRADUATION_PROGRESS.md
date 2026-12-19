# UTAS Muscat graduation progress

The Student Portal calculates required-credit progress only when it can match a complete, approved graduation plan to the student's verified transcript revision. No production plans or student attestations were added. The reviewed public materials establish that relevant courses and plans exist, but none was verified for a specific Muscat cohort in this review.

## Official sources reviewed

| Source | Published detail | Confirmation still needed |
| --- | --- | --- |
| [CCIS Software Engineering](https://www.utas.edu.om/Study/Colleges/CCIS/Software-Engineering) | Muscat is listed. Diploma, Advanced Diploma and Bachelor study sequences include course codes and descriptions. | Muscat intake/cohort mapping, version, complete award-credit requirement and elective rules for the exact award. |
| [CCIS Network Computing](https://www.utas.edu.om/Study/Colleges/CCIS/Network-Computing) | Muscat is listed. The three level sequences list courses and university elective examples. | Approved cumulative total, required and elective credit obligations, plus the Muscat cohort/version mapping. |
| [CCIS Cyber and Information Security](https://www.utas.edu.om/Study/Colleges/CCIS/Cyber-and-Information-Security) and [Bachelor sequence](https://www.utas.edu.om/ccis/Programs/Cyber-and-Information-Security/Bachelor-in-Cyber-and-Information-Security) | Program sequences list named courses and elective options. | Published course lists were insufficient to verify a Muscat cohort award total. Confirm any equivalence or transition from the older Internet & E-Security specialization separately. |
| [CCIS Information Systems](https://www.utas.edu.om/Study/Colleges/CCIS/Information-System) | Program and study sequence identify academic subjects and elective examples. | Approved award plan and Muscat cohort/version mapping. |
| [Muscat Higher College of Technology Advanced Diploma, version 3](https://www.utas.edu.om/Portals/2/pdf/it/IT_Dpt_Course_Plan_IT_Advance%20_Diploma_%28Version%203%29.pdf) | Legacy Year 3 stage tables include course credits, requirement types and electives. The Software Engineering stage states 36 credits. | Confirm legacy cohort applicability, the complete cumulative award requirements and eligible electives. The stage total alone cannot serve as a graduation total. |
| [UTAS Programs and Degree Plans](https://degreeplans.utas.edu.om/Pages/Programs-and-Degree-Plans.aspx) | Lists a 128-credit Bachelor of Information Technology structure. | Confirm whether that distinct program structure applies to the specific Muscat award and curriculum. Do not transfer the total across programs. |

The repository academic knowledge distinguishes a graduation plan from a suggested semester study plan. The existing attached plan and its verification flag do not establish a complete award or a curriculum cohort. Dataset 2 study plans are synthetic. Neither source can activate the official calculation.

## Deployment and approval evidence

An authorized registrar or academic reviewer must supply the reviewed evidence file. Configure its private path with `UTAS_GRADUATION_EVIDENCE_PATH` on the server. Keep the file outside the repository and client assets. The app reads it without updating academic records. Leave the variable unset until a reviewer confirms the complete plan and the applicable transcript revisions. The application checks the format and exact correspondence, while the reviewer is responsible for substantiating the approval references.

The JSON root has two arrays.

- `plans` contains one approved plan per exact combination of `branch`, `program`, `academicLevel`, `specialization`, `cohort` and `curriculumVersion`. The branch must be Muscat. Supply `approvedComplete: true`, a UTAS HTTPS `sourceUrl`, an `approvalRef`, and the independently approved cumulative `totalRequiredCredits`. Supply `requiredCourses` entries with `courseCode` and `creditHours`. Supply `electiveGroups` with explicit `count`, `creditHoursPerCourse` and eligible `courseCodes`. Required codes and elective pools must be disjoint and the obligation credits must reconcile exactly with the total.
- `transcripts` contains one attestation for each eligible academic record's `recordId`. Supply the six exact plan keys, an `approvalRef`, `transcriptComplete: true` and the current record's ISO `recordUpdatedAt`. The level and specialization must match the current record and account. The attested program and cohort identify the applicable plan. A record revision change requires a revised attestation.

Supply an approved `retakeRule` of `any_completed` or `latest_final`. The latter evaluates the final attempt per transcript code in the stored semester order and requires `transcriptOrderVerified: true`. Registered attempts do not replace finalized results. Supply `equivalencies` as an array, empty if genuinely inapplicable. Each supported row maps a distinct alternate `courseCode` to a single plan code with `countsAs`, `transcriptCreditHours` and its own `approvalRef`. An original course and its equivalent satisfy the same requirement once. Overlapping elective pools, variable-credit elective groups and multi-course equivalencies require additional modeling before an affected plan is activated.

The output counts unfulfilled required course and elective slots and their approved credits. The percentage is the share of approved required credits fulfilled. This is academic credit progress. Other award conditions remain separate. Demo accounts, unverified records, incomplete or stale transcripts, ambiguous matches and unsupported plans keep the three results unavailable.
