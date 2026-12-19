const { calculateGraduationProgress, loadGraduationEvidence } = require("./graduationProgress");
const { buildAcademicView } = require("./studentAcademics");

// Illustrative test fixtures only. No curriculum or student data is installed by these tests.
const revision = "2026-01-01T12:00:00.000Z";
const scope = {
  branch: "Muscat", program: "Fixture Program", academicLevel: "Bachelor",
  specialization: "Fixture Specialization", cohort: "Fixture Cohort", curriculumVersion: "Fixture Version",
};
const attempt = (courseCode, status = "completed", creditHours = 3) => ({ courseCode, status, creditHours });
const semester = (label, ...courses) => ({ semester: label, courses });

function fixture() {
  const student = { program: scope.specialization };
  const record = {
    _id: "fixture-record", sourceKind: "academic-record", verified: true,
    academicLevel: scope.academicLevel, updatedAt: new Date(revision),
    semesters: [
      semester("Term 1", attempt("CORE", "failed"), attempt("E1"), attempt("E2"), attempt("UNRELATED")),
      semester("Term 2", attempt("CORE"), attempt("OLD", "completed", 2), attempt("OTHER", "registered")),
    ],
  };
  const plan = {
    ...scope, approvedComplete: true, sourceUrl: "https://www.utas.edu.om/", approvalRef: "fixture-only",
    retakeRule: "latest_final", totalRequiredCredits: 12,
    requiredCourses: ["CORE", "NEW", "OTHER"].map(courseCode => ({ courseCode, creditHours: 3 })),
    electiveGroups: [{ count: 1, creditHoursPerCourse: 3, courseCodes: ["E1", "E2"] }],
    equivalencies: [{ courseCode: "OLD", countsAs: "NEW", transcriptCreditHours: 2, approvalRef: "fixture-only" }],
  };
  const approval = {
    ...scope, recordId: record._id, recordUpdatedAt: revision, approvalRef: "fixture-only",
    transcriptComplete: true, transcriptOrderVerified: true,
  };
  return { student, record, plan, approval, evidence: { plans: [plan], transcripts: [approval] } };
}

test("the academic view counts approved requirements, caps electives, and recognizes an explicit equivalency", () => {
  const { student, record, evidence } = fixture();
  const view = buildAcademicView(student, record, false, { graduationEvidence: evidence });
  expect(view.progress).toMatchObject({
    remainingCredits: 3, remainingCourses: 1, totalRequiredCredits: 12, graduationProgress: 75,
    graduationProgressReason: null,
  });
  expect(view.student).toMatchObject({ remainingCredits: 3, graduationProgress: 75 });
});

test("selects the exact program, level, cohort and version, even with other published plans present", () => {
  const { student, record, plan, approval, evidence } = fixture();
  evidence.plans.unshift({ ...plan, cohort: "Another Cohort" }, { ...plan, curriculumVersion: "Old" },
    { ...plan, academicLevel: "Diploma" }, { ...plan, program: "Another program" });
  expect(calculateGraduationProgress(student, record, evidence).graduationProgress).toBe(75);

  Object.assign(approval, {
    academicLevel: "Diploma", program: "Another program", specialization: "Another specialization",
  });
  student.program = approval.specialization;
  record.academicLevel = approval.academicLevel;
  evidence.plans.push({
    ...plan, ...approval, totalRequiredCredits: 3, requiredCourses: [{ courseCode: "CORE", creditHours: 3 }],
    electiveGroups: [], equivalencies: [],
  });
  expect(calculateGraduationProgress(student, record, evidence)).toMatchObject({
    remainingCredits: 0, remainingCourses: 0, graduationProgress: 100,
  });
  approval.cohort = "Unmatched Cohort";
  expect(calculateGraduationProgress(student, record, evidence)).toEqual({ reason: "applicable_plan_required" });
});

test("registered and failed attempts do not earn credits, and each requirement is credited once", () => {
  const { student, record, plan, evidence } = fixture();
  record.semesters.push(semester("Term 3", attempt("CORE", "failed"), attempt("NEW"), attempt("OTHER", "registered")));
  expect(calculateGraduationProgress(student, record, evidence)).toMatchObject({
    remainingCourses: 2, remainingCredits: 6, graduationProgress: 50,
  });
  plan.retakeRule = "any_completed";
  expect(calculateGraduationProgress(student, record, evidence).graduationProgress).toBe(75);
});

test.each([
  ["a missing plan", ({ evidence }) => { evidence.plans = []; }, "applicable_plan_required"],
  ["an ambiguous plan", ({ evidence, plan }) => { evidence.plans.push(plan); }, "applicable_plan_required"],
  ["an unapproved plan", ({ plan }) => { plan.approvedComplete = false; }, "applicable_plan_required"],
  ["inconsistent total credits", ({ plan }) => { plan.totalRequiredCredits = 11; }, "applicable_plan_required"],
  ["overlapping electives and requirements", ({ plan }) => { plan.electiveGroups[0].courseCodes.push("CORE"); }, "applicable_plan_required"],
  ["an unverified record", ({ record }) => { record.verified = false; }, "verified_record_required"],
  ["a demo account", ({ student }) => { student.isDemo = true; }, "verified_record_required"],
  ["a demo record", ({ record }) => { record.sourceKind = "demo"; }, "verified_record_required"],
  ["an incomplete transcript", ({ approval }) => { approval.transcriptComplete = false; }, "complete_transcript_required"],
  ["an out-of-date approval", ({ record }) => { record.updatedAt = new Date("2026-01-02"); }, "complete_transcript_required"],
  ["an unverified retake order", ({ approval }) => { approval.transcriptOrderVerified = false; }, "complete_transcript_required"],
  ["a verified completion with conflicting credits", ({ record }) => { record.semesters[1].courses[0].creditHours = 4; }, "complete_transcript_required"],
  ["an empty transcript", ({ record }) => { record.semesters = [semester("Term 1")]; }, "complete_transcript_required"],
])("withholds all results for %s", (_, change, reason) => {
  const scenario = fixture();
  change(scenario);
  expect(calculateGraduationProgress(scenario.student, scenario.record, scenario.evidence)).toEqual({ reason });
});

test("missing evidence configuration disables official calculations", async () => {
  const { student, record } = fixture();
  const evidence = await loadGraduationEvidence("");
  expect(evidence).toBeNull();
  expect(buildAcademicView(student, record, false, { graduationEvidence: evidence }).progress)
    .toMatchObject({ remainingCourses: null, remainingCredits: null, graduationProgress: null });
});
