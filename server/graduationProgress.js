const { readFile } = require("node:fs/promises");
const { creditProgressPercentage } = require("../client/src/utils/creditProgress");

const normalize = value => typeof value === "string" ? value.trim().toLowerCase() : "";
const planKeys = ["branch", "program", "academicLevel", "specialization", "cohort", "curriculumVersion"];
const statusNames = new Set(["completed", "failed", "registered"]);

async function loadGraduationEvidence(path = process.env.UTAS_GRADUATION_EVIDENCE_PATH) {
  if (!path) return null;
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return null;
  }
}

function officialSource(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password &&
      (url.hostname === "utas.edu.om" || url.hostname.endsWith(".utas.edu.om"));
  } catch {
    return false;
  }
}

// Use hundredths of a credit to reconcile totals without floating-point drift.
function creditUnits(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  const units = Math.round(value * 100);
  return Number.isSafeInteger(units) && units > 0 && Math.abs(value - units / 100) < 1e-9 ? units : null;
}

function compilePlan(plan) {
  if (plan.approvedComplete !== true || !officialSource(plan.sourceUrl) || !normalize(plan.approvalRef) ||
      !["any_completed", "latest_final"].includes(plan.retakeRule) ||
      !Array.isArray(plan.requiredCourses) || !Array.isArray(plan.electiveGroups) ||
      !Array.isArray(plan.equivalencies)) return null;

  const courses = new Map();
  function addCourse(course, credits) {
    const code = normalize(course);
    if (!code || !credits || courses.has(code)) return false;
    courses.set(code, { target: code, credits });
    return true;
  }

  const required = [];
  let total = 0;
  for (const course of plan.requiredCourses) {
    const credits = creditUnits(course?.creditHours);
    if (!addCourse(course?.courseCode, credits)) return null;
    required.push(normalize(course.courseCode));
    total += credits;
  }
  const electives = [];
  for (const group of plan.electiveGroups) {
    const credits = creditUnits(group?.creditHoursPerCourse);
    if (!Array.isArray(group?.courseCodes) || !Number.isInteger(group.count) ||
        group.count < 1 || group.count > group.courseCodes.length || !credits) return null;
    for (const code of group.courseCodes) {
      if (!addCourse(code, credits)) return null;
    }
    electives.push({ ...group, credits, courseCodes: group.courseCodes.map(normalize) });
    total += group.count * credits;
  }
  if (!Number.isSafeInteger(total) || total !== creditUnits(plan.totalRequiredCredits)) return null;

  for (const entry of plan.equivalencies) {
    const source = normalize(entry?.courseCode);
    const target = normalize(entry?.countsAs);
    const credits = creditUnits(entry?.transcriptCreditHours);
    if (!source || !credits || courses.has(source) || !courses.has(target) || !normalize(entry.approvalRef)) return null;
    courses.set(source, { target, credits });
  }
  return { courses, required, electives, total };
}

function matchingApproval(student, record, evidence) {
  const id = String(record._id || "");
  const revisions = Array.isArray(evidence?.transcripts) ? evidence.transcripts : [];
  const matches = revisions.filter(entry => id && entry?.recordId === id);
  if (matches.length !== 1) return null;
  const [approval] = matches;
  if (!planKeys.every(key => normalize(approval[key])) || normalize(approval.branch) !== "muscat" ||
      normalize(approval.academicLevel) !== normalize(record.academicLevel) ||
      normalize(approval.specialization) !== normalize(student.program) ||
      !normalize(approval.approvalRef)) return null;
  return approval;
}

function completedRequirements(record, approval, plan, catalog) {
  const approvalTime = Date.parse(approval.recordUpdatedAt);
  const recordTime = record.updatedAt instanceof Date ? record.updatedAt.getTime() : Date.parse(record.updatedAt);
  if (approval.transcriptComplete !== true || !Number.isFinite(approvalTime) ||
      approvalTime !== recordTime ||
      (plan.retakeRule === "latest_final" && approval.transcriptOrderVerified !== true) ||
      !Array.isArray(record.semesters) || !record.semesters.length) return null;
  const outcomes = new Map();
  const semesterNames = new Set();
  let hasAttempts = false;
  for (const semester of record.semesters) {
    const label = normalize(semester?.semester);
    if (!label || semesterNames.has(label) || !Array.isArray(semester.courses)) return null;
    semesterNames.add(label);
    const semesterCourses = new Set();
    for (const attempt of semester.courses) {
      hasAttempts = true;
      const code = normalize(attempt?.courseCode);
      const credits = creditUnits(attempt?.creditHours);
      if (!code || !credits || !statusNames.has(attempt.status) || semesterCourses.has(code)) return null;
      semesterCourses.add(code);
      const course = catalog.courses.get(code);
      if (!course || attempt.status === "registered") continue;
      if (attempt.status === "completed" && credits !== course.credits) return null;
      if (plan.retakeRule === "latest_final" || attempt.status === "completed") {
        outcomes.set(code, attempt.status);
      }
    }
  }
  if (!hasAttempts) return null;
  return new Set([...outcomes].filter(([, status]) => status === "completed")
    .map(([code]) => catalog.courses.get(code).target));
}

function calculateGraduationProgress(student, record, evidence) {
  if (student?.isDemo === true || record?.verified !== true || record.sourceKind === "demo") {
    return { reason: "verified_record_required" };
  }
  const approval = matchingApproval(student, record, evidence);
  if (!approval) return { reason: "applicable_plan_required" };
  const plans = Array.isArray(evidence?.plans) ? evidence.plans : [];
  const matches = plans.filter(plan => planKeys.every(key => normalize(plan?.[key]) === normalize(approval[key])));
  const plan = matches.length === 1 ? matches[0] : null;
  const catalog = plan && compilePlan(plan);
  if (!catalog) return { reason: "applicable_plan_required" };
  const completed = completedRequirements(record, approval, plan, catalog);
  if (!completed) return { reason: "complete_transcript_required" };

  let remainingCourses = 0;
  let remainingUnits = 0;
  for (const code of catalog.required) {
    if (completed.has(code)) continue;
    remainingCourses++;
    remainingUnits += catalog.courses.get(code).credits;
  }
  for (const group of catalog.electives) {
    const missing = Math.max(0, group.count - group.courseCodes.filter(code => completed.has(code)).length);
    remainingCourses += missing;
    remainingUnits += missing * group.credits;
  }
  return {
    reason: null,
    remainingCourses,
    remainingCredits: remainingUnits / 100,
    totalRequiredCredits: catalog.total / 100,
    graduationProgress: creditProgressPercentage(catalog.total - remainingUnits, remainingUnits),
  };
}

module.exports = { calculateGraduationProgress, loadGraduationEvidence };
