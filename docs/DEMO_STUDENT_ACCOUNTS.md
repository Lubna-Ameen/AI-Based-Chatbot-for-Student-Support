# Local demo student accounts

174 reviewed synthetic students from server/dataset are provisioned in the existing users collection. Their exact source emails end in @utas.edu.om. Each has a unique cryptographically random temporary password, stored locally in server/database/demo_credentials.csv. MongoDB stores bcrypt hashes at cost 12; no plaintext password is included in an API response or frontend bundle.

The CSV columns are studentId, email, temporaryPassword. The file and its backup/temp variants are ignored by Git. Do not upload, email, commit, or place it in public assets. The generated local provisioning report is also ignored. The CSV must be retained locally: a missing/changed credential file cannot recover an existing password, and the script deliberately refuses to reset it. Local files are created with owner-only mode where the filesystem supports it.

## Completed verification

- Demo accounts created: 174.
- Academic records inserted and linked: 174, in the existing academic_demo_records model/collection.
- Missing academic mappings or conflicts: none.
- Live logins verified: DEMO2600001 and DEMO2600002 through the existing /login endpoint against Atlas.
- Each live account received only its own account ObjectId, dataset student ID, registered courses, grade history, GPA and study plan. Cross-student academic requests returned 403. Temporary passwords were absent from responses.
- All academic records remain sourceKind=demo, verified=false, studyPlanVerified=false. Email/account verification flags permit demo login without OTP; they do not verify academic progress.
- The existing account schema declared a unique users.email index, but the database lacked it. After checking for duplicate groups and source-email conflicts, provisioning created email_1. No existing real student document or password was modified.
- Atlas SRV access failed; the local provisioning utility connected using the same direct-host fallback already present in the application. TLS certificate validation stayed enabled. server/.env and the Gmail SMTP sender were unchanged.

## Safe reruns

The standalone script server/scripts/provisionDemoStudents.js is never run on startup and refuses NODE_ENV=production. It validates every dataset relationship before provisioning. It preflights the entire batch for conflicting emails, student IDs, existing official academic records, foreign academic links, unexpected academic content, and credential mismatches. Accounts must carry the exact managed-demo source marker to be reused. A real account is never repurposed.

Prepare or validate the existing local CSV without connecting:

```text
node server/scripts/provisionDemoStudents.js --prepare
```

Explicitly provision and verify two live accounts:

```text
node server/scripts/provisionDemoStudents.js --apply --verify-live
```

Reruns preserve the CSV byte-for-byte, reuse matching demo accounts, skip matching academic records, and do not update or reset passwords. Deterministic account/academic ObjectIds and the unique email index guard duplicate inserts. A changed password or foreign record causes an error instead of replacement. Interrupted inserts can be resumed; a real conflict is reported rather than deleted or overwritten. Provisioning writes no Admin accounts, real academic records, OTPs, or support requests. Login verification creates and logs out only its own test sessions.

The existing Student Login and registration pages/routes/design are preserved. Both pages and backend registration/login now require the exact @utas.edu.om domain; Gmail, subdomains, and lookalike domains are rejected. Real-student verification and Forgot Password behavior is unchanged. Demo Forgot Password returns an unavailable message and sends no email to fictional addresses. Admin authentication is unchanged.

Tests cover all 174 source identifiers, unique credential generation, ignored credential files, byte-for-byte rerun preservation, bcrypt-only storage, safe conflicts, foreign-link rejection, and two-account login/data isolation. The existing real recovery, OTP and Admin tests remain in the suite.
