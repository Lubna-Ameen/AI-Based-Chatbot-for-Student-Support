const { planImport, run } = require("./scripts/importAcademicDemo");
const { DemoAcademicRecordModel } = require("./index");
const mappings = [{ datasetStudentId: "DEMO001", accountId: "507f1f77bcf86cd799439011" }];
const row = { datasetStudentId: "DEMO001", academicLevel: "Diploma", semesters: [{ semester: "2026 Fall", cgpa: 3.2, courses: [{ courseCode: "CS101", courseName: "Computing", creditHours: 3, status: "registered" }] }] };
const plan = (rows, links = mappings) => planImport(rows, links, "reviewed-source.json", DemoAcademicRecordModel);

test("validation produces only unverified demo records with deterministic insert identifiers", () => {
  const [document] = plan([row]);
  expect(document.verified).toBe(false);
  expect(document.studyPlanVerified).toBe(false);
  expect(document.sourceKind).toBe("demo");
  expect(document.completedStages).toEqual([]);
  expect(String(document._id)).toBe(mappings[0].accountId);
  expect(String(document.studentId)).toBe(mappings[0].accountId);
  expect(plan([row])[0].importHash).toBe(document.importHash);
});
test("rejects duplicate dataset identifiers or account mappings", () => {
  expect(() => plan([row, row])).toThrow(/duplicate/);
  expect(() => plan([row], [...mappings, mappings[0]])).toThrow(/Duplicate/);
  expect(() => plan([row], [...mappings, { datasetStudentId: "OTHER", accountId: mappings[0].accountId }])).toThrow(/Duplicate/);
});
test("rejects unapproved identities, verification flags, invalid courses, and duplicate courses", () => {
  expect(() => plan([{ ...row, datasetStudentId: "UNMAPPED" }])).toThrow(/Unmapped/);
  expect(() => plan([{ ...row, verified: true }])).toThrow(/Unexpected/);
  expect(() => plan([{ ...row, semesters: [{ semester: "1", courses: [{ ...row.semesters[0].courses[0], creditHours: -3 }] }] }])).toThrow(/Invalid/);
  expect(() => plan([{ ...row, semesters: [{ semester: "1", courses: [row.semesters[0].courses[0], row.semesters[0].courses[0]] }] }])).toThrow(/duplicate/);
});
test("apply requires explicit reviewed-import confirmation before reading files or connecting", async () => {
  await expect(run(["source.json", "mapping.json", "--apply"])).rejects.toThrow(/confirm/);
});
