# Dataset 1 academic risk estimate

Dataset 1 is the repository's 174-record synthetic academic dataset. Its documentation identifies `riskBandRuleBasedDemo` and `illustrativeRiskBand` as generated labels. Its schema supplies no independently observed future outcome. Training against those labels would test how well a model copies a synthetic rule, so the portal applies the rule directly.

| Recorded attendance | DEMO band | Records |
| --- | --- | ---: |
| Below 65% | High | 36 |
| 65% to below 80% | Medium | 62 |
| 80% and above | Low | 76 |

The thresholds reproduce both label columns for all 174 records. This is a check against the synthetic labels. The band reflects attendance, with no UTAS validation or probability of future academic difficulty. Recorded CGPA, semester GPA and trend when available, passed and failed course counts, and completed credits provide academic context. Suggested next steps depend on the attendance band, recorded failures, and whether semester GPA is below CGPA.

The existing session identifies the account and scopes the linked record lookup by ObjectId. The estimate is computed only for an unverified record from the demo collection when its linked account ID and dataset student ID both match. Missing attendance, missing links, and non-demo accounts have no Dataset 1 estimate. The existing risk model status remains unavailable. UCI and Zenodo remain separate research views.

Run `npm --prefix server test -- --runInBand academicRisk.test.js studentAcademics.test.js` to check thresholds, all 174 normalized records, and account isolation.
