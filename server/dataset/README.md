# UTAS Muscat — synthetic data package for AI-Based Chatbot for Student Support

**SYNTHETIC DEMO DATA — NOT REAL UNIVERSITY RECORDS.** All IDs, emails, course codes, course names, grades, attendance values, and progression outcomes are illustrative. The university's public pages were consulted for department/specialization examples, but do NOT represent a verified complete curriculum or every currently approved major. Do not label any synthetic study plan as university-verified.

## Package contents
- `departments.json` / `majors.json`: academic departments and specialization examples.
- `students.json` + `.csv`: demo student profiles, stable `studentId` and `studentId@utas.edu.om` emails; intentionally no passwords or login access.
- `courses.json` + `.csv`: 40 synthetic 3-credit course entries for each example major (20 Diploma, 10 Advanced Diploma, 10 Bachelor), illustrative prerequisites, synthetic codes.
- `study_plans.json`: program plan codes and illustrative credit targets.
- `transcripts.json` + `.csv`: synthetic course-level grades and outcomes.
- `academic_records.json` + `.csv`: academic levels, SGPA, LCGPA, CGPA, credits, attendance, warnings, course completion, eligibility flags.
- `ml_demo_features.json` + `.csv`: machine-learning-compatible demo features; `riskBandRuleBasedDemo` is a RULE-BASED DEMO LABEL, NOT a trained model prediction.
- `progression_rules.json`: progression settings for the demo.
- `seed_demo_collections.js`: OPTIONAL, safe-by-default importer into separate `demo_*` MongoDB collections; does NOT modify `users`, `academic_records`, or any production collection.

## Academic levels
The UI should show ONLY Diploma → Advanced Diploma → Bachelor → Graduation; Graduation is an outcome, not an academic level. No preparatory stage appears in this dataset.

Demo rule settings (not an official academic decision): CGPA >= 2.00 for graduation when all academic requirements are met; Diploma → Advanced Diploma requires LCGPA >= 2.50 plus completed requirements and applicable English qualification; Advanced Diploma → Bachelor requires LCGPA >= 2.75 plus completed requirements and applicable English qualification. Passing a GPA threshold alone does not establish eligibility. LCGPA is a level-specific GPA, distinct from total CGPA.

Credits of 60, 90, and 120 are illustrative cumulative targets at the three levels, based on minimum-program-length figures; actual verified plans may vary. Attendance and course statuses are fictional. No demo records are marked verified.

## IMPORTANT integration precautions
1. Review the current project's actual schemas and academic data loading endpoints; don't import blindly into `users` or overwrite existing students.
2. Keep synthetic users separate from real authentication accounts. Email strings are fictional placeholders and should NEVER receive real OTP/notification email.
3. Make a test-only configuration toggle explicitly identifying demo mode. Never show demo numbers as real student academic records.
4. Implement appropriate account-to-record mapping before UI testing with synthetic accounts; the importer intentionally does not create password-hash/login users.
5. All status labels and ML risk bands in demo are illustrative and need verification/model validation before deployment.
6. When removing the preparatory stage from the app, inspect existing JSX, navigation, templates, milestones, seed data and backend stage enums. Preserve unrelated university English proficiency checks where legally/academically required.

## Import to separate demo collections (optional)
From project `server/` folder after reviewing script and installing dependencies already in the project:
`node ../path/to/utas_demo_dataset/seed_demo_collections.js --dry-run`
`node ../path/to/utas_demo_dataset/seed_demo_collections.js --apply`
The importer uses existing `MONGO_URI` from `server/.env`, inserts only into `demo_students`, `demo_academic_records`, `demo_courses`, `demo_study_plans`, `demo_transcripts`, `demo_departments`, and `demo_majors`, with upserts on demo ID. It refuses to write without `--apply` and a database name ending in `Student` by default.

## Sources for program/department inspiration and regulation context
- https://www.utas.edu.om/muscat/en-us/about/about-utas-muscat
- https://www.utas.edu.om/Branches/Muscat/Departments-and-Centres
- https://ptadmission.utas.edu.om/Home/CollegesAndSpecializationList
- https://www.utas.edu.om/Portals/0/Pdf/Approved%20Academic%20Regulation-English.pdf

The names in the generated curriculum are examples, not official UTAS course catalogs.
