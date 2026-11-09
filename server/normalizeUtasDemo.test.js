const { normalizePackage } = require("./scripts/normalizeUtasDemo");
const { buildAcademicView } = require("./studentAcademics");
const { planImport } = require("./scripts/importAcademicDemo");
const { DemoAcademicRecordModel } = require("./index");
const fixture = () => ({
  manifest: { datasetName: "UTAS synthetic test", version: "1.0", isDemo: true, verified: false, officialStudentRecords: false, officialCurricula: false, studentsCount: 1, coursesCount: 3, transcriptRecordsCount: 2 },
  students: [{ studentId: "DEMO1", majorId: "MAJOR1", academicLevel: "Diploma", isDemo: true, hasLoginAccount: false }],
  records: [{ studentId: "DEMO1", majorId: "MAJOR1", academicLevel: "Diploma", semester: "Fall 2026", academicYear: "2026/2027", cgpa: 2.8, sgpa: 3, lcgpa: 2.4, attendancePercentage: 87, creditsPassed: 3, completedCourses: ["C1"], failedCourses: ["C2"], registeredCourses: ["C3"], academicWarnings: ["Demo attendance note"], englishRequirementMet: false, isDemo: true, verified: false }],
  courses: ["C1", "C2", "C3"].map((code) => ({ courseCode: code, courseName: code + " name", majorId: "MAJOR1", credits: 3, isDemo: true, isOfficialCourse: false })),
  transcripts: [{ studentId: "DEMO1", courseCode: "C1", courseName: "C1 name", credits: 3, gradePoints: 3, grade: "B", semester: "2023-1", status: "Passed", isDemo: true }, { studentId: "DEMO1", courseCode: "C2", courseName: "C2 name", credits: 3, gradePoints: 0, grade: "F", semester: "2023-2", status: "Failed", isDemo: true }],
  plans: [{ majorId: "MAJOR1", courseCodes: ["C1", "C2", "C3"], isDemo: true, verified: false }],
});

test("normalizes historical outcomes and summary-only registrations without inventing historical GPAs", () => {
  const result = normalizePackage(fixture());
  const [record] = result.records;
  expect(result.report.registrationsFromSummary).toBe(1);
  expect(result.report.databaseWrites).toBe(0);
  expect(result.report.accountMappingsCreated).toBe(0);
  expect(record.semesters.map((semester) => semester.semester)).toEqual(["2023-1", "2023-2", "Fall 2026"]);
  expect(record.semesters.map((semester) => semester.courses[0].status)).toEqual(["completed", "failed", "registered"]);
  expect(record.semesters[0].cgpa).toBeUndefined();
  expect(record.semesters[2]).toMatchObject({ cgpa: 2.8, semesterGPA: 3, lcgpa: 2.4 });
  expect(record.demoSnapshot.englishRequirementMet).toBe(false);
  expect(record.demoSnapshot.eligibilityIsOfficialDecision).toBe(false);
  expect(record).not.toHaveProperty("email");
  expect(record).not.toHaveProperty("password");
  expect(record).not.toHaveProperty("aiPrediction");
});

test("normalized records fit the insert-only demo schema and remain unverified in the dashboard", () => {
  const [row] = normalizePackage(fixture()).records;
  const [record] = planImport([row], [{ datasetStudentId: "DEMO1", accountId: "507f1f77bcf86cd799439011" }], "reviewed-fixture", DemoAcademicRecordModel);
  const view = buildAcademicView({ _id: record.studentId, email: "test@example.test", role: "student" }, record, true);
  expect(record.demoSnapshot.englishRequirementMet).toBe(false);
  expect(view.progress.currentCgpa).toBe(2.8);
  expect(view.progress.levelCgpa).toBe(2.4);
  expect(view.student.attendance).toBe("87%");
  expect(view.progress.completedCredits).toBe(3);
  expect(view.progress.registeredCourses).toBe(1);
  expect(view.progress.failedCourses).toBe(1);
  expect(view.progress.academicJourneyVerified).toBe(false);
  expect(view.progress.graduationProgress).toBeNull();
  expect(view.student.aiPrediction).toBe("");
});

test.each([
  ["verified source", (data) => { data.records[0].verified = true; }],
  ["existing source login account", (data) => { data.students[0].hasLoginAccount = true; }],
  ["duplicate student", (data) => { data.students.push(data.students[0]); }],
  ["unknown student", (data) => { data.transcripts[0].studentId = "OTHER"; }],
  ["wrong-major course", (data) => { data.courses[0].majorId = "OTHER"; }],
  ["credits conflict", (data) => { data.records[0].creditsPassed = 30; }],
  ["outcome conflict", (data) => { data.records[0].completedCourses = []; }],
  ["ambiguous registration", (data) => { data.records[0].registeredCourses = ["C1"]; }],
  ["missing English status", (data) => { delete data.records[0].englishRequirementMet; }],
  ["invalid GPA", (data) => { data.records[0].cgpa = 9; }],
])("rejects %s", (_name, mutate) => {
  const data = fixture(); mutate(data);
  expect(() => normalizePackage(data)).toThrow();
});
