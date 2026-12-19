function unavailableRisk(record) {
  const eligible = record?.verified === true && record.sourceKind !== "demo";
  return {
    status: "unavailable",
    reason: eligible ? "model_not_validated" : "verified_record_required",
  };
}

const attendanceThresholds = { medium: 65, low: 80 };

function dataset1RiskEstimate(student, record) {
  // Both links must agree. The caller only supplies records from the linked demo collection.
  const attendance = record?.demoSnapshot?.attendancePercentage;
  if (student.isDemo !== true || record?.sourceKind !== "demo" || record.verified !== false ||
      !student._id || !record.studentId || String(record.studentId) !== String(student._id) ||
      !student.studentId || record.datasetStudentId !== student.studentId ||
      !Number.isFinite(attendance) || attendance < 0 || attendance > 100) return null;

  const band = attendance < attendanceThresholds.medium ? "high"
    : attendance < attendanceThresholds.low ? "medium" : "low";
  return { method: "dataset1_attendance_rule", band, attendance, thresholds: attendanceThresholds };
}

module.exports = { unavailableRisk, dataset1RiskEstimate };
