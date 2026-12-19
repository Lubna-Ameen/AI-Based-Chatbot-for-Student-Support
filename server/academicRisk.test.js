const { dataset1RiskEstimate } = require("./academicRisk");
const { buildAcademicView } = require("./studentAcademics");
const { normalizePackage, readPackage } = require("./scripts/normalizeUtasDemo");
const labels = require("./dataset/ml_demo_features.json");
const path = require("node:path");

const student = { _id: "demo-account", studentId: "demo-dataset-id", isDemo: true };
const record = {
  studentId: student._id, datasetStudentId: student.studentId, sourceKind: "demo", verified: false,
  demoSnapshot: { attendancePercentage: 65 },
};

test.each([[0, "high"], [64.99, "high"], [65, "medium"], [79.99, "medium"], [80, "low"], [100, "low"]])(
  "uses the Dataset 1 attendance rule for %s percent", (attendance, band) => {
    expect(dataset1RiskEstimate(student, { ...record, demoSnapshot: { attendancePercentage: attendance } }))
      .toMatchObject({ method: "dataset1_attendance_rule", band, attendance });
  }
);

test("requires an unverified demo account, matching record links and valid attendance", () => {
  expect(dataset1RiskEstimate({ ...student, isDemo: false }, record)).toBeNull();
  for (const changed of [
    { studentId: "other-account" }, { datasetStudentId: "other-dataset-id" },
    { sourceKind: "academic-record" }, { verified: true }, { demoSnapshot: {} },
    { demoSnapshot: { attendancePercentage: -1 } }, { demoSnapshot: { attendancePercentage: 101 } },
    { demoSnapshot: { attendancePercentage: "80" } },
  ]) expect(dataset1RiskEstimate(student, { ...record, ...changed })).toBeNull();
  expect(buildAcademicView(student, record).student).not.toHaveProperty("demoRiskEstimate");
});

test("all 174 normalized Dataset 1 records reproduce their existing synthetic bands", () => {
  const input = readPackage(path.join(__dirname, "dataset"));
  const { records } = normalizePackage(input);
  const labelById = new Map(labels.map(row => [row.studentId, row]));
  const summaryById = new Map(input.records.map(row => [row.studentId, row]));
  expect(records).toHaveLength(174);
  const counts = { low: 0, medium: 0, high: 0 };
  records.forEach((row, i) => {
    const account = { _id: `account-${i}`, studentId: row.datasetStudentId, isDemo: true };
    const linked = { ...row, studentId: account._id, sourceKind: "demo", verified: false };
    const { student: profile } = buildAcademicView(account, linked, true);
    const estimate = profile.demoRiskEstimate;
    expect(estimate.band).toBe(labelById.get(row.datasetStudentId).riskBandRuleBasedDemo.toLowerCase());
    expect(estimate.band).toBe(summaryById.get(row.datasetStudentId).illustrativeRiskBand.toLowerCase());
    expect(profile.academicRisk.status).toBe("unavailable");
    counts[estimate.band]++;
  });
  expect(counts).toEqual({ low: 76, medium: 62, high: 36 });
});
